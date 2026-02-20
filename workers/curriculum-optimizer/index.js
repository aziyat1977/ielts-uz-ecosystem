// workers/curriculum-optimizer/index.js
// Cron: every 24 hours — analyzes student data and auto-generates targeted content

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, getAgentPrompt } from '../../shared/gemini.js';
import { logAgentRun, json } from '../../shared/brain.js';

export default {
    async scheduled(event, env, ctx) { ctx.waitUntil(runOptimizer(env)); },
    async fetch(req, env) { return json(await runOptimizer(env)); }
};

async function runOptimizer(env) {
    const t0 = Date.now();
    const supabase = getSupabase(env);
    const systemPrompt = await getAgentPrompt(env, supabase, 'curriculum-optimizer');

    // Get performance data from last 24h
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Questions with lowest accuracy (potential weak spots)
    const { data: weakQuestions } = await supabase
        .from('questions')
        .select('id, type, stem, passage_id, attempt_count, correct_count, passages(topic, difficulty)')
        .gt('attempt_count', 3)
        .order('correct_count', { ascending: true })
        .limit(20);

    // Topic distribution of recent attempts
    const { data: recentAttempts } = await supabase
        .from('attempts')
        .select('score, passages(topic, difficulty)')
        .gte('created_at', since)
        .limit(100);

    if (!weakQuestions?.length && !recentAttempts?.length) {
        await logAgentRun(supabase, { agent: 'curriculum-optimizer', runType: 'cron', status: 'ok', summary: { generated: 0, reason: 'no data' }, durationMs: Date.now() - t0 });
        return { generated: 0 };
    }

    // Analyze with Gemini
    const weakAnalysis = (weakQuestions ?? []).map(q => ({
        type: q.type,
        topic: q.passages?.topic,
        difficulty: q.passages?.difficulty,
        accuracy: q.attempt_count > 0 ? (q.correct_count / q.attempt_count) : 0
    }));

    const performanceData = (recentAttempts ?? []).map(a => ({
        score: a.score,
        topic: a.passages?.topic,
        difficulty: a.passages?.difficulty
    }));

    const prompt = `Student performance analysis for IELTS curriculum optimization.

Weak question analysis (sorted by accuracy):
${JSON.stringify(weakAnalysis, null, 2)}

Recent attempt scores by topic/difficulty:
${JSON.stringify(performanceData, null, 2)}

Based on this data, generate instructions for new content. Return JSON:
{
  "insights": ["insight1", "insight2"],
  "generate_content": [
    { "topic": "string", "difficulty": "easy|medium|hard", "focus_type": "mcq|tfng|fill", "reason": "string" }
  ]
}
Limit to max 5 content generation instructions.`;

    const plan = await geminiGenerate(env, { prompt, systemPrompt, temperature: 0.3, maxTokens: 1000 });

    // Queue content generation jobs via Cloudflare Queue
    let generated = 0;
    for (const item of plan.generate_content ?? []) {
        await env.CONTENT_QUEUE.send({
            type: 'generate',
            topic: item.topic,
            difficulty: item.difficulty,
            reason: item.reason
        });
        generated++;
    }

    const summary = { generated, insights: plan.insights };
    await logAgentRun(supabase, { agent: 'curriculum-optimizer', runType: 'cron', status: 'ok', summary, durationMs: Date.now() - t0 });
    return summary;
}
