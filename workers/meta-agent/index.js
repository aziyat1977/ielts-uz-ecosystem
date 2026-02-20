// workers/meta-agent/index.js
// Cron: every 7 days — the brain of the brain
// Reviews all agents' performance and rewrites their system prompts if needed

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, bustPromptCache } from '../../shared/gemini.js';
import { logAgentRun, json } from '../../shared/brain.js';

const AGENTS = ['content-agent', 'feedback-agent', 'knowledge-crawler', 'quality-assessor', 'curriculum-optimizer'];
const QUALITY_THRESHOLD = 0.72; // Rewrite prompt if avg quality below this

export default {
    async scheduled(event, env, ctx) { ctx.waitUntil(runMetaAgent(env)); },
    async fetch(req, env) { return json(await runMetaAgent(env)); }
};

async function runMetaAgent(env) {
    const t0 = Date.now();
    const supabase = getSupabase(env);

    // Load current prompts
    const { data: prompts } = await supabase.from('agent_prompts').select('*');
    const promptMap = Object.fromEntries((prompts ?? []).map(p => [p.agent, p]));

    // Gather performance metrics per agent from last 7 days
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: logs } = await supabase
        .from('brain_log')
        .select('agent, status, summary, created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false });

    // Aggregate metrics per agent
    const agentMetrics = {};
    for (const agent of AGENTS) {
        const agentLogs = (logs ?? []).filter(l => l.agent === agent);
        const errors = agentLogs.filter(l => l.status === 'error').length;
        const total = agentLogs.length;
        agentMetrics[agent] = { total_runs: total, error_rate: total > 0 ? errors / total : 0, recent_logs: agentLogs.slice(0, 5) };
    }

    // Content quality from quality-assessor data
    const { data: qualityData } = await supabase
        .from('passages')
        .select('quality_score')
        .gte('created_at', since)
        .not('quality_score', 'is', null);

    const avgQuality = qualityData?.length
        ? qualityData.reduce((s, p) => s + p.quality_score, 0) / qualityData.length
        : null;

    // Student satisfaction proxy: avg attempt score
    const { data: attemptData } = await supabase
        .from('attempts')
        .select('score')
        .gte('created_at', since);

    const avgScore = attemptData?.length
        ? attemptData.reduce((s, a) => s + a.score, 0) / attemptData.length
        : null;

    // Now ask Gemini to evaluate and rewrite underperforming prompts
    const assessmentPrompt = `You are reviewing AI agent performance for an IELTS preparation system.

Current agent metrics (last 7 days):
${JSON.stringify(agentMetrics, null, 2)}

Overall content quality average: ${avgQuality?.toFixed(3) ?? 'no data'}
Student average score: ${avgScore?.toFixed(3) ?? 'no data'}
Quality threshold: ${QUALITY_THRESHOLD}

Current agent system prompts:
${JSON.stringify(Object.fromEntries(AGENTS.map(a => [a, promptMap[a]?.system_prompt?.slice(0, 300) + '...'])), null, 2)}

For any agent with poor metrics (high error rate > 0.2, or content quality below ${QUALITY_THRESHOLD}), rewrite its system prompt to improve performance.

Return JSON: {
  "assessment": "string summary",
  "rewritten_prompts": {
    "agent-name": "new system prompt text"
  },
  "health_status": "good|warning|critical"
}
Only include agents that need prompt rewrites in rewritten_prompts. Return empty object {} if all agents are healthy.`;

    const metaResult = await geminiGenerate(env, {
        prompt: assessmentPrompt,
        temperature: 0.4,
        maxTokens: 3000
    });

    // Apply rewritten prompts
    let updated = 0;
    for (const [agent, newPrompt] of Object.entries(metaResult.rewritten_prompts ?? {})) {
        if (!newPrompt || !AGENTS.includes(agent)) continue;

        const current = promptMap[agent];
        await supabase.from('agent_prompts').update({
            system_prompt: newPrompt,
            version: (current?.version ?? 1) + 1,
            performance: avgQuality,
            updated_at: new Date().toISOString(),
            updated_by: 'meta-agent'
        }).eq('agent', agent);

        // Bust KV cache so agents pick up new prompt immediately
        await bustPromptCache(env, agent);
        updated++;
    }

    const summary = {
        health_status: metaResult.health_status,
        assessment: metaResult.assessment,
        prompts_updated: updated,
        avg_content_quality: avgQuality,
        avg_student_score: avgScore
    };

    await logAgentRun(supabase, { agent: 'meta-agent', runType: 'cron', status: metaResult.health_status === 'critical' ? 'warn' : 'ok', summary, durationMs: Date.now() - t0 });
    return summary;
}
