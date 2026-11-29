import { describe, expect, it } from "vitest";
import { clasificarRuta, jsonLdSeguro, metaDeRuta, rutaProducto, sitemapXml, urlImagen, type ProductoSeo } from "./seo";

const perfume: ProductoSeo = {
  id: "p-armaf-odyssey",
  display: "Armaf Odyssey — Especiado",
  cat: "perfume",
  marca: "Armaf",
  imgs: ["images\\perfumes\\armaf-1.webp"],
  descripcion: "Fragancia amaderada y especiada. ".repeat(10),
};

const reloj: ProductoSeo = {
  id: "r-q&q-q949j401y-plata",
  display: "Q&Q Q949J401Y — Plata",
  cat: "reloj",
  marca: "Q&Q",
  imgs: ["images/relojes/q&q-1.webp"],
};

describe("clasificarRuta", () => {
  it.each([
    ["/", "publica"],
    ["/catalog", "publica"],
    ["/catalog/", "publica"],
    ["/catalog/watches", "categoria"],
    ["/product/abc", "producto"],
    ["/login", "privada"],
    ["/cuenta/datos", "privada"],
    ["/checkout/success", "privada"],
    ["/search", "privada"],
    ["/admin/productos", "privada"],
    ["/catalog/zapatos", "desconocida"],
    ["/no-existe", "desconocida"],
    ["/product/%E0%A4%A", "desconocida"],
  ])("%s → %s", (ruta, tipo) => expect(clasificarRuta(ruta).tipo).toBe(tipo));

  it("decodifica el id del producto", () =>
    expect(clasificarRuta("/product/r-q%26q-1")).toEqual({ tipo: "producto", id: "r-q&q-1" }));
});

describe("metaDeRuta", () => {
  it("cada página pública es canónica de sí misma, no de la home", () => {
    expect(metaDeRuta("/catalog").canonica).toBe("https://c3lect.com/catalog");
    expect(metaDeRuta("/about/").canonica).toBe("https://c3lect.com/about");
    expect(metaDeRuta("/").canonica).toBe("https://c3lect.com/");
    expect(metaDeRuta("/catalog/perfumes").canonica).toBe("https://c3lect.com/catalog/perfumes");
  });

  it("producto: título, canónica e imagen propios", () => {
    const m = metaDeRuta("/product/r-q&q-q949j401y-plata", reloj);
    expect(m.titulo).toBe("Q&Q Q949J401Y — Plata | C3LECT");
    expect(m.canonica).toBe("https://c3lect.com/product/r-q&q-q949j401y-plata");
    expect(m.imagen).toBe("https://c3lect.com/images/relojes/q&q-1.webp");
    expect(m.descripcion).toBe("Reloj Q&Q Q949J401Y — Plata en C3LECT. Envío a todo Colombia.");
    expect(m.estado).toBe(200);
  });

  it("producto: usa la descripción del perfume recortada a 160 caracteres", () => {
    const m = metaDeRuta("/product/p-armaf-odyssey", perfume);
    expect(m.descripcion.length).toBeLessThanOrEqual(160);
    expect(m.descripcion.endsWith("…")).toBe(true);
    expect(m.imagen).toBe("https://c3lect.com/images/perfumes/armaf-1.webp");
  });

  it("producto: antepone la marca cuando el nombre no la trae", () => {
    const m = metaDeRuta("/product/x", { ...reloj, display: "Q949J401Y — Plata" });
    expect(m.descripcion).toBe("Reloj Q&Q Q949J401Y — Plata en C3LECT. Envío a todo Colombia.");
  });

  it("producto inexistente → 404 sin canónica", () => {
    const m = metaDeRuta("/product/no-existe", null);
    expect(m.estado).toBe(404);
    expect(m.canonica).toBeNull();
    expect(m.indexable).toBe(false);
  });

  it("producto aún sin datos → 200 con canónica propia (no se desindexa por una caída)", () => {
    const m = metaDeRuta("/product/abc");
    expect(m.estado).toBe(200);
    expect(m.canonica).toBe("https://c3lect.com/product/abc");
  });

  it("páginas privadas: 200 pero noindex y sin canónica", () => {
    const m = metaDeRuta("/checkout");
    expect(m).toMatchObject({ estado: 200, indexable: false, canonica: null });
  });

  it("rutas desconocidas → 404", () => expect(metaDeRuta("/catalog/zapatos").estado).toBe(404));
});

