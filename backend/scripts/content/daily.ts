// config.js primeiro: carrega o .env antes de lib/groq -> lib/auth -> lib/db.
import { SpeechItem, TRADITIONS, TRADITION_KEYS, WORK_DIR, todayBR, withRetry } from "./config.js";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { groqChat, systemPrompt } from "../../lib/groq.js";

// Passo 1 da rotina diária: a Groq escreve as 3 orações do dia de cada tradição.
// Saída: data/content/daily-AAAA-MM-DD.json, lido pelo speak.py (voz) e pelo publish.ts.

const day = process.argv.find((a) => a.startsWith("--day="))?.split("=")[1] ?? todayBR();
const PERIODS = ["manhã", "meio do dia", "noite"];

function weekday(d: string) {
  return new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
}

const items: SpeechItem[] = [];

for (const trad of TRADITION_KEYS) {
  const rel = TRADITIONS[trad];
  for (const [slot, name] of rel.prayers.entries()) {
    const body = await withRetry(() => groqChat(
      [
        { role: "system", content: systemPrompt(trad, "oracao_dia") },
        {
          role: "user",
          content: [
            `Momento: "${name}" (${PERIODS[slot] ?? ""}, ${rel.times[slot]}). Hoje é ${weekday(day)}.`,
            "Se esse nome for de uma oração ou rito com texto litúrgico fixo, não tente reproduzir o texto oficial: escreva uma oração curta para acompanhar esse momento.",
            "Varie o tema conforme o dia, para não repetir a oração de ontem.",
          ].join("\n"),
        },
      ],
      { maxTokens: 1200, temperature: 0.85 }
    ));
    // A voz é em português: tira escrita não latina (ex.: "آمين") que o modelo às vezes acrescenta.
    const clean = body
      .replace(/[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}\n]/gu, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/ {2,}/g, " ")
      .trim();
    items.push({
      tradition: trad,
      kind: "dia",
      slot,
      slug: "",
      day,
      title: name,
      body: clean,
      blobPath: `oracoes/dia/${day}/${trad}/${slot}.mp3`,
    });
    console.log(`${trad} · ${name}: ${clean.split(/\s+/).length} palavras`);
  }
}

await mkdir(WORK_DIR, { recursive: true });
const out = join(WORK_DIR, `daily-${day}.json`);
await writeFile(out, JSON.stringify(items, null, 2));
console.log(`\n${items.length} orações em ${out}`);
