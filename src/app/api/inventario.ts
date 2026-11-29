import { api } from './client';

export interface ItemInventario {
  id: string;
  marca: string | null;
  modelo: string;
  /** '' = sin estilo: dato de antes de que todo llevara estilo, a corregir. */
  estilo: string;
  stock: number;
  costoUnitario: number;
  categoria: string;
  capitalItem: number;
}

/**
 * Producto del catálogo sin fila de inventario para su modelo y estilo:
 * - `no-rastreado`: una venta web no descontaría stock ni registraría la venta;
 * - `falta-estilo`: el modelo está en inventario pero no ese estilo (el pedido se rechaza).
 */
export interface ProductoSinConectar {
  id: string;
  motivo: 'no-rastreado' | 'falta-estilo';
}

export const inventarioApi = {
  async productosSinConectar(signal?: AbortSignal) {
    const { data } = await api.get<ProductoSinConectar[]>('/inventario/productos-sin-conectar', {
      signal,
    });
    return data;
  },

  async listar(signal?: AbortSignal) {
    const { data } = await api.get<ItemInventario[]>('/inventario', {
      signal,
    });
    return data;
  },

  /**
   * Recalcula el stock de cada variante (modelo, estilo) desde compras y ventas
   * históricas. `seeded`: variantes que quedaron; `modelos`: modelos con compras.
   * Si el histórico no cuadra, el backend responde 400 con la lista de problemas.
   */
  async recalcular() {
    const { data } = await api.post<{ seeded: number; modelos: string[] }>(
      '/inventario/seed',
    );
    return data;
  },
};
