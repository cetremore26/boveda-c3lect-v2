import { describe, expect, it } from 'vitest';
import {
  AVISO_FALTA_ESTILO,
  AVISO_NO_CONECTADO,
  avisoSinConexion,
  etiquetaSinConexion,
  mapaSinConectar,
} from './conexion-inventario';

describe('conexion-inventario', () => {
  it('indexa los productos sin conectar por id', () => {
    const mapa = mapaSinConectar([
      { id: 'p-honor', motivo: 'no-rastreado' },
      { id: 'r-rojo', motivo: 'falta-estilo' },
    ]);
    expect(mapa.get('p-honor')).toBe('no-rastreado');
    expect(mapa.get('r-rojo')).toBe('falta-estilo');
    expect(mapa.get('r-ok')).toBeUndefined();
  });

  it('sin datos (cargando o error) no marca nada', () => {
    expect(mapaSinConectar(null).size).toBe(0);
    expect(mapaSinConectar(undefined).size).toBe(0);
  });

  it('el aviso de no conectado dice que una venta web no descontaría stock ni registraría la venta', () => {
    expect(avisoSinConexion('no-rastreado')).toBe(AVISO_NO_CONECTADO);
    expect(AVISO_NO_CONECTADO).toBe(
      'Este producto no está conectado al inventario: una venta web no descontaría stock ni registraría la venta.',
    );
    expect(avisoSinConexion('falta-estilo')).toBe(AVISO_FALTA_ESTILO);
  });

  it('etiquetas cortas para la lista', () => {
    expect(etiquetaSinConexion('no-rastreado')).toBe('Sin inventario');
    expect(etiquetaSinConexion('falta-estilo')).toBe('Estilo sin inventario');
  });
});
