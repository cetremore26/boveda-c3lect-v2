import { useEffect } from "react";
import { useLocation } from "react-router";
import { useProductos } from "../context/ProductosContext";
import { clasificarRuta, metaDeRuta, ORIGEN, type MetaPagina, type ProductoSeo } from "../lib/seo";

// Mantiene <title>, descripción, Open Graph y canónica al día cuando se
// navega dentro de la SPA. La primera carga ya llega con todo esto escrito
// por el middleware de Cloudflare (functions/_middleware.ts); este componente
// cubre la navegación posterior y el entorno local (vite dev no corre el
// middleware). Ambos usan metaDeRuta(), así que siempre coinciden.
export default function MetaDeRuta() {
  const { pathname } = useLocation();
  const { productos, cargando, error } = useProductos();

  const ruta = clasificarRuta(pathname);
  let producto: ProductoSeo | null | undefined;
  if (ruta.tipo === "producto" && !cargando && !error) {
    const p = productos.find((x) => x.id === ruta.id);
    producto = p
      ? { id: p.id, display: p.display, cat: p.cat, marca: p.marca, imgs: p.imgs, descripcion: p.notas?.descripcion }
      : null;
  }
  const meta = metaDeRuta(pathname, producto);
  const clave = JSON.stringify(meta);

  // Los datos de producto (JSON-LD) los escribe solo el middleware, con
  // precio de invitado y reseñas. Aquí no se regeneran (el navegador no tiene
  // el resumen de reseñas y quitaría las estrellas); solo se borran cuando se
  // navega fuera del producto para el que se escribieron.
  const idProducto = ruta.tipo === "producto" ? ruta.id : null;
  useEffect(() => {
    document.head.querySelectorAll<HTMLScriptElement>("script[data-seo-producto]").forEach((s) => {
      if (s.dataset.seoProducto !== idProducto) s.remove();
    });
  }, [idProducto]);

  useEffect(() => {
    aplicarMeta(meta, pathname);
    // `clave` resume `meta`; el objeto se recrea en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, pathname]);

  return null;
}

function ponerContenido(selector: string, valor: string) {
  document.head.querySelector<HTMLMetaElement>(selector)?.setAttribute("content", valor);
}

function aplicarMeta(meta: MetaPagina, pathname: string) {
  document.title = meta.titulo;
  ponerContenido('meta[name="description"]', meta.descripcion);
  ponerContenido('meta[name="robots"]', meta.indexable ? "index, follow" : "noindex, follow");
  ponerContenido('meta[property="og:title"]', meta.titulo);
  ponerContenido('meta[property="og:description"]', meta.descripcion);
  ponerContenido('meta[property="og:url"]', meta.canonica ?? ORIGEN + pathname);
  ponerContenido('meta[property="og:image"]', meta.imagen);
  ponerContenido('meta[name="twitter:title"]', meta.titulo);
  ponerContenido('meta[name="twitter:description"]', meta.descripcion);
  ponerContenido('meta[name="twitter:image"]', meta.imagen);

  let canonica = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!meta.canonica) {
    canonica?.remove();
    return;
  }
  if (!canonica) {
    canonica = document.createElement("link");
    canonica.rel = "canonical";
    document.head.appendChild(canonica);
  }
  canonica.href = meta.canonica;
}
