import type { ProductoSinConectar } from '../../api/inventario';

// Productos del catálogo sin fila de inventario para su modelo y estilo (lo calcula el
// backend por el mismo camino que un pedido). Reglas de presentación, sin React.

export type MotivoSinConexion = ProductoSinConectar['motivo'];

export const AVISO_NO_CONECTADO =
  'Este producto no está conectado al inventario: una venta web no descontaría stock ni registraría la venta.';

export const AVISO_FALTA_ESTILO =
  'El modelo de este producto está en inventario, pero no su estilo: una venta web se rechazaría por falta de stock. Revisa que el estilo coincida con el del inventario.';

export function mapaSinConectar(lista: ProductoSinConectar[] | null | undefined): Map<string, MotivoSinConexion> {
  return new Map((lista ?? []).map((p) => [p.id, p.motivo]));
}

/** Aviso completo para el formulario del producto. */
export function avisoSinConexion(motivo: MotivoSinConexion): string {
  return motivo === 'no-rastreado' ? AVISO_NO_CONECTADO : AVISO_FALTA_ESTILO;
}

/** Etiqueta corta para la lista de productos. */
export function etiquetaSinConexion(motivo: MotivoSinConexion): string {
  return motivo === 'no-rastreado' ? 'Sin inventario' : 'Estilo sin inventario';
}
