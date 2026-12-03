-- Arquivos gerados por IA guardados no próprio banco (capas WebP e áudios MP3), servidos por
-- GET /api/media?key=... com cache na CDN da Vercel. Substitui o Vercel Blob.
CREATE TABLE IF NOT EXISTS media (
  key           text PRIMARY KEY,           -- ex.: covers/catolica/0.webp, oracoes/dia/2026-12-03/catolica/0.mp3
  content_type  text NOT NULL,
  bytes         bytea NOT NULL,
  size          int NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
)
