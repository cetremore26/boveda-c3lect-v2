import type { ItemInventario } from '../../api/inventario';
import type { Precio } from '../../api/precios';
import type { ProductoAdmin } from '../../api/products';
import { useMarcaModeloToggle, NUEVA_MARCA, NUEVO_MODELO } from '../../hooks/useMarcaModeloToggle';
import { estilosDelCatalogo, modeloDesglosado } from '../estilos';
import {
  ESTADOS, FUENTES, modeloSinEstilo, opcionesEstiloVenta, opcionesModeloVenta, precioDeVariante, recalcEstado,
  type FormState,
} from './venta-form';

// Estilos definidos a nivel de módulo para que VentaForm no los pierda en cada render
const inp = 'bg-[#0A0A0A] border border-white/10 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C9A84C]/60 w-full';
const sel = inp + ' cursor-pointer';
const TITULO_BLOQUEADO = 'No se puede cambiar la marca, el modelo ni el estilo de una venta: bórrala y créala de nuevo.';

export function VentaForm({ title, f, setF, onSubmit, onCancel, error, saving, submitLabel, marcas, inventario, precios, productos, errorOpciones, edicion }: {
  title: string; f: FormState; setF: (fn: (prev: FormState) => FormState) => void;
  onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
  error: string; saving: boolean; submitLabel: string;
  marcas?: string[]; inventario?: ItemInventario[]; precios?: Precio[]; productos?: ProductoAdmin[];
  errorOpciones?: boolean;
  // Al editar, el backend no deja cambiar marca ni modelo.
  edicion?: boolean;
}) {
  const disponibles = inventario?.filter(i => i.stock > 0) ?? [];
  const marcasDisponibles = marcas ?? [];

  // El costo es el de la variante (modelo y estilo) en la tabla de precios.
  function costoDeVariante(marca: string, modelo: string, estilo: string, actual: string) {
    const precio = precioDeVariante(precios ?? [], marca, modelo, estilo);
    return precio ? String(precio.costoTotal) : actual;
  }

  function onModeloChange(marca: string, modelo: string) {
    const estilos = estilosDelCatalogo(marca, modelo, productos ?? []);
    // Modelo con estilos en inventario: los de su inventario; si no, los del catálogo.
    const conStock = opcionesEstiloVenta(modelo, inventario ?? []).map(o => o.value);
    const unico = modeloDesglosado(modelo, inventario ?? []) ? conStock : estilos;
    const estilo = unico.length === 1 ? unico[0] : '';
    setF(p => ({
      ...p,
      modelo,
      estilo,
      costoProducto: costoDeVariante(marca, modelo, estilo, p.costoProducto),
    }));
  }

  function onEstiloChange(estilo: string) {
    setF(p => ({ ...p, estilo, costoProducto: costoDeVariante(p.marca, p.modelo, estilo, p.costoProducto) }));
  }

  function handleMarcaChange(value: string) {
    if (value === NUEVA_MARCA) {
      setModoMarcaNueva(true);
      setModoModeloNuevo(true);
      setF(p => ({ ...p, marca: '', modelo: '', estilo: '', costoProducto: '' }));
    } else {
      setModoMarcaNueva(false);
      setModoModeloNuevo(false);
      setF(p => ({ ...p, marca: value, modelo: '', estilo: '', costoProducto: '' }));
    }
  }

  // Opciones para el selector de modelo, filtradas por la marca elegida:
  // - Si hay inventario con stock → muestra solo productos disponibles (nueva venta)
  // - Si hay precios pero no inventario → muestra todos los productos (editar venta)
  const modeloOpciones: { value: string; label: string }[] =
    disponibles.length > 0
      ? opcionesModeloVenta(inventario ?? [], f.marca)
      : [...new Set((precios ?? [])
          .filter(p => !f.marca || p.marca === f.marca)
          .map(p => p.modelo))]
          .map(m => ({ value: m, label: m }));

  const { modoMarcaNueva, setModoMarcaNueva, modoModeloNuevo, setModoModeloNuevo } =
    useMarcaModeloToggle(f.marca, f.modelo, marcasDisponibles, modeloOpciones.map(o => o.value));

  function handleModeloSelectChange(value: string) {
    if (value === NUEVO_MODELO) {
      setModoModeloNuevo(true);
      setF(p => ({ ...p, modelo: '', estilo: '', costoProducto: '' }));
    } else {
      onModeloChange(f.marca, value);
    }
  }

  // Modelo con stock repartido por estilo: el estilo es obligatorio y muestra su stock.
  const estilosConStock = edicion ? [] : opcionesEstiloVenta(f.modelo, inventario ?? []);
  const desglosado = !edicion && modeloDesglosado(f.modelo, inventario ?? []);
  const sinEstilo = !edicion && modeloSinEstilo(f.modelo, inventario ?? []);
  let estilosDisponibles = estilosDelCatalogo(f.marca, f.modelo, productos ?? []);
  if (f.estilo && !estilosDisponibles.includes(f.estilo)) estilosDisponibles = [f.estilo, ...estilosDisponibles];

  const precioCierreActual = precioDeVariante(precios ?? [], f.marca, f.modelo, f.estilo)?.precioCierre ?? null;

  return (
    <form onSubmit={onSubmit} className="rounded-lg border p-5 mb-5" style={{ background: '#161616', borderColor: 'rgba(201,168,76,0.2)' }}>
      <h2 className="text-sm font-medium text-[#C9A84C] mb-4">{title}</h2>
      {errorOpciones && <p className="text-xs text-red-400 mb-3">No se pudieron cargar marcas/modelos/inventario existentes — puedes escribirlos manualmente.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div><label className="text-xs text-white/40 mb-1 block">Fecha *</label>
          <input type="date" required value={f.fecha} onChange={e => setF(p => ({ ...p, fecha: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Cliente *</label>
          <input type="text" required placeholder="Nombre" value={f.cliente} onChange={e => setF(p => ({ ...p, cliente: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Celular</label>
          <input type="text" placeholder="300..." value={f.celular} onChange={e => setF(p => ({ ...p, celular: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Estado *</label>
          <select required value={f.estado} onChange={e => setF(p => ({ ...p, estado: e.target.value }))} className={sel}>
            {ESTADOS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div>
          <label className="text-xs text-white/40 mb-1 block">Marca *</label>
          {edicion ? (
            <input type="text" disabled value={f.marca} title={TITULO_BLOQUEADO}
              className={inp + ' opacity-50 cursor-not-allowed'} />
          ) : modoMarcaNueva ? (
            <div className="flex gap-2">
              <input type="text" required placeholder="Naviforce..." value={f.marca} onChange={e => setF(p => ({ ...p, marca: e.target.value }))} className={inp} />
              {marcasDisponibles.length > 0 && (
                <button type="button" onClick={() => { setModoMarcaNueva(false); setF(p => ({ ...p, marca: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                  Elegir existente
                </button>
              )}
            </div>
          ) : (
            <select required value={f.marca} onChange={e => handleMarcaChange(e.target.value)} className={sel}>
              <option value="">Seleccionar marca…</option>
              {marcasDisponibles.map(m => <option key={m} value={m}>{m}</option>)}
              <option value={NUEVA_MARCA}>+ Nueva marca</option>
            </select>
          )}
        </div>
        <div>
          <label className="text-xs text-white/40 mb-1 block">Modelo *</label>
          {edicion ? (
            <input type="text" disabled value={f.modelo} title={TITULO_BLOQUEADO}
              className={inp + ' opacity-50 cursor-not-allowed'} />
          ) : !modoModeloNuevo && modeloOpciones.length > 0 ? (
            <select required value={f.modelo} onChange={e => handleModeloSelectChange(e.target.value)} className={sel}>
              <option value="">Seleccionar producto…</option>
              {modeloOpciones.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
              <option value={NUEVO_MODELO}>+ Nuevo modelo (no listado)</option>
            </select>
          ) : (
            <div className="flex gap-2">
              <input type="text" required placeholder="NF 7105..." value={f.modelo} onChange={e => setF(p => ({ ...p, modelo: e.target.value }))} className={inp} />
              {modeloOpciones.length > 0 && (
                <button type="button" onClick={() => { setModoModeloNuevo(false); setF(p => ({ ...p, modelo: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                  Elegir existente
                </button>
              )}
            </div>
          )}
        </div>
        <div><label className="text-xs text-white/40 mb-1 block">Estilo{edicion ? '' : ' *'}</label>
          {edicion ? (
            <input type="text" disabled value={f.estilo} title={TITULO_BLOQUEADO}
              className={inp + ' opacity-50 cursor-not-allowed'} />
          ) : sinEstilo ? (
            <div>
              <input type="text" disabled value="" placeholder="Sin estilo en inventario"
                title="Corrige el estilo de este modelo en inventario antes de venderlo."
                className={inp + ' opacity-50 cursor-not-allowed'} />
              <p className="text-[11px] text-yellow-400/80 mt-1">Stock sin estilo: corrígelo en inventario antes de venderlo.</p>
            </div>
          ) : desglosado ? (
            <select required value={f.estilo} onChange={e => onEstiloChange(e.target.value)} className={sel}>
              <option value="">Seleccionar…</option>
              {estilosConStock.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : estilosDisponibles.length > 0 ? (
            <select required value={f.estilo} onChange={e => onEstiloChange(e.target.value)} className={sel}>
              <option value="">Seleccionar…</option>
              {estilosDisponibles.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
          ) : (
            <input type="text" required placeholder="Negro..." value={f.estilo} onChange={e => onEstiloChange(e.target.value)} className={inp} />
          )}
        </div>
        <div><label className="text-xs text-white/40 mb-1 block">Fuente</label>
          <select value={f.fuente} onChange={e => setF(p => ({ ...p, fuente: e.target.value }))} className={sel}>
            <option value="">—</option>
            {FUENTES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div><label className="text-xs text-white/40 mb-1 block">Precio Venta *</label>
          <input type="number" required min="0" placeholder="250000" value={f.precioVenta}
            onChange={e => setF(p => recalcEstado({ ...p, precioVenta: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Precio Cierre</label>
          <input type="number" readOnly tabIndex={-1} value={precioCierreActual ?? ''} placeholder="Auto"
            className={inp + ' opacity-50 cursor-not-allowed'} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Costo Envío</label>
          <input type="number" min="0" placeholder="0" value={f.costoEnvio}
            onChange={e => setF(p => ({ ...p, costoEnvio: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Abono/Pago *</label>
          <input type="number" required min="0" placeholder="250000" value={f.abono}
            onChange={e => setF(p => recalcEstado({ ...p, abono: e.target.value }))} className={inp} /></div>
      </div>
      {error && <p className="text-xs text-red-400 mb-3">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm text-white/50 hover:text-white">Cancelar</button>
        <button type="submit" disabled={saving} className="px-5 py-2 rounded text-sm font-medium" style={{ background: '#C9A84C', color: '#000' }}>
          {saving ? 'Guardando…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
