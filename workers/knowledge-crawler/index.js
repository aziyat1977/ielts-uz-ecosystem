// workers/knowledge-crawler/index.js
// Cron: every 6 hours — scrapes web articles, processes them, seeds knowledge base

import { getSupabase } from '../../shared/supabase.js';
import { geminiGenerate, getAgentPrompt } from '../../shared/gemini.js';
import { logAgentRun, json, error } from '../../shared/brain.js';

// Curated IELTS-suitable RSS/article sources
const SOURCES = [
    'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    'https://www.theguardian.com/science/rss',
    'https://rss.nytimes.com/services/xml/rss/nyt/Science.xml',
    'https://feeds.feedburner.com/TEDTalks_video',
    'https://www.nature.com/nature.rss'
];

async function fetchRSSArticles(url) {
    try {
        const res = await fetch(url, { headers: { 'User-Agent': 'IELTS-Brain/1.0' } });
        const xml = await res.text();
        // Extract items from RSS
        const items = [];
        const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
        for (const match of itemMatches) {
            const item = match[1];
            const title = item.match(/<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/)?.[1] ?? '';
            const link = item.match(/<link>(.*?)<\/link>/)?.[1] ?? '';
            const desc = item.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/)?.[1] ?? '';
            if (title && link) items.push({ title: title.trim(), url: link.trim(), text: desc.replace(/<[^>]+>/g, '').trim() });
        }
        return items.slice(0, 5); // top 5 per source
    } catch { return []; }
}

export default {
    // Cron trigger
    async scheduled(event, env, ctx) {
        ctx.waitUntil(runCrawler(env));
    },
    // Manual trigger via HTTP
    async fetch(req, env) {
        const result = await runCrawler(env);
        return json(result);
    }
};

async function runCrawler(env) {
    const t0 = Date.now();
    const supabase = getSupabase(env);
    const systemPrompt = await getAgentPrompt(env, supabase, 'knowledge-crawler');

    let processed = 0, skipped = 0;

    for (const sourceUrl of SOURCES) {
        const articles = await fetchRSSArticles(sourceUrl);

        for (const article of articles) {
            if (!article.text || article.text.length < 200) { skipped++; continue; }

            // Check if already crawled
            const { data: exists } = await supabase.from('knowledge_sources').select('id').eq('url', article.url).maybeSingle();
            if (exists) { skipped++; continue; }

            // Process with Gemini
            const prompt = `Article title: ${article.title}\nText: ${article.text.slice(0, 1500)}\n\nAnalyze this text for IELTS Academic Reading suitability. Return JSON: {topics: ["topic1","topic2"], ielts_level: 4-9 (float), readability: 0-100, suitable: true/false, reason: "string"}`;

            try {
                const analysis = await geminiGenerate(env, { prompt, systemPrompt, temperature: 0.2, maxTokens: 500 });

                if (!analysis.suitable) { skipped++; continue; }

                // Store raw in R2 for archival
                await env.BRAIN_R2.put(`articles/${Date.now()}-${processed}.txt`, article.text);

                // Store processed in Supabase
                await supabase.from('knowledge_sources').insert({
                    url: article.url,
                    title: article.title,
                    raw_text: article.text,
                    topics: analysis.topics,
                    readability: analysis.readability,
                    ielts_level: analysis.ielts_level
                });

                processed++;
            } catch { skipped++; }
        }
    }

    const summary = { processed, skipped, sources: SOURCES.length };
    await logAgentRun(supabase, { agent: 'knowledge-crawler', runType: 'cron', status: 'ok', summary, durationMs: Date.now() - t0 });
    return summary;
}
