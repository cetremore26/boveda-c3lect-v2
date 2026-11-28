import { describe, expect, it } from 'vitest';
import type { ItemInventario } from '../api/inventario';
import {
  avisoEstiloNuevo,
  esEstiloNuevo,
  estilosDelCatalogo,
  filasDeModelo,
  opcionesEstiloConActual,
  modeloDesglosado,
  opcionesEstiloCompra,
} from './estilos';

const fila = (modelo: string, estilo: string, marca = 'Curren'): ItemInventario => ({
  id: `${modelo}-${estilo}`,
  marca,
  modelo,
  estilo,
  stock: 1,
  costoUnitario: 10,
  categoria: 'Reloj',
  capitalItem: 10,
});

const productos = [
  { nombre: 'Curren 8365', estilo: 'Black Gold' },
  { nombre: 'curren  8365 ', estilo: 'Silver' },
  { nombre: 'Curren 8365', estilo: '' },
  { nombre: 'Curren 8365', estilo: 'black gold' },
  { nombre: 'Curren 9999', estilo: 'Otro' },
];

describe('estilosDelCatalogo', () => {
  it('une por nombre normalizado, sin repetir ni vacíos', () => {
    expect(estilosDelCatalogo('Curren', '8365', productos)).toEqual(['Black Gold', 'Silver']);
  });
});

describe('filasDeModelo / modeloDesglosado', () => {
  const inv = [fila('8365', ''), fila('8365', 'Silver'), fila('9999', '')];
  it('filtra sin distinguir mayúsculas', () => {
    expect(filasDeModelo('8365', inv)).toHaveLength(2);
    expect(filasDeModelo(' 8365', inv)).toHaveLength(2);
  });
  it('desglosado si alguna fila tiene estilo', () => {
    expect(modeloDesglosado('8365', inv)).toBe(true);
    expect(modeloDesglosado('9999', inv)).toBe(false);
    expect(modeloDesglosado('0000', inv)).toBe(false);
  });
  it('un estilo solo con espacios no cuenta como desglose', () => {
    expect(modeloDesglosado('7777', [fila('7777', '  ')])).toBe(false);
  });
  it('compara el modelo sin distinguir mayúsculas', () => {
    expect(filasDeModelo('abc', [fila('ABC', '')])).toHaveLength(1);
  });
});

describe('opcionesEstiloCompra', () => {
  it('modelo desglosado: estilos de filas más catálogo, sin duplicar ni "sin estilo"', () => {
    const inv = [fila('8365', ''), fila('8365', 'silver')];
    expect(opcionesEstiloCompra('Curren', '8365', inv, productos)).toEqual({
      opciones: ['silver', 'Black Gold'],
      permiteSinEstilo: false,
    });
  });
  it('modelo solo con fila vacía: sin opciones y permite sin estilo', () => {
    expect(opcionesEstiloCompra('Curren', '8365', [fila('8365', '')], productos)).toEqual({
      opciones: [],
      permiteSinEstilo: true,
    });
  });
  it('sin filas: catálogo; permite sin estilo solo con 0 o 1 estilos', () => {
    expect(opcionesEstiloCompra('Curren', '8365', [], productos)).toEqual({
      opciones: ['Black Gold', 'Silver'],
      permiteSinEstilo: false,
    });
    expect(opcionesEstiloCompra('Curren', '9999', [], productos)).toEqual({
      opciones: ['Otro'],
      permiteSinEstilo: true,
    });
    expect(opcionesEstiloCompra('Curren', '1234', [], productos)).toEqual({
      opciones: [],
      permiteSinEstilo: true,
    });
  });
});

describe('esEstiloNuevo', () => {
  it('normaliza espacios y mayúsculas', () => {
    expect(esEstiloNuevo('black gold ', ['Black Gold'])).toBe(false);
    expect(esEstiloNuevo('Rojo', ['Black Gold'])).toBe(true);
  });
});

describe('avisoEstiloNuevo', () => {
  const inv = [fila('8365', 'Silver')];
  it('estilo conocido o vacío: sin aviso', () => {
    expect(avisoEstiloNuevo('Curren', '8365', ' silver', inv, productos)).toBeNull();
    expect(avisoEstiloNuevo('Curren', '8365', '', inv, productos)).toBeNull();
  });
  it('estilo nuevo: avisa con el texto del estilo', () => {
    expect(avisoEstiloNuevo('Curren', '8365', 'Rojo ', inv, productos)).toBe(
      'Se creará un borrador nuevo en el catálogo para el estilo "Rojo".',
    );
  });
});

describe('opcionesEstiloConActual', () => {
  it('coincidencia exacta o vacío: sin cambios', () => {
    expect(opcionesEstiloConActual(['Silver'], 'Silver')).toEqual(['Silver']);
    expect(opcionesEstiloConActual(['Silver'], '')).toEqual(['Silver']);
  });
  it('variante de mayúsculas: agrega el valor actual primero', () => {
    expect(opcionesEstiloConActual(['Silver'], 'silver')).toEqual(['silver', 'Silver']);
  });
});
