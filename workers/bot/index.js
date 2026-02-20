// workers/bot/index.js — Telegram webhook handler

import { getSupabase } from '../../shared/supabase.js';
import { json } from '../../shared/brain.js';

const BOT_API = 'https://api.telegram.org/bot';

async function sendMessage(token, chatId, text, opts = {}) {
    return fetch(`${BOT_API}${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', ...opts })
    });
}

async function sendWebAppButton(token, chatId, text, appUrl) {
    return fetch(`${BOT_API}${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            reply_markup: {
                inline_keyboard: [[{ text: '📖 Open IELTS Trainer', web_app: { url: appUrl } }]]
            }
        })
    });
}

export default {
    async fetch(req, env) {
        if (req.method !== 'POST') return json({ ok: true });

        const update = await req.json();
        const msg = update.message ?? update.callback_query?.message;
        if (!msg) return json({ ok: true });

        const chatId = msg.chat.id;
        const text = msg.text ?? '';
        const user = msg.from;
        const token = env.TELEGRAM_BOT_TOKEN;
        const appUrl = env.APP_URL;
        const supabase = getSupabase(env);

        // Auto-register student
        if (user?.id) {
            await fetch(`${env.API_URL}/auth`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ telegram_id: user.id, username: user.username, first_name: user.first_name, language: user.language_code ?? 'en' })
            });
        }

        // Commands
        if (text === '/start' || text === '/menu') {
            await sendWebAppButton(token, chatId,
                `👋 Welcome, <b>${user?.first_name ?? 'Student'}</b>!\n\n🧠 Your AI IELTS tutor is ready.\nEvery lesson is uniquely generated. Every piece of feedback helps the AI get smarter.\n\n<i>The more you practice, the better the AI learns to teach you.</i>`,
                appUrl
            );
        } else if (text === '/progress') {
            const res = await fetch(`${env.API_URL}/progress?telegram_id=${user.id}`);
            const data = await res.json();
            const s = data.student;
            if (s) {
                await sendMessage(token, chatId,
                    `📊 <b>Your Progress</b>\n\n⭐ Level: ${s.level}\n💎 XP: ${s.xp}\n🔥 Streak: ${s.streak} days\n\nKeep going!`
                );
            }
        } else if (text === '/lesson') {
            await sendWebAppButton(token, chatId, '📖 Start your next AI-generated lesson:', appUrl);
        } else if (text === '/leaderboard') {
            const res = await fetch(`${env.API_URL}/leaderboard`);
            const { leaderboard } = await res.json();
            const medals = ['🥇', '🥈', '🥉'];
            const board = leaderboard.slice(0, 10).map((s, i) =>
                `${medals[i] ?? `${i + 1}.`} ${s.first_name ?? s.username ?? 'Student'} — ${s.xp} XP`
            ).join('\n');
            await sendMessage(token, chatId, `🏆 <b>Leaderboard</b>\n\n${board}`);
        } else {
            await sendWebAppButton(token, chatId, '📖 Tap below to practice IELTS:', appUrl);
        }

        return json({ ok: true });
    }
};
