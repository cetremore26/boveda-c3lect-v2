import { describe, expect, it } from 'vitest';
import type { FilaCompraPegada } from './parse-excel';
import type { EstadoFilaCompra } from '../../api/compras';
import {
  aFilaImport, filasParaRevisar, inclusionInicial, puedeConfirmar, puedeIncluir,
  type FilaVistaCompra,
} from './importar-compras';

const pegada = (o: Partial<FilaCompraPegada> = {}): FilaCompraPegada => ({
  linea: 1, fecha: '2026-10-26', marca: 'Curren', modelo: '8427', estilo: 'Negro',
  cantidad: 2, costoUnitario: 100000, categoria: 'Reloj', errores: [], avisos: [], ...o,
});

const vista = (estado: EstadoFilaCompra | null, o: Partial<FilaVistaCompra> = {}, p: Partial<FilaCompraPegada> = {}): FilaVistaCompra => ({
  pegada: pegada(p),
  revision: estado ? { indice: 0, estado, mensajes: [] } : null,
  incluir: true,
  ...o,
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
