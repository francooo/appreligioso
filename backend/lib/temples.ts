import { InputError } from "./auth.js";
import { sql } from "./db.js";
import { RELIGIONS, RELIGION_BY_KEY } from "./religion.js";
import { Methods, notFound, param } from "./resources.js";

// Templos religiosos (IBGE CNEFE 2022 + Receita Federal), só leitura.
//   GET /api/temples/states?religion=                       -> { states: [{ uf, sigla, name, count }] }
//   GET /api/temples/cities?uf=SP&religion=                 -> { cities: [{ code, name, count }] }
//   GET /api/temples/list?uf=&city=&religion=&q=&page=      -> { temples, nextPage }
//   GET /api/temples/map?bbox=w,s,e,n&zoom=&religion=&uf=&city= -> { clusters } ou { points }
//   GET /api/temples/bounds?uf=&city=                       -> { bounds: [w, s, e, n] }
//   GET /api/temples/item?id=                               -> { temple }

const UFS: Record<string, { code: number; name: string }> = {
  RO: { code: 11, name: "Rondônia" }, AC: { code: 12, name: "Acre" }, AM: { code: 13, name: "Amazonas" },
  RR: { code: 14, name: "Roraima" }, PA: { code: 15, name: "Pará" }, AP: { code: 16, name: "Amapá" },
  TO: { code: 17, name: "Tocantins" }, MA: { code: 21, name: "Maranhão" }, PI: { code: 22, name: "Piauí" },
  CE: { code: 23, name: "Ceará" }, RN: { code: 24, name: "Rio Grande do Norte" }, PB: { code: 25, name: "Paraíba" },
  PE: { code: 26, name: "Pernambuco" }, AL: { code: 27, name: "Alagoas" }, SE: { code: 28, name: "Sergipe" },
  BA: { code: 29, name: "Bahia" }, MG: { code: 31, name: "Minas Gerais" }, ES: { code: 32, name: "Espírito Santo" },
  RJ: { code: 33, name: "Rio de Janeiro" }, SP: { code: 35, name: "São Paulo" }, PR: { code: 41, name: "Paraná" },
  SC: { code: 42, name: "Santa Catarina" }, RS: { code: 43, name: "Rio Grande do Sul" },
  MS: { code: 50, name: "Mato Grosso do Sul" }, MT: { code: 51, name: "Mato Grosso" }, GO: { code: 52, name: "Goiás" },
  DF: { code: 53, name: "Distrito Federal" },
};
const SIGLA_BY_CODE = Object.fromEntries(Object.entries(UFS).map(([s, u]) => [u.code, s]));

const PAGE_SIZE = 30;
const MAX_POINTS = 1500;
const CLUSTER_BELOW_ZOOM = 12;

/** religion=catolica... ; ausente, "todas" ou "livre" (tradição do app sem templo) = todas. */
function religionParam(request: Request): number | null {
  const v = param(request, "religion");
  if (!v || v === "todas" || v === "livre") return null;
  const code = RELIGION_BY_KEY[v];
  if (code === undefined) throw new InputError("religion inválida.");
  return code;
}

function ufParam(request: Request, required = false): number | null {
  const v = param(request, "uf")?.toUpperCase();
  if (!v) {
    if (required) throw new InputError("uf é obrigatório.");
    return null;
  }
  const uf = UFS[v];
  if (!uf) throw new InputError("uf inválida.");
  return uf.code;
}

function intParam(request: Request, name: string): number | null {
  const v = param(request, name);
  if (v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new InputError(`${name} inválido.`);
  return n;
}

/** Busca sem acento (os nomes nas bases vêm sem acento). */
function searchParam(request: Request): string | null {
  const q = param(request, "q")?.trim();
  if (!q) return null;
  if (q.length > 80) throw new InputError("Busca muito longa.");
  return q.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[%_\\]/g, " ");
}

function religionLabel(code: number) {
  const r = RELIGIONS[code as keyof typeof RELIGIONS] ?? RELIGIONS[0];
  return { religion: r.key, religion_label: r.label };
}

type Row = Record<string, unknown> & { religion: number; uf: number };
const present = ({ religion, uf, ...t }: Row) => ({ ...t, uf: SIGLA_BY_CODE[uf], ...religionLabel(religion) });

