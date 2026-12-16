// Estado de la importación de ventas: qué filas se pueden incluir, el stock y si
// se puede confirmar. Módulo puro: no toca la red ni el DOM.
import type { EstadoFilaVenta, FilaVentaImport, RevisionFilaVenta } from '../../api/ventas';
import type { ItemInventario } from '../../api/inventario';
import { mismoEstilo, normalizarEstilo } from '../estilos';
import type { FilaVentaPegada } from './parse-excel';

export interface FilaVistaVenta {
  pegada: FilaVentaPegada;
  /** null = la fila no se envió a revisar (error local). */
  revision: RevisionFilaVenta | null;
  incluir: boolean;
  errorStock: string | null;
}

/** Vienen marcadas las nuevas y las que suben un abono. */
export function inclusionInicial(estado: EstadoFilaVenta | 'error_local'): boolean {
  return estado === 'nueva' || estado === 'cambia_abono';
}

/** Una fila con error local no se envía a revisar. */
export function seEnviaARevisar(p: FilaVentaPegada): boolean {
  return p.errores.length === 0 && p.fecha !== null && p.marca !== null && p.precioVenta !== null;
}

/** false para repetidas, con error, con error local o sin revisar. */
export function puedeIncluir(fila: FilaVistaVenta): boolean {
  if (!seEnviaARevisar(fila.pegada) || !fila.revision) return false;
  const e = fila.revision.estado;
  return e === 'nueva' || e === 'cambia_abono' || e === 'repetida_en_lo_pegado';
}

/** Estado que se muestra en la tabla: error local, sin stock o el de la revisión. */
export function estadoMostrado(fila: FilaVistaVenta): EstadoFilaVenta | 'sin_stock' {
  if (!seEnviaARevisar(fila.pegada) || !fila.revision) return 'error';
  return fila.errorStock !== null ? 'sin_stock' : fila.revision.estado;
}

/** Al menos una fila incluida y ninguna incluida inválida o sin stock. */
export function puedeConfirmar(filas: FilaVistaVenta[]): boolean {
  const incluidas = filas.filter((f) => f.incluir);
  return incluidas.length > 0 && incluidas.every((f) => puedeIncluir(f) && f.errorStock === null);
}

/** Solo se llama con filas que pasaron `seEnviaARevisar`. */
export function aFilaImport(p: FilaVentaPegada): FilaVentaImport {
  return {
    fecha: p.fecha as string,
    cliente: p.cliente,
    celular: p.celular || undefined,
    marca: p.marca as string,
    modelo: p.modelo.trim(),
    estilo: p.estilo,
    precioVenta: p.precioVenta as number,
    costoProducto: p.costoProducto,
    costoEnvio: p.costoEnvio,
    abono: p.abono,
    fuente: p.fuente || null,
    estado: p.estado,
  };
}

/** Las filas que se envían a revisar, en el orden en que se envían. */
export function filasParaRevisar(pegadas: FilaVentaPegada[]): FilaVentaImport[] {
  return pegadas.filter(seEnviaARevisar).map(aFilaImport);
}

/**
 * Lo que recibe la confirmación: EXACTAMENTE las filas enviadas a revisar (mismo orden)
 * y los índices, dentro de esa lista, de las incluidas.
 */
export function datosParaImportar(filas: FilaVistaVenta[]): { filas: FilaVentaImport[]; incluidas: number[] } {
  const enviadas: FilaVentaImport[] = [];
  const incluidas: number[] = [];
  for (const f of filas) {
    if (!seEnviaARevisar(f.pegada)) continue;
    if (f.incluir) incluidas.push(enviadas.length);
    enviadas.push(aFilaImport(f.pegada));
  }
  return { filas: enviadas, incluidas };
}

const normalizarNombre = (n: string) => normalizarEstilo(n).replace(/\s+/g, ' ');

const clave = (p: FilaVentaPegada) =>
  `${normalizarNombre(p.marca ?? '')}|${normalizarNombre(p.modelo)}|${normalizarEstilo(p.estilo)}`;

const consumeStock = (f: FilaVistaVenta) =>
  f.incluir && (f.revision?.estado === 'nueva' || f.revision?.estado === 'repetida_en_lo_pegado');

