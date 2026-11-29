// Metadatos SEO por ruta: título, descripción, canónica, indexación y código
// HTTP. Es la única fuente de verdad y la usan dos lados:
//   - el middleware de Cloudflare Pages (functions/_middleware.ts), que los
//     escribe en el HTML ANTES de que llegue a Google;
//   - el componente <MetaDeRuta> del navegador, que los mantiene al día
//     cuando se navega dentro de la SPA.
// Por eso este módulo es puro: nada de import.meta.env, DOM ni Supabase.

export const ORIGEN = "https://c3lect.com";

const MARCA = "C3LECT";
const TITULO_HOME = "C3LECT — Relojería y Perfumería Premium";
const DESCRIPCION_HOME =
  "C3LECT — Relojería de precisión y perfumería de autor. Piezas seleccionadas con criterio excepcional. Envío a todo Colombia.";
const IMAGEN_HOME = `${ORIGEN}/images/homePage-C3LECT.webp`;
const LARGO_DESCRIPCION = 160;

/** Lo mínimo de un producto que hace falta para sus metadatos. */
export interface ProductoSeo {
  id: string;
  display: string;
  cat: "reloj" | "perfume" | "accesorio";
  marca?: string | null;
  imgs: string[];
  descripcion?: string | null;
  /** Precio que ve un visitante sin sesión (con promociones para invitados). */
  precio?: number | null;
  disponible?: boolean;
  /** Resumen de las reseñas publicadas; sin reseñas no se publican estrellas. */
  resenas?: { promedio: number; total: number } | null;
}

export interface MetaPagina {
  titulo: string;
  descripcion: string;
  /** URL absoluta canónica; null en páginas que no se indexan. */
  canonica: string | null;
  indexable: boolean;
  imagen: string;
  /** Código HTTP con el que el servidor debe responder esta ruta. */
  estado: 200 | 404;
  /** Datos estructurados schema.org (JSON-LD), solo en fichas de producto. */
  jsonLd?: Record<string, unknown>;
}

export type Ruta =
  | { tipo: "publica"; ruta: string }
  | { tipo: "categoria"; slug: CategoriaSlug }
  | { tipo: "producto"; id: string }
  | { tipo: "privada" }
  | { tipo: "desconocida" };

type CategoriaSlug = "watches" | "perfumes" | "accesorios";

const CATEGORIAS: Record<CategoriaSlug, { titulo: string; descripcion: string }> = {
  watches: {
    titulo: "Relojes",
    descripcion:
      "Relojes de hombre y mujer seleccionados por C3LECT: relojería de precisión con envío a todo Colombia.",
  },
  perfumes: {
    titulo: "Perfumes",
    descripcion:
      "Perfumería de autor seleccionada por C3LECT: fragancias para hombre y mujer con envío a todo Colombia.",
  },
  accesorios: {
    titulo: "Accesorios",
    descripcion: "Accesorios seleccionados por C3LECT para complementar tu estilo. Envío a todo Colombia.",
  },
};

const PUBLICAS: Record<string, { titulo: string; descripcion: string }> = {
  "/": { titulo: TITULO_HOME, descripcion: DESCRIPCION_HOME },
  "/catalog": {
    titulo: `Catálogo | ${MARCA}`,
    descripcion:
      "Catálogo completo de C3LECT: relojes, perfumes y accesorios seleccionados con criterio excepcional. Envío a todo Colombia.",
  },
  "/opiniones": {
    titulo: `Opiniones de clientes | ${MARCA}`,
    descripcion: "Lo que dicen los clientes de C3LECT sobre sus relojes y perfumes.",
  },
  "/about": {
    titulo: `Nosotros | ${MARCA}`,
    descripcion:
      "Conoce C3LECT: relojería de precisión y perfumería de autor, piezas seleccionadas con criterio excepcional.",
  },
  "/contact": {
    titulo: `Contacto | ${MARCA}`,
    descripcion: "Escríbenos para asesoría, pedidos y envíos. Atención de C3LECT por WhatsApp e Instagram.",
  },
};

