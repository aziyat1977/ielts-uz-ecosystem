// shared/gemini.js — Gemini API client with retry + prompt-from-DB support
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function geminiGenerate(env, { model = 'gemini-2.0-flash', prompt, systemPrompt, temperature = 0.7, maxTokens = 2048, json = true }) {
    const url = `${GEMINI_URL}/${model}:generateContent?key=${env.GEMINI_API_KEY}`;

    const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            ...(json && { responseMimeType: 'application/json' })
        },
        ...(systemPrompt && { systemInstruction: { parts: [{ text: systemPrompt }] } })
    };

    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
            const data = await res.json();
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) throw new Error('Empty Gemini response');
            return json ? JSON.parse(text) : text;
        } catch (e) {
            if (attempt === 2) throw e;
            await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
        }
    }
}

// Load system prompt from Supabase agent_prompts table (cached in KV)
export async function getAgentPrompt(env, supabase, agent) {
    const cacheKey = `prompt:${agent}`;
    const cached = await env.BRAIN_KV.get(cacheKey);
    if (cached) return cached;

    const { data } = await supabase.from('agent_prompts').select('system_prompt').eq('agent', agent).single();
    const prompt = data?.system_prompt ?? '';

    // Cache for 1 hour — meta-agent will bust cache when it updates prompts
    await env.BRAIN_KV.put(cacheKey, prompt, { expirationTtl: 3600 });
    return prompt;
}

// Bust prompt cache (called by meta-agent after updating)
export async function bustPromptCache(env, agent) {
    await env.BRAIN_KV.delete(`prompt:${agent}`);
}
