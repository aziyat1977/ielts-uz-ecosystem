// workers/feedback-agent/index.js
// Evaluates student answers with CELTA pedagogy
// Self-improves: tracks which feedback students acted on

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, getAgentPrompt } from '../../shared/gemini.js';
import { logAgentRun, json, error, cors, calcXP } from '../../shared/brain.js';

export default {
    async fetch(req, env) {
        const c = cors(req); if (c) return c;

        const t0 = Date.now();
        const supabase = getSupabase(env);

        try {
            const { student_id, passage_id, answers, duration_secs } = await req.json();

            // Load passage + questions
            const { data: passage } = await supabase.from('passages').select('title, body, difficulty').eq('id', passage_id).single();
            const { data: questions } = await supabase.from('questions').select('*').eq('passage_id', passage_id);

            if (!passage || !questions?.length) return error('Passage not found', 404);

            const systemPrompt = await getAgentPrompt(env, supabase, 'feedback-agent');

            // Build prompt with student answers
            const qSummary = questions.map(q => {
                const studentAns = answers[q.id] ?? '(no answer)';
                return `Q${q.id} [${q.type}]: ${q.stem}\nCorrect: ${q.correct_answer}\nStudent: ${studentAns}`;
            }).join('\n\n');

            const prompt = `Passage: "${passage.title}"\nDifficulty: ${passage.difficulty}\n\nPassage text:\n${passage.body.slice(0, 1500)}...\n\nStudent answers:\n${qSummary}\n\nEvaluate and return JSON: {score: 0-1, band: 4-9, feedback: "string", tip: "string", per_question: [{id, correct: bool, comment: "string"}]}`;

            const result = await geminiGenerate(env, { prompt, systemPrompt, temperature: 0.3, maxTokens: 1500 });

            const xpEarned = calcXP(result.score, passage.difficulty);

            // Save attempt
            const { data: attempt } = await supabase.from('attempts').insert({
                student_id,
                passage_id,
                answers,
                score: result.score,
                ai_feedback: result.feedback,
                xp_earned: xpEarned,
                duration_secs
            }).select().single();

            // Update student XP
            await supabase.rpc('add_student_xp', { s_id: student_id, xp_amount: xpEarned });

            // Update question accuracy stats
            for (const q of result.per_question ?? []) {
                await supabase.from('questions').update({
                    attempt_count: supabase.raw('attempt_count + 1'),
                    correct_count: q.correct ? supabase.raw('correct_count + 1') : supabase.raw('correct_count')
                }).eq('id', q.id);
            }

            await logAgentRun(supabase, { agent: 'feedback-agent', runType: 'manual', status: 'ok', summary: { attempt_id: attempt?.id, score: result.score, band: result.band }, durationMs: Date.now() - t0 });

            return json({ ...result, xp_earned: xpEarned, attempt_id: attempt?.id });

        } catch (e) {
            await logAgentRun(supabase, { agent: 'feedback-agent', runType: 'manual', status: 'error', summary: { error: e.message }, durationMs: Date.now() - t0 });
            return error(e.message);
        }
    }
};
