import { SpeechItem, todayBR } from "./config.js";
import { readFile } from "node:fs/promises";

// Último passo: grava os MP3 na tabela media e o texto + caminho do áudio na tabela prayers (Neon).
//   tsx scripts/content/publish.ts data/content/daily-AAAA-MM-DD.json
// Itens sem MP3 (voz falhou) entram só com o texto: o app mostra o texto e avisa que o áudio não está pronto.

const KEEP_DAYS = 7; // orações do dia guardadas (texto)
const KEEP_AUDIO_DAYS = 2; // áudios do dia guardados (hoje e ontem, para o fallback)

const file = process.argv[2];
if (!file) throw new Error("Informe o JSON gerado por daily.ts ou library.ts.");
const { sql } = await import("../../lib/db.js");
const { putMedia } = await import("../../lib/media.js");

const items = JSON.parse(await readFile(file, "utf8")) as SpeechItem[];
let audios = 0;

for (const it of items) {
  if (!it.body?.trim()) continue;
  if (it.mp3 && !it.mediaKey) throw new Error(`Item sem mediaKey (${it.tradition} · ${it.title}): gere o JSON de novo.`);
  const audio = it.mp3 ? await putMedia(it.mediaKey, await readFile(it.mp3), "audio/mpeg") : null;
  if (audio) audios++;
  await sql`
    INSERT INTO prayers (tradition, kind, slot, slug, day, title, body, audio_url, duration_s)
    VALUES (${it.tradition}, ${it.kind}, ${it.slot}, ${it.slug}, ${it.kind === "dia" ? it.day : "2000-01-01"},
            ${it.title}, ${it.body}, ${audio}, ${it.duration_s ?? null})
    ON CONFLICT (tradition, kind, slot, slug, day) DO UPDATE SET
      title = EXCLUDED.title, body = EXCLUDED.body,
      audio_url = COALESCE(EXCLUDED.audio_url, prayers.audio_url),
      duration_s = COALESCE(EXCLUDED.duration_s, prayers.duration_s),
      created_at = now()`;
}
console.log(`${items.length} orações gravadas, ${audios} áudios enviados.`);

// Limpeza: o banco não cresce com o tempo (só hoje e ontem de áudio, 7 dias de texto).
if (items.some((it) => it.kind === "dia")) {
  const today = todayBR();
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - KEEP_AUDIO_DAYS * 86_400_000).toISOString().slice(0, 10);
  const texts = await sql`DELETE FROM prayers WHERE kind = 'dia' AND day < ${today}::date - ${KEEP_DAYS}::int RETURNING id`;
  const files = await sql`
    DELETE FROM media WHERE key LIKE 'oracoes/dia/%' AND split_part(key, '/', 3) < ${cutoff} RETURNING key`;
  await sql`UPDATE prayers SET audio_url = NULL WHERE kind = 'dia' AND day < ${cutoff}::date AND audio_url IS NOT NULL`;
  console.log(`Limpeza: ${texts.length} orações antigas, ${files.length} áudios antigos.`);
}
