// Estado de la importación de compras: qué filas se pueden incluir y si se
// puede confirmar. Módulo puro: no toca la red ni el DOM.
import type { EstadoFilaCompra, FilaCompraImport, RevisionFilaCompra } from '../../api/compras';
import type { ItemInventario } from '../../api/inventario';
import { estiloValido, mismoEstilo, normalizarEstilo } from '../estilos';
import { separarMarca, type FilaCompraPegada } from './parse-excel';

export const MAX_FILAS_IMPORTAR = 200;

/** Error con un mensaje ya listo para mostrar al admin (no viene de la API). */
export class ErrorImportacion extends Error {}

export interface FilaVistaCompra {
  pegada: FilaCompraPegada;
  /** null = la fila no se envió a revisar (error local o sin marca). */
  revision: RevisionFilaCompra | null;
  incluir: boolean;
}

/** Solo las filas nuevas vienen marcadas. */
export function inclusionInicial(estado: EstadoFilaCompra | 'sin_marca' | 'error_local'): boolean {
  return estado === 'nueva';
}

/** Una fila con error local, sin marca o sin modelo no se envía a revisar. */
export function seEnviaARevisar(p: FilaCompraPegada): boolean {
  return p.errores.length === 0 && !!p.marca && p.modelo.trim() !== '';
}

/** false para repetidas, con error, con error local, sin marca o sin revisar. */
export function puedeIncluir(fila: FilaVistaCompra): boolean {
  if (!seEnviaARevisar(fila.pegada) || !fila.revision) return false;
  return fila.revision.estado === 'nueva' || fila.revision.estado === 'repetida_en_lo_pegado';
}

/** Al menos una fila incluida y ninguna incluida inválida. */
export function puedeConfirmar(filas: FilaVistaCompra[]): boolean {
  const incluidas = filas.filter((f) => f.incluir);
  return incluidas.length > 0 && incluidas.every(puedeIncluir);
}

/** Solo se llama con filas que pasaron `seEnviaARevisar`. */
export function aFilaImport(p: FilaCompraPegada): FilaCompraImport {
  return {
    fecha: p.fecha as string,
    marca: p.marca as string,
    modelo: p.modelo.trim(),
    estilo: p.estilo,
    cantidad: p.cantidad as number,
    costoUnitario: p.costoUnitario as number,
    categoria: p.categoria,
  };
}

/** Filas a enviar y la posición de cada una en lo pegado (el `indice` de la revisión apunta a `enviadas`). */
export function filasParaRevisar(pegadas: FilaCompraPegada[]) {
  const enviadas: FilaCompraImport[] = [];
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
  pegadas: FilaCompraPegada[],
  posiciones: number[],
  revisiones: RevisionFilaCompra[],
): FilaVistaCompra[] {
  const porPosicion = new Map<number, RevisionFilaCompra>();
  for (const r of revisiones) {
    const pos = posiciones[r.indice];
    if (pos !== undefined) porPosicion.set(pos, r);
  }
  return pegadas.map((pegada, i) => {
    const revision = porPosicion.get(i) ?? null;
    const base = { pegada, revision, incluir: false };
    return { ...base, incluir: puedeIncluir(base) && inclusionInicial(revision?.estado ?? 'error') };
  });
}

/** Al volver a revisar, conserva la casilla de las filas (por línea) que siguen incluibles con el mismo estado. */
export function conservarInclusion(anteriores: FilaVistaCompra[], nuevas: FilaVistaCompra[]): FilaVistaCompra[] {
  const previas = new Map(anteriores.map((f) => [f.pegada.linea, f]));
  return nuevas.map((n) => {
    const a = previas.get(n.pegada.linea);
    if (a && puedeIncluir(n) && a.revision?.estado === n.revision?.estado) return { ...n, incluir: a.incluir };
    return n;
  });
}

const AVISO_ESTILO_NUEVO = 'Estilo nuevo para este modelo: revisa que esté bien escrito.';

/**
 * Aviso (no bloquea) si el modelo ya está en el inventario y el estilo de la fila no:
 * un estilo mal escrito crearía en silencio otra variante. Un modelo del inventario
 * sin marca cuenta por el modelo.
 */
export function avisoEstiloNuevoImportado(p: FilaCompraPegada, inventario: ItemInventario[]): string | null {
  if (!seEnviaARevisar(p) || !estiloValido(p.estilo)) return null;
  const marca = normalizarEstilo(p.marca);
  const modelo = normalizarEstilo(p.modelo);
  const delModelo = inventario.filter(
    (i) => normalizarEstilo(i.modelo) === modelo && (i.marca === null || normalizarEstilo(i.marca) === marca),
  );
  if (delModelo.length === 0 || delModelo.some((i) => mismoEstilo(i.estilo, p.estilo))) return null;
  return AVISO_ESTILO_NUEVO;
}

/** Marca y modelo que el admin dejó en una fila sin marca. */
export interface EdicionCompra { marca: string | null; modelo: string }

const modeloSinMarca = (texto: string, marca: string | null) => separarMarca(texto, marca ? [marca] : []).modelo;

/** Al elegir la marca se quita del inicio del modelo, salvo que el modelo se haya escrito a mano. */
export function conMarcaElegida(fila: FilaCompraPegada, actual: EdicionCompra, marca: string | null): EdicionCompra {
  const sinTocar = actual.modelo === modeloSinMarca(fila.textoModelo, actual.marca);
  return { marca, modelo: sinTocar ? modeloSinMarca(fila.textoModelo, marca) : actual.modelo };
}

/** Aplica la marca elegida a las demás filas aún sin marca cuyo texto empieza por ella. */
export function propagarMarca(
  base: FilaCompraPegada[],
  ediciones: Record<number, EdicionCompra>,
  marca: string,
): Record<number, EdicionCompra> {
  const salida = { ...ediciones };
  for (const fila of base) {
    const actual = salida[fila.linea] ?? { marca: fila.marca, modelo: fila.modelo };
    if (actual.marca !== null || separarMarca(fila.textoModelo, [marca]).marca === null) continue;
    salida[fila.linea] = conMarcaElegida(fila, actual, marca);
  }
  return salida;
}
