import type { ItemInventario } from '../api/inventario';

// Reglas puras de estilo para los formularios de compras/ventas y el inventario.
// Se normaliza igual que el backend: trim y sin distinguir mayúsculas; el estilo
// se guarda tal como se escribió.

/** Recorta y colapsa espacios internos. */
const limpiar = (s: string) => s.trim().replace(/\s+/g, ' ');

export const normalizarEstilo = (estilo: string) => limpiar(estilo).toLowerCase();

export const mismoEstilo = (a: string, b: string) => normalizarEstilo(a) === normalizarEstilo(b);

/** Une listas de estilos sin repetir (sin distinguir mayúsculas) ni vacíos; gana la primera grafía. */
function unicos(estilos: string[]): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const e of estilos) {
    const clave = normalizarEstilo(e);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    resultado.push(limpiar(e));
  }
  return resultado;
}

/** Estilos del catálogo para "Marca Modelo" (el nombre del producto es marca + modelo). */
export function estilosDelCatalogo(
  marca: string,
  modelo: string,
  productos: { nombre: string; estilo: string }[],
): string[] {
  const nombre = normalizarEstilo(`${marca} ${modelo}`);
  return unicos(productos.filter((p) => normalizarEstilo(p.nombre) === nombre).map((p) => p.estilo));
}

export function filasDeModelo(modelo: string, inventario: ItemInventario[]): ItemInventario[] {
  const clave = normalizarEstilo(modelo);
  return inventario.filter((i) => normalizarEstilo(i.modelo) === clave);
}

/** Un modelo está desglosado si alguna de sus filas tiene estilo. */
export function modeloDesglosado(modelo: string, inventario: ItemInventario[]): boolean {
  return filasDeModelo(modelo, inventario).some((i) => normalizarEstilo(i.estilo) !== '');
}

export function opcionesEstiloCompra(
  marca: string,
  modelo: string,
  inventario: ItemInventario[],
  productos: { nombre: string; estilo: string }[],
): { opciones: string[]; permiteSinEstilo: boolean } {
  const filas = filasDeModelo(modelo, inventario);
  const catalogo = estilosDelCatalogo(marca, modelo, productos);
  if (filas.length === 0) {
    return { opciones: catalogo, permiteSinEstilo: catalogo.length <= 1 };
  }
  if (!modeloDesglosado(modelo, inventario)) {
    return { opciones: [], permiteSinEstilo: true };
  }
  return {
    opciones: unicos([...filas.map((i) => i.estilo), ...catalogo]),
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
): string | null {
  const texto = limpiar(estilo);
  if (!texto) return null;
  const { opciones } = opcionesEstiloCompra(marca, modelo, inventario, productos);
  if (!esEstiloNuevo(texto, opciones)) return null;
  return `Se creará un borrador nuevo en el catálogo para el estilo "${texto}".`;
}

/** Opciones del selector de estilo incluyendo el valor actual si no coincide exactamente con ninguna. */
export function opcionesEstiloConActual(opciones: string[], actual: string): string[] {
  if (!actual || opciones.includes(actual)) return opciones;
  return [actual, ...opciones];
}
