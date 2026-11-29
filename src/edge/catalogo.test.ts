import { describe, expect, it, vi } from "vitest";
import { buscarProducto, idsProductos } from "./catalogo";

const env = { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_ANON_KEY: "anon" };

const responde = (cuerpo: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(cuerpo), { status })) as unknown as typeof fetch;

describe("buscarProducto", () => {
  it("mapea la fila y consulta la vista pública con el id codificado", async () => {
    const f = responde([
      { id: "r-q&q-1", display: "Q&Q", cat: "reloj", marca: "Q&Q", imgs: ["a.webp"], notas_descripcion: null },
    ]);
    const p = await buscarProducto(env, "r-q&q-1", f);
    expect(p).toEqual({ id: "r-q&q-1", display: "Q&Q", cat: "reloj", marca: "Q&Q", imgs: ["a.webp"], descripcion: null });
    const url = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url).toContain("/rest/v1/catalogo_publico?");
    expect(url).toContain("id=eq.r-q%26q-1");
  });

  it("null cuando no existe", async () => expect(await buscarProducto(env, "x", responde([]))).toBeNull());

  it("undefined si Supabase falla, no responde o faltan variables", async () => {
    expect(await buscarProducto(env, "x", responde({}, 500))).toBeUndefined();
    const rechaza = vi.fn(async () => { throw new Error("red"); }) as unknown as typeof fetch;
    expect(await buscarProducto(env, "x", rechaza)).toBeUndefined();
    expect(await buscarProducto({}, "x", responde([]))).toBeUndefined();
  });
});

describe("idsProductos", () => {
  it("devuelve los ids", async () =>
    expect(await idsProductos(env, responde([{ id: "a" }, { id: "b" }]))).toEqual(["a", "b"]));

  it("undefined si falla", async () => expect(await idsProductos(env, responde({}, 503))).toBeUndefined());
});
