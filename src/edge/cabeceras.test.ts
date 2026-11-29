import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CABECERAS_SEGURIDAD } from "./cabeceras";

function bloqueGlobal(): Record<string, string> {
  const texto = readFileSync(resolve(__dirname, "../../public/_headers"), "utf8");
  const lineas = texto.split(/\r?\n/);
  const inicio = lineas.findIndex((l) => l.trim() === "/*");
  const cabeceras: Record<string, string> = {};
  for (const linea of lineas.slice(inicio + 1)) {
    if (!/^\s+\S/.test(linea)) break;
    const i = linea.indexOf(":");
    cabeceras[linea.slice(0, i).trim()] = linea.slice(i + 1).trim();
  }
  return cabeceras;
}

describe("CABECERAS_SEGURIDAD", () => {
  it("coincide con el bloque /* de public/_headers", () => {
    expect(CABECERAS_SEGURIDAD).toEqual(bloqueGlobal());
  });
});
