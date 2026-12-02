import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { CNEFE_UFS, DATA_DIR, RECEITA_MONTH } from "./config.js";

// Baixa as bases públicas para backend/data/ (fora do git). Retoma downloads interrompidos.
//   npx tsx scripts/temples/download.ts            -> IBGE (27 UFs) + Receita
//   npx tsx scripts/temples/download.ts ibge DF SP -> só essas UFs do IBGE

const CNEFE_URL =
  "https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/UF";
// Compartilhamento público (Nextcloud) dos dados abertos do CNPJ da Receita Federal.
const RECEITA_SHARE = "YggdBLfdninEJX9";
const RECEITA_URL = `https://arquivos.receitafederal.gov.br/public.php/webdav/${RECEITA_MONTH}`;

async function download(url: string, dest: string, headers: Record<string, string> = {}) {
  if (existsSync(dest)) return console.log(`ok (já existe) ${dest}`);
  const part = `${dest}.part`;
  const start = existsSync(part) ? statSync(part).size : 0;
  let expected = 0;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const offset = existsSync(part) ? statSync(part).size : 0;
      const res = await fetch(url, { headers: { ...headers, ...(offset ? { Range: `bytes=${offset}-` } : {}) } });
      if (res.status === 416) break; // já completo
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const append = offset > 0 && res.status === 206;
      // Tamanho total do arquivo no servidor, para conferir no fim
      const range = res.headers.get("content-range")?.match(/\/(\d+)$/);
      expected = range ? Number(range[1]) : Number(res.headers.get("content-length") ?? 0) + (append ? offset : 0);
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(part, { flags: append ? "a" : "w" }));
      const got = statSync(part).size;
      if (expected && got !== expected) {
        if (got > expected) rmSync(part); // maior que o esperado = corrompido: recomeça do zero
        throw new Error(`tamanho ${got} diferente do esperado ${expected}`);
      }
      break;
    } catch (err) {
      console.warn(`tentativa ${attempt} falhou para ${url}: ${(err as Error).message}`);
      if (attempt === 5) throw err;
      await new Promise((r) => setTimeout(r, attempt * 5000));
    }
  }
  renameSync(part, dest);
  console.log(`baixado ${dest} (${((statSync(dest).size - start) / 1e6).toFixed(0)} MB)`);
}

const [what = "all", ...ufs] = process.argv.slice(2);
mkdirSync(join(DATA_DIR, "cnefe"), { recursive: true });
mkdirSync(join(DATA_DIR, "receita", RECEITA_MONTH), { recursive: true });

if (what === "all" || what === "ibge") {
  const list = ufs.length ? CNEFE_UFS.filter((u) => ufs.includes(u.sigla)) : CNEFE_UFS;
  for (const uf of list) {
    const file = `${uf.code}_${uf.sigla}.zip`;
    await download(`${CNEFE_URL}/${file}`, join(DATA_DIR, "cnefe", file));
  }
}

if (what === "all" || what === "receita") {
  const auth = { Authorization: `Basic ${Buffer.from(`${RECEITA_SHARE}:`).toString("base64")}` };
  const files = [
    "Municipios.zip",
    ...Array.from({ length: 10 }, (_, i) => `Empresas${i}.zip`),
    ...Array.from({ length: 10 }, (_, i) => `Estabelecimentos${i}.zip`),
  ];
  for (const file of files) await download(`${RECEITA_URL}/${file}`, join(DATA_DIR, "receita", RECEITA_MONTH, file), auth);
}

console.log("downloads concluídos.");
