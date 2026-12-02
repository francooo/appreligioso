import { createReadStream, createWriteStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { RELIGIONS, ReligionCode, classifyReligion, normalize } from "../../lib/religion.js";
import { DATA_DIR, UF_BY_CODE, UF_BY_SIGLA } from "./config.js";
import type { CnefeRow, GeoReceita } from "./ibge.js";
import type { ReceitaRow } from "./receita.js";
import { addrKey } from "./zip.js";

// Junta IBGE + Receita, classifica a religião e gera data/out/temples.ndjson + relatório.

/** Precisão da coordenada gravada em temples.geo_precision. */
export const PRECISION = {
  none: 0, // sem coordenada (aparece só na lista)
  censo: 1, // ponto do Censo 2022 (CNEFE nível 1-2)
  censoEstimado: 2, // estimada pelo IBGE (CNEFE nível 3-6)
  endereco: 3, // endereço da Receita encontrado no CNEFE (CEP + número)
  cep: 4, // centro do CEP
} as const;

export type Temple = {
  id: number; uf: number; municipality: number; religion: ReligionCode; name: string; address: string;
  district: string; cep: number | null; lat: number | null; lng: number | null; geo_precision: number;
  cnpj: string | null; sources: number;
};

export type Municipality = { code: number; uf: number; name: string };

const INCLUDE_RECEITA_ONLY = process.env.TEMPLES_INCLUDE_RECEITA_ONLY === "1";
const NO_NAME = /^ ?(SEM NOME|NAO TEM( NOME)?|NAO INFORMADO|NAO SABE|VAGO|IGNORADO|NI|SN|S N|X+|0+)? ?$/;
const SMALL = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o", "no", "na", "nos", "nas", "para", "por", "com"]);

/** "IGREJA ASSEMBLEIA DE DEUS" -> "Igreja Assembleia de Deus" (siglas curtas sem vogal ficam em maiúsculas). */
export function titleCase(s: string) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => {
      if (i > 0 && SMALL.has(word)) return word;
      if (word.length <= 4 && !/[aeiouáéíóúâêôãõ]/.test(word)) return word.toUpperCase();
      return word[0].toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function tokens(s: string) {
  return new Set(normalize(s).trim().split(" ").filter((t) => t.length > 2 && !["IGREJA", "TEMPLO"].includes(t)));
}
function similarity(a: string, b: string) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

async function* ndjson<T>(file: string): AsyncGenerator<T> {
  if (!existsSync(file)) return;
  for await (const line of createInterface({ input: createReadStream(file) })) if (line) yield JSON.parse(line) as T;
}

/** Municípios do IBGE (código, UF, nome), com cache em data/out/municipios.json. */
export async function ibgeMunicipalities(): Promise<Municipality[]> {
  const cache = join(DATA_DIR, "out", "municipios.json");
  if (existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8"));
  const res = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado");
  if (!res.ok) throw new Error(`IBGE localidades: HTTP ${res.status}`);
  const data = (await res.json()) as Record<string, string | number>[];
  const list = data.map((m) => ({
    code: Number(m["municipio-id"]),
    uf: Number(m["UF-id"]),
    name: String(m["municipio-nome"]),
  }));
  writeFileSync(cache, JSON.stringify(list));
  return list;
}

export async function buildTemples() {
  console.time("build");
  const municipalities = await ibgeMunicipalities();
  const munByName = new Map(municipalities.map((m) => [`${m.uf}|${normalize(m.name)}`, m.code]));
  const geoFile = join(DATA_DIR, "out", "geo_receita.json");
  const geo: GeoReceita = existsSync(geoFile) ? JSON.parse(readFileSync(geoFile, "utf8")) : { exact: {}, cep: {} };

  // IBGE indexado por CEP+número para cruzar com a Receita
  const cnefe: (CnefeRow & { used?: boolean })[] = [];
  const byKey = new Map<string, number[]>();
  const byCep = new Map<string, number[]>();
  for await (const r of ndjson<CnefeRow>(join(DATA_DIR, "out", "cnefe.ndjson"))) {
    const i = cnefe.push(r) - 1;
    if (r.num) {
      const k = addrKey(r.cep, r.num);
      byKey.set(k, [...(byKey.get(k) ?? []), i]);
    }
    const cep = r.cep.padStart(8, "0");
    byCep.set(cep, [...(byCep.get(cep) ?? []), i]);
  }

  // Cruzamento Receita x IBGE em 3 passadas, da mais confiável para a menos:
  //   1) mesmo CEP + número (com desempate pelo nome)
  //   2) mesmo CEP e nome parecido (endereços sem número, ex.: quadras de Brasília)
  //   3) mesmo CEP com um único templo de cada lado (exceto CEP genérico de cidade, terminado em 000)
  const receita: (ReceitaRow & { match?: number })[] = [];
  for await (const r of ndjson<ReceitaRow>(join(DATA_DIR, "out", "receita.ndjson"))) receita.push(r);
  const free = (ids: number[] | undefined) => (ids ?? []).filter((i) => !cnefe[i].used);
  const bestByName = (r: ReceitaRow, ids: number[], min: number) => {
    const best = ids.map((i) => ({ i, s: similarity(r.name, cnefe[i].name) })).sort((a, b) => b.s - a.s)[0];
    return best && best.s >= min ? best.i : undefined;
  };
  const take = (r: (typeof receita)[number], i: number | undefined) => {
    if (i === undefined) return;
    r.match = i;
    cnefe[i].used = true;
  };
  for (const r of receita) {
    if (!r.num) continue;
    const c = free(byKey.get(addrKey(r.cep, r.num)));
    take(r, c.length === 1 ? c[0] : bestByName(r, c, 0.25));
  }
  for (const r of receita) {
    if (r.match !== undefined) continue;
    take(r, bestByName(r, free(byCep.get(r.cep.padStart(8, "0"))), 0.34));
  }
  const pendingByCep = new Map<string, (typeof receita)[number][]>();
  for (const r of receita) {
    const cep = r.cep.padStart(8, "0");
    if (r.match === undefined && !cep.endsWith("000")) pendingByCep.set(cep, [...(pendingByCep.get(cep) ?? []), r]);
  }
  for (const [cep, rs] of pendingByCep) {
    const c = free(byCep.get(cep));
    if (rs.length === 1 && c.length === 1) take(rs[0], c[0]);
  }

  const temples: Temple[] = [];
  const stats = new Map<number, { ibge: number; receita: number; merged: number; receitaOnly: number; noGeo: number; byReligion: number[] }>();
  const stat = (uf: number) => {
    if (!stats.has(uf)) stats.set(uf, { ibge: 0, receita: 0, merged: 0, receitaOnly: 0, noGeo: 0, byReligion: Array(9).fill(0) });
    return stats.get(uf)!;
  };
  const religionOf = (...names: string[]) => {
    for (const n of names) {
      const r = classifyReligion(n);
      if (r) return r;
    }
    return 0 as ReligionCode;
  };

  // 1) Receita: cruza com o IBGE pelo endereço; o que não cruzar usa coordenada do endereço/CEP
  let unknownMun = 0;
  for (const r of receita) {
    const ufCode = UF_BY_SIGLA[r.uf]?.code;
    if (!ufCode) continue;
    const key = r.num ? addrKey(r.cep, r.num) : "";
    const match = r.match !== undefined ? cnefe[r.match] : undefined;

    const s = stat(ufCode);
    s.receita++;
    if (match) {
      s.merged++;
      const religion = religionOf(r.name, match.name);
      s.byReligion[religion]++;
      temples.push({
        id: 0, uf: ufCode, municipality: match.mun, religion,
        name: titleCase(r.name || match.name), address: titleCase(r.address), district: titleCase(r.district || match.district),
        cep: Number(r.cep) || null, lat: match.lat, lng: match.lng,
        geo_precision: match.prec <= 2 ? PRECISION.censo : PRECISION.censoEstimado, cnpj: r.cnpj, sources: 3,
      });
      continue;
    }

    // Decisão de produto: a base é o IBGE (100% dos pontos físicos, sem duplicatas). Registro só da
    // Receita costuma ser o mesmo templo com endereço escrito de outro jeito, ou não é templo
    // (seminário, associação). Fica de fora, a menos que TEMPLES_INCLUDE_RECEITA_ONLY=1.
    if (!INCLUDE_RECEITA_ONLY) {
      s.receitaOnly++;
      continue;
    }
    const exact = key ? geo.exact[key] : undefined;
    const byCep = geo.cep[r.cep.padStart(8, "0")];
    const point = exact ?? byCep;
    const municipality =
      point?.[2] ?? munByName.get(`${ufCode}|${normalize(r.munName)}`) ?? 0;
    if (!municipality) {
      unknownMun++;
      continue;
    }
    if (!point) s.noGeo++;
    const religion = religionOf(r.name);
    s.byReligion[religion]++;
    temples.push({
      id: 0, uf: ufCode, municipality, religion, name: titleCase(r.name), address: titleCase(r.address),
      district: titleCase(r.district), cep: Number(r.cep) || null, lat: point?.[0] ?? null, lng: point?.[1] ?? null,
      geo_precision: exact ? PRECISION.endereco : byCep ? PRECISION.cep : PRECISION.none, cnpj: r.cnpj, sources: 2,
    });
  }

  // 2) IBGE sem par na Receita (congregações sem CNPJ próprio etc.)
  for (const c of cnefe) {
    if (c.used) continue;
    const ufCode = Math.floor(c.mun / 100000);
    const s = stat(ufCode);
    const named = !NO_NAME.test(normalize(c.name));
    const religion = named ? religionOf(c.name) : (0 as ReligionCode);
    s.byReligion[religion]++;
    if (!c.lat) s.noGeo++;
    temples.push({
      id: 0, uf: ufCode, municipality: c.mun, religion,
      name: named ? titleCase(c.name) : "Templo religioso (nome não registrado)",
      address: titleCase(c.address), district: titleCase(c.district), cep: Number(c.cep) || null,
      lat: c.lat || null, lng: c.lng || null,
      geo_precision: !c.lat ? PRECISION.none : c.prec <= 2 ? PRECISION.censo : PRECISION.censoEstimado, cnpj: null, sources: 1,
    });
  }
  for (const c of cnefe) stat(Math.floor(c.mun / 100000)).ibge++;

  // Ordena por UF, município e nome e numera
  temples.sort((a, b) => a.uf - b.uf || a.municipality - b.municipality || a.name.localeCompare(b.name, "pt-BR"));
  const out = createWriteStream(join(DATA_DIR, "out", "temples.ndjson"));
  temples.forEach((t, i) => {
    t.id = i + 1;
    out.write(JSON.stringify(t) + "\n");
  });
  await new Promise<void>((resolve) => out.end(resolve));

  // Relatório
  const lines = [
    "UF  | IBGE    | Receita | Cruzados | Sem mapa | Total   | Não identificada | " +
      Object.values(RELIGIONS).slice(1).map((r) => r.label).join(" | "),
  ];
  const sum = { ibge: 0, receita: 0, merged: 0, noGeo: 0, total: 0, byReligion: Array(9).fill(0) as number[] };
  for (const [uf, s] of [...stats].sort((a, b) => a[0] - b[0])) {
    const total = s.byReligion.reduce((a, b) => a + b, 0);
    sum.ibge += s.ibge; sum.receita += s.receita; sum.merged += s.merged; sum.noGeo += s.noGeo; sum.total += total;
    s.byReligion.forEach((v, i) => (sum.byReligion[i] += v));
    lines.push(row(UF_BY_CODE[uf]?.sigla ?? String(uf), s.ibge, s.receita, s.merged, s.noGeo, total, s.byReligion));
  }
  lines.push(row("BR", sum.ibge, sum.receita, sum.merged, sum.noGeo, sum.total, sum.byReligion));
  const receitaOnly = [...stats.values()].reduce((a, s) => a + s.receitaOnly, 0);
  lines.push(`Só na Receita, sem ponto no IBGE (${INCLUDE_RECEITA_ONLY ? "incluídos" : "fora da base"}): ${receitaOnly}`);
  lines.push(`Receita sem município identificado (descartados): ${unknownMun}`);
  const report = lines.join("\n");
  writeFileSync(join(DATA_DIR, "out", "relatorio.txt"), report);
  console.log(report);
  console.timeEnd("build");
}

function row(uf: string, ibge: number, receita: number, merged: number, noGeo: number, total: number, rel: number[]) {
  const pct = (v: number) => `${v} (${total ? ((100 * v) / total).toFixed(1) : "0"}%)`;
  return [uf.padEnd(3), ibge, receita, merged, noGeo, total, pct(rel[0]), ...rel.slice(1).map(pct)].join(" | ");
}
