import { describe, expect, it } from 'vitest';
import {
  parseDinero,
  parseFechaDMY,
  parseFilasCompra,
  parseFilasPrecio,
  parseFilasVenta,
  separarMarca,
} from './parse-excel';

describe('parseDinero', () => {
  it('lee pesos con separador de miles', () => {
    expect(parseDinero('$ 254.000')).toBe(254000);
    expect(parseDinero('$1.280.000')).toBe(1280000);
    expect(parseDinero('1280000')).toBe(1280000);
    expect(parseDinero('  $ 1.000  ')).toBe(1000);
  });
  it('devuelve null si no hay valor', () => {
    expect(parseDinero('$ -')).toBeNull();
    expect(parseDinero('')).toBeNull();
    expect(parseDinero('   ')).toBeNull();
  });
  it('devuelve NaN si está mal escrito', () => {
    expect(parseDinero('abc')).toBeNaN();
  });
});

describe('parseFechaDMY', () => {
  it('convierte dd/mm/aaaa a ISO', () => {
    expect(parseFechaDMY('26/10/2026')).toBe('2026-10-26');
    expect(parseFechaDMY('1/2/2026')).toBe('2026-02-01');
  });
  it('rechaza fechas inválidas o en otro formato', () => {
    expect(parseFechaDMY('31/02/2026')).toBeNull();
    expect(parseFechaDMY('2026-10-26')).toBeNull();
    expect(parseFechaDMY('')).toBeNull();
  });
});

describe('separarMarca', () => {
  it('separa la marca más larga que coincida', () => {
    expect(
      separarMarca('Giorgio Armani Acqua Di Gio 3.4 Edt M', ['Armaf', 'Giorgio Armani']),
    ).toEqual({ marca: 'Giorgio Armani', modelo: 'Acqua Di Gio 3.4 Edt M' });
    expect(separarMarca('armaf club de nuit 105', ['Armaf', 'Armaf Club'])).toEqual({
      marca: 'Armaf Club',
      modelo: 'de nuit 105',
    });
  });
  it('colapsa espacios internos', () => {
    expect(separarMarca('Giorgio   Armani  Si', ['Giorgio Armani'])).toEqual({
      marca: 'Giorgio Armani',
      modelo: 'Si',
    });
  });
  it('no corta palabras a la mitad', () => {
    expect(separarMarca('Casiopea 12', ['Casio'])).toEqual({ marca: null, modelo: 'Casiopea 12' });
  });
});

describe('parseFilasCompra', () => {
  const fila = '26/10/2026\tLattafa Art Of Universe 3.4 EDP U\tCítrico\t2\t$ 153.000\t$ 306.000\tPerfume';
  it('lee una fila completa', () => {
    expect(parseFilasCompra(fila, ['Lattafa'])).toEqual([
      {
        linea: 1,
        fecha: '2026-10-26',
        marca: 'Lattafa',
        modelo: 'Art Of Universe 3.4 EDP U',
        textoModelo: 'Lattafa Art Of Universe 3.4 EDP U',
        estilo: 'Cítrico',
        cantidad: 2,
        costoUnitario: 153000,
        categoria: 'Perfume',
        errores: [],
        avisos: [],
      },
    ]);
  });
  it('ignora títulos y líneas vacías, y numera desde 1', () => {
    const texto = `Fecha\tModelo\tEstilo\tCantidad\tCosto\tTotal\tCategoría\r\n${fila}\r\n\r\n`;
    const filas = parseFilasCompra(texto, ['Lattafa']);
    expect(filas).toHaveLength(1);
    expect(filas[0].linea).toBe(2);
  });
  it('avisa si el total no cuadra', () => {
    const f = fila.replace('$ 306.000', '$ 300.000');
    expect(parseFilasCompra(f, ['Lattafa'])[0].avisos).toContain(
      'Costo total no coincide con cantidad × costo unitario.',
    );
  });
  it('marca error con menos de 7 columnas', () => {
    expect(parseFilasCompra('26/10/2026\tX\tY', [])[0].errores.length).toBeGreaterThan(0);
  });
  it('marca errores en fecha, cantidad y costo inválidos', () => {
    const f = parseFilasCompra('99/99/2026\tLattafa X\tA\tdos\tabc\t$ 0\tPerfume', ['Lattafa'])[0];
    expect(f.fecha).toBeNull();
    expect(f.cantidad).toBeNull();
    expect(f.costoUnitario).toBeNull();
    expect(f.errores).toHaveLength(3);
  });
  it('no pierde una primera fila con fecha vacía', () => {
    const f = parseFilasCompra('\tLattafa X\tA\t1\t$ 10.000\t$ 10.000\tPerfume', ['Lattafa']);
    expect(f).toHaveLength(1);
    expect(f[0].errores).toContain('Fecha inválida (usar dd/mm/aaaa).');
  });
  it('tolera espacios alrededor de las celdas', () => {
    const f = parseFilasCompra(' 26/10/2026 \t Lattafa Yara \t Dulce \t 1 \t $ 10.000 \t $ 10.000 \t Perfume ', ['Lattafa'])[0];
    expect(f.errores).toEqual([]);
    expect(f.estilo).toBe('Dulce');
    expect(f.modelo).toBe('Yara');
  });
});

