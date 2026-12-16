import type { DatosVenta, Venta } from '../../api/ventas';
import type { ItemInventario } from '../../api/inventario';
import type { Precio } from '../../api/precios';
import { hoyLocal } from '../../lib/format';
import { estiloValido, filasDeModelo, mismoEstilo, modeloDesglosado, normalizarEstilo } from '../estilos';

// Estado, constantes y conversiones del formulario de ventas, sin React.

export const ESTADO_VENTA: Record<string, { label: string; color: string }> = {
  Pagado:         { label: 'Pagado',        color: '#22C55E' },
  Abonado:        { label: 'Abonado',       color: '#EAB308' },
  Pendiente:      { label: 'Pendiente',     color: '#EF4444' },
  'Uso Personal': { label: 'Uso Personal',  color: '#6B7280' },
};

export const ESTADOS = ['Pagado', 'Abonado', 'Pendiente', 'Uso Personal'];
export const FUENTES = ['WhatsApp', 'Presencial', 'Referido', 'Instagram', 'Facebook', 'Uso Personal'];
export const CATEGORIAS_FILTRO = [
  { value: 'reloj', label: 'Relojes' },
  { value: 'perfume', label: 'Perfumes' },
  { value: 'accesorio', label: 'Accesorios' },
];

export interface FormState {
  fecha: string;
  cliente: string;
  celular: string;
  marca: string;
  modelo: string;
  estilo: string;
  precioVenta: string;
  costoProducto: string;
  costoEnvio: string;
  abono: string;
  fuente: string;
  estado: string;
}

// Función y no constante: la fecha se calcula al crear o reiniciar el formulario.
export function formVacio(): FormState {
  return {
    fecha: hoyLocal(),
    cliente: '', celular: '', marca: '', modelo: '', estilo: '',
    precioVenta: '', costoProducto: '', costoEnvio: '0',
    abono: '', fuente: '', estado: 'Pagado',
  };
}

// Sugerencia de estado mientras se llena el formulario. El backend tiene la
// regla autoritativa (planVentaUpdate cierra en "Pagado" al completar el abono).
export function recalcEstado(f: FormState): FormState {
  const pv = Number(f.precioVenta);
  const ab = Number(f.abono);
  if (pv > 0) {
    if (ab >= pv) return { ...f, estado: 'Pagado' };
    if (ab > 0)   return { ...f, estado: 'Abonado' };
    return { ...f, estado: 'Pendiente' };
  }
  return f;
}

export function datosDesdeForm(f: FormState): DatosVenta {
  return {
    fecha: f.fecha,
    cliente: f.cliente,
    celular: f.celular || undefined,
    marca: f.marca,
    modelo: f.modelo,
    estilo: f.estilo || undefined,
    precioVenta: Number(f.precioVenta),
    costoProducto: Number(f.costoProducto),
    costoEnvio: Number(f.costoEnvio),
    abono: Number(f.abono),
    fuente: f.fuente || undefined,
    estado: f.estado,
  };
}

export function formDesdeVenta(v: Venta): FormState {
  return {
    fecha: v.fecha.split('T')[0],
    cliente: v.cliente,
    celular: v.celular ?? '',
    marca: v.marca,
    modelo: v.modelo,
    estilo: v.estilo ?? '',
    precioVenta: String(v.precioVenta),
    costoProducto: String(v.costoProducto),
    costoEnvio: String(v.costoEnvio),
    abono: String(v.abono),
    fuente: v.fuente ?? '',
    estado: v.estado,
  };
}

export const MENSAJE_VENTA_DE_PEDIDO =
  'Esta venta viene de un pedido de la plataforma: cancela el pedido en su lugar.';

// El backend rechaza borrar ventas que vienen de un pedido.
export function puedeEliminarVenta(v: Pick<Venta, 'orderId'>): boolean {
  return !v.orderId;
}

const etiquetaStock = (stock: number) => `${stock} ud${stock !== 1 ? 's' : ''}`;

/**
 * Modelo en inventario cuyo stock está todo sin estilo: dato de antes de que todo llevara
 * estilo. El backend no deja venderlo hasta corregir su estilo en inventario.
 */
export function modeloSinEstilo(modelo: string, inventario: ItemInventario[]): boolean {
  const filas = filasDeModelo(modelo, inventario);
  return filas.length > 0 && !modeloDesglosado(modelo, inventario);
}

// Toda venta lleva estilo (igual que el backend).
export function validarEstiloVenta(f: FormState, inventario: ItemInventario[]): string | null {
  if (modeloSinEstilo(f.modelo, inventario)) {
    return `${f.marca} ${f.modelo} tiene stock sin estilo en inventario: corrige su estilo antes de venderlo.`;
  }
  if (!estiloValido(f.estilo)) {
    return `Indica el estilo de ${f.marca} ${f.modelo}.`;
  }
  return null;
}

/**
 * Precio de la variante (marca, modelo, estilo): la fila de ese estilo o, si no hay, la
 * fila sin estilo del modelo (dato de antes de los precios por estilo), igual que el
 * costo que usa el backend para las ventas de pedidos.
 */
export function precioDeVariante(
  precios: Precio[],
  marca: string,
  modelo: string,
  estilo: string,
): Precio | undefined {
  const delModelo = precios.filter((p) => p.modelo === modelo && (!p.marca || p.marca === marca));
  // `p.estilo` puede faltar si responde un backend anterior: cuenta como fila sin estilo.
  return (
    (estiloValido(estilo) ? delModelo.find((p) => mismoEstilo(p.estilo, estilo)) : undefined) ??
    delModelo.find((p) => normalizarEstilo(p.estilo) === '')
  );
}

// Modelos con stock para el selector de venta. Un modelo desglosado sale una
// sola vez, con la suma del stock de sus estilos.
export function opcionesModeloVenta(
  inventario: ItemInventario[],
  marca: string,
): { value: string; label: string }[] {
  const porModelo = new Map<string, { value: string; stock: number }>();
  for (const i of inventario) {
    if (i.stock <= 0 || (marca && i.marca !== marca)) continue;
    // La fila sin estilo de un modelo desglosado no se puede vender.
    if (normalizarEstilo(i.estilo) === '' && modeloDesglosado(i.modelo, inventario)) continue;
    const clave = normalizarEstilo(i.modelo);
    const previo = porModelo.get(clave);
    if (previo) previo.stock += i.stock;
    else porModelo.set(clave, { value: i.modelo, stock: i.stock });
  }
  return [...porModelo.values()].map((m) => ({
    value: m.value,
    label: `${m.value} — ${etiquetaStock(m.stock)}`,
  }));
}

// Estilos con stock de un modelo desglosado; vacío si el modelo no lo está.
export function opcionesEstiloVenta(
  modelo: string,
  inventario: ItemInventario[],
): { value: string; label: string }[] {
  if (!modeloDesglosado(modelo, inventario)) return [];
  return filasDeModelo(modelo, inventario)
    .filter((i) => i.stock > 0 && normalizarEstilo(i.estilo) !== '')
    .map((i) => ({ value: i.estilo, label: `${i.estilo} — ${etiquetaStock(i.stock)}` }));
}
