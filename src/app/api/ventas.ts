import { api } from './client';

export interface Venta {
  id: string;
  fecha: string;
  cliente: string;
  celular: string | null;
  marca: string;
  modelo: string;
  estilo: string | null;
  precioVenta: number;
  costoProducto: number;
  costoEnvio: number;
  abono: number;
  saldoPendiente: number;
  gananciaNeta: number | null;
  fuente: string | null;
  estado: string;
  // Presente cuando la venta nació de un pedido de la plataforma.
  orderId?: string | null;
}

export interface DatosVenta {
  fecha: string;
  cliente: string;
  celular?: string;
  marca: string;
  modelo: string;
  estilo?: string;
  precioVenta: number;
  costoProducto: number;
  costoEnvio: number;
  abono: number;
  fuente?: string;
  estado: string;
}

/** Fila pegada desde el Excel; la fecha va en YYYY-MM-DD. */
export interface FilaVentaImport {
  fecha: string;
  cliente: string;
  celular?: string;
  marca: string;
  modelo: string;
  estilo: string;
  precioVenta: number;
  costoProducto?: number | null;
  costoEnvio: number;
  abono: number;
  fuente?: string | null;
  estado: string;
}

export type EstadoFilaVenta =
  | 'nueva'
  | 'cambia_abono'
  | 'repetida'
  | 'repetida_en_lo_pegado'
  | 'error';

/** Cambio de abono propuesto para una venta ya registrada. */
export interface CambioAbono {
  ventaId: string;
  abonoAntes: number;
  abonoDespues: number;
  estadoAntes: string;
  estadoDespues: string;
}

export interface RevisionFilaVenta {
  /** Posición de la fila en lo enviado. */
  indice: number;
  estado: EstadoFilaVenta;
  mensajes: string[];
  avisos: string[];
  costoProducto: number | null;
  estadoFinal: string | null;
  cambio: CambioAbono | null;
}

// El listado paginado de ventas sale de metrics (ver metricsApi.ventas).
export const ventasApi = {
  async crear(venta: DatosVenta) {
    await api.post('/ventas', venta);
  },

  async actualizar(id: string, cambios: Partial<DatosVenta>) {
    await api.put(`/ventas/${id}`, cambios);
  },

  async eliminar(id: string) {
    await api.delete(`/ventas/${id}`);
  },

  async revisarImportacion(filas: FilaVentaImport[]) {
    const { data } = await api.post<{ filas: RevisionFilaVenta[] }>(
      '/ventas/importar/revisar',
      { filas },
    );
    return data.filas;
  },

  /** `incluidas` son los índices (base 0) de `filas` que se registran. */
  async importar(filas: FilaVentaImport[], incluidas: number[]) {
    const { data } = await api.post<{ creadas: number; actualizadas: number }>(
      '/ventas/importar',
      { filas, incluidas },
    );
    return data;
  },
};
