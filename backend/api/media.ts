import { getMedia } from "../lib/media.js";

// GET /api/media?key=covers/catolica/0.webp  -> o arquivo guardado no Neon (tabela media).
// Público: são capas e orações, sem dado de usuário (o <Image>/<audio> não manda token).
// A CDN da Vercel guarda a resposta, então o banco só é lido na primeira vez.
// Aceita Range (o player do iPhone e a barra de progresso pedem pedaços do áudio).

const KEY = /^(covers|oracoes)\/[a-z0-9/_.-]+\.(webp|mp3)$/;
const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!KEY.test(key) || key.includes("..")) return new Response("Arquivo inválido.", { status: 400 });

  const file = await getMedia(key).catch((err) => {
    console.error("media:", err);
    return undefined;
  });
  if (file === undefined) return new Response("Erro ao ler o arquivo.", { status: 500 });
  if (!file) return new Response("Arquivo não encontrado.", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });

  const total = file.data.length;
  const headers: Record<string, string> = {
    "Content-Type": file.contentType,
    "Cache-Control": CACHE,
    "Accept-Ranges": "bytes",
    "Last-Modified": new Date(file.updatedAt).toUTCString(),
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : total - 1;
    end = Math.min(end, total - 1);
    if (start > end || start >= total) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    }
    start = Math.max(0, start);
    return new Response(new Uint8Array(file.data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) },
    });
  }

  return new Response(new Uint8Array(file.data), { headers: { ...headers, "Content-Length": String(total) } });
}
