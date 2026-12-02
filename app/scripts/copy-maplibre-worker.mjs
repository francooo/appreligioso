import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

// O worker do maplibre-gl (web) é carregado por URL; o empacotador do Expo não resolve o caminho
// original, então publicamos o arquivo em public/ (servido na raiz do site). Roda no postinstall,
// para acompanhar a versão instalada. O arquivo copiado fica fora do git.
const root = join(import.meta.dirname, "..");
const src = join(root, "node_modules", "maplibre-gl", "dist", "maplibre-gl-worker.mjs");
if (existsSync(src)) {
  copyFileSync(src, join(root, "public", "maplibre-gl-worker.mjs"));
  console.log("maplibre-gl-worker.mjs copiado para public/");
}
