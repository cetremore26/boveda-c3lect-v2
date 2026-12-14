// Estado de la importación de precios: qué filas se envían y si se puede
// confirmar. Módulo puro: no toca la red ni el DOM.
import type { FilaPrecioImport, RevisionFilaPrecio } from '../../api/precios';
import type { FilaPrecioPegada } from './parse-excel';

export interface FilaVistaPrecio {
  pegada: FilaPrecioPegada;
  /** null = la fila no se envió a revisar (error local). */
  revision: RevisionFilaPrecio | null;
}

/** Errores de la fila antes de enviarla: los del parseo o sin modelo. */
export function erroresLocales(p: FilaPrecioPegada): string[] {
  const errores = [...p.errores];
  if (p.modelo.trim() === '') errores.push('Falta el modelo.');
  return errores;
}

/** Marca que no está en la app: se trata como sin compra (no bloquea ni se envía). */
export function marcaDesconocida(p: FilaPrecioPegada): boolean {
  return !p.marca && erroresLocales(p).length === 0;
}

/** Una fila con error local o de marca desconocida no se envía a revisar. */
export function seEnviaARevisar(p: FilaPrecioPegada): boolean {
  return !!p.marca && erroresLocales(p).length === 0;
}

/** Solo se llama con filas que pasaron `seEnviaARevisar`. Las celdas vacías van como null (nunca borran). */
export function aFilaImport(p: FilaPrecioPegada): FilaPrecioImport {
  return {
    marca: p.marca as string,
    modelo: p.modelo.trim(),
    estilo: p.estilo,
    costoUnitario: p.costoUnitario,
    costoAdicional: p.costoAdicional,
    precioPublico: p.precioPublico,
    precioCierre: p.precioCierre,
  };
}

/** Filas a enviar y la posición de cada una en lo pegado (el `indice` de la revisión apunta a `enviadas`). */
export function filasParaRevisar(pegadas: FilaPrecioPegada[]) {
  const enviadas: FilaPrecioImport[] = [];
  const posiciones: number[] = [];
  pegadas.forEach((p, i) => {
    if (!seEnviaARevisar(p)) return;
    enviadas.push(aFilaImport(p));
    posiciones.push(i);
  });
  return { enviadas, posiciones };
}

/** Une lo pegado con la revisión del servidor, devolviéndola a la fila correcta. */
export function construirVista(
  pegadas: FilaPrecioPegada[],
  posiciones: number[],
  revisiones: RevisionFilaPrecio[],
): FilaVistaPrecio[] {
  const porPosicion = new Map<number, RevisionFilaPrecio>();
  for (const r of revisiones) {
    const pos = posiciones[r.indice];
    if (pos !== undefined) porPosicion.set(pos, r);
  }
  return pegadas.map((pegada, i) => ({ pegada, revision: porPosicion.get(i) ?? null }));
}

/** Cuántas filas se actualizarán (las que `cambia`). */
export function cantidadQueCambia(filas: FilaVistaPrecio[]): number {
  return filas.filter((f) => f.revision?.estado === 'cambia').length;
}

/** Sin errores (locales ni del servidor, ni filas enviadas sin revisar) y con al menos un cambio. */
export function puedeConfirmar(filas: FilaVistaPrecio[]): boolean {
  const hayError = filas.some((f) =>
    !marcaDesconocida(f.pegada) &&
    (!seEnviaARevisar(f.pegada) || f.revision === null || f.revision.estado === 'error'));
  return !hayError && cantidadQueCambia(filas) > 0;
}
