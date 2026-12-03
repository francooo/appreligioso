-- Orações geradas fora do app (GitHub Actions): oração do dia (texto da Groq + áudio do Kokoro)
-- e acervo fixo (texto tradicional revisado + áudio). O áudio fica no Vercel Blob; aqui só a URL.
CREATE TABLE IF NOT EXISTS prayers (
  id          serial PRIMARY KEY,
  tradition   text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('dia', 'acervo')),
  slot        smallint NOT NULL DEFAULT 0,        -- oração do dia: 0, 1, 2 (manhã, meio-dia, noite)
  slug        text NOT NULL DEFAULT '',           -- acervo: identificador da oração
  day         date NOT NULL DEFAULT '2000-01-01', -- oração do dia: data; acervo: fixo
  title       text NOT NULL,
  body        text NOT NULL,
  audio_url   text,
  duration_s  int,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tradition, kind, slot, slug, day)
);

CREATE INDEX IF NOT EXISTS prayers_lookup ON prayers (tradition, kind, day DESC)
