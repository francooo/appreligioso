import "dotenv/config";
import { join } from "node:path";
import { TRADITIONS, type TraditionKey } from "../../../app/src/content/traditions.js";

// Conteúdo gerado por IA fora do app (capas dos planos e orações em áudio).

export { TRADITIONS };
export type { TraditionKey };

export const TRADITION_KEYS = Object.keys(TRADITIONS) as TraditionKey[];

/** Capas: servidas pela Vercel como arquivo estático (app/public vai para o build web). */
export const COVERS_DIR = join(import.meta.dirname, "..", "..", "..", "app", "public", "covers");

/** Arquivos intermediários da geração (JSON de textos e MP3), no .gitignore. */
export const WORK_DIR = join(import.meta.dirname, "..", "..", "data", "content");

export const SPEAK_SCRIPT = join(import.meta.dirname, "tts", "speak.py");

/** Data de hoje no horário de Brasília (AAAA-MM-DD). */
export function todayBR() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export function requireEnv(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} não definida (backend/.env ou secrets do GitHub).`);
  return v;
}

/** Item a narrar: texto + caminho do MP3 que o speak.py vai gerar. */
export type SpeechItem = {
  tradition: TraditionKey;
  kind: "dia" | "acervo";
  slot: number;
  slug: string;
  day: string;
  title: string;
  body: string;
  /** Caminho no Vercel Blob (fixo: o arquivo é sobrescrito, o armazenamento não cresce). */
  blobPath: string;
  /** Preenchidos pelo speak.py. */
  mp3?: string;
  duration_s?: number;
};

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * A Groq gratuita limita tokens por minuto (8 mil no gpt-oss-120b): ao receber 429, espera e
 * tenta de novo, em vez de derrubar a rotina inteira.
 */
export async function withRetry<T>(fn: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (i >= tries || (status !== 429 && status !== 503)) throw err;
      const wait = 15_000 * i;
      console.log(`  limite da Groq (${status}); nova tentativa em ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}
