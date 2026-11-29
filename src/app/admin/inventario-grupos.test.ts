import { describe, expect, it } from 'vitest';
import type { ItemInventario } from '../api/inventario';
import { agruparInventario, filaSinEstilo } from './inventario-grupos';

const fila = (
  modelo: string,
  estilo: string,
  stock = 1,
  marca: string | null = 'Curren',
  categoria = 'Reloj',
): ItemInventario => ({
  id: `${modelo}-${estilo}`,
  marca,
  modelo,
  estilo,
  stock,
  costoUnitario: 10,
  categoria,
  capitalItem: stock * 10,
});

describe('agruparInventario', () => {
  it('agrupa por modelo sin distinguir mayúsculas y suma el stock', () => {
    const g = agruparInventario([fila('M1', 'Negro', 2), fila('m1', 'Azul', 3)]);
    expect(g).toHaveLength(1);
    expect(g[0].total).toBe(5);
    expect(g[0].filas).toHaveLength(2);
  });

  it('ordena la fila sin estilo primero y luego los estilos alfabéticamente', () => {
    const g = agruparInventario([fila('M1', 'Negro'), fila('M1', 'Azul'), fila('M1', '')]);
    expect(g[0].filas.map((f) => f.estilo)).toEqual(['', 'Azul', 'Negro']);
  });

  it('conserva el orden de aparición de los modelos', () => {
    const g = agruparInventario([fila('B', ''), fila('A', ''), fila('B', 'X')]);
    expect(g.map((x) => x.modelo)).toEqual(['B', 'A']);
  });

  it('marca faltaEstilo si una fila no tiene estilo, de cualquier categoría', () => {
    expect(agruparInventario([fila('M1', '')])[0].faltaEstilo).toBe(true);
    expect(agruparInventario([fila('P1', ' ', 1, 'Lattafa', 'Perfume')])[0].faltaEstilo).toBe(true);
  });

  it('no marca faltaEstilo si todas las filas tienen estilo', () => {
    expect(agruparInventario([fila('M1', 'Negro'), fila('M1', 'Azul')])[0].faltaEstilo).toBe(false);
  });

  it('un accesorio sin estilo también falta corregirlo', () => {
    expect(agruparInventario([fila('Org', '', 1, 'Accesorio', 'Accesorio')])[0].faltaEstilo).toBe(true);
  });

  it('devuelve lista vacía sin filas', () => {
    expect(agruparInventario([])).toEqual([]);
  });
});

describe('filaSinEstilo', () => {
  it('toda fila sin estilo, de cualquier categoría', () => {
    expect(filaSinEstilo(fila('M1', ''))).toBe(true);
    expect(filaSinEstilo(fila('M1', ' '))).toBe(true);
    expect(filaSinEstilo(fila('M1', 'Negro'))).toBe(false);
    expect(filaSinEstilo(fila('Org', '', 1, null, 'Accesorio'))).toBe(true);
  });
});