describe('parseFilasPrecio', () => {
  it('ignora títulos y lee las 8 columnas', () => {
    const texto =
      'MODELO\tEstilo\tCosto Unitario\tCosto Adicional\tCOSTO TOTAL\tPrecio Público\tPrecio CIERRE\tGanancia\r\n' +
      'Lattafa Yara\tDulce\t$ 100.000\t$ 5.000\t$ 105.000\t$ 200.000\t\t$ 95.000\r\n';
    expect(parseFilasPrecio(texto, ['Lattafa'])).toEqual([
      {
        linea: 2,
        marca: 'Lattafa',
        modelo: 'Yara',
        estilo: 'Dulce',
        costoUnitario: 100000,
        costoAdicional: 5000,
        precioPublico: 200000,
        precioCierre: null,
        errores: [],
      },
    ]);
  });
  it('NaN va a errores y "$ -" es null', () => {
    const f = parseFilasPrecio('Yara\tDulce\tabc\t$ -\t\t$ 2.000\t$ 1.000\t', [])[0];
    expect(f.costoUnitario).toBeNull();
    expect(f.costoAdicional).toBeNull();
    expect(f.errores).toHaveLength(1);
  });
  it('acepta 7 columnas (sin Ganancia) y rechaza 6', () => {
    const ok = parseFilasPrecio('Yara\tDulce\t$ 1.000\t$ 0\t$ 1.000\t$ 2.000\t$ 1.500', [])[0];
    expect(ok.errores).toEqual([]);
    expect(ok.precioCierre).toBe(1500);
    expect(parseFilasPrecio('Yara\tDulce\t$ 1.000\t$ 0\t$ 1.000\t$ 2.000', [])[0].errores).not.toEqual([]);
  });
});

