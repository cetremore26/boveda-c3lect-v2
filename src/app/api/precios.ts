import { api } from './client';

export interface Precio {
  id: string;
  marca: string;
  modelo: string;
  /**
   * Estilo de la variante; '' = fila de antes de los precios por estilo. Falta si
   * responde un backend anterior a los precios por estilo.
   */
  estilo?: string;
  costoUnitario: number;
  costoAdicional: number;
  costoTotal: number;
  precioPublico: number | null;
  precioCierre: number | null;
  gananciaMinima: number | null;
}

export interface DatosPrecio {
  marca: string;
  modelo: string;
  /** Obligatorio: hay una fila de precios por (modelo, estilo). */
  estilo: string;
  costoUnitario: number;
  /** Si se omite, el backend aplica su valor por defecto. */
  costoAdicional?: number;
  precioPublico?: number;
  precioCierre?: number;
}

/** Fila pegada desde el Excel; los precios que vienen vacíos no se tocan. */
export interface FilaPrecioImport {
  marca: string;
  modelo: string;
  estilo: string;
  costoUnitario?: number | null;
  costoAdicional?: number | null;
  precioPublico?: number | null;
  precioCierre?: number | null;
}

export type CampoPrecio = 'costoAdicional' | 'precioPublico' | 'precioCierre';

export interface CambioPrecio {
  campo: CampoPrecio;
  antes: number | null;
  despues: number;
}

export type EstadoFilaPrecio = 'cambia' | 'sin_cambios' | 'sin_compra' | 'error';

export interface RevisionFilaPrecio {
  /** Posición de la fila en lo enviado. */
  indice: number;
  estado: EstadoFilaPrecio;
  mensajes: string[];
  cambios: CambioPrecio[];
  /** Si el costo del Excel difiere del de la app. */
  avisoCostoUnitario: { excel: number; app: number } | null;
  noPublicado: boolean;
}

export const preciosApi = {
  async listar(signal?: AbortSignal) {
    const { data } = await api.get<Precio[]>('/precios', { signal });
    return data;
  },

  /** Valores que el backend aplica si no se indican (p. ej. el costo adicional). */
  async valoresPorDefecto(signal?: AbortSignal) {
    const { data } = await api.get<{ costoAdicional: number }>(
      '/precios/valores-por-defecto',
      { signal },
    );
    return data;
  },

  async crear(precio: DatosPrecio) {
    await api.post('/precios', precio);
  },

  async actualizar(
    id: string,
    cambios: Partial<Omit<DatosPrecio, 'marca' | 'modelo' | 'estilo'>>,
  ) {
    await api.put(`/precios/${id}`, cambios);
  },

  async revisarImportacion(filas: FilaPrecioImport[]) {
    const { data } = await api.post<{ filas: RevisionFilaPrecio[] }>(
      '/precios/importar/revisar',
      { filas },
    );
    return data.filas;
  },

  /** Devuelve cuántos precios se actualizaron. */
  async importar(filas: FilaPrecioImport[]) {
    const { data } = await api.post<{ actualizados: number }>('/precios/importar', { filas });
    return data.actualizados;
  },
};