/** Rutas que existen pero no deben aparecer en Google (cuenta, compra, búsqueda, admin). */
const PRIVADAS = [
  /^\/login$/,
  /^\/register$/,
  /^\/reset-password$/,
  /^\/search$/,
  /^\/cuenta(\/.*)?$/,
  /^\/checkout(\/(success|failure|pending))?$/,
  /^\/admin(\/.*)?$/,
];

/** Quita la barra final ("/catalog/" → "/catalog") salvo en la raíz. */
function normalizar(pathname: string): string {
  const sinBarra = pathname.replace(/\/+$/, "");
  return sinBarra === "" ? "/" : sinBarra;
}

function decodificar(segmento: string): string | null {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return null;
  }
}

export function clasificarRuta(pathname: string): Ruta {
  const ruta = normalizar(pathname);
  if (ruta in PUBLICAS) return { tipo: "publica", ruta };

  const categoria = /^\/catalog\/([^/]+)$/.exec(ruta);
  if (categoria) {
    const slug = categoria[1];
    return slug in CATEGORIAS ? { tipo: "categoria", slug: slug as CategoriaSlug } : { tipo: "desconocida" };
  }

  const producto = /^\/product\/([^/]+)$/.exec(ruta);
  if (producto) {
    const id = decodificar(producto[1]);
    return id ? { tipo: "producto", id } : { tipo: "desconocida" };
  }

  if (PRIVADAS.some((re) => re.test(ruta))) return { tipo: "privada" };
  return { tipo: "desconocida" };
}

/** Ruta de la ficha de un producto, igual a los <Link> de la tienda. */
export function rutaProducto(id: string): string {
  return encodeURI(`/product/${id}`);
}

/** URL absoluta de una imagen del catálogo (algunas filas traen "\" como separador). */
export function urlImagen(ruta: string): string {
  return `${ORIGEN}/${encodeURI(ruta.replace(/\\/g, "/").replace(/^\/+/, ""))}`;
}

function recortar(texto: string): string {
  const limpio = texto.replace(/\s+/g, " ").trim();
  if (limpio.length <= LARGO_DESCRIPCION) return limpio;
  const corte = limpio.slice(0, LARGO_DESCRIPCION - 1);
  return `${corte.slice(0, corte.lastIndexOf(" "))}…`;
}

const NOMBRE_CATEGORIA: Record<ProductoSeo["cat"], string> = {
  reloj: "Reloj",
  perfume: "Perfume",
  accesorio: "Accesorio",
};

function metaProducto(p: ProductoSeo): MetaPagina {
  // "Reloj Q&Q" + "Q&Q Q949J401Y" repetiría la marca: solo se antepone si el
  // nombre no la trae ya.
  const yaLaNombra = p.marca && p.display.toLowerCase().startsWith(p.marca.toLowerCase());
  const marca = p.marca && !yaLaNombra ? ` ${p.marca}` : "";
  const descripcion = p.descripcion
    ? recortar(p.descripcion)
    : `${NOMBRE_CATEGORIA[p.cat]}${marca} ${p.display} en C3LECT. Envío a todo Colombia.`;
  const canonica = ORIGEN + rutaProducto(p.id);
  return {
    titulo: `${p.display} | ${MARCA}`,
    descripcion,
    canonica,
    indexable: true,
    imagen: p.imgs[0] ? urlImagen(p.imgs[0]) : IMAGEN_HOME,
    estado: 200,
    jsonLd: datosProducto(p, canonica, p.descripcion?.trim() || descripcion),
  };
}

/**
 * Ficha schema.org/Product para los resultados enriquecidos de Google
 * (precio, disponibilidad y estrellas). Todo lo que va aquí tiene que verse
 * también en la página: Google penaliza los datos que el visitante no ve.
 * Por eso el precio es el de invitado (Googlebot no tiene sesión) y las
 * estrellas solo salen cuando hay reseñas publicadas.
 */
