// workers/quality-assessor/index.js
// Cron: every 12 hours — scores AI-generated content, removes bad passages

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, getAgentPrompt } from '../../shared/gemini.js';
import { logAgentRun, json } from '../../shared/brain.js';

export default {
    async scheduled(event, env, ctx) { ctx.waitUntil(runAssessor(env)); },
    async fetch(req, env) { return json(await runAssessor(env)); }
};

async function runAssessor(env) {
    const t0 = Date.now();
    const supabase = getSupabase(env);
    const systemPrompt = await getAgentPrompt(env, supabase, 'quality-assessor');

    // Get unscored passages from last 12 hours
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
    const { data: passages } = await supabase
        .from('passages')
        .select('id, title, body, difficulty, questions(*)')
        .is('quality_score', null)
        .gte('created_at', since);

    if (!passages?.length) {
        await logAgentRun(supabase, { agent: 'quality-assessor', runType: 'cron', status: 'ok', summary: { assessed: 0 }, durationMs: Date.now() - t0 });
        return { assessed: 0 };
    }

    let assessed = 0, flagged = 0, removed = 0;

    for (const passage of passages) {
        const qText = (passage.questions ?? []).map((q, i) =>
            `${i + 1}. [${q.type}] ${q.stem} → Answer: ${q.correct_answer}`
        ).join('\n');

        const prompt = `Assess this IELTS Academic Reading content:

PASSAGE (${passage.difficulty}):
Title: ${passage.title}
Text: ${passage.body.slice(0, 1000)}...

QUESTIONS:
${qText}

Return JSON: {
  academic_level: 0-1,
  question_validity: 0-1,
  difficulty_accuracy: 0-1,
  ielts_alignment: 0-1,
  overall: 0-1,
  issues: ["issue1", "issue2"],
  verdict: "pass|flag|remove"
}`;

        try {
            const assessment = await geminiGenerate(env, { prompt, systemPrompt, temperature: 0.1, maxTokens: 600 });

            const score = assessment.overall ?? 0.5;

            if (assessment.verdict === 'remove' || score < 0.4) {
                // Deactivate very poor content
                await supabase.from('passages').update({ is_active: false, quality_score: score }).eq('id', passage.id);
                removed++;
            } else {
                await supabase.from('passages').update({ quality_score: score }).eq('id', passage.id);
                if (assessment.verdict === 'flag') flagged++;
            }

            // Update per-question quality too
            if (assessment.question_validity < 0.6) {
                for (const q of passage.questions ?? []) {
                    await supabase.from('questions').update({ quality_score: assessment.question_validity }).eq('id', q.id);
                }
            }

            assessed++;
        } catch { /* skip this passage */ }
    }

    const summary = { assessed, flagged, removed };
    await logAgentRun(supabase, { agent: 'quality-assessor', runType: 'cron', status: 'ok', summary, durationMs: Date.now() - t0 });
    return summary;
}
