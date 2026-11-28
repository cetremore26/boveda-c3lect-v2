import { describe, expect, it } from 'vitest';
import type { ItemInventario } from '../api/inventario';
import { agruparInventario } from './inventario-grupos';

const fila = (modelo: string, estilo: string, stock = 1, marca: string | null = 'Curren'): ItemInventario => ({
  id: `${modelo}-${estilo}`,
  marca,
  modelo,
  estilo,
  stock,
  costoUnitario: 10,
  categoria: 'Reloj',
  capitalItem: stock * 10,
});

describe('agruparInventario', () => {
  it('agrupa por modelo sin distinguir mayúsculas y suma el stock', () => {
    const g = agruparInventario([fila('M1', 'Negro', 2), fila('m1', 'Azul', 3)], []);
    expect(g).toHaveLength(1);
    expect(g[0].total).toBe(5);
    expect(g[0].filas).toHaveLength(2);
  });

  it('ordena la fila sin estilo primero y luego los estilos alfabéticamente', () => {
    const g = agruparInventario([fila('M1', 'Negro'), fila('M1', 'Azul'), fila('M1', '')], []);
    expect(g[0].filas.map((f) => f.estilo)).toEqual(['', 'Azul', 'Negro']);
  });

  it('conserva el orden de aparición de los modelos', () => {
    const g = agruparInventario([fila('B', ''), fila('A', ''), fila('B', 'X')], []);
    expect(g.map((x) => x.modelo)).toEqual(['B', 'A']);
  });

  it('marca sinDesglosar si hay fila vacía y el catálogo tiene más de un estilo', () => {
    const productos = [
      { nombre: 'Curren M1', estilo: 'Negro' },
      { nombre: 'Curren M1', estilo: 'Azul' },
    ];
    expect(agruparInventario([fila('M1', '')], productos)[0].sinDesglosar).toBe(true);
  });

  it('no marca sinDesglosar con un solo estilo en el catálogo', () => {
    const productos = [{ nombre: 'Curren M1', estilo: 'Negro' }];
    expect(agruparInventario([fila('M1', '')], productos)[0].sinDesglosar).toBe(false);
  });

  it('no marca sinDesglosar si el modelo ya no tiene fila vacía', () => {
    const productos = [
      { nombre: 'Curren M1', estilo: 'Negro' },
      { nombre: 'Curren M1', estilo: 'Azul' },
    ];
    expect(agruparInventario([fila('M1', 'Negro'), fila('M1', 'Azul')], productos)[0].sinDesglosar).toBe(false);
  });

  it('devuelve lista vacía sin filas', () => {
    expect(agruparInventario([], [])).toEqual([]);
  });
});
