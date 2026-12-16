import { describe, expect, it } from 'vitest';
import type { EstadoFilaVenta, RevisionFilaVenta } from '../../api/ventas';
import type { ItemInventario } from '../../api/inventario';
import { FUENTES } from '../ventas/venta-form';
import type { FilaVentaPegada } from './parse-excel';
import {
  conErroresDeStock, conservarInclusion, construirVista, datosParaImportar, erroresDeStock, estadoMostrado,
  mensajeInventario, vistaConStock, inclusionInicial, puedeConfirmar,
  puedeIncluir, textoBotonImportar, textoResultado, type FilaVistaVenta,
} from './importar-ventas';

const pegada = (o: Partial<FilaVentaPegada> = {}): FilaVentaPegada => ({
  linea: 1, fecha: '2026-12-01', cliente: 'Ana', celular: '300', textoProducto: 'Lattafa Art Of Universe 3.4 EDP U',
  marca: 'Lattafa', modelo: 'Art Of Universe 3.4 EDP U', estilo: 'Cítrico', precioVenta: 100000, costoProducto: null,
  costoEnvio: 0, abono: 0, fuente: 'WhatsApp', estado: 'Pendiente', errores: [], ...o,
});

const revision = (estado: EstadoFilaVenta, o: Partial<RevisionFilaVenta> = {}): RevisionFilaVenta => ({
  indice: 0, estado, mensajes: [], avisos: [], costoProducto: 50000, estadoFinal: 'Pendiente', cambio: null, ...o,
});

const vista = (estado: EstadoFilaVenta | null, o: Partial<FilaVistaVenta> = {}, p: Partial<FilaVentaPegada> = {}): FilaVistaVenta => ({
  pegada: pegada(p), revision: estado ? revision(estado) : null, incluir: true, errorStock: null, ...o,
});

const inv = (stock: number, o: Partial<ItemInventario> = {}): ItemInventario => ({
  id: 'i1', marca: 'Lattafa', modelo: 'Art Of Universe 3.4 EDP U', estilo: 'Cítrico', stock, costoUnitario: 10,
  categoria: 'Perfume', capitalItem: 10, ...o,
});

const MSG = 'Sin stock suficiente de Lattafa Art Of Universe 3.4 EDP U (Cítrico): hay 1, se venden 2.';

describe('FUENTES', () => {
  it('incluye Facebook antes de Uso Personal', () => {
    expect(FUENTES.indexOf('Facebook')).toBeGreaterThan(-1);
    expect(FUENTES.indexOf('Facebook')).toBe(FUENTES.indexOf('Uso Personal') - 1);
  });
});

describe('inclusionInicial / puedeIncluir', () => {
  it('solo nueva y cambia_abono vienen marcadas', () => {
    expect(inclusionInicial('nueva')).toBe(true);
    expect(inclusionInicial('cambia_abono')).toBe(true);
    for (const e of ['repetida', 'repetida_en_lo_pegado', 'error', 'error_local'] as const) {
      expect(inclusionInicial(e)).toBe(false);
    }
  });

  it('repetida_en_lo_pegado es incluible; repetida, error y error local no', () => {
    expect(puedeIncluir(vista('repetida_en_lo_pegado'))).toBe(true);
    expect(puedeIncluir(vista('nueva'))).toBe(true);
    expect(puedeIncluir(vista('cambia_abono'))).toBe(true);
    expect(puedeIncluir(vista('repetida'))).toBe(false);
    expect(puedeIncluir(vista('error'))).toBe(false);
    expect(puedeIncluir(vista(null))).toBe(false);
    expect(puedeIncluir(vista('nueva', {}, { errores: ['x'] }))).toBe(false);
  });
});

describe('estadoMostrado', () => {
  it('sin stock se muestra como sin_stock en vez de nueva', () => {
    expect(estadoMostrado(vista('nueva', { errorStock: MSG }))).toBe('sin_stock');
    expect(estadoMostrado(vista('repetida_en_lo_pegado', { errorStock: MSG }))).toBe('sin_stock');
  });

  it('sin error de stock muestra el estado de la revisión', () => {
    expect(estadoMostrado(vista('nueva'))).toBe('nueva');
    expect(estadoMostrado(vista('cambia_abono'))).toBe('cambia_abono');
    expect(estadoMostrado(vista('repetida'))).toBe('repetida');
  });

  it('error local o sin revisión se muestra como error', () => {
    expect(estadoMostrado(vista(null))).toBe('error');
    expect(estadoMostrado(vista('nueva', { errorStock: MSG }, { errores: ['x'] }))).toBe('error');
  });
});

