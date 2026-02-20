// shared/supabase.js — Supabase client factory for Cloudflare Workers
import { createClient } from '@supabase/supabase-js';

let _client = null;

export function getSupabase(env) {
    if (!_client) {
        _client = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
            auth: { persistSession: false }
        });
    }
    return _client;
}

// Set RLS context for student-scoped queries
export async function withStudentContext(supabase, telegramId, fn) {
    await supabase.rpc('set_config', { key: 'app.telegram_id', value: String(telegramId) });
    return fn(supabase);
}
