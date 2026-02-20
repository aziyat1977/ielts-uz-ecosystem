// scripts/set-secrets.js — One-shot secret setup for all workers
// Run: node scripts/set-secrets.js
// Requires: CLOUDFLARE_API_TOKEN env var or wrangler auth

import { execSync } from 'child_process';

const WORKERS = [
    'ielts-uz-api',
    'ielts-uz-content-agent',
    'ielts-uz-feedback-agent',
    'ielts-uz-knowledge-crawler',
    'ielts-uz-quality-assessor',
    'ielts-uz-curriculum-optimizer',
    'ielts-uz-meta-agent',
    'ielts-uz-bot'
];

const SECRETS = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? 'AIzaSyA-M20ynuHsElCwXSuO0K2bBqIQTLJl37s',
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://nhwqrovvtwxuhdknhexk.supabase.co',
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5od3Fyb3Z2dHd4dWhka25oZXhrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzAyMzI0NTEsImV4cCI6MjA4NTgwODQ1MX0.WdpgxhTGZA7pYmUL35o6Q-V1SQm1pYgxzL_GQncptAw',
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN ?? '8102341117:AAGqzbLyGYZ0sng71zIPyI-L_YpTlMsEgCA',
    API_URL: 'https://ielts-uz-api.USERNAME.workers.dev',            // update after first deploy
    FEEDBACK_AGENT_URL: 'https://ielts-uz-feedback-agent.USERNAME.workers.dev'  // update after first deploy
};

for (const worker of WORKERS) {
    console.log(`\n📦 Setting secrets for: ${worker}`);
    for (const [key, value] of Object.entries(SECRETS)) {
        // Skip URL secrets for non-API workers that don't need them
        if (key === 'API_URL' && !['ielts-uz-bot'].includes(worker)) continue;
        if (key === 'FEEDBACK_AGENT_URL' && worker !== 'ielts-uz-api') continue;
        if (key === 'TELEGRAM_BOT_TOKEN' && worker !== 'ielts-uz-bot') continue;
        try {
            execSync(`echo "${value}" | npx wrangler secret put ${key} --name ${worker}`, { stdio: 'inherit' });
        } catch (e) {
            console.error(`  ❌ Failed: ${key} for ${worker}`);
        }
    }
}
console.log('\n✅ All secrets set!');
