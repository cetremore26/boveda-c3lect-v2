// Piezas compartidas por las importaciones de compras y de ventas.
import { ErrorImportacion, MAX_FILAS_IMPORTAR } from './importar-compras';

/** Etiqueta y color del estado de una fila en la vista previa. */
export const ETIQUETA_ESTADO: Record<string, { texto: string; clase: string }> = {
  nueva: { texto: 'Nueva', clase: 'text-green-400' },
  repetida: { texto: 'Ya registrada', clase: 'text-red-400' },
  repetida_en_lo_pegado: { texto: 'Repetida en lo pegado', clase: 'text-yellow-400' },
  error: { texto: 'Error', clase: 'text-red-400' },
};

/** dd/mm/aa desde YYYY-MM-DD. */
export function fechaCorta(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a.slice(2)}`;
}

/** Lanza el error de límite si se pegaron más filas de las permitidas. */
export function validarMaxFilas(cantidad: number): void {
  if (cantidad > MAX_FILAS_IMPORTAR) {
    throw new ErrorImportacion(
      `Pegaste ${cantidad} filas y el máximo es ${MAX_FILAS_IMPORTAR} por importación. Divídelas en tandas.`,
    );
  }
}
