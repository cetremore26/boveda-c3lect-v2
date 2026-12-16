// Lectura del texto copiado desde Excel (celdas separadas por tabulador,
// filas por salto de línea). Módulo puro: no toca la red ni el DOM.

export interface FilaCompraPegada {
  linea: number;
  fecha: string | null;
  marca: string | null;
  modelo: string;
  /** Texto de la celda Modelo tal como vino (con la marca delante), para volver a separarla. */
  textoModelo: string;
  estilo: string;
  cantidad: number | null;
  costoUnitario: number | null;
  categoria: string;
  errores: string[];
  avisos: string[];
}

export interface FilaPrecioPegada {
  linea: number;
  marca: string | null;
  modelo: string;
  estilo: string;
  costoUnitario: number | null;
  costoAdicional: number | null;
  precioPublico: number | null;
  precioCierre: number | null;
  errores: string[];
}

export interface FilaVentaPegada {
  linea: number;
  fecha: string | null;
  cliente: string;
  celular: string;
  /** Texto de la celda Producto tal como vino (con la marca delante). */
  textoProducto: string;
  marca: string | null;
  modelo: string;
  estilo: string;
  precioVenta: number | null;
  costoProducto: number | null;
  costoEnvio: number;
  abono: number;
  fuente: string;
  estado: string;
  errores: string[];
}

const COLUMNAS_COMPRA = 7;
// Ventas: Fecha..Estado (13); Ganancia/Saldo, la columna en 0 y Categoría se ignoran.
const COLUMNAS_VENTA = 13;
// Ganancia (la 8.ª columna) es opcional y se ignora.
const COLUMNAS_PRECIO = 7;

/** Pesos enteros: "$ 254.000" → 254000. null = sin valor; NaN = mal escrito. */
export function parseDinero(celda: string): number | null {
  const t = celda.trim();
  if (t === '' || /^\$?\s*-+$/.test(t)) return null;
  const m = /^\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)$/.exec(t);
  if (!m) return Number.NaN;
  return Number(m[1].replace(/\./g, ''));
}

