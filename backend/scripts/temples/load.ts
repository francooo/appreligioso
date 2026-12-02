import { createReadStream } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { sql } from "../../lib/db.js";
import { type Temple, ibgeMunicipalities } from "./build.js";
import { DATA_DIR } from "./config.js";

// Carrega data/out/temples.ndjson no Neon: preenche temples_new, cria os índices e troca as
// tabelas numa transação (o app nunca vê a base pela metade).

const BATCH = 2000;
/** Tamanho medido por templo com índices (Brasil: 176 MB / 579.798 templos = ~300 B), com folga. */
const BYTES_PER_ROW = 340;

async function insertBatch(rows: Temple[]) {
  const col = <K extends keyof Temple>(k: K) => rows.map((r) => r[k]);
  await sql`
    INSERT INTO temples_new (id, uf, municipality, religion, name, address, district, cep, lat, lng, geo_precision, cnpj, sources)
    SELECT * FROM unnest(
      ${col("id")}::int[], ${col("uf")}::smallint[], ${col("municipality")}::int[], ${col("religion")}::smallint[],
      ${col("name")}::text[], ${col("address")}::text[], ${col("district")}::text[], ${col("cep")}::int[],
      ${col("lat")}::real[], ${col("lng")}::real[], ${col("geo_precision")}::smallint[], ${col("cnpj")}::bigint[],
      ${col("sources")}::smallint[]
    )`;
}

export async function loadTemples() {
  console.time("load");
  // Municípios do IBGE
  const municipalities = await ibgeMunicipalities();
  await sql.transaction([
    sql`DELETE FROM municipalities`,
    sql`INSERT INTO municipalities (code, uf, name)
        SELECT * FROM unnest(${municipalities.map((m) => m.code)}::int[], ${municipalities.map((m) => m.uf)}::smallint[],
                             ${municipalities.map((m) => m.name)}::text[])`,
  ]);
  console.log(`  ${municipalities.length} municípios`);

  await sql`DROP TABLE IF EXISTS temples_new`;

  // A troca sem interrupção mantém as duas tabelas ao mesmo tempo durante a carga.
  // Confere antes se cabe no limite do banco (Neon gratuito: 512 MB), para não estourar no meio.
  let rows = 0;
  for await (const line of createInterface({ input: createReadStream(join(DATA_DIR, "out", "temples.ndjson")) })) if (line) rows++;
  const [{ db }] = (await sql`SELECT pg_database_size(current_database())::bigint AS db`) as { db: string }[];
  const limitMb = Number(process.env.DB_STORAGE_LIMIT_MB ?? 512);
  const neededMb = (rows * BYTES_PER_ROW) / 1e6;
  const usedMb = Number(db) / 1e6;
  console.log(`  espaço: banco usa ${usedMb.toFixed(0)} MB; carga precisa de ~${neededMb.toFixed(0)} MB; limite ${limitMb} MB`);
  if (usedMb + neededMb > limitMb * 0.95) {
    throw new Error(
      `Sem espaço para a troca sem interrupção (precisaria de ~${(usedMb + neededMb).toFixed(0)} MB de ${limitMb} MB). ` +
        "Libere espaço, suba o plano do Neon ou ajuste DB_STORAGE_LIMIT_MB se o plano for maior."
    );
  }

  await sql`CREATE TABLE temples_new (LIKE temples INCLUDING DEFAULTS)`;

  let batch: Temple[] = [];
  let n = 0;
  for await (const line of createInterface({ input: createReadStream(join(DATA_DIR, "out", "temples.ndjson")) })) {
    if (!line) continue;
    batch.push(JSON.parse(line));
    if (batch.length === BATCH) {
      await insertBatch(batch);
      n += batch.length;
      batch = [];
      if (n % 50000 === 0) console.log(`  ${n} templos carregados`);
    }
  }
  if (batch.length) await insertBatch(batch);
  n += batch.length;
  console.log(`  ${n} templos carregados; criando índices…`);

  await sql`ALTER TABLE temples_new ADD PRIMARY KEY (id)`;
  await sql`CREATE INDEX temples_new_list_idx ON temples_new (uf, municipality, religion, name)`;
  await sql`CREATE INDEX temples_new_geo_idx ON temples_new USING gist (point(lng, lat)) WHERE lat IS NOT NULL`;
  await sql`CREATE INDEX temples_new_name_idx ON temples_new USING gin (name gin_trgm_ops)`;
  await sql`ANALYZE temples_new`;

  await sql.transaction([
    sql`DROP TABLE temples`,
    sql`ALTER TABLE temples_new RENAME TO temples`,
    sql`ALTER INDEX temples_new_pkey RENAME TO temples_pkey`,
    sql`ALTER INDEX temples_new_list_idx RENAME TO temples_list_idx`,
    sql`ALTER INDEX temples_new_geo_idx RENAME TO temples_geo_idx`,
    sql`ALTER INDEX temples_new_name_idx RENAME TO temples_name_idx`,
  ]);

  const [size] = (await sql`
    SELECT pg_size_pretty(pg_total_relation_size('temples')) AS temples,
           pg_size_pretty(pg_database_size(current_database())) AS database`) as { temples: string; database: string }[];
  console.log(`  tamanho: tabela temples ${size.temples}; banco inteiro ${size.database}`);
  console.timeEnd("load");
}
