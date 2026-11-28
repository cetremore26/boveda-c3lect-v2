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

// El listado paginado de compras sale de metrics (ver metricsApi.compras).
export const comprasApi = {
  async crear(compra: DatosCompra) {
    await api.post('/compras', compra);
  },

  async actualizar(id: string, cambios: Partial<DatosCompra>) {
    await api.put(`/compras/${id}`, cambios);
  },
};