describe('erroresDeStock', () => {
  it('dos nuevas de la misma variante con stock 1: ambas con error', () => {
    const filas = [vista('nueva', {}, { linea: 1 }), vista('nueva', {}, { linea: 2 })];
    const m = erroresDeStock(filas, [inv(1)]);
    expect(m.get(1)).toBe(MSG);
    expect(m.get(2)).toBe(MSG);
  });

  it('al desmarcar una, ninguna', () => {
    const filas = [vista('nueva', {}, { linea: 1 }), vista('nueva', { incluir: false }, { linea: 2 })];
    expect(erroresDeStock(filas, [inv(1)]).size).toBe(0);
  });

  it('repetida_en_lo_pegado incluida consume stock', () => {
    const filas = [vista('nueva', {}, { linea: 1 }), vista('repetida_en_lo_pegado', {}, { linea: 2 })];
    expect(erroresDeStock(filas, [inv(1)]).size).toBe(2);
  });

  it('cambia_abono no consume stock', () => {
    const filas = [vista('cambia_abono', {}, { linea: 1 }), vista('cambia_abono', {}, { linea: 2 })];
    expect(erroresDeStock(filas, [inv(0)]).size).toBe(0);
  });

  it('compara estilo y nombres sin distinguir mayúsculas ni espacios', () => {
    const filas = [vista('nueva', {}, { linea: 1, estilo: 'cítrico', modelo: 'art  of universe 3.4 edp u' })];
    expect(erroresDeStock(filas, [inv(1)]).size).toBe(0);
  });

  it('sin fila en el inventario hay 0', () => {
    const m = erroresDeStock([vista('nueva', {}, { linea: 3 })], []);
    expect(m.get(3)).toBe('Sin stock suficiente de Lattafa Art Of Universe 3.4 EDP U (Cítrico): hay 0, se venden 1.');
  });

  it('variantes distintas no se suman', () => {
    const filas = [vista('nueva', {}, { linea: 1 }), vista('nueva', {}, { linea: 2, estilo: 'Dulce' })];
    const inventario = [inv(1), inv(1, { id: 'i2', estilo: 'Dulce' })];
    expect(erroresDeStock(filas, inventario).size).toBe(0);
  });
});

describe('puedeConfirmar', () => {
  it('true con una incluida válida', () => {
    expect(puedeConfirmar([vista('nueva')])).toBe(true);
  });
  it('false sin nada incluido', () => {
    expect(puedeConfirmar([vista('nueva', { incluir: false })])).toBe(false);
    expect(puedeConfirmar([])).toBe(false);
  });
  it('false con una incluida con error local, de revisión o de stock', () => {
    expect(puedeConfirmar([vista('nueva'), vista(null, {}, { errores: ['x'] })])).toBe(false);
    expect(puedeConfirmar([vista('nueva'), vista('error')])).toBe(false);
    expect(puedeConfirmar([vista('nueva', { errorStock: MSG })])).toBe(false);
  });
  it('ignora filas con error que no están incluidas', () => {
    expect(puedeConfirmar([vista('nueva'), vista('error', { incluir: false })])).toBe(true);
  });
});

describe('textoBotonImportar', () => {
  it('combina ventas y abonos', () => {
    expect(textoBotonImportar([vista('nueva'), vista('repetida_en_lo_pegado'), vista('cambia_abono')]))
      .toBe('Importar 2 ventas · actualizar 1 abono');
  });
  it('una venta', () => {
    expect(textoBotonImportar([vista('nueva')])).toBe('Importar 1 venta');
  });
  it('solo abonos', () => {
    expect(textoBotonImportar([vista('cambia_abono'), vista('cambia_abono')])).toBe('Actualizar 2 abonos');
    expect(textoBotonImportar([vista('cambia_abono')])).toBe('Actualizar 1 abono');
  });
  it('no cuenta las no incluidas', () => {
    expect(textoBotonImportar([vista('nueva', { incluir: false })])).toBe('Importar 0 ventas');
  });
});

