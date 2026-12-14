import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({ api: { post: vi.fn() } }));

import { api } from './client';
import { comprasApi, type FilaCompraImport } from './compras';

const post = vi.mocked(api.post);

const filas: FilaCompraImport[] = [
  {
    fecha: '2026-12-01',
    marca: 'Nike',
    modelo: 'Dunk Low',
    estilo: 'Panda',
    cantidad: 2,
    costoUnitario: 100000,
    categoria: 'Accesorio',
  },
];

describe('comprasApi importación', () => {
  beforeEach(() => post.mockReset());

  it('revisarImportacion envía { filas } y devuelve data.filas', async () => {
    const revision = [{ indice: 0, estado: 'nueva', mensajes: [] }];
    post.mockResolvedValue({ data: { filas: revision } });
    await expect(comprasApi.revisarImportacion(filas)).resolves.toEqual(revision);
    expect(post).toHaveBeenCalledWith('/compras/importar/revisar', { filas });
  });

  it('importar envía { filas } y devuelve data.importadas', async () => {
    post.mockResolvedValue({ data: { importadas: 1 } });
    await expect(comprasApi.importar(filas)).resolves.toBe(1);
    expect(post).toHaveBeenCalledWith('/compras/importar', { filas });
  });
});
