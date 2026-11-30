import { describe, expect, it } from 'vitest';
import type { ItemInventario } from '../api/inventario';
import {
  avisoEstiloNuevo,
  compraAnteriorAlDesglose,
  esEstiloNuevo,
  estiloValido,
  estilosDelInventario,
  estilosDelCatalogo,
  filasDeModelo,
  mismoEstilo,
  opcionesEstiloConActual,
  modeloDesglosado,
  normalizarEstilo,
  opcionesEstiloCompra,
  preguntaEstiloExistente,
  resolverEstiloExistente,
  textoPreguntaEstiloExistente,
  unidadesQueSalenAlEditar,
} from './estilos';

const fila = (modelo: string, estilo: string, marca = 'Curren', stock = 1): ItemInventario => ({
  id: `${modelo}-${estilo}`,
  marca,
  modelo,
  estilo,
  stock,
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
  it('descarta "N/A" sin distinguir mayúsculas, como la vista', () => {
    const conNA = [
      { nombre: 'Lattafa Yara', estilo: 'N/A' },
      { nombre: 'Lattafa Yara', estilo: ' n/a ' },
      { nombre: 'Lattafa Yara', estilo: 'EDP' },
    ];
    expect(estilosDelCatalogo('Lattafa', 'Yara', conNA)).toEqual(['EDP']);
  });
  it('conserva los espacios internos del estilo tal como se escribió (solo recorta los bordes)', () => {
    const dobles = [
      { nombre: 'Curren 8365', estilo: ' Black  Gold ' },
      { nombre: 'Curren 8365', estilo: 'Black Gold' },
    ];
    expect(estilosDelCatalogo('Curren', '8365', dobles)).toEqual(['Black  Gold', 'Black Gold']);
  });
});

describe('mismoEstilo', () => {
  it('compara con trim y sin mayúsculas, sin colapsar espacios internos (igual que el backend)', () => {
    expect(mismoEstilo(' black gold ', 'Black Gold')).toBe(true);
    expect(mismoEstilo('Black  Gold', 'Black Gold')).toBe(false);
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
  it('estilos de las filas más los del catálogo, sin duplicar ni "sin estilo"', () => {
    const inv = [fila('8365', ''), fila('8365', 'silver')];
    expect(opcionesEstiloCompra('Curren', '8365', inv, productos)).toEqual(['silver', 'Black Gold']);
  });
  it('sin filas: los del catálogo', () => {
    expect(opcionesEstiloCompra('Curren', '9999', [], productos)).toEqual(['Otro']);
    expect(opcionesEstiloCompra('Curren', '1234', [], productos)).toEqual([]);
  });
  it('los valores de las opciones son el estilo guardado, recortado y sin colapsar espacios', () => {
    const inv = [fila('8365', ' Black  Silver ')];
    expect(opcionesEstiloCompra('Curren', '8365', inv, [])).toEqual(['Black  Silver']);
  });
});

describe('estilosDelInventario', () => {
  it('estilos guardados del modelo, sin vacíos ni repetidos', () => {
    const inv = [fila('8365', ''), fila('8365', 'Silver'), fila('8365', 'silver '), fila('9999', 'Otro')];
    expect(estilosDelInventario('8365', inv)).toEqual(['Silver']);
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
  it('conserva los espacios internos del estilo escrito', () => {
    expect(avisoEstiloNuevo('Curren', '8365', ' Rojo  Vivo ', inv, productos)).toBe(
      'Se creará un borrador nuevo en el catálogo para el estilo "Rojo  Vivo".',
    );
  });
});

describe('compraAnteriorAlDesglose', () => {
  const desglosado = [fila('8365', 'Black Gold'), fila('8365', 'Black Silver')];
  it('compra sin estilo de un modelo desglosado: sí', () => {
    expect(compraAnteriorAlDesglose({ modelo: '8365', estilo: '' }, desglosado)).toBe(true);
    expect(compraAnteriorAlDesglose({ modelo: '8365', estilo: '  ' }, desglosado)).toBe(true);
  });
  it('compra con estilo, o modelo sin desglosar: no', () => {
    expect(compraAnteriorAlDesglose({ modelo: '8365', estilo: 'Black Gold' }, desglosado)).toBe(false);
    expect(compraAnteriorAlDesglose({ modelo: '9999', estilo: '' }, [fila('9999', '')])).toBe(false);
  });
});

describe('preguntaEstiloExistente', () => {
  const soloSinEstilo = [fila('8365', '', 'Curren', 3)];
  it('modelo con unidades sin estilo y compra con estilo: pregunta por esas N unidades', () => {
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', soloSinEstilo, productos)).toEqual({
      unidades: 3,
      opciones: ['Black Gold', 'Silver'],
      preseleccion: '',
    });
  });
  it('compra sin estilo: no pregunta (un modelo de un solo estilo no cambia)', () => {
    expect(preguntaEstiloExistente('Curren', '8365', '  ', soloSinEstilo, productos)).toBeNull();
  });
  it('fila sin estilo en 0, modelo ya desglosado o sin filas: no pregunta', () => {
    const enCero = [fila('8365', '', 'Curren', 0)];
    const desglosado = [fila('8365', 'Black Gold', 'Curren', 2)];
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', enCero, productos)).toBeNull();
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', desglosado, productos)).toBeNull();
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', [], productos)).toBeNull();
  });
  it('con un solo estilo en el catálogo, viene preseleccionado', () => {
    const uno = [{ nombre: 'Curren 8365', estilo: 'Black Gold' }];
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', soloSinEstilo, uno)).toEqual({
      unidades: 3,
      opciones: ['Black Gold'],
      preseleccion: 'Black Gold',
    });
  });
  it('al editar una compra sin estilo del mismo modelo, descuenta las unidades que salen de esa fila', () => {
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', soloSinEstilo, productos, 2)?.unidades).toBe(1);
    expect(preguntaEstiloExistente('Curren', '8365', 'Rojo', soloSinEstilo, productos, 3)).toBeNull();
  });
});

