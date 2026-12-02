import "dotenv/config";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { buildTemples } from "./build.js";
import { DATA_DIR } from "./config.js";
import { importIbge } from "./ibge.js";
import { importReceita } from "./receita.js";

// Importação dos templos religiosos. Rode antes: npx tsx scripts/temples/download.ts
//   npm run temples:import                 -> todas as etapas, Brasil todo
//   npm run temples:import -- ibge DF      -> só a etapa IBGE, só DF (teste)
//   npm run temples:import -- build load   -> só junta e carrega
// Etapas: receita, ibge, build, load (nessa ordem).

mkdirSync(join(DATA_DIR, "out"), { recursive: true });
const args = process.argv.slice(2);
const STEPS = ["receita", "ibge", "build", "load"];
const steps = args.filter((a) => STEPS.includes(a));
const ufs = args.filter((a) => /^[A-Z]{2}$/.test(a));
const run = (s: string) => !steps.length || steps.includes(s);

if (run("receita")) await importReceita();
if (run("ibge")) await importIbge(ufs);
if (run("build")) await buildTemples();
if (run("load")) {
  // db.ts lê DATABASE_URL na importação, por isso o import é dinâmico (depois do dotenv).
  const { loadTemples } = await import("./load.js");
  await loadTemples();
}
console.log("importação concluída.");
