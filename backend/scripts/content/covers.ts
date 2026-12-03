// config.js primeiro: carrega o .env antes de lib/groq -> lib/auth -> lib/db.
import { TRADITIONS, TRADITION_KEYS, requireEnv, withRetry } from "./config.js";
import sharp from "sharp";
import { groqChat } from "../../lib/groq.js";
import { mediaKeys, putMedia } from "../../lib/media.js";

// Capas dos planos de leitura: a Groq descreve a cena e o FLUX (Cloudflare Workers AI) desenha.
// A capa vai para a tabela media do Neon (covers/<tradição>/<n>.webp), servida por /api/media.
// Roda uma vez (e de novo só para plano novo): capas que já existem são puladas.
//   npm run content:covers            -> gera as que faltam
//   npm run content:covers -- --force -> refaz todas
//   npm run content:covers -- --redo=catolica/2,livre/0 -> refaz só essas

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const WIDTH = 640;
const HEIGHT = 400;

const STYLE =
  "soft minimalist editorial illustration, warm sand and cream background, muted gold and deep navy blue accents, gentle morning light, calm and serene, flat shapes with subtle paper texture, plenty of empty space, no text, no letters, no words, no writing, no books, no pages, no logos, no watermark";

// Tradições sem imagens figurativas de pessoas ou do sagrado.
const NO_FIGURES: Record<string, string> = {
  islamica: "Islamic tradition: no people, no faces, no animals; use geometric patterns, lanterns, arches, desert, ornaments without calligraphy.",
  judaica: "Jewish tradition: no depiction of God, no faces; use objects and landscapes such as a menorah, Shabbat candles, olive trees, Jerusalem stone.",
  budista: "Buddhist tradition: no faces; prefer nature, lotus, temples, stones, mist.",
};

async function describe(tradition: string, title: string) {
  const reply = await groqChat(
    [
      {
        role: "system",
        content: [
          "You write prompts for an image model. Reply with ONE line in English, at most 45 words, describing a single symbolic scene for the cover of a reading plan in a prayer app.",
          "Be respectful of the religious tradition. Do not show faces close up. Never ask for text in the image.",
          "The image model draws garbled letters on any surface with writing: never include books (open or closed), pages, parchments, scrolls, signs, banners or labels. Use landscapes, light, plants, candles, lanterns and simple symbolic objects instead.",
          NO_FIGURES[tradition] ?? "",
          "Do not mention the plan title, book names or any proper name in the description: the image model would write them in the picture. Describe only what is seen.",
          "Reply only with the scene description.",
        ].join("\n"),
      },
      { role: "user", content: `Tradition: ${TRADITIONS[tradition as keyof typeof TRADITIONS].name}. Reading plan title (Portuguese): "${title}".` },
    ],
    { maxTokens: 400, temperature: 0.8 }
  );
  return reply.replace(/\s+/g, " ").replace(/^["']|["']$/g, "").trim();
}

async function draw(prompt: string) {
  const account = requireEnv("CLOUDFLARE_ACCOUNT_ID");
  const token = requireEnv("CLOUDFLARE_API_TOKEN");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: `${prompt}. Style: ${STYLE}`, steps: 8 }),
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean; result?: { image?: string }; errors?: unknown };
  if (!res.ok || !data.result?.image) throw new Error(`Cloudflare ${res.status}: ${JSON.stringify(data.errors ?? data).slice(0, 300)}`);
  return Buffer.from(data.result.image, "base64");
}

const force = process.argv.includes("--force");
const only = process.argv.find((a) => a.startsWith("--tradition="))?.split("=")[1];
// --redo=catolica/2,islamica/0 -> refaz só essas capas (as demais ficam como estão)
const redo = new Set(process.argv.find((a) => a.startsWith("--redo="))?.split("=")[1].split(",") ?? []);
let made = 0;
let skipped = 0;
const existing = await mediaKeys("covers/");

for (const trad of TRADITION_KEYS) {
  if (only && trad !== only) continue;
  for (const [i, [title]] of TRADITIONS[trad].plans.entries()) {
    const key = `covers/${trad}/${i}.webp`;
    if (redo.size && !redo.has(`${trad}/${i}`)) continue;
    if (existing.has(key) && !force && !redo.size) {
      skipped++;
      continue;
    }
    const prompt = await withRetry(() => describe(trad, title));
    const raw = await draw(prompt);
    const webp = await sharp(raw).resize(WIDTH, HEIGHT, { fit: "cover", position: "attention" }).webp({ quality: 78 }).toBuffer();
    await putMedia(key, webp, "image/webp");
    made++;
    console.log(`${trad}/${i}.webp (${Math.round(webp.length / 1024)} KB) · ${title}\n  ${prompt}`);
  }
}

console.log(`\nCapas: ${made} geradas, ${skipped} já existiam.`);
