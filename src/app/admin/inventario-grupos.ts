import type { ItemInventario } from '../api/inventario';
import { esAccesorio, normalizarEstilo } from './estilos';

export interface GrupoInventario {
  marca: string | null;
  modelo: string;
  filas: ItemInventario[];
  total: number;
  /** Tiene una fila sin estilo y no es un accesorio: falta corregir su estilo. */
  faltaEstilo: boolean;
}

/** Fila sin estilo de algo que no es accesorio (datos de antes de que todo llevara estilo). */
export const filaSinEstilo = (fila: ItemInventario) =>
  normalizarEstilo(fila.estilo) === '' && !esAccesorio(fila.categoria);

/**
 * Agrupa las filas del inventario por modelo (sin distinguir mayúsculas), conservando el
 * orden de aparición de los modelos. Dentro de cada grupo va primero la fila sin estilo
 * y luego los estilos en orden alfabético.
 */
export function agruparInventario(items: ItemInventario[]): GrupoInventario[] {
  const mapa = new Map<string, ItemInventario[]>();
  for (const item of items) {
    const clave = normalizarEstilo(item.modelo);
    const filas = mapa.get(clave);
    if (filas) filas.push(item);
    else mapa.set(clave, [item]);
  }

  return [...mapa.values()].map((grupo) => {
    const filas = [...grupo].sort((a, b) =>
      normalizarEstilo(a.estilo).localeCompare(normalizarEstilo(b.estilo)),
    );
    const { marca, modelo } = filas[0];
    return {
      marca,
      modelo,
      filas,
      total: filas.reduce((s, f) => s + f.stock, 0),
      faltaEstilo: filas.some(filaSinEstilo),
    };
  });
}
