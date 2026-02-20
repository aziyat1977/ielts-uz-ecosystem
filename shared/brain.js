// shared/brain.js — Brain log writer (all agents use this)
export async function logAgentRun(supabase, { agent, runType = 'cron', status = 'ok', summary = {}, durationMs = 0 }) {
    await supabase.from('brain_log').insert({
        agent,
        run_type: runType,
        status,
        summary,
        duration_ms: durationMs
    });
}

// shared/response.js — Standard JSON response helpers
export const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });

export const error = (msg, status = 500) => json({ error: msg }, status);

export const cors = (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, {
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type,Authorization'
            }
        });
    }
    return null;
};

// XP calculation
export function calcXP(score, difficulty) {
    const base = { easy: 30, medium: 60, hard: 100 };
    return Math.round((base[difficulty] ?? 60) * score);
}
