import type { ItemInventario } from '../api/inventario';

// Reglas puras de estilo para los formularios de compras/ventas y el inventario.
// Se normaliza igual que el backend y la vista del catálogo: solo trim y sin
// distinguir mayúsculas (los espacios internos cuentan); el estilo se guarda y
// se envía tal como se escribió, recortado.

export const normalizarEstilo = (estilo: string) => estilo.trim().toLowerCase();

export const mismoEstilo = (a: string, b: string) => normalizarEstilo(a) === normalizarEstilo(b);

/** Nombre de producto para comparar nombres (no estilos): también colapsa espacios internos. */
const normalizarNombre = (nombre: string) => normalizarEstilo(nombre).replace(/\s+/g, ' ');

/** Une listas de estilos sin repetir (sin distinguir mayúsculas) ni vacíos; gana la primera grafía. */
function unicos(estilos: string[]): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const e of estilos) {
    const clave = normalizarEstilo(e);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    resultado.push(e.trim());
  }
  return resultado;
}

/**
 * Estilos del catálogo para "Marca Modelo" (el nombre del producto es marca + modelo).
 * "N/A" (perfumes importados de la planilla) no es un estilo, igual que en la vista.
 */
export function estilosDelCatalogo(
  marca: string,
  modelo: string,
  productos: { nombre: string; estilo: string }[],
): string[] {
  const nombre = normalizarNombre(`${marca} ${modelo}`);
  return unicos(
    productos
      .filter((p) => normalizarNombre(p.nombre) === nombre && normalizarEstilo(p.estilo) !== 'n/a')
      .map((p) => p.estilo),
  );
}

export function filasDeModelo(modelo: string, inventario: ItemInventario[]): ItemInventario[] {
  const clave = normalizarEstilo(modelo);
  return inventario.filter((i) => normalizarEstilo(i.modelo) === clave);
}

/** Un modelo está desglosado si alguna de sus filas tiene estilo. */
export function modeloDesglosado(modelo: string, inventario: ItemInventario[]): boolean {
  return filasDeModelo(modelo, inventario).some((i) => normalizarEstilo(i.estilo) !== '');
}

/** Los accesorios son lo único que no lleva estilo (igual que el backend). */
export const esAccesorio = (categoria: string) => categoria === 'Accesorio';

/**
 * Estilos para elegir en una compra: los del inventario del modelo más los del catálogo.
 * Toda compra lleva estilo salvo los accesorios, que nunca lo llevan.
 */
export function opcionesEstiloCompra(
  marca: string,
  modelo: string,
  inventario: ItemInventario[],
  productos: { nombre: string; estilo: string }[],
  categoria: string,
): { opciones: string[]; permiteSinEstilo: boolean } {
  if (esAccesorio(categoria)) return { opciones: [], permiteSinEstilo: true };
  const filas = filasDeModelo(modelo, inventario);
  return {
    opciones: unicos([...filas.map((i) => i.estilo), ...estilosDelCatalogo(marca, modelo, productos)]),
    permiteSinEstilo: false,
  };
}

export function esEstiloNuevo(estilo: string, conocidos: string[]): boolean {
  return !conocidos.some((c) => mismoEstilo(c, estilo));
}

/** Aviso de confirmación si la compra crea un estilo que aún no existe; si no, null. */
export function avisoEstiloNuevo(
  marca: string,
  modelo: string,
  estilo: string,
  inventario: ItemInventario[],
  productos: { nombre: string; estilo: string }[],
  categoria: string,
): string | null {
  const texto = estilo.trim();
  if (!texto || esAccesorio(categoria)) return null;
  const { opciones } = opcionesEstiloCompra(marca, modelo, inventario, productos, categoria);
  if (!esEstiloNuevo(texto, opciones)) return null;
  return `Se creará un borrador nuevo en el catálogo para el estilo "${texto}".`;
}

/**
 * Compra sin estilo de un modelo que ya está desglosado por estilo: su stock ya se
 * repartió, así que al editarla el estilo queda bloqueado (el backend rechaza moverla).
 */
export function compraAnteriorAlDesglose(
  compra: { modelo: string; estilo: string },
  inventario: ItemInventario[],
): boolean {
  return normalizarEstilo(compra.estilo) === '' && modeloDesglosado(compra.modelo, inventario);
}

export interface PreguntaEstiloExistente {
  /** Unidades sin estilo que quedarían en el inventario. */
  unidades: number;
  /** Estilos del catálogo para elegir (además de escribir uno nuevo). */
  opciones: string[];
  /** Estilo propuesto: el único del catálogo, si solo hay uno; si no, ''. */
  preseleccion: string;
}

/**
 * Si la compra trae un estilo y el modelo tiene unidades sin estilo (datos de antes de que
 * todo llevara estilo), hay que decir de qué estilo son esas unidades (`estiloExistente`):
 * el backend no deja un modelo con stock sin estilo y stock por estilo a la vez. `unidadesQueSalen`: al editar una compra sin estilo
 * del mismo modelo, sus unidades salen de esa fila antes de entrar en la del estilo.
 */
export function preguntaEstiloExistente(
  marca: string,
  modelo: string,
  estilo: string,
  inventario: ItemInventario[],
  productos: { nombre: string; estilo: string }[],
  unidadesQueSalen = 0,
): PreguntaEstiloExistente | null {
  if (!estilo.trim()) return null;
  const sinEstilo = filasDeModelo(modelo, inventario)
    .filter((i) => normalizarEstilo(i.estilo) === '')
    .reduce((s, i) => s + i.stock, 0);
  const unidades = sinEstilo - unidadesQueSalen;
  if (unidades <= 0) return null;
  const opciones = estilosDelCatalogo(marca, modelo, productos);
  return { unidades, opciones, preseleccion: opciones.length === 1 ? opciones[0] : '' };
}

export function textoPreguntaEstiloExistente(unidades: number): string {
  return unidades === 1
    ? '¿De qué estilo es la unidad que ya tienes?'
    : `¿De qué estilo son las ${unidades} unidades que ya tienes?`;
}

/**
 * Al editar: si la compra original no tenía estilo y sigue en el mismo modelo, el backend
 * saca primero sus unidades de la fila sin estilo; esas ya no hay que asignarlas.
 */
export function unidadesQueSalenAlEditar(
  original: { modelo: string; estilo: string; cantidad: number } | null,
  modeloActual: string,
): number {
  if (!original || normalizarEstilo(original.estilo) !== '') return 0;
  return normalizarEstilo(original.modelo) === normalizarEstilo(modeloActual) ? original.cantidad : 0;
}

/** Estilo existente a enviar: lo elegido o escrito (recortado) o, si no hay nada, la preselección. */
export function resolverEstiloExistente(pregunta: PreguntaEstiloExistente, escrito: string): string {
  return escrito.trim() || pregunta.preseleccion;
}

/** Opciones del selector de estilo incluyendo el valor actual si no coincide exactamente con ninguna. */
export function opcionesEstiloConActual(opciones: string[], actual: string): string[] {
  if (!actual || opciones.includes(actual)) return opciones;
  return [actual, ...opciones];
}
