import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, X } from 'lucide-react';
import { comprasApi, type Compra } from '../../api/compras';
import { mensajeDeError, type Paginado } from '../../api/common';
import { inventarioApi, type ItemInventario } from '../../api/inventario';
import { marcasApi } from '../../api/marcas';
import { productsApi, type ProductoAdmin } from '../../api/products';
import { metricsApi, type Financiero } from '../../api/metrics';
import { formatPrecio as COP, formatFecha as fmtFecha, hoyLocal } from '../../lib/format';
import { ImportarCompras } from '../importar/ImportarCompras';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useMarcaModeloToggle, NUEVA_MARCA, NUEVO_MODELO } from '../../hooks/useMarcaModeloToggle';
import { useRefetchOnFocus } from '../../hooks/useRefetchOnFocus';
import {
  avisoEstiloNuevo, compraAnteriorAlDesglose, estiloValido, opcionesEstiloCompra, opcionesEstiloConActual,
  preguntaEstiloExistente, resolverEstiloExistente, textoPreguntaEstiloExistente, unidadesQueSalenAlEditar,
  type PreguntaEstiloExistente,
} from '../estilos';

const CATEGORIAS = ['Reloj', 'Perfume', 'Accesorio'];


function formVacio() {
  return {
    fecha: hoyLocal(),
    marca: '', modelo: '', estilo: '', estiloExistente: '', cantidad: '1', costoUnitario: '', categoria: 'Reloj',
  };
}
type FormState = ReturnType<typeof formVacio>;

/** `estiloExistente` a enviar solo si el formulario lo está preguntando. */
function conEstiloExistente(pregunta: PreguntaEstiloExistente | null, f: FormState) {
  return pregunta ? { estiloExistente: resolverEstiloExistente(pregunta, f.estiloExistente) } : {};
}

const inp = 'bg-[#0A0A0A] border border-white/10 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C9A84C]/60 w-full';
const sel = inp + ' cursor-pointer';
const NUEVO_ESTILO = '__nuevo_estilo__';

