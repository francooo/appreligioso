import { readFile } from "node:fs/promises";
import { del, list, put } from "@vercel/blob";
import { SpeechItem, requireEnv, todayBR } from "./config.js";

// Último passo: envia os MP3 ao Vercel Blob e grava texto + URL na tabela prayers.
//   tsx scripts/content/publish.ts data/content/daily-AAAA-MM-DD.json
// Itens sem MP3 (voz falhou) entram só com o texto: o app mostra o texto e esconde o "Ouvir".

const KEEP_DAYS = 7; // orações do dia guardadas no banco
const KEEP_AUDIO_DAYS = 2; // áudios do dia guardados no Blob (hoje e ontem, para o fallback)

const file = process.argv[2];
if (!file) throw new Error("Informe o JSON gerado por daily.ts ou library.ts.");
const { sql } = await import("../../lib/db.js");

const items = JSON.parse(await readFile(file, "utf8")) as SpeechItem[];
const hasAudio = items.some((it) => it.mp3);
if (hasAudio) requireEnv("BLOB_READ_WRITE_TOKEN");
let audios = 0;

for (const it of items) {
  if (!it.body?.trim()) continue;
  let url: string | null = null;
  if (it.mp3) {
    const blob = await put(it.blobPath, await readFile(it.mp3), {
      access: "public",
      contentType: "audio/mpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    url = blob.url;
    audios++;
  }
  await sql`
    INSERT INTO prayers (tradition, kind, slot, slug, day, title, body, audio_url, duration_s)
    VALUES (${it.tradition}, ${it.kind}, ${it.slot}, ${it.slug}, ${it.kind === "dia" ? it.day : "2000-01-01"},
            ${it.title}, ${it.body}, ${url}, ${it.duration_s ?? null})
    ON CONFLICT (tradition, kind, slot, slug, day) DO UPDATE SET
      title = EXCLUDED.title, body = EXCLUDED.body,
      audio_url = COALESCE(EXCLUDED.audio_url, prayers.audio_url),
      duration_s = COALESCE(EXCLUDED.duration_s, prayers.duration_s),
      created_at = now()`;
}
console.log(`${items.length} orações gravadas, ${audios} áudios enviados.`);

// Limpeza: o banco e o Blob não crescem com o tempo.
if (hasAudio && items.some((it) => it.kind === "dia")) {
  const removed = await sql`DELETE FROM prayers WHERE kind = 'dia' AND day < ${todayBR()}::date - ${KEEP_DAYS}::int RETURNING id`;
  const cutoff = new Date(Date.parse(`${todayBR()}T00:00:00Z`) - KEEP_AUDIO_DAYS * 86_400_000).toISOString().slice(0, 10);
  const old: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: "oracoes/dia/", cursor });
    for (const b of page.blobs) {
      const day = b.pathname.split("/")[2];
      if (day && day < cutoff) old.push(b.url);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  if (old.length) await del(old);
  // Áudios apagados do Blob: o texto continua, sem o link.
  await sql`UPDATE prayers SET audio_url = NULL WHERE kind = 'dia' AND day < ${cutoff}::date AND audio_url IS NOT NULL`;
  console.log(`Limpeza: ${removed.length} orações antigas, ${old.length} áudios antigos.`);
}
