import { describe, expect, it } from 'vitest';
import type { FilaCompraPegada } from './parse-excel';
import type { EstadoFilaCompra } from '../../api/compras';
import type { ItemInventario } from '../../api/inventario';
import {
  aFilaImport, avisoEstiloNuevoImportado, conMarcaElegida, conservarInclusion, construirVista, filasParaRevisar, inclusionInicial, propagarMarca, puedeConfirmar, puedeIncluir,
  type FilaVistaCompra,
} from './importar-compras';

const pegada = (o: Partial<FilaCompraPegada> = {}): FilaCompraPegada => ({
  linea: 1, fecha: '2026-10-26', marca: 'Curren', modelo: '8427', textoModelo: 'Curren 8427', estilo: 'Negro',
  cantidad: 2, costoUnitario: 100000, categoria: 'Reloj', errores: [], avisos: [], ...o,
});

const vista = (estado: EstadoFilaCompra | null, o: Partial<FilaVistaCompra> = {}, p: Partial<FilaCompraPegada> = {}): FilaVistaCompra => ({
  pegada: pegada(p),
  revision: estado ? { indice: 0, estado, mensajes: [] } : null,
  incluir: true,
  ...o,
});

const itemInv = (marca: string | null, modelo: string, estilo: string): ItemInventario => ({
  id: `${modelo}-${estilo}`, marca, modelo, estilo, stock: 1, costoUnitario: 10, categoria: 'Reloj', capitalItem: 10,
});

describe('avisoEstiloNuevoImportado', () => {
  const inv = [itemInv('Curren', '8427', 'Negro'), itemInv('Curren', '9094', 'Plata')];
  const AVISO = 'Estilo nuevo para este modelo: revisa que esté bien escrito.';

  it('avisa si el modelo existe y el estilo no', () => {
    expect(avisoEstiloNuevoImportado(pegada({ estilo: 'Negra' }), inv)).toBe(AVISO);
  });
  it('no avisa si el estilo ya existe, sin importar mayúsculas ni espacios sobrantes', () => {
    expect(avisoEstiloNuevoImportado(pegada({ estilo: ' negro ' }), inv)).toBeNull();
  });
  it('compara marca y modelo sin mayúsculas ni espacios sobrantes', () => {
    expect(avisoEstiloNuevoImportado(pegada({ marca: ' curren', modelo: ' 8427 ', estilo: 'Rojo' }), inv)).toBe(AVISO);
  });
  it('no avisa si el modelo no existe (modelo nuevo)', () => {
    expect(avisoEstiloNuevoImportado(pegada({ modelo: '1111', estilo: 'Rojo' }), inv)).toBeNull();
  });
  it('no avisa si el modelo es de otra marca', () => {
    expect(avisoEstiloNuevoImportado(pegada({ marca: 'Naviforce', estilo: 'Rojo' }), inv)).toBeNull();
  });
  it('un modelo del inventario sin marca cuenta por el modelo', () => {
    expect(avisoEstiloNuevoImportado(pegada({ estilo: 'Rojo' }), [itemInv(null, '8427', 'Negro')])).toBe(AVISO);
  });
  it('no avisa sin marca, sin modelo, sin estilo o con error local', () => {
    expect(avisoEstiloNuevoImportado(pegada({ marca: null, estilo: 'Rojo' }), inv)).toBeNull();
    expect(avisoEstiloNuevoImportado(pegada({ modelo: ' ', estilo: 'Rojo' }), inv)).toBeNull();
    expect(avisoEstiloNuevoImportado(pegada({ estilo: '' }), inv)).toBeNull();
    expect(avisoEstiloNuevoImportado(pegada({ estilo: 'Rojo', errores: ['x'] }), inv)).toBeNull();
  });
});

describe('inclusionInicial', () => {
  it('solo marca las nuevas', () => {
    expect(inclusionInicial('nueva')).toBe(true);
    expect(inclusionInicial('repetida')).toBe(false);
    expect(inclusionInicial('repetida_en_lo_pegado')).toBe(false);
    expect(inclusionInicial('error')).toBe(false);
    expect(inclusionInicial('sin_marca')).toBe(false);
    expect(inclusionInicial('error_local')).toBe(false);
  });
});

describe('puedeIncluir', () => {
  it('permite nuevas y repetidas en lo pegado', () => {
    expect(puedeIncluir(vista('nueva'))).toBe(true);
    expect(puedeIncluir(vista('repetida_en_lo_pegado'))).toBe(true);
  });
  it('rechaza repetidas, errores, errores locales, sin marca y sin revisar', () => {
    expect(puedeIncluir(vista('repetida'))).toBe(false);
    expect(puedeIncluir(vista('error'))).toBe(false);
    expect(puedeIncluir(vista('nueva', {}, { errores: ['x'] }))).toBe(false);
    expect(puedeIncluir(vista('nueva', {}, { marca: null }))).toBe(false);
    expect(puedeIncluir(vista(null))).toBe(false);
  });
});

describe('puedeConfirmar', () => {
  it('es true con solo filas nuevas', () => {
    expect(puedeConfirmar([vista('nueva'), vista('nueva')])).toBe(true);
  });
  it('es false si no hay ninguna incluida', () => {
    expect(puedeConfirmar([vista('nueva', { incluir: false })])).toBe(false);
    expect(puedeConfirmar([])).toBe(false);
  });
  it('es false si una fila incluida no tiene marca', () => {
    expect(puedeConfirmar([vista('nueva'), vista(null, {}, { marca: null })])).toBe(false);
  });
  it('ignora las filas inválidas que no están incluidas', () => {
    expect(puedeConfirmar([vista('nueva'), vista('error', { incluir: false })])).toBe(true);
  });
});