function CompraForm({ title, f, setF, costoPreview, onSubmit, onCancel, error, saving, submitLabel, marcas, modelosPorMarca, errorOpciones, inventario, productos, estiloBloqueado = false, pregunta }: {
  title: string; f: FormState; setF: (fn: (p: FormState) => FormState) => void;
  costoPreview: number; onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
  error: string; saving: boolean; submitLabel: string; marcas: string[]; modelosPorMarca: Record<string, string[]>;
  errorOpciones: boolean; inventario: ItemInventario[]; productos: ProductoAdmin[];
  /** Compra sin estilo anterior al desglose: su estilo no se puede cambiar. */
  estiloBloqueado?: boolean;
  /** De qué estilo son las unidades sin estilo del modelo, si hay que preguntarlo. */
  pregunta: PreguntaEstiloExistente | null;
}) {
  const [modoExistenteNuevo, setModoExistenteNuevo] = useState(false);
  const modelosDisponibles = modelosPorMarca[f.marca] ?? [];
  const { modoMarcaNueva, setModoMarcaNueva, modoModeloNuevo, setModoModeloNuevo } =
    useMarcaModeloToggle(f.marca, f.modelo, marcas, modelosDisponibles);

  // Toda compra lleva estilo, de cualquier categoría.
  const estilosOpciones = opcionesEstiloCompra(f.marca, f.modelo, inventario, productos);
  // Al editar, una compra con un estilo que ya no está en las opciones se muestra como texto.
  const [modoEstiloNuevo, setModoEstiloNuevo] = useState(
    () => !!f.estilo && !estilosOpciones.some(o => o.toLowerCase() === f.estilo.trim().toLowerCase()),
  );
  const estilosMostrados = opcionesEstiloConActual(estilosOpciones, f.estilo);


  function handleEstiloChange(value: string) {
    if (value === NUEVO_ESTILO) {
      setModoEstiloNuevo(true);
      setF(p => ({ ...p, estilo: '' }));
    } else {
      setF(p => ({ ...p, estilo: value }));
    }
  }

  function handleEstiloExistenteChange(value: string) {
    if (value === NUEVO_ESTILO) {
      setModoExistenteNuevo(true);
      setF(p => ({ ...p, estiloExistente: '' }));
    } else {
      setF(p => ({ ...p, estiloExistente: value }));
    }
  }

  function handleMarcaChange(value: string) {
    setModoExistenteNuevo(false);
    if (value === NUEVA_MARCA) {
      setModoMarcaNueva(true);
      setModoModeloNuevo(true);
      setModoEstiloNuevo(false);
      setF(p => ({ ...p, marca: '', modelo: '', estilo: '', estiloExistente: '' }));
    } else {
      setModoMarcaNueva(false);
      setModoModeloNuevo(false);
      setModoEstiloNuevo(false);
      setF(p => ({ ...p, marca: value, modelo: '', estilo: '', estiloExistente: '' }));
    }
  }

  function handleModeloChange(value: string) {
    setModoExistenteNuevo(false);
    if (value === NUEVO_MODELO) {
      setModoModeloNuevo(true);
      setModoEstiloNuevo(false);
      setF(p => ({ ...p, modelo: '', estilo: '', estiloExistente: '' }));
    } else {
      setModoEstiloNuevo(false);
      setF(p => ({ ...p, modelo: value, estilo: '', estiloExistente: '' }));
    }
  }

  return (
    <form onSubmit={onSubmit} className="rounded-lg border p-5 mb-5" style={{ background: '#161616', borderColor: 'rgba(201,168,76,0.2)' }}>
      <h2 className="text-sm font-medium text-[#C9A84C] mb-4">{title}</h2>
      {errorOpciones && <p className="text-xs text-red-400 mb-3">No se pudieron cargar marcas/modelos existentes — puedes escribirlos manualmente.</p>}
      <div className="grid grid-cols-2 md:grid-cols-7 gap-3 mb-4">
        <div><label className="text-xs text-white/40 mb-1 block">Fecha *</label>
          <input type="date" required value={f.fecha} onChange={e => setF(p => ({ ...p, fecha: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Marca *</label>
          {modoMarcaNueva ? (
            <div className="flex gap-2">
              <input type="text" required placeholder="Naviforce..." value={f.marca} onChange={e => setF(p => ({ ...p, marca: e.target.value }))} className={inp} />
              {marcas.length > 0 && (
                <button type="button" onClick={() => { setModoMarcaNueva(false); setF(p => ({ ...p, marca: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                  Elegir existente
                </button>
              )}
            </div>
          ) : (
            <select required value={f.marca} onChange={e => handleMarcaChange(e.target.value)} className={sel}>
              <option value="">Seleccionar marca…</option>
              {marcas.map(m => <option key={m} value={m}>{m}</option>)}
              <option value={NUEVA_MARCA}>+ Nueva marca</option>
            </select>
          )}
        </div>
        <div className="md:col-span-2"><label className="text-xs text-white/40 mb-1 block">Modelo *</label>
          {modoModeloNuevo ? (
            <div className="flex gap-2">
              <input type="text" required placeholder="NF 7105..." value={f.modelo} onChange={e => setF(p => ({ ...p, modelo: e.target.value }))} className={inp} />
              {modelosDisponibles.length > 0 && (
                <button type="button" onClick={() => { setModoModeloNuevo(false); setF(p => ({ ...p, modelo: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                  Elegir existente
                </button>
              )}
            </div>
          ) : (
            <select required value={f.modelo} onChange={e => handleModeloChange(e.target.value)} className={sel}>
              <option value="">Seleccionar modelo…</option>
              {modelosDisponibles.map(m => <option key={m} value={m}>{m}</option>)}
              <option value={NUEVO_MODELO}>+ Nuevo modelo (no listado)</option>
            </select>
          )}
        </div>
        <div><label className="text-xs text-white/40 mb-1 block">Estilo{estiloBloqueado ? '' : ' *'}</label>
          {estiloBloqueado ? (
            <div>
              <select disabled value="" className={inp + ' opacity-60 cursor-not-allowed'}>
                <option value="">Sin estilo (anterior al desglose)</option>
              </select>
              <p className="text-[11px] text-white/40 mt-1">Su stock ya se repartió por estilo: no se puede cambiar su estilo ni su modelo.</p>
            </div>
          ) : modoEstiloNuevo ? (
            <div>
              <div className="flex gap-2">
                <input type="text" required placeholder="Black Silver..." value={f.estilo} onChange={e => setF(p => ({ ...p, estilo: e.target.value }))} className={inp} />
                {estilosOpciones.length > 0 && (
                  <button type="button" onClick={() => { setModoEstiloNuevo(false); setF(p => ({ ...p, estilo: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                    Elegir existente
                  </button>
                )}
              </div>
            </div>
          ) : (
            <select required value={f.estilo} onChange={e => handleEstiloChange(e.target.value)} className={sel}>
              <option value="">Seleccionar estilo…</option>
              {estilosMostrados.map(o => <option key={o} value={o}>{o}</option>)}
              <option value={NUEVO_ESTILO}>+ Nuevo estilo</option>
            </select>
          )}
        </div>
        <div><label className="text-xs text-white/40 mb-1 block">Cantidad *</label>
          <input type="number" required min="1" value={f.cantidad} onChange={e => setF(p => ({ ...p, cantidad: e.target.value }))} className={inp} /></div>
        <div><label className="text-xs text-white/40 mb-1 block">Categoría *</label>
          <select required value={f.categoria} onChange={e => setF(p => ({ ...p, categoria: e.target.value }))} className={sel}>
            {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {pregunta && (
        <div className="mb-4 md:max-w-md">
          <label className="text-xs text-white/40 mb-1 block">{textoPreguntaEstiloExistente(pregunta.unidades)} *</label>
          {modoExistenteNuevo || pregunta.opciones.length === 0 ? (
            <div className="flex gap-2">
              <input type="text" required placeholder="Black Silver..." value={f.estiloExistente} onChange={e => setF(p => ({ ...p, estiloExistente: e.target.value }))} className={inp} />
              {pregunta.opciones.length > 0 && (
                <button type="button" onClick={() => { setModoExistenteNuevo(false); setF(p => ({ ...p, estiloExistente: '' })); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                  Elegir existente
                </button>
              )}
            </div>
          ) : (
            <select required value={resolverEstiloExistente(pregunta, f.estiloExistente)} onChange={e => handleEstiloExistenteChange(e.target.value)} className={sel}>
              <option value="">Seleccionar estilo…</option>
              {pregunta.opciones.map(o => <option key={o} value={o}>{o}</option>)}
              <option value={NUEVO_ESTILO}>+ Nuevo estilo</option>
            </select>
          )}
          <p className="text-[11px] text-white/40 mt-1">El modelo pasa a llevar stock por estilo: esas unidades quedan en el estilo que indiques.</p>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <div><label className="text-xs text-white/40 mb-1 block">Costo Unitario *</label>
          <input type="number" required min="0" placeholder="80000" value={f.costoUnitario} onChange={e => setF(p => ({ ...p, costoUnitario: e.target.value }))} className={inp} /></div>
        <div className="flex flex-col justify-end">
          <label className="text-xs text-white/40 mb-1 block">Costo Total (auto)</label>
          <div className="px-3 py-2 rounded text-sm font-medium text-[#C9A84C]" style={{ background: 'rgba(201,168,76,0.06)', border: '1px solid rgba(201,168,76,0.2)' }}>
            {COP(costoPreview)}
          </div>
        </div>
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

export default function AdminCompras() {
  const [data, setData]         = useState<Compra[]>([]);
  const [meta, setMeta]         = useState({ total: 0, page: 1, pages: 1 });
  const [page, setPage]         = useState(1);
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [desde, setDesde]       = useState('');
  const [hasta, setHasta]       = useState('');
  const [showForm, setShowForm] = useState(false);
  const [importando, setImportando] = useState(false);
  const [avisoImportadas, setAvisoImportadas] = useState('');
  const [form, setForm]         = useState<FormState>(formVacio);
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState('');
  const [editId, setEditId]     = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(formVacio);
  const [editOriginal, setEditOriginal] = useState<Compra | null>(null);
  const [editError, setEditError] = useState('');

  const comprasQuery = useApiQuery<Paginado<Compra>>(
    async (signal) => {
      const params: Record<string, string> = { page: String(page), limit: '20' };
      if (filtroCategoria) params.categoria = filtroCategoria;
      if (desde) params.desde = desde;
      if (hasta) params.hasta = hasta;
      return metricsApi.compras(params, signal);
    },
    [page, filtroCategoria, desde, hasta],
  );
  const cargando = comprasQuery.loading;

  useEffect(() => {
    if (comprasQuery.data) {
      setData(comprasQuery.data.data);
      setMeta({
        total: comprasQuery.data.meta.total,
        page: comprasQuery.data.meta.page,
        pages: comprasQuery.data.meta.totalPages,
      });
    }
  }, [comprasQuery.data]);

  // Volver a página 1 cuando cambian los filtros — `page` ya es dependencia
  // de la query, así que este solo evita quedar "atascado" en una página
  // que puede no existir para el nuevo filtro.
  useEffect(() => { setPage(1); }, [filtroCategoria, desde, hasta]);

  const resumenQuery = useApiQuery<Financiero>(async (signal) => {
    return metricsApi.financiero(signal);
  }, []);
  const resumen = resumenQuery.data ?? null;

  const refetchCompras = comprasQuery.refetch;
  const refetchResumen = resumenQuery.refetch;
  useRefetchOnFocus(useCallback(() => {
    refetchCompras();
    refetchResumen();
  }, [refetchCompras, refetchResumen]));

  const marcasQuery = useApiQuery<string[]>(async (signal) => {
    return marcasApi.listar(signal);
  }, []);
  const marcas = marcasQuery.data ?? [];

  const inventarioQuery = useApiQuery<ItemInventario[]>(async (signal) => {
    return inventarioApi.listar(signal);
  }, []);
  const inventarioData = inventarioQuery.data;
  const inventarioItems = useMemo(() => inventarioData ?? [], [inventarioData]);

  const productosQuery = useApiQuery<ProductoAdmin[]>(async (signal) => {
    return productsApi.listar({}, signal);
  }, []);
  const productosData = productosQuery.data;
  const productos = useMemo(() => productosData ?? [], [productosData]);

  const errorOpciones = !!marcasQuery.error || !!inventarioQuery.error || !!productosQuery.error;

  // Antes de guardar, avisa si la compra crea un estilo nuevo (borrador en el catálogo).
  const confirmarEstiloNuevo = (f: FormState) => {
    const aviso = avisoEstiloNuevo(f.marca, f.modelo, f.estilo, inventarioItems, productos);
    return !aviso || window.confirm(aviso);
  };

  const modelosPorMarca = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const item of inventarioItems) {
      if (!item.marca) continue;
      if (!map[item.marca]) map[item.marca] = [];
      if (!map[item.marca].includes(item.modelo)) map[item.marca].push(item.modelo);
    }
    for (const key of Object.keys(map)) map[key].sort();
    return map;
  }, [inventarioItems]);

  const handlePage = (p: number) => { setPage(p); };

  const costoTotalPreview     = Number(form.cantidad || 0) * Number(form.costoUnitario || 0);
  const editCostoTotalPreview = Number(editForm.cantidad || 0) * Number(editForm.costoUnitario || 0);

  // Una compra sin estilo de un modelo ya desglosado no puede cambiar de estilo:
  // el campo se bloquea y el estilo no se envía.
  const editEstiloBloqueado = !!editOriginal && compraAnteriorAlDesglose(editOriginal, inventarioItems);
  const preguntaNueva = preguntaEstiloExistente(form.marca, form.modelo, form.estilo, inventarioItems, productos);
  const preguntaEdit = editEstiloBloqueado
    ? null
    : preguntaEstiloExistente(
      editForm.marca, editForm.modelo, editForm.estilo, inventarioItems, productos,
      unidadesQueSalenAlEditar(editOriginal, editForm.modelo),
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!estiloValido(form.estilo)) {
      setFormError('Indica el estilo de la compra.');
      return;
    }
    if (!confirmarEstiloNuevo(form)) return;
    setGuardando(true);
    try {
      await comprasApi.crear({
        fecha: form.fecha, marca: form.marca, modelo: form.modelo,
        estilo: form.estilo.trim(),
        ...conEstiloExistente(preguntaNueva, form),
        cantidad: Number(form.cantidad),
        costoUnitario: Number(form.costoUnitario),
        categoria: form.categoria,
      });
      setShowForm(false);
      setForm(formVacio());
      setPage(1);
      comprasQuery.refetch();
      resumenQuery.refetch();
    } catch (err) {
      setFormError(mensajeDeError(err, 'Error al guardar la compra'));
    } finally { setGuardando(false); }
  };

  const handleEdit = (c: Compra) => {
    setEditId(c.id);
    setEditOriginal(c);
    setEditError('');
    setShowForm(false);
    setEditForm({
      fecha:         c.fecha.split('T')[0],
      marca:         c.marca,
      modelo:        c.modelo,
      estilo:        c.estilo ?? '',
      estiloExistente: '',
      cantidad:      String(c.cantidad),
      costoUnitario: String(c.costoUnitario),
      categoria:     c.categoria,
    });
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editId) return;
    if (!editEstiloBloqueado && !estiloValido(editForm.estilo)) {
      setEditError('Indica el estilo de la compra.');
      return;
    }
    if (!confirmarEstiloNuevo(editForm)) return;
    setGuardando(true);
    setEditError('');
    try {
      await comprasApi.actualizar(editId, {
        fecha:         editForm.fecha,
        marca:         editForm.marca,
        modelo:        editForm.modelo,
        ...(editEstiloBloqueado ? {} : { estilo: editForm.estilo.trim() }),
        ...conEstiloExistente(preguntaEdit, editForm),
        cantidad:      Number(editForm.cantidad),
        costoUnitario: Number(editForm.costoUnitario),
        categoria:     editForm.categoria,
      });
      setEditId(null);
      comprasQuery.refetch();
      resumenQuery.refetch();
    } catch (err) {
      setEditError(mensajeDeError(err, 'Error al guardar'));
    } finally { setGuardando(false); }
  };

  const cat = resumen?.comprasPorCategoria ?? {};

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Compras de Inventario</h1>
          <p className="text-sm text-white/40">{meta.total} registros</p>
        </div>
        <button onClick={() => { setAvisoImportadas(''); setImportando(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-medium ml-auto mr-3 text-white/60 hover:text-white border border-white/10">
          Importar desde Excel
        </button>
        <button onClick={() => { if (!showForm) setForm(formVacio()); setShowForm(!showForm); setEditId(null); }}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-medium"
          style={{ background: 'rgba(201,168,76,0.15)', color: '#C9A84C', border: '1px solid rgba(201,168,76,0.3)' }}>
          {showForm ? <X size={15} /> : <Plus size={15} />}
          {showForm ? 'Cancelar' : 'Nueva compra'}
        </button>
      </div>

      {avisoImportadas && (
        <p role="status" className="text-sm text-green-400 bg-green-500/10 rounded px-3 py-2 mb-4">{avisoImportadas}</p>
      )}
      {importando && (
        <ImportarCompras
          inventario={inventarioItems}
          onCerrar={() => setImportando(false)}
          onImportadas={(n) => {
            setAvisoImportadas(`${n} ${n === 1 ? 'compra importada' : 'compras importadas'}`);
            setPage(1);
            comprasQuery.refetch();
            resumenQuery.refetch();
            inventarioQuery.refetch();
          }}
        />
      )}

      {resumen && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="rounded-lg p-4" style={{ background: '#161616', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs text-white/40 uppercase tracking-wider mb-1">Total Comprado</p>
            <p className="text-lg font-semibold text-white">{COP(resumen.totalCompras)}</p>
          </div>
          <div className="rounded-lg p-4" style={{ background: '#161616', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs text-white/40 uppercase tracking-wider mb-1">Relojes</p>
            <p className="text-lg font-semibold text-[#C9A84C]">{COP(cat['Reloj'] ?? 0)}</p>
          </div>
          <div className="rounded-lg p-4" style={{ background: '#161616', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs text-white/40 uppercase tracking-wider mb-1">Perfumes</p>
            <p className="text-lg font-semibold text-[#C9A84C]">{COP(cat['Perfume'] ?? 0)}</p>
          </div>
          <div className="rounded-lg p-4" style={{ background: '#161616', border: '1px solid rgba(255,255,255,0.08)' }}>
            <p className="text-xs text-white/40 uppercase tracking-wider mb-1">Accesorios</p>
            <p className="text-lg font-semibold text-[#C9A84C]">{COP(cat['Accesorio'] ?? 0)}</p>
          </div>
        </div>
      )}

      {showForm && (
        <CompraForm
          title="Registrar nueva compra"
          f={form} setF={setForm} costoPreview={costoTotalPreview}
          onSubmit={handleSubmit} onCancel={() => setShowForm(false)}
          error={formError} saving={guardando} submitLabel="Guardar compra"
          marcas={marcas} modelosPorMarca={modelosPorMarca} errorOpciones={errorOpciones}
          inventario={inventarioItems} productos={productos}
          pregunta={preguntaNueva}
        />
      )}

      {editId && (
        <CompraForm
          key={editId}
          title="Editar compra"
          f={editForm} setF={setEditForm} costoPreview={editCostoTotalPreview}
          onSubmit={handleEditSave} onCancel={() => { setEditId(null); setEditError(''); }}
          error={editError} saving={guardando} submitLabel="Guardar cambios"
          marcas={marcas} modelosPorMarca={modelosPorMarca} errorOpciones={errorOpciones}
          inventario={inventarioItems} productos={productos}
          estiloBloqueado={editEstiloBloqueado} pregunta={preguntaEdit}
        />
      )}

      <div className="flex flex-wrap gap-3 mb-5">
        <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} className="bg-[#111] border border-white/10 rounded px-3 py-1.5 text-sm text-white/80 focus:outline-none cursor-pointer">
          <option value="">Todas las categorías</option>
          {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-white/40 whitespace-nowrap">Desde</label>
          <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="bg-[#111] border border-white/10 rounded px-3 py-1.5 text-sm text-white/80 focus:outline-none" style={{ colorScheme: 'dark' }} />
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-xs text-white/40 whitespace-nowrap">Hasta</label>
          <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="bg-[#111] border border-white/10 rounded px-3 py-1.5 text-sm text-white/80 focus:outline-none" style={{ colorScheme: 'dark' }} />
        </div>
        {(filtroCategoria || desde || hasta) && (
          <button onClick={() => { setFiltroCategoria(''); setDesde(''); setHasta(''); }} className="text-xs text-white/40 hover:text-white/70 px-2">Limpiar</button>
        )}
      </div>

      <div className="rounded-lg border overflow-x-auto" style={{ background: '#161616', borderColor: 'rgba(255,255,255,0.08)' }}>
        {cargando ? (
          <div className="flex items-center justify-center py-16"><div className="w-5 h-5 border-2 border-white/20 border-t-[#C9A84C] rounded-full animate-spin" /></div>
        ) : data.length === 0 ? (
          <p className="text-sm text-white/30 text-center py-16">Sin resultados</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                {['Fecha','Marca','Modelo','Estilo','Cantidad','Costo Unitario','Costo Total','Categoría',''].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs text-white/40 uppercase tracking-wider font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
              {data.map(c => (
                <tr key={c.id} className={`transition-colors ${editId === c.id ? 'bg-[#C9A84C]/5' : 'hover:bg-white/5'}`}>
                  <td className="px-4 py-3 text-white/70 whitespace-nowrap">{fmtFecha(c.fecha)}</td>
                  <td className="px-4 py-3 text-white/60 whitespace-nowrap">{c.marca}</td>
                  <td className="px-4 py-3 text-white max-w-[220px] truncate">{c.modelo}</td>
                  <td className="px-4 py-3 text-white/60 whitespace-nowrap">{c.estilo || '—'}</td>
                  <td className="px-4 py-3 text-white/80 text-center">{c.cantidad}</td>
                  <td className="px-4 py-3 text-white/70 whitespace-nowrap">{COP(c.costoUnitario)}</td>
                  <td className="px-4 py-3 text-white font-medium whitespace-nowrap">{COP(c.costoTotal)}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(201,168,76,0.1)', color: '#C9A84C' }}>{c.categoria}</span>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleEdit(c)} className="p-1.5 rounded hover:bg-white/10 text-white/40 hover:text-white">
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                <td colSpan={6} className="px-4 py-3 text-xs text-white/40 uppercase tracking-wider">Total página</td>
                <td className="px-4 py-3 text-white font-semibold whitespace-nowrap">{COP(data.reduce((s, c) => s + c.costoTotal, 0))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {meta.pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-white/40">Página {meta.page} de {meta.pages} — {meta.total} registros</p>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => handlePage(page - 1)} className="p-1.5 rounded border border-white/10 text-white/60 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"><ChevronLeft size={16} /></button>
            <button disabled={page >= meta.pages} onClick={() => handlePage(page + 1)} className="p-1.5 rounded border border-white/10 text-white/60 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"><ChevronRight size={16} /></button>
          </div>
        </div>
      )}
    </div>
  );
}
