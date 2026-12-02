import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import yauzl from "yauzl";

/** Lê, linha a linha, o(s) arquivo(s) de dentro de um .zip, sem extrair para o disco. */
export async function* zipLines(path: string, encoding: BufferEncoding = "utf8"): AsyncGenerator<string> {
  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) =>
    yauzl.open(path, { lazyEntries: true, autoClose: false }, (err, z) => (err ? reject(err) : resolve(z!)))
  );
  try {
    const entries: yauzl.Entry[] = [];
    await new Promise<void>((resolve, reject) => {
      zip.on("entry", (e: yauzl.Entry) => {
        if (!e.fileName.endsWith("/")) entries.push(e);
        zip.readEntry();
      });
      zip.on("end", resolve);
      zip.on("error", reject);
      zip.readEntry();
    });
    for (const entry of entries) {
      const stream = await new Promise<Readable>((resolve, reject) =>
        zip.openReadStream(entry, (err, s) => (err ? reject(err) : resolve(s!)))
      );
      stream.setEncoding(encoding);
      for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) yield line;
    }
  } finally {
    zip.close();
  }
}

/** Divide uma linha da Receita: campos entre aspas separados por ";" (aspas internas duplicadas). */
export function splitQuoted(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i <= line.length) {
    if (line[i] === '"') {
      let val = "";
      i++;
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            val += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        val += line[i++];
      }
      out.push(val);
      i++; // pula o ";"
    } else {
      const end = line.indexOf(";", i);
      out.push(end === -1 ? line.slice(i) : line.slice(i, end));
      if (end === -1) break;
      i = end + 1;
    }
  }
  return out;
}

/** Número do endereço só com dígitos ("123A" -> "123", "SN"/vazio -> ""). */
export function normNumber(n: string | undefined) {
  const m = (n ?? "").match(/\d+/);
  return m ? String(Number(m[0])) : "";
}

export function addrKey(cep: string | number, num: string) {
  return `${String(cep).replace(/\D/g, "").padStart(8, "0")}|${num}`;
}
