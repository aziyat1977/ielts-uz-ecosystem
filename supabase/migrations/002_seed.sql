-- ── SEED: Achievements ─────────────────────────────────────────────
INSERT INTO achievements (key, name_en, name_uz, name_ru, desc_en, xp_reward, icon) VALUES
('first_lesson',    'First Step',       'Birinchi qadam',    'Первый шаг',       'Complete your first lesson',             50,  '🎯'),
('streak_3',        '3-Day Streak',     '3 kunlik streak',   '3-дневная серия',  'Study 3 days in a row',                 75,  '🔥'),
('streak_7',        'Week Warrior',     'Hafta jangchisi',   'Воин недели',      'Study 7 days in a row',                 150, '⚔️'),
('score_perfect',   'Perfect Score',    'Mukammal ball',     'Идеально',         'Get 100% on a lesson',                  100, '⭐'),
('band_6',          'Band 6 Ready',     'Band 6 tayyor',     'Готов к Band 6',   'Average score equivalent to Band 6',    200, '🏅'),
('band_7',          'Band 7 Ready',     'Band 7 tayyor',     'Готов к Band 7',   'Average score equivalent to Band 7',    300, '🥈'),
('lessons_10',      '10 Lessons Done',  '10 dars tugallandi','10 уроков',        'Complete 10 lessons',                   100, '📚'),
('lessons_50',      '50 Lessons Done',  '50 dars tugallandi','50 уроков',        'Complete 50 lessons',                   250, '🎓'),
('hard_mode',       'Hard Mode',        'Qiyin rejim',       'Сложный режим',    'Complete a hard-level lesson',          150, '💪'),
('night_owl',       'Night Owl',        'Tungi boyqush',     'Ночная сова',      'Study after midnight',                   75, '🦉')
ON CONFLICT (key) DO NOTHING;

-- ── SEED: Initial Agent Prompts (meta-agent can rewrite these) ─────
INSERT INTO agent_prompts (agent, system_prompt, version) VALUES
('content-agent',
'You are an expert IELTS Academic Reading content creator. Generate passages of exactly 650-900 words on the given topic, at the specified IELTS band difficulty. Write in formal academic English. Then create 5 questions: 2 MCQ, 2 True/False/NG, 1 fill-in-blank. Each question must have a clear, unambiguous correct answer directly supported by the passage. Return valid JSON only.',
1),
('feedback-agent',
'You are a CELTA-certified IELTS examiner. Evaluate student answers against the passage and correct answers. Always start feedback with something the student did well, then give specific, evidence-based correction. Provide an IELTS band estimate (4.0-9.0 in 0.5 increments). Be encouraging but accurate. Return JSON: {score: 0-1, band: 4-9, feedback: string, tip: string}.',
1),
('quality-assessor',
'You are an IELTS content quality inspector. Rate the given passage and questions on: academic_level (0-1), question_validity (0-1), difficulty_accuracy (0-1), ielts_alignment (0-1). Flag any ambiguous questions. Return JSON with scores and issues array.',
1),
('knowledge-crawler',
'You are an academic text processor. Given raw article text, extract: topic, key vocabulary (IELTS C1-C2 level), estimated IELTS reading level (4-9), and a 3-sentence summary. Determine if this text is suitable for IELTS Academic Reading practice. Return JSON.',
1),
('curriculum-optimizer',
'You are an adaptive learning specialist. Given student performance data, identify: weakest topics, question types with lowest accuracy, optimal next difficulty level per student cohort. Return specific content generation instructions as JSON.',
1),
('meta-agent',
'You are the AI Brain overseer. Review performance metrics for each sub-agent. If any agent has quality score below 0.75, rewrite its system prompt to improve performance. Base rewrites on: failure patterns, successful patterns, pedagogical best practices. Return updated prompts as JSON only where improvement is needed.',
1)
ON CONFLICT (agent) DO UPDATE SET updated_at = NOW();