describe("datos estructurados de producto (JSON-LD)", () => {
  const completo: ProductoSeo = {
    ...reloj,
    imgs: ["images/relojes/q&q-1.webp", "images\\relojes\\q&q-2.webp"],
    precio: 189000,
    disponible: true,
    resenas: { promedio: 4.5, total: 2 },
  };

  it("publica nombre, marca, imágenes, precio en COP y disponibilidad", () => {
    const d = metaDeRuta("/product/r-q&q-q949j401y-plata", completo).jsonLd!;
    expect(d).toMatchObject({
      "@type": "Product",
      name: "Q&Q Q949J401Y — Plata",
      sku: "r-q&q-q949j401y-plata",
      brand: { "@type": "Brand", name: "Q&Q" },
      image: ["https://c3lect.com/images/relojes/q&q-1.webp", "https://c3lect.com/images/relojes/q&q-2.webp"],
      offers: {
        "@type": "Offer",
        url: "https://c3lect.com/product/r-q&q-q949j401y-plata",
        priceCurrency: "COP",
        price: 189000,
        availability: "https://schema.org/InStock",
      },
      aggregateRating: { ratingValue: 4.5, reviewCount: 2, bestRating: 5, worstRating: 1 },
    });
  });

  it("agotado → OutOfStock", () => {
    const d = metaDeRuta("/product/x", { ...completo, disponible: false }).jsonLd!;
    expect((d.offers as Record<string, unknown>).availability).toBe("https://schema.org/OutOfStock");
  });

  it("sin reseñas no publica estrellas; sin precio no publica oferta", () => {
    const d = metaDeRuta("/product/x", { ...completo, resenas: null, precio: null }).jsonLd!;
    expect(d).not.toHaveProperty("aggregateRating");
    expect(d).not.toHaveProperty("offers");
  });

  it("usa la descripción completa del perfume, sin recortar", () => {
    const d = metaDeRuta("/product/p-armaf-odyssey", perfume).jsonLd!;
    expect(d.description).toBe(perfume.descripcion!.trim());
  });

  it("solo las fichas de producto llevan JSON-LD", () => {
    expect(metaDeRuta("/catalog").jsonLd).toBeUndefined();
    expect(metaDeRuta("/product/x", null).jsonLd).toBeUndefined();
  });

  it("jsonLdSeguro impide cerrar la etiqueta <script> desde los datos", () => {
    const texto = jsonLdSeguro({ name: "</script><script>alert(1)</script>" });
    expect(texto).not.toContain("</script>");
    expect(JSON.parse(texto)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});

describe("utilidades", () => {
  it("rutaProducto coincide con los <Link> de la tienda", () => {
    expect(rutaProducto("r-q&q-1")).toBe("/product/r-q&q-1");
    expect(rutaProducto("con espacio")).toBe("/product/con%20espacio");
  });

  it("urlImagen normaliza las barras invertidas", () =>
    expect(urlImagen("images\\relojes\\a.webp")).toBe("https://c3lect.com/images/relojes/a.webp"));

  it("sitemap incluye páginas fijas y productos, con & escapado", () => {
    const xml = sitemapXml(["r-q&q-1"]);
    expect(xml).toContain("<loc>https://c3lect.com/catalog/watches</loc>");
    expect(xml).toContain("<loc>https://c3lect.com/opiniones</loc>");
    expect(xml).toContain("<loc>https://c3lect.com/product/r-q&amp;q-1</loc>");
    expect(xml).not.toContain("/login");
  });
});
