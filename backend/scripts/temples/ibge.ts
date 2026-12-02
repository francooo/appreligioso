import { createReadStream, createWriteStream, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { CNEFE_UFS, DATA_DIR } from "./config.js";
import type { ReceitaRow } from "./receita.js";
import { addrKey, normNumber, zipLines } from "./zip.js";

// IBGE CNEFE 2022: estabelecimentos religiosos (COD_ESPECIE = 8) de cada UF.
// Na mesma leitura, guarda coordenada e município dos endereços (CEP + número) que aparecem
// na base da Receita, para posicionar no mapa os templos que só existem lá.
// Saídas: data/out/cnefe.ndjson e data/out/geo_receita.json

// Colunas do CSV (ver Dicionario_CNEFE_Censo_2022.xls)
const C = { id: 0, mun: 2, cep: 8, localidade: 9, tipo: 10, titulo: 11, logr: 12, num: 13, mod: 14,
  lat: 25, lng: 26, nivel: 27, especie: 28, nome: 29 } as const;
const RELIGIOSO = "8";

export type CnefeRow = {
  id: string; mun: number; cep: string; num: string; name: string; address: string;
  district: string; lat: number; lng: number; prec: number;
};
export type GeoReceita = {
  /** CEP+número -> [lat, lng, município IBGE] */
  exact: Record<string, [number, number, number]>;
  /** CEP -> [lat, lng, município IBGE] (média dos endereços do CEP) */
  cep: Record<string, [number, number, number]>;
};

async function receitaKeys() {
  const keys = new Set<string>();
  const ceps = new Set<string>();
  const file = join(DATA_DIR, "out", "receita.ndjson");
  if (!existsSync(file)) return { keys, ceps };
  for await (const line of createInterface({ input: createReadStream(file) })) {
    const r = JSON.parse(line) as ReceitaRow;
    if (!r.cep) continue;
    ceps.add(r.cep.padStart(8, "0"));
    if (r.num) keys.add(addrKey(r.cep, r.num));
  }
  return { keys, ceps };
}

export async function importIbge(onlyUfs: string[] = []) {
  console.time("ibge");
  const { keys, ceps } = await receitaKeys();
  const exact: GeoReceita["exact"] = {};
  const cepSum = new Map<string, [number, number, number, number]>(); // lat, lng, n, mun

  const out = createWriteStream(join(DATA_DIR, "out", "cnefe.ndjson"), { flags: onlyUfs.length ? "a" : "w" });
  const ufs = onlyUfs.length ? CNEFE_UFS.filter((u) => onlyUfs.includes(u.sigla)) : CNEFE_UFS;
  let total = 0;

  for (const uf of ufs) {
    let n = 0;
    let lines = 0;
    for await (const line of zipLines(join(DATA_DIR, "cnefe", `${uf.code}_${uf.sigla}.zip`))) {
      if (lines++ === 0) continue; // cabeçalho
      const c = line.split(";");
      const cep = c[C.cep];

      // Endereços da Receita: guarda a coordenada (qualquer espécie de endereço)
      if (ceps.has(cep)) {
        const lat = Number(c[C.lat]);
        const lng = Number(c[C.lng]);
        const mun = Number(c[C.mun]);
        if (lat && lng) {
          const k = addrKey(cep, normNumber(c[C.num]));
          if (keys.has(k) && !exact[k]) exact[k] = [lat, lng, mun];
          const s = cepSum.get(cep) ?? [0, 0, 0, mun];
          s[0] += lat;
          s[1] += lng;
          s[2]++;
          cepSum.set(cep, s);
        }
      }

      if (c[C.especie] !== RELIGIOSO) continue;
      const street = [c[C.tipo], c[C.titulo], c[C.logr]].filter(Boolean).join(" ");
      const numRaw = c[C.num] && c[C.num] !== "0" ? `${c[C.num]}${c[C.mod] && c[C.mod] !== "SN" ? ` ${c[C.mod]}` : ""}` : "s/n";
      const row: CnefeRow = {
        id: c[C.id],
        mun: Number(c[C.mun]),
        cep,
        num: normNumber(c[C.num]),
        name: (c[C.nome] ?? "").trim(),
        address: `${street}, ${numRaw}`,
        district: c[C.localidade] ?? "",
        lat: Number(c[C.lat]),
        lng: Number(c[C.lng]),
        prec: Number(c[C.nivel]) || 0,
      };
      out.write(JSON.stringify(row) + "\n");
      n++;
    }
    total += n;
    console.log(`  ${uf.sigla}: ${n} estabelecimentos religiosos (${lines - 1} endereços lidos)`);
  }
  await new Promise<void>((resolve) => out.end(resolve));

  const cep: GeoReceita["cep"] = {};
  for (const [k, [lat, lng, n, mun]] of cepSum) cep[k] = [+(lat / n).toFixed(6), +(lng / n).toFixed(6), mun];
  writeFileSync(join(DATA_DIR, "out", "geo_receita.json"), JSON.stringify({ exact, cep } satisfies GeoReceita));
  console.timeEnd("ibge");
  console.log(`ibge: ${total} estabelecimentos religiosos; coordenadas p/ Receita: ${Object.keys(exact).length} exatas, ${Object.keys(cep).length} CEPs`);
}
