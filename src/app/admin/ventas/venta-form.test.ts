import { describe, it, expect, vi } from 'vitest';
import type { Precio } from '../../api/precios';
import type { ItemInventario } from '../../api/inventario';
import {
  recalcEstado, datosDesdeForm, formVacio, puedeEliminarVenta,
  FUENTES, validarEstiloVenta, opcionesModeloVenta, opcionesEstiloVenta, modeloSinEstilo, precioDeVariante,
} from './venta-form';

const base = { ...formVacio(), precioVenta: '100000' };

describe('recalcEstado', () => {
  it('abono completo -> Pagado', () => {
    expect(recalcEstado({ ...base, abono: '100000', estado: 'Pendiente' }).estado).toBe('Pagado');
  });
  it('abono parcial -> Abonado', () => {
    expect(recalcEstado({ ...base, abono: '50000' }).estado).toBe('Abonado');
  });
  it('sin abono -> Pendiente', () => {
    expect(recalcEstado({ ...base, abono: '' }).estado).toBe('Pendiente');
  });
  it.each(['', '0'])('precioVenta "%s" conserva el estado', (pv) => {
    const f = { ...formVacio(), precioVenta: pv, abono: '5', estado: 'Uso Personal' };
    expect(recalcEstado(f)).toEqual(f);
  });
});

describe('datosDesdeForm', () => {
  it('convierte números y vacíos opcionales a undefined', () => {
    const d = datosDesdeForm({
      ...formVacio(),
      precioVenta: '100000',
      costoProducto: '60000',
      costoEnvio: '5000',
      abono: '20000',
      celular: '',
      estilo: '',
      fuente: '',
    });
    expect(d.precioVenta).toBe(100000);
    expect(d.costoProducto).toBe(60000);
    expect(d.costoEnvio).toBe(5000);
    expect(d.abono).toBe(20000);
    expect(d.celular).toBeUndefined();
    expect(d.estilo).toBeUndefined();
    expect(d.fuente).toBeUndefined();
  });
});

describe('formVacio', () => {
  it('fecha con el día de hoy en cada llamada', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 3, 9));
    expect(formVacio().fecha).toBe('2026-11-03');
    vi.setSystemTime(new Date(2026, 10, 5, 21));
    expect(formVacio().fecha).toBe('2026-11-05');
    vi.useRealTimers();
  });
});

describe('puedeEliminarVenta', () => {
  it('permite borrar una venta manual', () => {
    expect(puedeEliminarVenta({ orderId: null })).toBe(true);
    expect(puedeEliminarVenta({})).toBe(true);
  });
  it('no permite borrar una venta que viene de un pedido', () => {
    expect(puedeEliminarVenta({ orderId: 'ord-1' })).toBe(false);
  });
});

const fila = (modelo: string, estilo: string, stock = 1, marca = 'Curren'): ItemInventario => ({
  id: `${modelo}-${estilo}`, marca, modelo, estilo, stock,
  costoUnitario: 10, categoria: 'Reloj', capitalItem: 10,
});

describe('validarEstiloVenta', () => {
  const inv = [fila('8365', 'Black Silver'), fila('8365', 'Gold'), fila('9999', '')];
  it('sin estilo (o "N/A"): da el mensaje', () => {
    const f = { ...formVacio(), marca: 'Curren', modelo: '8365', estilo: '' };
    expect(validarEstiloVenta(f, inv)).toBe('Indica el estilo de Curren 8365.');
    expect(validarEstiloVenta({ ...f, estilo: 'N/A' }, inv)).toBe('Indica el estilo de Curren 8365.');
  });
  it('con estilo: null', () => {
    const f = { ...formVacio(), marca: 'Curren', modelo: '8365', estilo: 'Gold' };
    expect(validarEstiloVenta(f, inv)).toBeNull();
  });
  it('un modelo fuera del inventario también exige estilo', () => {
    const f = { ...formVacio(), marca: 'Curren', modelo: '0000', estilo: ' ' };
    expect(validarEstiloVenta(f, inv)).toBe('Indica el estilo de Curren 0000.');
  });
  it('un modelo con stock sin estilo (dato legado) no se puede vender', () => {
    const f = { ...formVacio(), marca: 'Curren', modelo: '9999', estilo: 'Negro' };
    expect(validarEstiloVenta(f, inv)).toBe(
      'Curren 9999 tiene stock sin estilo en inventario: corrige su estilo antes de venderlo.',
    );
  });
});

