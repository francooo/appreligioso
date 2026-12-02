// Religião do templo inferida pelo nome. Nenhuma das bases (IBGE/Receita) informa a religião,
// então isto é uma estimativa por palavras-chave. Códigos gravados em temples.religion (smallint).

export const RELIGIONS = {
  0: { key: "nao_identificada", label: "Não identificada" },
  1: { key: "catolica", label: "Católica" },
  2: { key: "evangelica", label: "Evangélica" },
  3: { key: "espirita", label: "Espírita" },
  4: { key: "judaica", label: "Judaica" },
  5: { key: "islamica", label: "Islâmica" },
  6: { key: "budista", label: "Budista" },
  7: { key: "matriz_africana", label: "Matriz africana" },
  8: { key: "outras", label: "Outras" },
} as const;

export type ReligionCode = keyof typeof RELIGIONS;
export const RELIGION_BY_KEY = Object.fromEntries(
  Object.entries(RELIGIONS).map(([code, r]) => [r.key, Number(code) as ReligionCode])
) as Record<string, ReligionCode>;

/** Maiúsculas, sem acento, só letras/números e espaços simples (as bases do IBGE já vêm assim). */
export function normalize(s: string) {
  return ` ${s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()} `;
}

// Cada regra testa o nome normalizado (com espaço nas pontas, para casar palavras inteiras).
// A ORDEM importa: casos específicos primeiro (ex.: "CATEDRAL BATISTA" é evangélica,
// "CABANA ESPIRITA ZE PILINTRA" é umbanda, "SANTOS DOS ULTIMOS DIAS" não é católica).
const w = (...words: string[]) => new RegExp(` (?:${words.join("|")}) `);
const p = (...prefixes: string[]) => new RegExp(` (?:${prefixes.join("|")})`);

