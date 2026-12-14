import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({ api: { post: vi.fn() } }));

import { api } from './client';
import { preciosApi, type FilaPrecioImport } from './precios';

const post = vi.mocked(api.post);

const filas: FilaPrecioImport[] = [
  { marca: 'Nike', modelo: 'Dunk Low', estilo: 'Panda', precioPublico: 300000 },
];

describe('preciosApi importación', () => {
  beforeEach(() => post.mockReset());

  it('revisarImportacion envía { filas } y devuelve data.filas', async () => {
    const revision = [
      {
        indice: 0,
        estado: 'cambia',
        mensajes: [],
        cambios: [{ campo: 'precioPublico', antes: null, despues: 300000 }],
        avisoCostoUnitario: null,
        noPublicado: false,
      },
    ];
    post.mockResolvedValue({ data: { filas: revision } });
    await expect(preciosApi.revisarImportacion(filas)).resolves.toEqual(revision);
    expect(post).toHaveBeenCalledWith('/precios/importar/revisar', { filas });
  });

  it('importar envía { filas } y devuelve data.actualizados', async () => {
    post.mockResolvedValue({ data: { actualizados: 1 } });
    await expect(preciosApi.importar(filas)).resolves.toBe(1);
    expect(post).toHaveBeenCalledWith('/precios/importar', { filas });
  });
});
