// /sitemap.xml generado con el catálogo actual de Supabase, para que cada
// producto nuevo llegue a Google sin tocar ningún archivo a mano.
import { sitemapXml } from "../src/app/lib/seo";
import { idsProductos, type EnvSupabase } from "../src/edge/catalogo";

export const onRequestGet: PagesFunction<EnvSupabase> = async ({ env }) => {
  const ids = await idsProductos(env);
  // Si Supabase no responde, 503: Google reintenta más tarde en vez de
  // quedarse con un sitemap sin productos.
  if (!ids) {
    return new Response("Catálogo no disponible, intenta más tarde.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "300" },
    });
  }
  return new Response(sitemapXml(ids), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};