describe('precioDeVariante', () => {
  const precio = (modelo: string, estilo: string, costoTotal: number, marca = 'Curren'): Precio => ({
    id: `${modelo}-${estilo}`, marca, modelo, estilo, costoUnitario: 0, costoAdicional: 0,
    costoTotal, precioPublico: null, precioCierre: null, gananciaMinima: null,
  });
  const precios = [
    precio('9094 (Dama)', 'Silver', 70028),
    precio('9094 (Dama)', 'Silver Green', 80028),
    precio('BQ1420', '', 488000, 'Fossil'),
    precio('9094 (Dama)', 'Silver', 1, 'Otra'),
  ];
  it('elige la fila del estilo, sin distinguir mayúsculas, de la misma marca', () => {
    expect(precioDeVariante(precios, 'Curren', '9094 (Dama)', 'silver green ')?.costoTotal).toBe(80028);
    expect(precioDeVariante(precios, 'Curren', '9094 (Dama)', 'Silver')?.costoTotal).toBe(70028);
  });
  it('sin fila del estilo cae a la fila legada sin estilo', () => {
    expect(precioDeVariante(precios, 'Fossil', 'BQ1420', 'Oro Rosa')?.costoTotal).toBe(488000);
  });
  it('un backend anterior sin estilo en precios: la fila cuenta como sin estilo', () => {
    const viejo = [{ ...precio('BQ1420', '', 488000, 'Fossil'), estilo: undefined }];
    expect(precioDeVariante(viejo, 'Fossil', 'BQ1420', 'Oro Rosa')?.costoTotal).toBe(488000);
  });
  it('sin estilo elegido ni fila legada: ninguno', () => {
    expect(precioDeVariante(precios, 'Curren', '9094 (Dama)', '')).toBeUndefined();
    expect(precioDeVariante(precios, 'Curren', '9094 (Dama)', 'Rojo')).toBeUndefined();
  });
});

describe('modeloSinEstilo', () => {
  it('solo un modelo rastreado con todas sus filas sin estilo', () => {
    const inv = [fila('8365', 'Gold'), fila('9999', ''), fila('7777', ' ')];
    expect(modeloSinEstilo('9999', inv)).toBe(true);
    expect(modeloSinEstilo('7777', inv)).toBe(true);
    expect(modeloSinEstilo('8365', inv)).toBe(false);
    expect(modeloSinEstilo('0000', inv)).toBe(false);
  });
});

describe('opcionesModeloVenta', () => {
  it('un modelo desglosado aparece una vez con el stock total', () => {
    const inv = [fila('8365', 'A', 1), fila('8365', 'B', 2), fila('9999', '', 1), fila('7777', '', 0)];
    expect(opcionesModeloVenta(inv, 'Curren')).toEqual([
      { value: '8365', label: '8365 — 3 uds' },
      { value: '9999', label: '9999 — 1 ud' },
    ]);
  });
  it('excluye la fila sin estilo de un modelo desglosado del total', () => {
    const inv = [fila('8365', '', 5), fila('8365', 'A', 2)];
    expect(opcionesModeloVenta(inv, 'Curren')).toEqual([{ value: '8365', label: '8365 — 2 uds' }]);
  });
  it('deduplica sin distinguir mayúsculas', () => {
    const inv = [fila('abc', 'A', 1), fila('ABC', 'B', 1)];
    expect(opcionesModeloVenta(inv, '')).toHaveLength(1);
  });
});

describe('opcionesEstiloVenta', () => {
  it('modelo desglosado: estilos con su stock', () => {
    const inv = [fila('8365', 'Black Silver', 1), fila('8365', 'Gold', 2), fila('8365', 'Agotado', 0)];
    expect(opcionesEstiloVenta('8365', inv)).toEqual([
      { value: 'Black Silver', label: 'Black Silver — 1 ud' },
      { value: 'Gold', label: 'Gold — 2 uds' },
    ]);
  });
  it('excluye la fila sin estilo aunque tenga stock', () => {
    const inv = [fila('8365', '', 4), fila('8365', 'Gold', 1)];
    expect(opcionesEstiloVenta('8365', inv)).toEqual([{ value: 'Gold', label: 'Gold — 1 ud' }]);
  });
  it('modelo sin desglosar: sin opciones', () => {
    expect(opcionesEstiloVenta('9999', [fila('9999', '', 3)])).toEqual([]);
  });
});

describe('FUENTES', () => {
  it('incluye Facebook antes de Uso Personal', () => {
    expect(FUENTES).toContain('Facebook');
    expect(FUENTES.indexOf('Facebook')).toBe(FUENTES.indexOf('Uso Personal') - 1);
  });
});
