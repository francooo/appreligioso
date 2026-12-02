import { createWriteStream } from "node:fs";
import { join } from "node:path";
import { DATA_DIR, RECEITA_MONTH } from "./config.js";
import { normNumber, splitQuoted, zipLines } from "./zip.js";

// Receita Federal (CNPJ): organizações religiosas ativas.
// Filtro: situação cadastral 02 (ativa) e (CNAE principal 9491-0/00 OU natureza jurídica 322-0).
// Saída: data/out/receita.ndjson. Só dados da organização: nada de e-mail, telefone ou sócios.

const CNAE_RELIGIOSA = "9491000";
const NATUREZA_RELIGIOSA = "3220";
const ATIVA = "02";
const ENC: BufferEncoding = "latin1";

export type ReceitaRow = {
  cnpj: string;
  name: string;
  cep: string;
  num: string;
  address: string;
  district: string;
  uf: string;
  munReceita: string;
  munName: string;
};

const dir = join(DATA_DIR, "receita", RECEITA_MONTH);
const files = (prefix: string) => Array.from({ length: 10 }, (_, i) => join(dir, `${prefix}${i}.zip`));

function clean(s: string | undefined) {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

export async function importReceita() {
  console.time("receita");

  // Municípios no código da Receita (TOM) -> nome
  const municipios = new Map<string, string>();
  for await (const line of zipLines(join(dir, "Municipios.zip"), ENC)) {
    const [code, name] = splitQuoted(line);
    if (code) municipios.set(code, clean(name));
  }

  // 1) Empresas com natureza jurídica "Organização Religiosa" (guarda a razão social)
  const razao = new Map<string, string>();
  for (const f of files("Empresas")) {
    for await (const line of zipLines(f, ENC)) {
      const c = splitQuoted(line);
      if (c[2] === NATUREZA_RELIGIOSA) razao.set(c[0], clean(c[1]));
    }
    console.log(`  ${f.split(/[\\/]/).pop()}: ${razao.size} organizações religiosas até agora`);
  }

  // 2) Estabelecimentos ativos que são religiosos
  const rows: (ReceitaRow & { basico: string; fantasia: string })[] = [];
  for (const f of files("Estabelecimentos")) {
    for await (const line of zipLines(f, ENC)) {
      const c = splitQuoted(line);
      if (c[5] !== ATIVA) continue;
      if (c[11] !== CNAE_RELIGIOSA && !razao.has(c[0])) continue;
      if (c[19] === "EX") continue; // exterior
      const street = clean(`${clean(c[13])} ${clean(c[14])}`);
      const numRaw = clean(c[15]);
      rows.push({
        basico: c[0],
        cnpj: `${c[0]}${c[1]}${c[2]}`,
        fantasia: clean(c[4]),
        name: "",
        cep: clean(c[18]).replace(/\D/g, ""),
        num: normNumber(numRaw),
        address: [street, numRaw && numRaw !== "S/N" ? numRaw : "s/n", clean(c[16])].filter(Boolean).join(", "),
        district: clean(c[17]),
        uf: clean(c[19]),
        munReceita: c[20],
        munName: municipios.get(c[20]) ?? "",
      });
    }
    console.log(`  ${f.split(/[\\/]/).pop()}: ${rows.length} estabelecimentos religiosos ativos até agora`);
  }

  // 3) Razão social dos que entraram só pelo CNAE (natureza jurídica diferente)
  const missing = new Set(rows.filter((r) => !razao.has(r.basico)).map((r) => r.basico));
  if (missing.size) {
    for (const f of files("Empresas")) {
      for await (const line of zipLines(f, ENC)) {
        const i = line.indexOf(";");
        const basico = line.slice(1, i - 1);
        if (missing.has(basico)) razao.set(basico, clean(splitQuoted(line)[1]));
      }
    }
  }

  const out = createWriteStream(join(DATA_DIR, "out", "receita.ndjson"));
  for (const { basico, fantasia, ...r } of rows) {
    r.name = fantasia || razao.get(basico) || "";
    out.write(JSON.stringify(r) + "\n");
  }
  await new Promise<void>((resolve) => out.end(resolve));
  console.timeEnd("receita");
  console.log(`receita: ${rows.length} estabelecimentos religiosos ativos`);
}