describe('parseFilasVenta', () => {
  const FILA =
    '13/12/2026\tJames Toro\t3013016844\tLattafa Art Of Universe 3.4 EDP U\tCítrico\t$ 233.000\t$ 178.028\t$ 0\t$100.000\t$133.000\t$ 23.593\tPresencial\tAbonado\t0\tPerfume';
  const marcas = ['Lattafa'];

  it('lee una fila completa', () => {
    expect(parseFilasVenta(FILA, marcas)).toEqual([
      {
        linea: 1,
        fecha: '2026-12-13',
        cliente: 'James Toro',
        celular: '3013016844',
        textoProducto: 'Lattafa Art Of Universe 3.4 EDP U',
        marca: 'Lattafa',
        modelo: 'Art Of Universe 3.4 EDP U',
        estilo: 'Cítrico',
        precioVenta: 233000,
        costoProducto: 178028,
        costoEnvio: 0,
        abono: 100000,
        fuente: 'Presencial',
        estado: 'Abonado',
        errores: [],
      },
    ]);
  });
  it('abono "$ -" o vacío y envío vacío valen 0', () => {
    const a = parseFilasVenta(FILA.replace('$ 0\t$100.000', '\t$ -'), marcas)[0];
    expect(a.costoEnvio).toBe(0);
    expect(a.abono).toBe(0);
    expect(a.errores).toEqual([]);
    const b = parseFilasVenta(FILA.replace('$100.000', ''), marcas)[0];
    expect(b.abono).toBe(0);
    expect(b.errores).toEqual([]);
  });
  it('precio con guion ("$ -", "-", "$-", con NBSP) vale 0 y no bloquea Uso Personal', () => {
    for (const celda of ['$ -', '-', '$-', '\u00a0$ -\u00a0']) {
      const r = parseFilasVenta(FILA.replace('$ 233.000', celda).replace('Abonado', 'Uso Personal'), marcas)[0];
      expect(r.precioVenta).toBe(0);
      expect(r.errores).toEqual([]);
    }
  });
  it('precio vacío o mal escrito sigue siendo error', () => {
    const vacio = parseFilasVenta(FILA.replace('$ 233.000', ''), marcas)[0];
    expect(vacio.precioVenta).toBeNull();
    expect(vacio.errores).toEqual(['Precio de venta inválido.']);
    const malo = parseFilasVenta(FILA.replace('$ 233.000', 'abc'), marcas)[0];
    expect(malo.errores).toEqual(['Precio de venta inválido.']);
  });
  it('limpia el celular', () => {
    expect(parseFilasVenta(FILA.replace('3013016844', '301 301 6844'), marcas)[0].celular).toBe('3013016844');
  });
  it('acepta 13 columnas y rechaza 12', () => {
    const trece = FILA.split('\t').slice(0, 13).join('\t');
    expect(parseFilasVenta(trece, marcas)[0].errores).toEqual([]);
    const doce = FILA.split('\t').slice(0, 12).join('\t');
    expect(parseFilasVenta(doce, marcas)[0].errores.some((e) => e.startsWith('Faltan columnas'))).toBe(true);
  });
  it('ignora la fila de títulos', () => {
    const titulos = 'Fecha\tCliente\tCelular\tProducto\tEstilo\tPrecio venta\tCosto\tEnvío\tAbono\tSaldo\tGanancia\tFuente\tEstado\t\tCategoría';
    const r = parseFilasVenta(`${titulos}\n${FILA}`, marcas);
    expect(r).toHaveLength(1);
    expect(r[0].linea).toBe(2);
  });
  it('no pierde una primera fila con la fecha vacía', () => {
    const r = parseFilasVenta(FILA.replace('13/12/2026', ''), marcas);
    expect(r).toHaveLength(1);
    expect(r[0].fecha).toBeNull();
    expect(r[0].errores).toContain('Fecha inválida (usar dd/mm/aaaa).');
  });
  it('marca desconocida: marca null y error', () => {
    const f = parseFilasVenta(FILA, ['Otra'])[0];
    expect(f.marca).toBeNull();
    expect(f.errores).toContain('Marca desconocida: importa primero la compra.');
  });
  it('precio inválido o vacío es error; costo vacío queda null sin error', () => {
    const mal = parseFilasVenta(FILA.replace('$ 233.000', 'abc'), marcas)[0];
    expect(mal.precioVenta).toBeNull();
    expect(mal.errores).toContain('Precio de venta inválido.');
    const sinCosto = parseFilasVenta(FILA.replace('$ 178.028', ''), marcas)[0];
    expect(sinCosto.costoProducto).toBeNull();
    expect(sinCosto.errores).toEqual([]);
  });
});
