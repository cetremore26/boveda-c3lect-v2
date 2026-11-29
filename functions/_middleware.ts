// Middleware de Cloudflare Pages: corre antes de servir cada página HTML.
//
// La tienda es una SPA, así que todas las rutas reciben el mismo index.html.
// Sin este middleware Google veía en /catalog, /about o /product/:id el
// título, la descripción y la canónica de la home, y dejaba esas páginas sin
// indexar ("Descubierta/Rastreada: actualmente sin indexar"). Aquí se
// reescribe el <head> con los metadatos de la ruta (src/app/lib/seo.ts) y se
// responde 404 a las rutas que no existen, en vez de 200.
//
// Los archivos estáticos (/assets, /images, ...) no pasan por aquí: los
// excluye public/_routes.json.
import { clasificarRuta, jsonLdSeguro, metaDeRuta, ORIGEN, type MetaPagina, type Ruta } from "../src/app/lib/seo";
import { buscarProducto, type EnvSupabase } from "../src/edge/catalogo";
import { CABECERAS_SEGURIDAD } from "../src/edge/cabeceras";

function escaparAtributo(valor: string): string {
  return valor.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function reescritor(meta: MetaPagina, ruta: Ruta, pathname: string): HTMLRewriter {
  const contenido = (valor: string) => ({
    element(el: Element) {
      el.setAttribute("content", valor);
    },
  });
  const url = meta.canonica ?? ORIGEN + pathname;
  return new HTMLRewriter()
    .on("title", { element: (el) => void el.setInnerContent(meta.titulo) })
    .on('meta[name="description"]', contenido(meta.descripcion))
    .on('meta[name="robots"]', contenido(meta.indexable ? "index, follow" : "noindex, follow"))
    .on('meta[property="og:title"]', contenido(meta.titulo))
    .on('meta[property="og:description"]', contenido(meta.descripcion))
    .on('meta[property="og:url"]', contenido(url))
    .on('meta[property="og:image"]', contenido(meta.imagen))
    .on('meta[name="twitter:title"]', contenido(meta.titulo))
    .on('meta[name="twitter:description"]', contenido(meta.descripcion))
    .on('meta[name="twitter:image"]', contenido(meta.imagen))
    .on('link[rel="canonical"]', { element: (el) => void el.remove() })
    .on("head", {
      element(el) {
        if (meta.canonica) {
          el.append(`<link rel="canonical" href="${escaparAtributo(meta.canonica)}" />`, { html: true });
        }
        // Datos de producto para Google. Solo se escriben aquí, en el HTML
        // inicial (que es lo que Google procesa); <MetaDeRuta> los quita al
        // navegar a otra página para que no queden los de un producto viejo.
        if (meta.jsonLd && ruta.tipo === "producto") {
          el.append(
            `<script type="application/ld+json" data-seo-producto="${escaparAtributo(ruta.id)}">${jsonLdSeguro(meta.jsonLd)}</script>`,
            { html: true },
          );
        }
      },
    });
}

export const onRequest: PagesFunction<EnvSupabase> = async (context) => {
  const { request, env } = context;
  const esLectura = request.method === "GET" || request.method === "HEAD";
  if (!esLectura) return context.next();

  // Sin validadores condicionales: el index.html tiene un solo ETag para
  // todas las rutas, pero el HTML que sale de aquí es distinto en cada una.
  const peticion = new Request(request);
  peticion.headers.delete("If-None-Match");
  peticion.headers.delete("If-Modified-Since");
  const respuesta = await context.next(peticion);

  const esHtml = (respuesta.headers.get("Content-Type") ?? "").includes("text/html");
  if (respuesta.status !== 200 || !esHtml) return respuesta;

  const { pathname } = new URL(request.url);
  const ruta = clasificarRuta(pathname);
  const producto = ruta.tipo === "producto" ? await buscarProducto(env, ruta.id) : undefined;
  const meta = metaDeRuta(pathname, producto);

  const headers = new Headers(respuesta.headers);
  for (const [nombre, valor] of Object.entries(CABECERAS_SEGURIDAD)) headers.set(nombre, valor);
  if (!meta.indexable) headers.set("X-Robots-Tag", "noindex");
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.delete("Last-Modified");

  return reescritor(meta, ruta, pathname).transform(
    new Response(respuesta.body, { status: meta.estado, headers }),
  );
};
