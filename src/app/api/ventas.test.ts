import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({ api: { post: vi.fn() } }));

import { api } from './client';
import { type FilaVentaImport, ventasApi } from './ventas';

const post = vi.mocked(api.post);

const filas: FilaVentaImport[] = [
  {
    fecha: '2026-12-01',
    cliente: 'Ana Pérez',
    celular: '3001234567',
    marca: 'Nike',
    modelo: 'Dunk Low',
    estilo: 'Panda',
    precioVenta: 350000,
    costoProducto: null,
    costoEnvio: 10000,
    abono: 100000,
    fuente: 'WhatsApp',
    estado: 'Abonado',
  },
];

describe('ventasApi importación', () => {
  beforeEach(() => post.mockReset());

  it('revisarImportacion envía { filas } y devuelve data.filas', async () => {
    const revision = [
      {
        indice: 0,
        estado: 'nueva',
        mensajes: [],
        avisos: [],
        costoProducto: 120000,
        estadoFinal: 'Abonado',
        cambio: null,
      },
    ];
    post.mockResolvedValue({ data: { filas: revision } });
    await expect(ventasApi.revisarImportacion(filas)).resolves.toEqual(revision);
    expect(post).toHaveBeenCalledWith('/ventas/importar/revisar', { filas });
  });

  it('importar envía { filas, incluidas } y devuelve data', async () => {
    const resultado = { creadas: 1, actualizadas: 0 };
    post.mockResolvedValue({ data: resultado });
    await expect(ventasApi.importar(filas, [0])).resolves.toEqual(resultado);
    expect(post).toHaveBeenCalledWith('/ventas/importar', { filas, incluidas: [0] });
  });
});
