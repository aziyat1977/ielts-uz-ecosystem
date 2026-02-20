// workers/api/index.js — Student-facing API (auth, lessons, evaluate, progress, leaderboard)

import { getSupabase, withStudentContext } from '../../shared/supabase.js';
import { json, error, cors, calcXP } from '../../shared/brain.js';

export default {
    async fetch(req, env) {
        const c = cors(req); if (c) return c;

        const url = new URL(req.url);
        const path = url.pathname;
        const supabase = getSupabase(env);

        // Route
        if (path === '/auth' && req.method === 'POST') return auth(req, env, supabase);
        if (path === '/lesson' && req.method === 'GET') return getLesson(req, env, supabase, url);
        if (path === '/evaluate' && req.method === 'POST') return evaluate(req, env, supabase);
        if (path === '/progress' && req.method === 'GET') return getProgress(req, env, supabase, url);
        if (path === '/leaderboard' && req.method === 'GET') return getLeaderboard(req, env, supabase);
        if (path === '/health') return json({ status: 'ok', ts: Date.now() });

        return error('Not found', 404);
    }
};

// ── AUTH ──────────────────────────────────────────────────────────────────
async function auth(req, env, supabase) {
    const { telegram_id, username, first_name, language = 'en' } = await req.json();
    if (!telegram_id) return error('telegram_id required', 400);

    const { data: student, error: e } = await supabase
        .from('students')
        .upsert({ telegram_id, username, first_name, language, last_active: new Date().toISOString() }, { onConflict: 'telegram_id' })
        .select().single();

    if (e) return error(e.message);
    return json({ student });
}

// ── LESSON ────────────────────────────────────────────────────────────────
async function getLesson(req, env, supabase, url) {
    const difficulty = url.searchParams.get('difficulty') ?? 'medium';
    const locale = url.searchParams.get('locale') ?? 'en';
    const studentId = url.searchParams.get('student_id');

    // Adaptive: exclude passages student already attempted
    let query = supabase.from('passages')
        .select('id, title, body, difficulty, topic, word_count, questions(id, type, stem, options)')
        .eq('difficulty', difficulty)
        .eq('locale', locale)
        .eq('is_active', true)
        .gte('quality_score', 0.6)
        .order('created_at', { ascending: false })
        .limit(20);

    const { data: passages } = await query;
    if (!passages?.length) return error('No lessons available yet — the brain is generating content!', 503);

    // Exclude already-attempted if student known
    let pool = passages;
    if (studentId) {
        const { data: attempted } = await supabase.from('attempts').select('passage_id').eq('student_id', studentId);
        const attemptedIds = new Set((attempted ?? []).map(a => a.passage_id));
        pool = passages.filter(p => !attemptedIds.has(p.id));
        if (!pool.length) pool = passages; // all done — cycle back
    }

    const lesson = pool[Math.floor(Math.random() * pool.length)];
    return json({ lesson });
}

// ── EVALUATE ─────────────────────────────────────────────────────────────
async function evaluate(req, env, supabase) {
    const body = await req.json();
    // Proxy to feedback-agent worker
    const res = await fetch(env.FEEDBACK_AGENT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
}

// ── PROGRESS ──────────────────────────────────────────────────────────────
async function getProgress(req, env, supabase, url) {
    const telegramId = url.searchParams.get('telegram_id');
    if (!telegramId) return error('telegram_id required', 400);

    const { data: student } = await supabase.from('students').select('*').eq('telegram_id', telegramId).single();
    if (!student) return error('Student not found', 404);

    const { data: attempts } = await supabase.from('attempts').select('score, xp_earned, created_at, passages(difficulty)').eq('student_id', student.id).order('created_at', { ascending: false }).limit(10);
    const { data: achivs } = await supabase.from('student_achievements').select('achievements(*)').eq('student_id', student.id);

    return json({ student, recent_attempts: attempts ?? [], achievements: (achivs ?? []).map(a => a.achievements) });
}

// ── LEADERBOARD ───────────────────────────────────────────────────────────
async function getLeaderboard(req, env, supabase) {
    const { data } = await supabase.from('students').select('first_name, username, xp, level, streak').order('xp', { ascending: false }).limit(20);
    return json({ leaderboard: data ?? [] });
}
