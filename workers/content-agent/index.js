// workers/content-agent/index.js
// Generates IELTS passages + questions using Gemini
// Prompt is loaded from Supabase (self-updateable by meta-agent)

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, getAgentPrompt } from '../../shared/gemini.js';
import { logAgentRun, json, error, cors } from '../../shared/brain.js';

export default {
    async fetch(req, env) {
        const c = cors(req); if (c) return c;

        const t0 = Date.now();
        const supabase = getSupabase(env);

        try {
            const { topic, difficulty = 'medium', locale = 'en', source_id } = await req.json();

            const systemPrompt = await getAgentPrompt(env, supabase, 'content-agent');

            const bandMap = { easy: '5.0-5.5', medium: '6.0-6.5', hard: '7.0-8.0' };

            // Optionally load source material from knowledge base
            let sourceContext = '';
            if (source_id) {
                const { data: src } = await supabase.from('knowledge_sources').select('title, raw_text').eq('id', source_id).single();
                if (src) sourceContext = `\n\nBase your passage on this source material:\nTitle: ${src.title}\n${src.raw_text.slice(0, 2000)}`;
            }

            const prompt = `Generate an IELTS Academic Reading passage and questions.
Topic: ${topic}
Difficulty: ${difficulty} (IELTS band ${bandMap[difficulty]})
Language: ${locale === 'en' ? 'English' : locale === 'uz' ? 'Instructions in Uzbek, passage in English' : 'Instructions in Russian, passage in English'}
${sourceContext}

Return JSON with this exact structure:
{
  "title": "passage title",
  "body": "full passage text (650-900 words)",
  "word_count": number,
  "questions": [
    { "type": "mcq", "stem": "question", "options": ["A","B","C","D"], "correct_answer": "A", "explanation": "why" },
    { "type": "tfng", "stem": "statement", "correct_answer": "TRUE|FALSE|NOT GIVEN", "explanation": "why" },
    { "type": "fill", "stem": "The ___ was discovered in...", "correct_answer": "answer", "explanation": "why" }
  ]
}`;

            const result = await geminiGenerate(env, { prompt, systemPrompt, temperature: 0.8, maxTokens: 3000 });

            // Save to Supabase
            const { data: passage, error: pErr } = await supabase.from('passages').insert({
                title: result.title,
                body: result.body,
                difficulty,
                topic,
                locale,
                word_count: result.word_count ?? result.body.split(' ').length,
                quality_score: null, // set by quality-assessor later
                source_id: source_id || null
            }).select().single();

            if (pErr) throw pErr;

            // Save questions
            const questions = result.questions.map(q => ({ ...q, passage_id: passage.id }));
            await supabase.from('questions').insert(questions);

            await logAgentRun(supabase, { agent: 'content-agent', runType: 'manual', status: 'ok', summary: { passage_id: passage.id, topic, difficulty }, durationMs: Date.now() - t0 });

            return json({ passage_id: passage.id, title: result.title, questions_count: questions.length });

        } catch (e) {
            await logAgentRun(supabase, { agent: 'content-agent', runType: 'manual', status: 'error', summary: { error: e.message }, durationMs: Date.now() - t0 });
            return error(e.message);
        }
    }
};
