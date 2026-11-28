import type { ItemInventario } from '../api/inventario';
import { estilosDelCatalogo, normalizarEstilo } from './estilos';

export interface GrupoInventario {
  marca: string | null;
  modelo: string;
  filas: ItemInventario[];
  total: number;
  /** Tiene stock sin estilo aunque el catálogo ya maneja varios estilos. */
  sinDesglosar: boolean;
}

/**
 * Agrupa las filas del inventario por modelo (sin distinguir mayúsculas), conservando el
 * orden de aparición de los modelos. Dentro de cada grupo va primero la fila sin estilo
 * y luego los estilos en orden alfabético.
 */
export function agruparInventario(
  items: ItemInventario[],
  productos: { nombre: string; estilo: string }[],
): GrupoInventario[] {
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
    const tieneSinEstilo = filas.some((f) => normalizarEstilo(f.estilo) === '');
    return {
      marca,
      modelo,
      filas,
      total: filas.reduce((s, f) => s + f.stock, 0),
      sinDesglosar:
        tieneSinEstilo && estilosDelCatalogo(marca ?? '', modelo, productos).length > 1,
    };
  });
}