describe('construirVista', () => {
  it('alinea las revisiones con las filas enviadas y salta las de error local', () => {
    const pegadas = [
      pegada({ linea: 1 }),
      pegada({ linea: 2, errores: ['Marca desconocida: importa primero la compra.'], marca: null }),
      pegada({ linea: 3, cliente: 'Luis' }),
    ];
    const vistas = construirVista(pegadas, [revision('repetida', { indice: 0 }), revision('nueva', { indice: 1 })]);
    expect(vistas.map((v) => v.revision?.estado ?? null)).toEqual(['repetida', null, 'nueva']);
    expect(vistas.map((v) => v.incluir)).toEqual([false, false, true]);
  });

  it('no calcula el stock: eso se hace al mostrar, con el inventario actual', () => {
    const pegadas = [pegada({ linea: 1 }), pegada({ linea: 2, cliente: 'Luis' })];
    const vistas = construirVista(pegadas, [revision('nueva', { indice: 0 }), revision('nueva', { indice: 1 })]);
    expect(vistas.map((v) => v.errorStock)).toEqual([null, null]);
    expect(conErroresDeStock(vistas, [inv(1)]).map((v) => v.errorStock)).toEqual([MSG, MSG]);
  });
});

describe('vistaConStock / mensajeInventario', () => {
  const filas = [vista('nueva', {}, { linea: 1 }), vista('nueva', {}, { linea: 2, cliente: 'Luis' })];

  it('sin inventario no inventa errores de stock', () => {
    expect(vistaConStock(filas, null).map((f) => f.errorStock)).toEqual([null, null]);
  });
  it('con inventario calcula el stock', () => {
    expect(vistaConStock(filas, [inv(1)]).map((f) => f.errorStock)).toEqual([MSG, MSG]);
    expect(vistaConStock(filas, [inv(2)]).map((f) => f.errorStock)).toEqual([null, null]);
  });
  it('mensaje mientras carga o si falló; nada si está listo', () => {
    expect(mensajeInventario(false, false)).toBe('Cargando inventario…');
    expect(mensajeInventario(false, true)).toBe('No se pudo cargar el inventario: no se puede comprobar el stock.');
    expect(mensajeInventario(true, false)).toBeNull();
  });
});

describe('datosParaImportar', () => {
  it('manda todas las enviadas en orden y los índices de las incluidas', () => {
    const filas = [
      vista('nueva', { incluir: true }, { linea: 1, cliente: 'A' }),
      vista(null, { incluir: false }, { linea: 2, errores: ['x'], marca: null }),
      vista('repetida', { incluir: false }, { linea: 3, cliente: 'B' }),
      vista('cambia_abono', { incluir: true }, { linea: 4, cliente: 'C', abono: 5000 }),
    ];
    const d = datosParaImportar(filas);
    expect(d.filas.map((f) => f.cliente)).toEqual(['A', 'B', 'C']);
    expect(d.incluidas).toEqual([0, 2]);
    expect(d.filas[2]).toMatchObject({
      fecha: '2026-12-01', marca: 'Lattafa', modelo: 'Art Of Universe 3.4 EDP U', estilo: 'Cítrico', precioVenta: 100000,
      costoEnvio: 0, abono: 5000, fuente: 'WhatsApp', estado: 'Pendiente',
    });
  });
});

describe('conservarInclusion', () => {
  it('conserva la casilla de las filas con el mismo estado', () => {
    const antes = [vista('nueva', { incluir: false }, { linea: 1 })];
    const nuevas = [vista('nueva', { incluir: true }, { linea: 1 })];
    expect(conservarInclusion(antes, nuevas)[0].incluir).toBe(false);
  });

  it('otra fila en la misma línea no hereda la casilla', () => {
    const antes = [vista('repetida_en_lo_pegado', { incluir: true }, { linea: 1, cliente: 'Ana' })];
    const nuevas = [vista('repetida_en_lo_pegado', { incluir: false }, { linea: 1, cliente: 'Luis' })];
    expect(conservarInclusion(antes, nuevas)[0].incluir).toBe(false);
  });

  it('el mismo contenido en otra línea tampoco hereda', () => {
    const antes = [vista('nueva', { incluir: false }, { linea: 1 })];
    const nuevas = [vista('nueva', { incluir: true }, { linea: 2 })];
    expect(conservarInclusion(antes, nuevas)[0].incluir).toBe(true);
  });

  it('mismo contenido y línea pero otro estado usa la inclusión por defecto', () => {
    const antes = [vista('nueva', { incluir: false }, { linea: 1 })];
    const nuevas = [vista('cambia_abono', { incluir: true }, { linea: 1 })];
    expect(conservarInclusion(antes, nuevas)[0].incluir).toBe(true);
  });
});

describe('textoResultado', () => {
  it('omite la parte en 0 y usa singular/plural', () => {
    expect(textoResultado(3, 1)).toBe('3 ventas creadas · 1 abono actualizado');
    expect(textoResultado(1, 0)).toBe('1 venta creada');
    expect(textoResultado(0, 2)).toBe('2 abonos actualizados');
  });
});
