// config.js primeiro: carrega o .env antes de lib/groq -> lib/auth -> lib/db.
import { TRADITIONS, TraditionKey, withRetry } from "./config.js";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { groqChat, systemPrompt } from "../../lib/groq.js";

// Rascunhos do acervo que NÃO têm texto oficial (orações livres e práticas guiadas), escritos
// pela Groq e gravados em acervo.json com "reviewed": false. Só viram áudio depois da revisão.
// Textos sagrados fixos (Shemá, Al-Fátiha, Salmo 91...) nunca passam por aqui.
//   npx tsx scripts/content/draft-acervo.ts

type Entry = { tradition: TraditionKey; slot: number; slug: string; title: string; reviewed: boolean; source: string; body: string };

/** slug -> tipo de texto. Fora desta lista, o script não escreve nada. */
const DRAFTS: Record<string, { tradition: TraditionKey; kind: "oracao" | "guiada" }> = {
  "oracao-de-gratidao": { tradition: "evangelica", kind: "oracao" },
  "oracao-pela-familia": { tradition: "evangelica", kind: "oracao" },
  "prece-pelos-enfermos": { tradition: "espirita", kind: "oracao" },
  "prece-de-agradecimento": { tradition: "espirita", kind: "oracao" },
  "dua-da-manha": { tradition: "islamica", kind: "oracao" },
  "dua-antes-de-dormir": { tradition: "islamica", kind: "oracao" },
  "dedicacao-de-merito": { tradition: "budista", kind: "oracao" },
  "santo-terco": { tradition: "catolica", kind: "guiada" },
  "respiracao-4-7-8": { tradition: "livre", kind: "guiada" },
  "escaneamento-corporal": { tradition: "livre", kind: "guiada" },
  "carta-de-gratidao": { tradition: "livre", kind: "guiada" },
};

const ASK = {
  oracao: (title: string, trad: string) =>
    [
      `Escreva a oração "${title}" para o acervo de um app, no estilo da tradição ${trad}, para ser lida ou ouvida em áudio.`,
      "De 120 a 200 palavras, frases curtas, sem título. Não é um texto litúrgico oficial: escreva uma oração própria, fiel à tradição.",
    ].join("\n"),
  guiada: (title: string, trad: string) =>
    [
      `Escreva um roteiro guiado de "${title}" (tradição: ${trad}) para ser ouvido em áudio, conduzindo a pessoa passo a passo.`,
      "De 180 a 280 palavras, frases curtas, em segunda pessoa, com pausas indicadas por quebras de linha. Sem título e sem listas numeradas.",
      "Se a prática incluir orações tradicionais (por exemplo Pai-Nosso ou Ave-Maria), apenas indique o momento de rezá-las, sem escrever o texto delas.",
    ].join("\n"),
};

const file = join(import.meta.dirname, "acervo.json");
const entries = JSON.parse(await readFile(file, "utf8")) as Entry[];
let drafted = 0;

for (const e of entries) {
  const d = DRAFTS[e.slug];
  if (!d || d.tradition !== e.tradition || e.body.trim()) continue; // não sobrescreve o que já existe
  const trad = TRADITIONS[e.tradition].name;
  const body = await withRetry(() =>
    groqChat(
      [
        { role: "system", content: systemPrompt(e.tradition, "oracao_dia") },
        { role: "user", content: ASK[d.kind](e.title, trad) },
      ],
      { maxTokens: 1500, temperature: 0.7 }
    )
  );
  e.body = body.replace(/[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}\n]/gu, "").replace(/ {2,}/g, " ").trim();
  e.source = d.kind === "guiada" ? "Roteiro guiado escrito com IA (Groq), aguardando revisão" : "Oração escrita com IA (Groq), aguardando revisão";
  e.reviewed = false;
  drafted++;
  console.log(`${e.tradition} · ${e.title}: ${e.body.split(/\s+/).length} palavras`);
}

await writeFile(file, JSON.stringify(entries, null, 2) + "\n");
console.log(`\n${drafted} rascunhos gravados em acervo.json (reviewed: false).`);
