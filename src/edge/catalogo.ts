// Lectura del catálogo desde las Pages Functions de Cloudflare (functions/).
// Usa la REST de Supabase con fetch en vez de supabase-js para no meter el
// SDK en el bundle del edge. Solo lee la vista pública `catalogo_publico`,
// igual que la tienda (ver src/app/data/products.ts).
import type { ProductoSeo } from "../app/lib/seo";

/** Variables de entorno del proyecto de Pages (las mismas del build de Vite). */
export interface EnvSupabase {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

type Fetch = typeof fetch;

const TIEMPO_MAXIMO_MS = 3000;

interface FilaSeo {
  id: string;
  display: string;
  cat: ProductoSeo["cat"];
  marca: string | null;
  imgs: string[];
  notas_descripcion: string | null;
}

async function consultar<T>(env: EnvSupabase, query: string, fetchFn: Fetch): Promise<T[] | undefined> {
  const url = env.VITE_SUPABASE_URL;
  const clave = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !clave) return undefined;
  try {
    const res = await fetchFn(`${url}/rest/v1/catalogo_publico?${query}`, {
      headers: { apikey: clave, Authorization: `Bearer ${clave}` },
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as T[];
  } catch {
    return undefined;
  }
}

/**
 * El producto con ese id; null si no existe; undefined si no se pudo
 * averiguar (sin variables de entorno, Supabase caído o lento).
 */
export async function buscarProducto(
  env: EnvSupabase,
  id: string,
  fetchFn: Fetch = fetch,
): Promise<ProductoSeo | null | undefined> {
  const filas = await consultar<FilaSeo>(
    env,
    `select=id,display,cat,marca,imgs,notas_descripcion&id=eq.${encodeURIComponent(id)}&limit=1`,
    fetchFn,
  );
  if (!filas) return undefined;
  const fila = filas[0];
  if (!fila) return null;
  return {
    id: fila.id,
    display: fila.display,
    cat: fila.cat,
    marca: fila.marca,
    imgs: fila.imgs ?? [],
    descripcion: fila.notas_descripcion,
  };
}

/** Ids de todo el catálogo público, o undefined si no se pudo leer. */
export async function idsProductos(env: EnvSupabase, fetchFn: Fetch = fetch): Promise<string[] | undefined> {
  const filas = await consultar<{ id: string }>(env, "select=id&order=id", fetchFn);
  return filas?.map((f) => f.id);
}
