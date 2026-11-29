import { api } from './client';

export interface ItemInventario {
  id: string;
  marca: string | null;
  modelo: string;
  /** '' = sin estilo (solo accesorios). */
  estilo: string;
  stock: number;
  costoUnitario: number;
  categoria: string;
  capitalItem: number;
}

export const inventarioApi = {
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
