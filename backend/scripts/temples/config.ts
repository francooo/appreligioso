import { join } from "node:path";

/** Pasta dos downloads e arquivos intermediários (no .gitignore). */
export const DATA_DIR = join(import.meta.dirname, "..", "..", "data");

/** Mês da base de CNPJ da Receita (pasta do compartilhamento). Atualize para reimportar. */
export const RECEITA_MONTH = process.env.RECEITA_MONTH ?? "2026-11";

/** Unidades da federação: código IBGE, sigla e nome. */
export const CNEFE_UFS = [
  { code: 11, sigla: "RO", name: "Rondônia" },
  { code: 12, sigla: "AC", name: "Acre" },
  { code: 13, sigla: "AM", name: "Amazonas" },
  { code: 14, sigla: "RR", name: "Roraima" },
  { code: 15, sigla: "PA", name: "Pará" },
  { code: 16, sigla: "AP", name: "Amapá" },
  { code: 17, sigla: "TO", name: "Tocantins" },
  { code: 21, sigla: "MA", name: "Maranhão" },
  { code: 22, sigla: "PI", name: "Piauí" },
  { code: 23, sigla: "CE", name: "Ceará" },
  { code: 24, sigla: "RN", name: "Rio Grande do Norte" },
  { code: 25, sigla: "PB", name: "Paraíba" },
  { code: 26, sigla: "PE", name: "Pernambuco" },
  { code: 27, sigla: "AL", name: "Alagoas" },
  { code: 28, sigla: "SE", name: "Sergipe" },
  { code: 29, sigla: "BA", name: "Bahia" },
  { code: 31, sigla: "MG", name: "Minas Gerais" },
  { code: 32, sigla: "ES", name: "Espírito Santo" },
  { code: 33, sigla: "RJ", name: "Rio de Janeiro" },
  { code: 35, sigla: "SP", name: "São Paulo" },
  { code: 41, sigla: "PR", name: "Paraná" },
  { code: 42, sigla: "SC", name: "Santa Catarina" },
  { code: 43, sigla: "RS", name: "Rio Grande do Sul" },
  { code: 50, sigla: "MS", name: "Mato Grosso do Sul" },
  { code: 51, sigla: "MT", name: "Mato Grosso" },
  { code: 52, sigla: "GO", name: "Goiás" },
  { code: 53, sigla: "DF", name: "Distrito Federal" },
] as const;

export const UF_BY_SIGLA = Object.fromEntries(CNEFE_UFS.map((u) => [u.sigla, u])) as Record<
  string,
  (typeof CNEFE_UFS)[number]
>;
export const UF_BY_CODE = Object.fromEntries(CNEFE_UFS.map((u) => [u.code, u])) as Record<
  number,
  (typeof CNEFE_UFS)[number]
>;
