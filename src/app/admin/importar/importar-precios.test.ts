import { describe, expect, it } from 'vitest';
import type { RevisionFilaPrecio } from '../../api/precios';
import type { FilaPrecioPegada } from './parse-excel';
import {
  aFilaImport, cantidadQueCambia, construirVista, erroresLocales, filasParaRevisar, puedeConfirmar,
} from './importar-precios';

function pegada(extra: Partial<FilaPrecioPegada> = {}): FilaPrecioPegada {
  return {
    linea: 1, marca: 'Naviforce', modelo: 'NF 7105', estilo: 'Silver', costoUnitario: 94000,
    costoAdicional: 5000, precioPublico: 309000, precioCierre: null, errores: [], ...extra,
  };
}

function revision(indice: number, estado: RevisionFilaPrecio['estado']): RevisionFilaPrecio {
  return { indice, estado, mensajes: [], cambios: [], avisoCostoUnitario: null, noPublicado: false };
}

describe('erroresLocales', () => {
  it('no hay errores en una fila completa', () => {
    expect(erroresLocales(pegada())).toEqual([]);
  });
  it('una marca desconocida no es un error', () => {
    expect(erroresLocales(pegada({ marca: null }))).toEqual([]);
  });
  it('conserva los errores del parseo y exige modelo', () => {
    expect(erroresLocales(pegada({ errores: ['Faltan columnas'], modelo: ' ' }))).toEqual(['Faltan columnas', 'Falta el modelo.']);
  });
});

describe('filasParaRevisar', () => {
  it('no envía las filas con error local y recuerda su posición', () => {
    const { enviadas, posiciones } = filasParaRevisar([pegada(), pegada({ marca: null }), pegada({ modelo: 'X' })]);
    expect(posiciones).toEqual([0, 2]);
    expect(enviadas.map((f) => f.modelo)).toEqual(['NF 7105', 'X']);
    expect(enviadas[0]).toEqual(aFilaImport(pegada()));
    expect(enviadas[0]).toMatchObject({ marca: 'Naviforce', estilo: 'Silver', precioPublico: 309000, precioCierre: null });
  });
});

describe('construirVista y puedeConfirmar', () => {
  const pegadas = [pegada({ linea: 1 }), pegada({ linea: 2, marca: null }), pegada({ linea: 3 })];
  const { posiciones } = filasParaRevisar(pegadas);

  it('devuelve cada revisión a su fila', () => {
    const v = construirVista(pegadas, posiciones, [revision(0, 'sin_cambios'), revision(1, 'cambia')]);
    expect(v.map((f) => f.revision?.estado ?? null)).toEqual(['sin_cambios', null, 'cambia']);
  });

  it('cuenta las filas que cambian', () => {
    const v = construirVista([pegada(), pegada({ linea: 2 })], [0, 1], [revision(0, 'cambia'), revision(1, 'sin_compra')]);
    expect(cantidadQueCambia(v)).toBe(1);
    expect(puedeConfirmar(v)).toBe(true);
  });

  it('una fila de marca desconocida no bloquea el lote ni se envía', () => {
    const v = construirVista(pegadas, posiciones, [revision(0, 'sin_cambios'), revision(1, 'cambia')]);
    expect(puedeConfirmar(v)).toBe(true);
  });

  it('no deja confirmar con un error del servidor, un error local o sin cambios', () => {
    const conError = construirVista([pegada(), pegada({ linea: 2 })], [0, 1], [revision(0, 'cambia'), revision(1, 'error')]);
    expect(puedeConfirmar(conError)).toBe(false);
    const pegadasLocal = [pegada({ linea: 1 }), pegada({ linea: 2, modelo: ' ' }), pegada({ linea: 3 })];
    const conLocal = construirVista(pegadasLocal, [0, 2], [revision(0, 'cambia'), revision(1, 'cambia')]);
    expect(puedeConfirmar(conLocal)).toBe(false);
    const sinCambios = construirVista([pegada()], [0], [revision(0, 'sin_cambios')]);
    expect(puedeConfirmar(sinCambios)).toBe(false);
    expect(puedeConfirmar([])).toBe(false);
  });
});