/** "26/10/2026" → "2026-10-26"; null si el formato o la fecha no son válidos. */
export function parseFechaDMY(celda: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(celda.trim());
  if (!m) return null;
  const d = Number(m[1]);
  const mes = Number(m[2]);
  const a = Number(m[3]);
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${a}-${dos(mes)}-${dos(d)}`;
}

const colapsar = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Separa la marca (la más larga que coincida al inicio) del resto del texto. */
export function separarMarca(
  texto: string,
  marcas: string[],
): { marca: string | null; modelo: string } {
  const limpio = colapsar(texto);
  const bajo = limpio.toLowerCase();
  let mejor: string | null = null;
  for (const marca of marcas) {
    const m = colapsar(marca);
    if (m === '') continue;
    const mb = m.toLowerCase();
    const coincide = bajo === mb || bajo.startsWith(mb + ' ');
    if (coincide && (mejor === null || m.length > colapsar(mejor).length)) mejor = marca;
  }
  if (mejor === null) return { marca: null, modelo: limpio };
  return { marca: mejor, modelo: limpio.slice(colapsar(mejor).length).trim() };
}

interface LineaPegada {
  linea: number;
  celdas: string[];
}

function lineasNoVacias(texto: string): LineaPegada[] {
  const salida: LineaPegada[] = [];
  texto.split(/\r\n|\r|\n/).forEach((crudo, i) => {
    if (crudo.trim() === '') return;
    salida.push({ linea: i + 1, celdas: crudo.split('\t').map((c) => c.trim()) });
  });
  return salida;
}

function entero(celda: string): number | null {
  return /^\d+$/.test(celda) && Number(celda) > 0 ? Number(celda) : null;
}

export function parseFilasCompra(texto: string, marcas: string[]): FilaCompraPegada[] {
  const lineas = lineasNoVacias(texto);
  // La fila de títulos: la primera no vacía, si su primera celda no es una fecha.
  // Si trae dígitos (p. ej. una fecha mal escrita) se trata como dato para que
  // el error se vea y la fila no desaparezca en silencio.
  const primera = lineas[0]?.celdas[0] ?? '';
  if (lineas.length > 0 && primera !== '' && parseFechaDMY(primera) === null && !/\d/.test(primera)) lineas.shift();

  return lineas.map(({ linea, celdas }) => {
    const errores: string[] = [];
    const avisos: string[] = [];
    if (celdas.length < COLUMNAS_COMPRA) {
      errores.push(`Faltan columnas: se esperaban ${COLUMNAS_COMPRA} y hay ${celdas.length}.`);
    }
    const c = (i: number) => celdas[i] ?? '';

    const fecha = parseFechaDMY(c(0));
    if (fecha === null) errores.push('Fecha inválida (usar dd/mm/aaaa).');

    const { marca, modelo } = separarMarca(c(1), marcas);

    const cantidad = entero(c(3));
    if (cantidad === null) errores.push('Cantidad inválida.');

    const unitario = parseDinero(c(4));
    const costoUnitario = unitario === null || Number.isNaN(unitario) ? null : unitario;
    if (costoUnitario === null) errores.push('Costo unitario inválido.');

    const total = parseDinero(c(5));
    if (
      cantidad !== null &&
      costoUnitario !== null &&
      total !== null &&
      !Number.isNaN(total) &&
      total !== cantidad * costoUnitario
    ) {
      avisos.push('Costo total no coincide con cantidad × costo unitario.');
    }

    return {
      linea,
      fecha,
      marca,
      modelo,
      textoModelo: c(1),
      estilo: c(2),
      cantidad,
      costoUnitario,
      categoria: c(6),
      errores,
      avisos,
    };
  });
}

export function parseFilasPrecio(texto: string, marcas: string[]): FilaPrecioPegada[] {
  const lineas = lineasNoVacias(texto).filter(
    (l, i) => !(i === 0 && (l.celdas[0] ?? '').toLowerCase() === 'modelo'),
  );

  return lineas.map(({ linea, celdas }) => {
    const errores: string[] = [];
    const c = (i: number) => celdas[i] ?? '';
    if (celdas.length < COLUMNAS_PRECIO) {
      errores.push(`Faltan columnas: se esperaban ${COLUMNAS_PRECIO} y hay ${celdas.length}.`);
    }
    const dinero = (i: number, nombre: string): number | null => {
      const v = parseDinero(c(i));
      if (v !== null && Number.isNaN(v)) {
        errores.push(`${nombre} inválido.`);
        return null;
      }
      return v;
    };
    const { marca, modelo } = separarMarca(c(0), marcas);
    return {
      linea,
      marca,
      modelo,
      estilo: c(1),
      costoUnitario: dinero(2, 'Costo unitario'),
      costoAdicional: dinero(3, 'Costo adicional'),
      precioPublico: dinero(5, 'Precio público'),
      precioCierre: dinero(6, 'Precio cierre'),
      errores,
    };
  });
}

export function parseFilasVenta(texto: string, marcas: string[]): FilaVentaPegada[] {
  const lineas = lineasNoVacias(texto);
  // Misma detección de títulos que en compras.
  const primera = lineas[0]?.celdas[0] ?? '';
  if (lineas.length > 0 && primera !== '' && parseFechaDMY(primera) === null && !/\d/.test(primera)) lineas.shift();

  return lineas.map(({ linea, celdas }) => {
    const errores: string[] = [];
    const c = (i: number) => celdas[i] ?? '';
    if (celdas.length < COLUMNAS_VENTA) {
      errores.push(`Faltan columnas: se esperaban ${COLUMNAS_VENTA} y hay ${celdas.length}.`);
    }

    const fecha = parseFechaDMY(c(0));
    if (fecha === null) errores.push('Fecha inválida (usar dd/mm/aaaa).');

    const { marca, modelo } = separarMarca(c(3), marcas);
    if (marca === null) errores.push('Marca desconocida: importa primero la compra.');

    // null = vacío; mal escrito va a errores.
    const dinero = (i: number, nombre: string): number | null => {
      const v = parseDinero(c(i));
      if (v !== null && Number.isNaN(v)) {
        errores.push(`${nombre} inválido.`);
        return null;
      }
      return v;
    };
    const precioVenta = dinero(5, 'Precio de venta');
    if (precioVenta === null && !errores.includes('Precio de venta inválido.')) {
      errores.push('Precio de venta inválido.');
    }
    const costoProducto = dinero(6, 'Costo producto');
    const costoEnvio = dinero(7, 'Costo envío') ?? 0;
    const abono = dinero(8, 'Abono') ?? 0;

    return {
      linea,
      fecha,
      cliente: c(1),
      celular: c(2).replace(/\D/g, ''),
      textoProducto: c(3),
      marca,
      modelo,
      estilo: c(4),
      precioVenta,
      costoProducto,
      costoEnvio,
      abono,
      fuente: c(11),
      estado: c(12),
      errores,
    };
  });
}
