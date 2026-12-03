import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { SpeechItem, TraditionKey, WORK_DIR } from "./config.js";

// Acervo fixo (Pai-Nosso, Ave-Maria, Shemá, Al-Fátiha...): o texto NÃO é gerado pela IA.
// Vem de acervo.json, com texto tradicional e "reviewed": true depois da revisão humana.
// Só os revisados viram áudio. Saída: data/content/library.json -> speak.py -> publish.ts.

type Entry = { tradition: TraditionKey; slot: number; slug: string; title: string; reviewed: boolean; source: string; body: string };

const entries = JSON.parse(await readFile(join(import.meta.dirname, "acervo.json"), "utf8")) as Entry[];
const ready = entries.filter((e) => e.reviewed && e.body.trim());

const items: SpeechItem[] = ready.map((e) => {
  // O hash do texto entra no caminho: texto revisado gera URL nova (sem áudio velho em cache).
  const hash = createHash("sha1").update(e.title + e.body).digest("hex").slice(0, 8);
  return {
    tradition: e.tradition,
    kind: "acervo",
    slot: e.slot,
    slug: e.slug,
    day: "2000-01-01",
    title: e.title,
    body: e.body.trim(),
    blobPath: `oracoes/acervo/${e.tradition}/${e.slug}-${hash}.mp3`,
  };
});

await mkdir(WORK_DIR, { recursive: true });
const out = join(WORK_DIR, "library.json");
await writeFile(out, JSON.stringify(items, null, 2));
console.log(`${items.length} de ${entries.length} orações do acervo revisadas -> ${out}`);
if (items.length < entries.length) console.log("As demais ficam sem texto e sem áudio até a revisão (reviewed: true).");
