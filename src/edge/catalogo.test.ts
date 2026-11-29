import { describe, expect, it, vi } from "vitest";
import { buscarProducto, idsProductos } from "./catalogo";

const env = { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_ANON_KEY: "anon" };

type Respuesta = { cuerpo: unknown; status?: number } | "error";

/** fetch falso que responde según la vista consultada. */
function supabaseFalso(vistas: Partial<Record<"catalogo_publico" | "resenas_publicas", Respuesta>>) {
  return vi.fn(async (url: string) => {
    const vista = url.includes("/resenas_publicas?") ? "resenas_publicas" : "catalogo_publico";
    const r = vistas[vista] ?? { cuerpo: [] };
    if (r === "error") throw new Error("red");
    return new Response(JSON.stringify(r.cuerpo), { status: r.status ?? 200 });
  });
}

const fila = {
  id: "r-q&q-1",
  display: "Q&Q",
  cat: "reloj",
  marca: "Q&Q",
  imgs: ["a.webp"],
  notas_descripcion: null,
  precio_final_invitado: 189000,
  disponible: true,
};

describe("buscarProducto", () => {
  it("mapea la fila, resume las reseñas y codifica el id en ambas consultas", async () => {
    const f = supabaseFalso({
      catalogo_publico: { cuerpo: [fila] },
      resenas_publicas: { cuerpo: [{ calificacion: 5 }, { calificacion: 4 }] },
    });
    const p = await buscarProducto(env, "r-q&q-1", f as unknown as typeof fetch);
    expect(p).toEqual({
      id: "r-q&q-1",
      display: "Q&Q",
      cat: "reloj",
      marca: "Q&Q",
      imgs: ["a.webp"],
      descripcion: null,
      precio: 189000,
      disponible: true,
      resenas: { promedio: 4.5, total: 2 },
    });
    const urls = f.mock.calls.map((c) => c[0]);
    expect(urls).toContainEqual(expect.stringContaining("/rest/v1/catalogo_publico?"));
    expect(urls).toContainEqual(expect.stringContaining("/rest/v1/resenas_publicas?select=calificacion&product_id=eq.r-q%26q-1"));
    expect(urls[0]).toContain("id=eq.r-q%26q-1");
  });

  it("sin reseñas → resenas null", async () => {
    const f = supabaseFalso({ catalogo_publico: { cuerpo: [fila] } });
    expect((await buscarProducto(env, "r-q&q-1", f as unknown as typeof fetch))?.resenas).toBeNull();
  });

  it("si las reseñas fallan, el producto sale igual sin estrellas", async () => {
    const f = supabaseFalso({ catalogo_publico: { cuerpo: [fila] }, resenas_publicas: "error" });
    const p = await buscarProducto(env, "r-q&q-1", f as unknown as typeof fetch);
    expect(p?.display).toBe("Q&Q");
    expect(p?.resenas).toBeNull();
  });

  it("null cuando no existe", async () => {
    const f = supabaseFalso({ catalogo_publico: { cuerpo: [] } });
    expect(await buscarProducto(env, "x", f as unknown as typeof fetch)).toBeNull();
  });

  it("undefined si el catálogo falla, no responde o faltan variables", async () => {
    const error500 = supabaseFalso({ catalogo_publico: { cuerpo: {}, status: 500 } });
    expect(await buscarProducto(env, "x", error500 as unknown as typeof fetch)).toBeUndefined();
    const caido = supabaseFalso({ catalogo_publico: "error" });
    expect(await buscarProducto(env, "x", caido as unknown as typeof fetch)).toBeUndefined();
    expect(await buscarProducto({}, "x", supabaseFalso({}) as unknown as typeof fetch)).toBeUndefined();
  });
});

describe("idsProductos", () => {
  it("devuelve los ids", async () => {
    const f = supabaseFalso({ catalogo_publico: { cuerpo: [{ id: "a" }, { id: "b" }] } });
    expect(await idsProductos(env, f as unknown as typeof fetch)).toEqual(["a", "b"]);
  });

  it("undefined si falla", async () => {
    const f = supabaseFalso({ catalogo_publico: { cuerpo: {}, status: 503 } });
    expect(await idsProductos(env, f as unknown as typeof fetch)).toBeUndefined();
  });
});
