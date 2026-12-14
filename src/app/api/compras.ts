import { api } from './client';

export interface Compra {
  id: string;
  fecha: string;
  marca: string;
  modelo: string;
  /** '' = sin estilo. */
  estilo: string;
  cantidad: number;
  costoUnitario: number;
  costoTotal: number;
  categoria: string;
}

export interface DatosCompra {
  fecha: string;
  marca: string;
  modelo: string;
  estilo?: string;
  /**
   * De qué estilo son las unidades que el modelo ya tenía sin estilo; se envía al
   * registrar un estilo nuevo en un modelo con stock sin estilo. No se guarda en la compra.
   */
  estiloExistente?: string;
  cantidad: number;
  costoUnitario: number;
  categoria: string;
}

/** Fila pegada desde el Excel; la fecha va en YYYY-MM-DD. */
export interface FilaCompraImport {
  fecha: string;
  marca: string;
  modelo: string;
  estilo: string;
  cantidad: number;
  costoUnitario: number;
  categoria: string;
}

export type EstadoFilaCompra = 'nueva' | 'repetida' | 'repetida_en_lo_pegado' | 'error';

export interface RevisionFilaCompra {
  /** Posición de la fila en lo enviado. */
  indice: number;
  estado: EstadoFilaCompra;
  mensajes: string[];
}

// El listado paginado de compras sale de metrics (ver metricsApi.compras).
export const comprasApi = {
  async crear(compra: DatosCompra) {
    await api.post('/compras', compra);
  },

  async actualizar(id: string, cambios: Partial<DatosCompra>) {
    await api.put(`/compras/${id}`, cambios);
  },

  async revisarImportacion(filas: FilaCompraImport[]) {
    const { data } = await api.post<{ filas: RevisionFilaCompra[] }>(
      '/compras/importar/revisar',
      { filas },
    );
    return data.filas;
  },

  /** Devuelve cuántas compras se importaron. */
  async importar(filas: FilaCompraImport[]) {
    const { data } = await api.post<{ importadas: number }>('/compras/importar', { filas });
    return data.importadas;
  },
};