/** Línea → mensaje, para las filas incluidas que crean venta de una variante sin stock suficiente. */
export function erroresDeStock(filas: FilaVistaVenta[], inventario: ItemInventario[]): Map<number, string> {
  const grupos = new Map<string, FilaVistaVenta[]>();
  for (const f of filas) {
    if (!consumeStock(f)) continue;
    const k = clave(f.pegada);
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  const errores = new Map<number, string>();
  for (const grupo of grupos.values()) {
    const p = grupo[0].pegada;
    const marca = normalizarNombre(p.marca ?? '');
    const modelo = normalizarNombre(p.modelo);
    const hay = inventario
      .filter(
        (i) =>
          normalizarNombre(i.modelo) === modelo &&
          mismoEstilo(i.estilo, p.estilo) &&
          (i.marca === null || normalizarNombre(i.marca) === marca),
      )
      .reduce((suma, i) => suma + i.stock, 0);
    if (grupo.length <= hay) continue;
    const msg = `Sin stock suficiente de ${p.marca} ${p.modelo.trim()} (${p.estilo}): hay ${hay}, se venden ${grupo.length}.`;
    for (const f of grupo) errores.set(f.pegada.linea, msg);
  }
  return errores;
}

/** Recalcula `errorStock` de todas las filas según lo incluido. */
export function conErroresDeStock(filas: FilaVistaVenta[], inventario: ItemInventario[]): FilaVistaVenta[] {
  const errores = erroresDeStock(filas, inventario);
  return filas.map((f) => ({ ...f, errorStock: errores.get(f.pegada.linea) ?? null }));
}

/** Une lo pegado con la revisión del servidor (`revisiones` alineadas a lo enviado). El stock se evalúa al mostrar. */
export function construirVista(pegadas: FilaVentaPegada[], revisiones: RevisionFilaVenta[]): FilaVistaVenta[] {
  const porIndice = new Map(revisiones.map((r) => [r.indice, r]));
  let enviadas = 0;
  return pegadas.map((pegada) => {
    const revision = seEnviaARevisar(pegada) ? (porIndice.get(enviadas++) ?? null) : null;
    const base = { pegada, revision, incluir: false, errorStock: null };
    return { ...base, incluir: puedeIncluir(base) && inclusionInicial(revision?.estado ?? 'error_local') };
  });
}

/** Con inventario calcula los errores de stock; sin él no inventa ninguno. */
export function vistaConStock(filas: FilaVistaVenta[], inventario: ItemInventario[] | null): FilaVistaVenta[] {
  return inventario ? conErroresDeStock(filas, inventario) : filas;
}

/** Aviso mientras no se pueda comprobar el stock; null si el inventario está listo. */
export function mensajeInventario(cargado: boolean, fallo: boolean): string | null {
  if (cargado) return null;
  return fallo
    ? 'No se pudo cargar el inventario: no se puede comprobar el stock.'
    : 'Cargando inventario…';
}

const mismoContenido = (a: FilaVentaPegada, b: FilaVentaPegada) =>
  JSON.stringify(aFilaImport(a)) === JSON.stringify(aFilaImport(b));

/**
 * Al volver a revisar, conserva la casilla solo si es la misma fila: misma línea, mismo contenido
 * y mismo estado. Otra fila en esa línea usa la inclusión por defecto.
 */
export function conservarInclusion(anteriores: FilaVistaVenta[], nuevas: FilaVistaVenta[]): FilaVistaVenta[] {
  const previas = new Map(anteriores.map((f) => [f.pegada.linea, f]));
  return nuevas.map((n) => {
    const a = previas.get(n.pegada.linea);
    if (a && puedeIncluir(n) && a.revision?.estado === n.revision?.estado && mismoContenido(a.pegada, n.pegada)) {
      return { ...n, incluir: a.incluir };
    }
    return n;
  });
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function contarIncluidas(filas: FilaVistaVenta[]) {
  const incluidas = filas.filter((f) => f.incluir);
  const abonos = incluidas.filter((f) => f.revision?.estado === 'cambia_abono').length;
  return { ventas: incluidas.length - abonos, abonos };
}

export function textoBotonImportar(filas: FilaVistaVenta[]): string {
  const { ventas, abonos } = contarIncluidas(filas);
  if (ventas === 0 && abonos > 0) return `Actualizar ${plural(abonos, 'abono', 'abonos')}`;
  const partes = [`Importar ${plural(ventas, 'venta', 'ventas')}`];
  if (abonos > 0) partes.push(`actualizar ${plural(abonos, 'abono', 'abonos')}`);
  return partes.join(' · ');
}

/** "N ventas creadas · M abonos actualizados"; omite la parte en 0. */
export function textoResultado(creadas: number, actualizadas: number): string {
  const partes: string[] = [];
  if (creadas > 0) partes.push(`${plural(creadas, 'venta creada', 'ventas creadas')}`);
  if (actualizadas > 0) partes.push(`${plural(actualizadas, 'abono actualizado', 'abonos actualizados')}`);
  return partes.join(' · ');
}