const RULES: [ReligionCode, RegExp][] = [
  // Outras tradições com nomes que confundiriam as regras seguintes
  [8, w("TESTEMUNHAS DE JEOVA", "SALAO DO REINO", "SANTOS DOS ULTIMOS DIAS", "MORMON", "VALE DO AMANHECER", "AMANHECER",
    "SEICHO NO IE", "SEICHO NOIE", "PERFEITA LIBERDADE", "MESSIANICA", "HARE KRISHNA", "ISKCON", "SANTO DAIME", "DAIME",
    "UNIAO DO VEGETAL", "UDV", "ROSACRUZ", "ROSA CRUZ", "BAHAI", "HINDU", "LEGIAO DA BOA VONTADE", "LBV", "ORTODOXA",
    "TEOSOFICA", "ESOTERICA", "XAMANICO", "XAMANICA", "WICCA", "IGREJA MESSIANICA", "TENRIKYO", "OOMOTO", "MACONICA",
    "MACONARIA")],
  [4, w("SINAGOGA", "ISRAELITA", "JUDAICA", "JUDAICO", "CHABAD", "BEIT", "BET EL", "KEHILA", "SINAGOGE")],
  [5, w("MESQUITA", "ISLAMICA", "ISLAMICO", "ISLAM", "MUCULMANA", "MUCULMANO", "MUSULMANA", "MASJID")],
  [6, w("BUDISTA", "BUDISMO", "BUDA", "ZEN", "ZENDO", "SOKA GAKKAI", "BSGI", "HONGWANJI", "HONPA", "NICHIREN", "KADAMPA",
    "DHARMA", "SANGHA", "TIBETANO", "SHIN")],
  [7, w("TERREIRO", "UMBANDA", "UMBANDISTA", "CANDOMBLE", "ILE", "ILE AXE", "AXE", "ABASSA", "BARRACAO", "ORIXA", "ORIXAS",
    "OXALA", "OXUM", "OXOSSI", "IEMANJA", "YEMANJA", "XANGO", "OGUM", "NANA", "CABOCLO", "CABOCLA", "PRETO VELHO",
    "PRETOS VELHOS", "PAI JOAO", "ZE PILINTRA", "POMBA GIRA", "POMBAGIRA", "EXU", "OMOLU", "OBALUAE", "OBALUAIE",
    "TENDA ESPIRITA", "TENDA DE UMBANDA", "CABANA ESPIRITA", "CABANA DE", "ARUANDA", "JUREMA", "QUIMBANDA", "BATUQUE", "TAMBOR DE MINA", "OMOLOCO", "INZO", "NZO", "KWE", "TOCA", "CONGA",
    "AFRO", "AFRO BRASILEIRA", "MATRIZ AFRICANA", "ORUNMILA", "IFA", "OLODUMARE", "LOGUNEDE", "IANSA", "OBA")],
  [3, w("ESPIRITA", "ESPIRITISMO", "KARDEC", "KARDECISTA", "FRATERNIDADE ESPIRITA", "CASA ESPIRITA")],
  // Evangélicas específicas (antes das católicas por causa de "CATEDRAL BATISTA", "SAO" em nomes etc.)
  [2, p("EVANGEL", "EVAGEL", "EVANJEL", "PENTECOST", "PETENCOST", "PENTENCOST", "PENTICOST", "PRESBITERIAN", "LUTERAN",
    "ANGLICAN", "APOSTOLIC", "PROFETIC", "NEOPENTECOST", "BATIST", "BASTIST", "BATSIT")],
  [2, w("ASSEMBLEIA DE DEUS", "ASSEMBLEIA", "AD", "ADMB", "ADVEC", "IEAD", "BATISTA", "BATISTAS", "METODISTA", "ADVENTISTA",
    "CONGREGACAO CRISTA", "CCB", "UNIVERSAL DO REINO DE DEUS", "IURD", "UNIVERSAL", "MUNDIAL DO PODER DE DEUS", "QUADRANGULAR",
    "DEUS E AMOR", "BRASIL PARA CRISTO", "INTERNACIONAL DA GRACA", "NAZARENO", "EPISCOPAL", "MARANATA", "RENASCER",
    "SARA NOSSA TERRA", "BOLA DE NEVE", "VIDEIRA", "LAGOINHA", "CASA DE ORACAO", "AVIVAMENTO", "GOSPEL", "REFORMADA",
    "CONGREGACIONAL", "CRISTA EVANGELICA", "COMUNIDADE EVANGELICA", "IGREJA DE CRISTO", "IGREJA DE DEUS", "DEUS E FIEL",
    "MINISTERIO", "MINISTERIOS", "CRISTO VIVE", "COMUNIDADE CRISTA", "MISSAO", "MISSOES", "MISSIONARIA", "MISSIONARIO",
    "CASA DA BENCAO", "BENCAO", "EBENEZER", "IGREJA MUNDIAL", "NACOES", "POCO DE JACO", "APRISCO", "REVIVER", "PRIMITIVA",
    "RECONCILIACAO", "NOVO TEMPO", "CHURCH", "KALEO", "SOBRENATURAL", "SUPER NATURAL", "IEPM", "ADEG", "IPDA", "IEQ")],
  [1, p("CATOLIC", "PAROQUI", "ARQUIDIOCES", "DIOCES", "CAPELA", "SANTUARIO", "BASILICA", "CATEDRAL", "CONVENTO",
    "MOSTEIRO", "IMACULAD", "SAGRADO CORACAO", "PASTORAL", "COMUNIDADE CATOLICA", "CATEQU", "JESUIT", "FRANCISCAN",
    "SALESIAN", "BENEDITIN", "CARMELIT", "DOMINICAN", "CAPUCHINH", "MARIST", "CLARISSA", "REDENTORIST", "VICENTIN")],
  [1, w("NOSSA SENHORA", "N SRA", "NSA SRA", "NS", "SAO", "SANTO", "SANTA", "STO", "STA", "MATRIZ", "FREI", "BOM JESUS",
    "CRISTO REI", "DIVINO PAI ETERNO", "MENINO JESUS", "SENHOR DO BONFIM", "CARISMATICA", "CANCAO NOVA", "SHALOM",
    "DOM BOSCO", "FIDEI", "VICENTINA", "VICENTINOS", "LEGIAO DE MARIA", "TERCO")],
  // Cristãs genéricas não católicas: a grande maioria são evangélicas
  [2, w("CRISTA", "CRISTAO", "CRISTO", "JESUS", "SENHOR JESUS", "ESPIRITO SANTO", "DEUS", "CEU", "JEOVA", "JAVE",
    "EMANUEL", "SIAO", "ZION", "ISRAEL", "BETEL", "BETESDA", "GETSEMANI", "CANAA", "MONTE", "MONTE SIAO", "ALIANCA",
    "PEDRA VIVA", "RESTAURACAO", "LIBERTACAO", "VITORIA", "MILAGRES", "GRACA", "FE", "VIDA NOVA", "SEMEAR")],
];

export function classifyReligion(name: string | null | undefined): ReligionCode {
  if (!name) return 0;
  const n = normalize(name);
  for (const [code, re] of RULES) if (re.test(n)) return code;
  return 0;
}
