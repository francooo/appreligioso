import { sql } from "./db.js";

// Arquivos (capas e áudios) guardados na tabela media do Neon.
// O app recebe só o caminho relativo (/api/media?key=...) e completa com o endereço da API.

export const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // resposta de função da Vercel: até ~4,5 MB

export function mediaPath(key: string) {
  return `/api/media?key=${encodeURIComponent(key)}`;
}

/** Grava ou substitui um arquivo. Vai como base64 para não depender da conversão de bytea do driver. */
export async function putMedia(key: string, data: Buffer, contentType: string) {
  if (data.length > MAX_MEDIA_BYTES) throw new Error(`${key}: ${data.length} bytes passa do limite.`);
  await sql`
    INSERT INTO media (key, content_type, bytes, size)
    VALUES (${key}, ${contentType}, decode(${data.toString("base64")}, 'base64'), ${data.length})
    ON CONFLICT (key) DO UPDATE SET
      content_type = EXCLUDED.content_type, bytes = EXCLUDED.bytes, size = EXCLUDED.size, updated_at = now()`;
  return mediaPath(key);
}

export async function getMedia(key: string) {
  const [row] = (await sql`
    SELECT content_type, encode(bytes, 'base64') AS b64, size, updated_at FROM media WHERE key = ${key}
  `) as { content_type: string; b64: string; size: number; updated_at: string }[];
  return row ? { contentType: row.content_type, data: Buffer.from(row.b64, "base64"), updatedAt: row.updated_at } : null;
}

export async function mediaKeys(prefix: string) {
  const rows = (await sql`SELECT key FROM media WHERE key LIKE ${prefix + "%"}`) as { key: string }[];
  return new Set(rows.map((r) => r.key));
}
