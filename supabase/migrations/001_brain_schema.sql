-- ═══════════════════════════════════════════════════════════════════
-- IELTS-UZ AI Brain — Supabase Schema
-- Run this in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════

-- Enable pgvector for semantic search
CREATE EXTENSION IF NOT EXISTS vector;

-- ── STUDENTS ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS students (
  id            BIGSERIAL PRIMARY KEY,
  telegram_id   BIGINT UNIQUE NOT NULL,
  username      TEXT,
  first_name    TEXT,
  language      TEXT DEFAULT 'en' CHECK (language IN ('en', 'uz', 'ru')),
  xp            INTEGER DEFAULT 0,
  level         INTEGER DEFAULT 1,
  streak        INTEGER DEFAULT 0,
  last_active   TIMESTAMPTZ DEFAULT NOW(),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ── KNOWLEDGE SOURCES (crawled articles) ───────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_sources (
  id             BIGSERIAL PRIMARY KEY,
  url            TEXT UNIQUE NOT NULL,
  title          TEXT,
  raw_text       TEXT,
  topics         TEXT[],
  readability    FLOAT,            -- Flesch reading ease score
  ielts_level    FLOAT,            -- estimated IELTS band (4-9)
  used_count     INTEGER DEFAULT 0,
  crawled_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── PASSAGES ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS passages (
  id             BIGSERIAL PRIMARY KEY,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  difficulty     TEXT CHECK (difficulty IN ('easy','medium','hard')),
  band_target    FLOAT,            -- e.g. 6.5
  topic          TEXT,
  locale         TEXT DEFAULT 'en',
  word_count     INTEGER,
  quality_score  FLOAT,            -- set by quality-assessor (0-1)
  is_active      BOOLEAN DEFAULT TRUE,
  source_id      BIGINT REFERENCES knowledge_sources(id),
  embedding      vector(768),      -- semantic embedding
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── QUESTIONS ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS questions (
  id             BIGSERIAL PRIMARY KEY,
  passage_id     BIGINT REFERENCES passages(id) ON DELETE CASCADE,
  type           TEXT CHECK (type IN ('mcq','tfng','ynng','fill','match')),
  stem           TEXT NOT NULL,
  options        JSONB,            -- for MCQ: ["A","B","C","D"]
  correct_answer TEXT NOT NULL,
  explanation    TEXT,
  quality_score  FLOAT,
  attempt_count  INTEGER DEFAULT 0,
  correct_count  INTEGER DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── STUDENT ATTEMPTS ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS attempts (
  id             BIGSERIAL PRIMARY KEY,
  student_id     BIGINT REFERENCES students(id),
  passage_id     BIGINT REFERENCES passages(id),
  answers        JSONB,            -- {question_id: student_answer}
  score          FLOAT,            -- 0.0 - 1.0
  ai_feedback    TEXT,
  xp_earned      INTEGER DEFAULT 0,
  duration_secs  INTEGER,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── ACHIEVEMENTS ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS achievements (
  id             BIGSERIAL PRIMARY KEY,
  key            TEXT UNIQUE NOT NULL,
  name_en        TEXT,
  name_uz        TEXT,
  name_ru        TEXT,
  desc_en        TEXT,
  xp_reward      INTEGER DEFAULT 50,
  icon           TEXT
);

CREATE TABLE IF NOT EXISTS student_achievements (
  student_id     BIGINT REFERENCES students(id),
  achievement_id BIGINT REFERENCES achievements(id),
  earned_at      TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (student_id, achievement_id)
);

-- ── BRAIN LOG (agent run history) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS brain_log (
  id             BIGSERIAL PRIMARY KEY,
  agent          TEXT NOT NULL,    -- e.g. 'quality-assessor'
  run_type       TEXT,             -- 'cron', 'manual', 'triggered'
  status         TEXT DEFAULT 'ok' CHECK (status IN ('ok','warn','error')),
  summary        JSONB,            -- agent-specific output summary
  duration_ms    INTEGER,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── AGENT PROMPTS (self-updateable by meta-agent) ──────────────────
CREATE TABLE IF NOT EXISTS agent_prompts (
  id             BIGSERIAL PRIMARY KEY,
  agent          TEXT UNIQUE NOT NULL,
  system_prompt  TEXT NOT NULL,
  version        INTEGER DEFAULT 1,
  performance    FLOAT,            -- rolling avg quality score
  updated_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_by     TEXT DEFAULT 'meta-agent'
);

-- ── INDEXES ────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_passages_difficulty ON passages(difficulty, is_active);
CREATE INDEX IF NOT EXISTS idx_attempts_student    ON attempts(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_passage   ON questions(passage_id);
CREATE INDEX IF NOT EXISTS idx_brain_log_agent     ON brain_log(agent, created_at DESC);
-- Vector similarity search index
CREATE INDEX IF NOT EXISTS idx_passages_embedding  ON passages USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ── ROW LEVEL SECURITY ─────────────────────────────────────────────
ALTER TABLE students          ENABLE ROW LEVEL SECURITY;
ALTER TABLE attempts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_achievements ENABLE ROW LEVEL SECURITY;

-- Students can only read/write their own data
CREATE POLICY "students_own" ON students USING (telegram_id = current_setting('app.telegram_id', TRUE)::BIGINT);
CREATE POLICY "attempts_own" ON attempts USING (student_id IN (SELECT id FROM students WHERE telegram_id = current_setting('app.telegram_id', TRUE)::BIGINT));

-- Public read for passages, questions, achievements
CREATE POLICY "passages_public_read"      ON passages      FOR SELECT USING (is_active = TRUE);
CREATE POLICY "questions_public_read"     ON questions     FOR SELECT USING (TRUE);
CREATE POLICY "achievements_public_read"  ON achievements  FOR SELECT USING (TRUE);
