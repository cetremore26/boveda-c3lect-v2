// Lectura del catálogo desde las Pages Functions de Cloudflare (functions/).
// Usa la REST de Supabase con fetch en vez de supabase-js para no meter el
// SDK en el bundle del edge. Solo lee las vistas públicas `catalogo_publico`
// y `resenas_publicas`, igual que la tienda (ver src/app/data/).
import type { ProductoSeo } from "../app/lib/seo";
import { resumirResenas } from "../app/lib/resenas";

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
  precio_final_invitado: number | null;
  disponible: boolean;
}

type Vista = "catalogo_publico" | "resenas_publicas";

async function consultar<T>(
  env: EnvSupabase,
  vista: Vista,
  query: string,
  fetchFn: Fetch,
): Promise<T[] | undefined> {
  const url = env.VITE_SUPABASE_URL;
  const clave = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !clave) return undefined;
  try {
    const res = await fetchFn(`${url}/rest/v1/${vista}?${query}`, {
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
  const filtro = encodeURIComponent(id);
  const [filas, resenas] = await Promise.all([
    consultar<FilaSeo>(
      env,
      "catalogo_publico",
      `select=id,display,cat,marca,imgs,notas_descripcion,precio_final_invitado,disponible&id=eq.${filtro}&limit=1`,
      fetchFn,
    ),
    consultar<{ calificacion: number }>(env, "resenas_publicas", `select=calificacion&product_id=eq.${filtro}`, fetchFn),
  ]);
  if (!filas) return undefined;
  const fila = filas[0];
  if (!fila) return null;
  // Si las reseñas no cargan, el producto sale igual, solo que sin estrellas.
  const resumen = resenas ? resumirResenas(resenas) : null;
  return {
    id: fila.id,
    display: fila.display,
    cat: fila.cat,
    marca: fila.marca,
    imgs: fila.imgs ?? [],
    descripcion: fila.notas_descripcion,
    precio: fila.precio_final_invitado,
    disponible: fila.disponible,
    resenas: resumen && resumen.total > 0 ? { promedio: resumen.promedio, total: resumen.total } : null,
  };
}

/** Ids de todo el catálogo público, o undefined si no se pudo leer. */
export async function idsProductos(env: EnvSupabase, fetchFn: Fetch = fetch): Promise<string[] | undefined> {
  const filas = await consultar<{ id: string }>(env, "catalogo_publico", "select=id&order=id", fetchFn);
  return filas?.map((f) => f.id);
}