describe('aFilaImport', () => {
  it('convierte la fila pegada', () => {
    expect(aFilaImport(pegada())).toEqual({
      fecha: '2026-10-26', marca: 'Curren', modelo: '8427', estilo: 'Negro',
      cantidad: 2, costoUnitario: 100000, categoria: 'Reloj',
    });
  });
});

describe('filasParaRevisar', () => {
  it('omite filas con errores locales, sin marca o sin modelo y guarda su posición', () => {
    const filas = [
      pegada({ linea: 1 }),
      pegada({ linea: 2, errores: ['x'] }),
      pegada({ linea: 3, marca: null }),
      pegada({ linea: 4, modelo: ' ' }),
      pegada({ linea: 5 }),
    ];
    const { enviadas, posiciones } = filasParaRevisar(filas);
    expect(enviadas).toHaveLength(2);
    expect(posiciones).toEqual([0, 4]);
  });
});

describe('conservarInclusion', () => {
  const v = (linea: number, estado: EstadoFilaCompra | null, incluir: boolean) =>
    vista(estado, { incluir }, { linea });

  it('conserva la decisión de la fila que sigue incluible con el mismo estado', () => {
    const r = conservarInclusion(
      [v(1, 'nueva', false), v(2, 'repetida_en_lo_pegado', true)],
      [v(1, 'nueva', true), v(2, 'repetida_en_lo_pegado', false)],
    );
    expect(r.map((f) => f.incluir)).toEqual([false, true]);
  });
  it('usa la inclusión inicial si la fila es nueva o cambió de estado', () => {
    const r = conservarInclusion(
      [v(1, 'error', false)],
      [v(1, 'nueva', true), v(2, 'nueva', true)],
    );
    expect(r.map((f) => f.incluir)).toEqual([true, true]);
  });
  it('no incluye una fila que dejó de ser incluible', () => {
    const r = conservarInclusion([v(1, 'nueva', true)], [v(1, 'repetida', false)]);
    expect(r[0].incluir).toBe(false);
  });
});

describe('construirVista', () => {
  const rev = (indice: number, estado: EstadoFilaCompra) => ({ indice, estado, mensajes: [] });

  it('devuelve cada revisión a su fila y deja sin revisar las no enviadas', () => {
    const pegadas = [
      pegada({ linea: 1 }),
      pegada({ linea: 2, errores: ['x'] }),
      pegada({ linea: 3, marca: null }),
      pegada({ linea: 4, modelo: ' ' }),
      pegada({ linea: 5 }),
    ];
    const vistas = construirVista(pegadas, [0, 4], [rev(0, 'nueva'), rev(1, 'repetida')]);
    expect(vistas.map((f) => f.revision?.estado ?? null)).toEqual(['nueva', null, null, null, 'repetida']);
    expect(vistas.map((f) => f.incluir)).toEqual([true, false, false, false, false]);
  });

  it('ignora un indice fuera de rango', () => {
    const vistas = construirVista([pegada()], [0], [rev(0, 'nueva'), rev(5, 'nueva')]);
    expect(vistas).toHaveLength(1);
    expect(vistas[0].revision?.estado).toBe('nueva');
  });
});

describe('conMarcaElegida', () => {
  const sinMarca = pegada({ marca: null, modelo: 'Rolex Submariner 123', textoModelo: 'Rolex Submariner 123' });
  const actual = { marca: null, modelo: 'Rolex Submariner 123' };

  it('quita la marca elegida del inicio del modelo', () => {
    expect(conMarcaElegida(sinMarca, actual, 'Rolex')).toEqual({ marca: 'Rolex', modelo: 'Submariner 123' });
  });
  it('deja el modelo completo si la marca no es prefijo', () => {
    expect(conMarcaElegida(sinMarca, actual, 'Omega')).toEqual({ marca: 'Omega', modelo: 'Rolex Submariner 123' });
  });
  it('al quitar la marca devuelve el texto completo', () => {
    expect(conMarcaElegida(sinMarca, { marca: 'Rolex', modelo: 'Submariner 123' }, null))
      .toEqual({ marca: null, modelo: 'Rolex Submariner 123' });
  });
  it('respeta el modelo escrito a mano', () => {
    expect(conMarcaElegida(sinMarca, { marca: null, modelo: 'Sub 123' }, 'Rolex')).toEqual({ marca: 'Rolex', modelo: 'Sub 123' });
  });
});

describe('propagarMarca', () => {
  const base = [
    pegada({ linea: 1, marca: null, modelo: 'Rolex Submariner', textoModelo: 'Rolex Submariner' }),
    pegada({ linea: 2, marca: null, modelo: 'Rolex Datejust', textoModelo: 'Rolex Datejust' }),
    pegada({ linea: 3, marca: null, modelo: 'Omega Speedmaster', textoModelo: 'Omega Speedmaster' }),
    pegada({ linea: 4, marca: 'Curren', modelo: '8427', textoModelo: 'Curren 8427' }),
  ];

  it('aplica la marca a las demás filas sin marca que empiezan por ella', () => {
    const r = propagarMarca(base, {}, 'Rolex');
    expect(r).toEqual({
      1: { marca: 'Rolex', modelo: 'Submariner' },
      2: { marca: 'Rolex', modelo: 'Datejust' },
    });
  });
  it('no pisa filas que ya tienen marca elegida', () => {
    const r = propagarMarca(base, { 2: { marca: 'Otra', modelo: 'Rolex Datejust' } }, 'Rolex');
    expect(r[2]).toEqual({ marca: 'Otra', modelo: 'Rolex Datejust' });
    expect(r[1]).toEqual({ marca: 'Rolex', modelo: 'Submariner' });
  });
});