const ACTIONS: Record<string, Methods> = {
  states: {
    GET: async ({ request }) => {
      const religion = religionParam(request);
      const rows = (await sql`
        SELECT uf, count(*)::int AS count FROM temples
        WHERE (${religion}::smallint IS NULL OR religion = ${religion})
        GROUP BY uf`) as { uf: number; count: number }[];
      const counts = new Map(rows.map((r) => [r.uf, r.count]));
      const states = Object.entries(UFS)
        .map(([sigla, u]) => ({ uf: sigla, name: u.name, count: counts.get(u.code) ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      return { states };
    },
  },

  cities: {
    GET: async ({ request }) => {
      const uf = ufParam(request, true);
      const religion = religionParam(request);
      const cities = await sql`
        SELECT m.code, m.name, count(t.id)::int AS count
        FROM municipalities m
        JOIN temples t ON t.municipality = m.code AND (${religion}::smallint IS NULL OR t.religion = ${religion})
        WHERE m.uf = ${uf}
        GROUP BY m.code, m.name
        ORDER BY m.name`;
      return { cities };
    },
  },

  list: {
    GET: async ({ request }) => {
      const uf = ufParam(request);
      const city = intParam(request, "city");
      const religion = religionParam(request);
      const q = searchParam(request);
      const page = intParam(request, "page") ?? 0;
      if (!uf && !city && !q) throw new InputError("Escolha um estado ou busque pelo nome.");
      if (page > 300) throw new InputError("page muito alta; refine o filtro.");
      const rows = (await sql`
        SELECT t.id, t.uf, t.religion, t.name, t.address, t.district, t.cep, t.lat, t.lng, t.geo_precision,
               t.sources, m.name AS city
        FROM temples t JOIN municipalities m ON m.code = t.municipality
        WHERE (${uf}::smallint IS NULL OR t.uf = ${uf})
          AND (${city}::int IS NULL OR t.municipality = ${city})
          AND (${religion}::smallint IS NULL OR t.religion = ${religion})
          AND (${q}::text IS NULL OR t.name ILIKE '%' || ${q} || '%')
        ORDER BY m.name, t.name, t.id
        LIMIT ${PAGE_SIZE + 1} OFFSET ${page * PAGE_SIZE}`) as Row[];
      const more = rows.length > PAGE_SIZE;
      return { temples: rows.slice(0, PAGE_SIZE).map(present), nextPage: more ? page + 1 : null };
    },
  },

  map: {
    GET: async ({ request }) => {
      const bbox = (param(request, "bbox") ?? "").split(",").map(Number);
      if (bbox.length !== 4 || bbox.some((n) => !Number.isFinite(n))) throw new InputError("bbox inválido (w,s,e,n).");
      const [w, s, e, n] = bbox;
      const zoom = Math.min(Math.max(intParam(request, "zoom") ?? 4, 0), 20);
      const religion = religionParam(request);
      const uf = ufParam(request);
      const city = intParam(request, "city");

      if (zoom < CLUSTER_BELOW_ZOOM) {
        // Agrupa numa grade proporcional ao zoom (~60 px por célula)
        const cell = (360 / 2 ** zoom) * (60 / 256);
        const clusters = await sql`
          SELECT avg(lat)::real AS lat, avg(lng)::real AS lng, count(*)::int AS count,
                 CASE WHEN count(*) = 1 THEN min(id) END AS id
          FROM temples
          WHERE lat IS NOT NULL AND point(lng, lat) <@ box(point(${w}, ${s}), point(${e}, ${n}))
            AND (${religion}::smallint IS NULL OR religion = ${religion})
            AND (${uf}::smallint IS NULL OR uf = ${uf}) AND (${city}::int IS NULL OR municipality = ${city})
          GROUP BY floor(lng / ${cell}), floor(lat / ${cell})`;
        return { clusters };
      }

      const rows = (await sql`
        SELECT id, uf, religion, name, lat, lng FROM temples
        WHERE lat IS NOT NULL AND point(lng, lat) <@ box(point(${w}, ${s}), point(${e}, ${n}))
          AND (${religion}::smallint IS NULL OR religion = ${religion})
          AND (${uf}::smallint IS NULL OR uf = ${uf}) AND (${city}::int IS NULL OR municipality = ${city})
        LIMIT ${MAX_POINTS + 1}`) as Row[];
      return { points: rows.slice(0, MAX_POINTS).map(present), truncated: rows.length > MAX_POINTS };
    },
  },

  bounds: {
    GET: async ({ request }) => {
      const uf = ufParam(request);
      const city = intParam(request, "city");
      if (!uf && !city) return { bounds: [-74, -34, -34.5, 5.5] }; // Brasil
      // Percentis cortam pontos mal geocodificados que esticariam a área
      const [b] = (await sql`
        SELECT percentile_cont(0.01) WITHIN GROUP (ORDER BY lng) AS w, percentile_cont(0.01) WITHIN GROUP (ORDER BY lat) AS s,
               percentile_cont(0.99) WITHIN GROUP (ORDER BY lng) AS e, percentile_cont(0.99) WITHIN GROUP (ORDER BY lat) AS n
        FROM temples
        WHERE lat IS NOT NULL AND (${uf}::smallint IS NULL OR uf = ${uf}) AND (${city}::int IS NULL OR municipality = ${city})`) as {
        w: number | null; s: number | null; e: number | null; n: number | null;
      }[];
      if (b.w === null) return { bounds: null };
      return { bounds: [b.w, b.s, b.e, b.n] };
    },
  },

  item: {
    GET: async ({ request }) => {
      const id = intParam(request, "id");
      if (!id) throw new InputError("id inválido.");
      const [row] = (await sql`
        SELECT t.id, t.uf, t.religion, t.name, t.address, t.district, t.cep, t.lat, t.lng, t.geo_precision,
               t.sources, t.cnpj::text AS cnpj, m.name AS city
        FROM temples t JOIN municipalities m ON m.code = t.municipality
        WHERE t.id = ${id}`) as Row[];
      if (!row) notFound();
      return { temple: present(row) };
    },
  },
};

export const TEMPLE_ACTIONS = ACTIONS;