function datosProducto(p: ProductoSeo, url: string, descripcion: string): Record<string, unknown> {
  const datos: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.display,
    sku: p.id,
    description: descripcion,
    image: p.imgs.length > 0 ? p.imgs.map(urlImagen) : [IMAGEN_HOME],
    url,
  };
  if (p.marca) datos.brand = { "@type": "Brand", name: p.marca };
  if (p.precio != null && p.precio > 0) {
    datos.offers = {
      "@type": "Offer",
      url,
      priceCurrency: "COP",
      price: p.precio,
      availability: p.disponible === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      seller: { "@type": "Organization", name: MARCA },
    };
  }
  if (p.resenas && p.resenas.total > 0) {
    datos.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: p.resenas.promedio,
      reviewCount: p.resenas.total,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return datos;
}

/**
 * JSON listo para ir dentro de <script type="application/ld+json">. Se
 * escapa "<" para que un "</script>" en un nombre o descripción no pueda
 * cerrar la etiqueta antes de tiempo.
 */
export function jsonLdSeguro(datos: Record<string, unknown>): string {
  return JSON.stringify(datos).replace(/</g, "\\u003c");
}

const NO_ENCONTRADA: MetaPagina = {
  titulo: `Página no encontrada | ${MARCA}`,
  descripcion: DESCRIPCION_HOME,
  canonica: null,
  indexable: false,
  imagen: IMAGEN_HOME,
  estado: 404,
};

/**
 * Metadatos de una ruta.
 *
 * `producto` solo importa en las fichas (/product/:id):
 *   - un ProductoSeo → metadatos del producto;
 *   - null → el producto no existe (404);
 *   - undefined → todavía no se sabe (catálogo cargando o Supabase caído):
 *     se responde 200 con la canónica de la propia URL, para que una caída
 *     temporal no saque productos reales del índice de Google.
 */
export function metaDeRuta(pathname: string, producto?: ProductoSeo | null): MetaPagina {
  const ruta = clasificarRuta(pathname);
  switch (ruta.tipo) {
    case "publica": {
      const { titulo, descripcion } = PUBLICAS[ruta.ruta];
      return { titulo, descripcion, canonica: ORIGEN + ruta.ruta, indexable: true, imagen: IMAGEN_HOME, estado: 200 };
    }
    case "categoria": {
      const { titulo, descripcion } = CATEGORIAS[ruta.slug];
      return {
        titulo: `${titulo} | ${MARCA}`,
        descripcion,
        canonica: `${ORIGEN}/catalog/${ruta.slug}`,
        indexable: true,
        imagen: IMAGEN_HOME,
        estado: 200,
      };
    }
    case "producto":
      if (producto) return metaProducto(producto);
      if (producto === null) return NO_ENCONTRADA;
      return {
        titulo: TITULO_HOME,
        descripcion: DESCRIPCION_HOME,
        canonica: ORIGEN + rutaProducto(ruta.id),
        indexable: true,
        imagen: IMAGEN_HOME,
        estado: 200,
      };
    case "privada":
      return { titulo: TITULO_HOME, descripcion: DESCRIPCION_HOME, canonica: null, indexable: false, imagen: IMAGEN_HOME, estado: 200 };
    case "desconocida":
      return NO_ENCONTRADA;
  }
}

/** Rutas indexables fijas (sin productos), en el orden del sitemap. */
export const RUTAS_SITEMAP = [
  ...Object.keys(PUBLICAS),
  ...Object.keys(CATEGORIAS).map((slug) => `/catalog/${slug}`),
];

function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function sitemapXml(idsProductos: string[]): string {
  const urls = [...RUTAS_SITEMAP.map((r) => ORIGEN + r), ...idsProductos.map((id) => ORIGEN + rutaProducto(id))];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${escaparXml(u)}</loc></url>`).join("\n") +
    "\n</urlset>\n"
  );
}