describe('textoPreguntaEstiloExistente', () => {
  it('singular y plural', () => {
    expect(textoPreguntaEstiloExistente(1)).toBe('¿De qué estilo es la unidad que ya tienes?');
    expect(textoPreguntaEstiloExistente(3)).toBe('¿De qué estilo son las 3 unidades que ya tienes?');
  });
});

describe('unidadesQueSalenAlEditar', () => {
  const original = { modelo: '8365', estilo: '', cantidad: 2 };
  it('compra sin estilo que sigue en el mismo modelo: sus unidades salen de la fila sin estilo', () => {
    expect(unidadesQueSalenAlEditar(original, '8365')).toBe(2);
    expect(unidadesQueSalenAlEditar(original, ' 8365 ')).toBe(2);
  });
  it('compra con estilo, cambio de modelo o sin compra: 0', () => {
    expect(unidadesQueSalenAlEditar({ ...original, estilo: 'Rojo' }, '8365')).toBe(0);
    expect(unidadesQueSalenAlEditar(original, '8366')).toBe(0);
    expect(unidadesQueSalenAlEditar(null, '8365')).toBe(0);
  });
});

describe('resolverEstiloExistente', () => {
  const pregunta = { unidades: 3, opciones: ['Black Gold'], preseleccion: 'Black Gold' };
  it('usa lo escrito (recortado) o, si no hay nada, la preselección', () => {
    expect(resolverEstiloExistente(pregunta, ' Black  Silver ')).toBe('Black  Silver');
    expect(resolverEstiloExistente(pregunta, '')).toBe('Black Gold');
    expect(resolverEstiloExistente({ ...pregunta, preseleccion: '' }, ' ')).toBe('');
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

describe('N/A no es un estilo', () => {
  it('normalizarEstilo lo trata como vacío y estiloValido lo rechaza', () => {
    expect(normalizarEstilo(' N/A ')).toBe('');
    expect(mismoEstilo('n/a', '')).toBe(true);
    expect(estiloValido('N/A')).toBe(false);
    expect(estiloValido('  ')).toBe(false);
    expect(estiloValido(undefined)).toBe(false);
    expect(estiloValido('Negro')).toBe(true);
  });
  it('el catálogo no ofrece "N/A" como estilo', () => {
    expect(estilosDelCatalogo('Lattafa', 'Yara', [{ nombre: 'Lattafa Yara', estilo: 'N/A' }])).toEqual([]);
  });
});
