import { useEffect, useState } from 'react';
import { Plus, Pencil, Check, X } from 'lucide-react';
import { preciosApi, type Precio } from '../../api/precios';
import { mensajeDeError } from '../../api/common';
import { inventarioApi, type ItemInventario } from '../../api/inventario';
import { marcasApi } from '../../api/marcas';
import { formatPrecio as COP } from '../../lib/format';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useRefetchOnFocus } from '../../hooks/useRefetchOnFocus';
import { useMarcaModeloToggle, NUEVA_MARCA, NUEVO_MODELO } from '../../hooks/useMarcaModeloToggle';
import { estiloValido, estilosDelInventario } from '../estilos';
import { ImportarPrecios } from '../importar/ImportarPrecios';

const NUEVO_ESTILO = '__nuevo_estilo__';


const EMPTY_FORM = {
  marca: '', modelo: '', estilo: '', costoUnitario: '', costoAdicional: '',
  precioPublico: '', precioCierre: '',
};

export default function AdminPrecios() {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm]     = useState(EMPTY_FORM);
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState('');
  const [importando, setImportando] = useState(false);
  const [avisoActualizados, setAvisoActualizados] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});

  const preciosQuery = useApiQuery<Precio[]>(async (signal) => {
    return preciosApi.listar(signal);
  }, []);
  useRefetchOnFocus(preciosQuery.refetch);
  const items = preciosQuery.data ?? [];
  const cargando = preciosQuery.loading;

  // El costo adicional por defecto es regla de precios (backend): el
  // formulario solo lo prellena con lo que el backend informa.
  const defaultsQuery = useApiQuery((signal) => preciosApi.valoresPorDefecto(signal), []);
  const costoAdicionalPorDefecto = defaultsQuery.data
    ? String(defaultsQuery.data.costoAdicional)
    : '';
  useEffect(() => {
    if (costoAdicionalPorDefecto) {
      setForm(f => (f.costoAdicional ? f : { ...f, costoAdicional: costoAdicionalPorDefecto }));
    }
  }, [costoAdicionalPorDefecto]);

  const marcasQuery = useApiQuery<string[]>(async (signal) => {
    return marcasApi.listar(signal);
  }, []);
  const marcas = marcasQuery.data ?? [];

  const inventarioQuery = useApiQuery<ItemInventario[]>(async (signal) => {
    return inventarioApi.listar(signal);
  }, []);
  const inventarioItems = inventarioQuery.data ?? [];

  const modelosPorMarca: Record<string, string[]> = {};
  for (const item of inventarioItems) {
    if (!item.marca) continue;
    if (!modelosPorMarca[item.marca]) modelosPorMarca[item.marca] = [];
    if (!modelosPorMarca[item.marca].includes(item.modelo)) modelosPorMarca[item.marca].push(item.modelo);
  }
  for (const key of Object.keys(modelosPorMarca)) modelosPorMarca[key].sort();
  const modelosDisponibles = modelosPorMarca[form.marca] ?? [];

  const { modoMarcaNueva, setModoMarcaNueva, modoModeloNuevo, setModoModeloNuevo } =
    useMarcaModeloToggle(form.marca, form.modelo, marcas, modelosDisponibles);

  // Una fila de precios por (modelo, estilo): se elige un estilo del inventario o se escribe.
  const estilosDisponibles = estilosDelInventario(form.modelo, inventarioItems);
  const [modoEstiloNuevo, setModoEstiloNuevo] = useState(false);
  const escribirEstilo = modoEstiloNuevo || estilosDisponibles.length === 0;

  function handleEstiloChange(value: string) {
    if (value === NUEVO_ESTILO) {
      setModoEstiloNuevo(true);
      setForm(f => ({ ...f, estilo: '' }));
    } else {
      setForm(f => ({ ...f, estilo: value }));
    }
  }

  function handleMarcaChange(value: string) {
    if (value === NUEVA_MARCA) {
      setModoMarcaNueva(true);
      setModoModeloNuevo(true);
      setModoEstiloNuevo(false);
      setForm(f => ({ ...f, marca: '', modelo: '', estilo: '' }));
    } else {
      setModoMarcaNueva(false);
      setModoModeloNuevo(false);
      setModoEstiloNuevo(false);
      setForm(f => ({ ...f, marca: value, modelo: '', estilo: '' }));
    }
  }

  function handleModeloChange(value: string) {
    setModoEstiloNuevo(false);
    if (value === NUEVO_MODELO) {
      setModoModeloNuevo(true);
      setForm(f => ({ ...f, modelo: '', estilo: '' }));
    } else {
      setForm(f => ({ ...f, modelo: value, estilo: '' }));
    }
  }

  const costoTotalPreview = Number(form.costoUnitario || 0) + Number(form.costoAdicional || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!estiloValido(form.estilo)) {
      setFormError('Indica el estilo de la variante.');
      return;
    }
    setGuardando(true);
    try {
      await preciosApi.crear({
        marca: form.marca,
        modelo: form.modelo,
        estilo: form.estilo.trim(),
        costoUnitario: Number(form.costoUnitario),
        costoAdicional: form.costoAdicional ? Number(form.costoAdicional) : undefined,
        precioPublico: form.precioPublico ? Number(form.precioPublico) : undefined,
        precioCierre: form.precioCierre ? Number(form.precioCierre) : undefined,
      });
      setShowForm(false);
      setForm({ ...EMPTY_FORM, costoAdicional: costoAdicionalPorDefecto });
      setModoMarcaNueva(false);
      setModoModeloNuevo(false);
      setModoEstiloNuevo(false);
      preciosQuery.refetch();
    } catch (err) {
      setFormError(mensajeDeError(err, 'Error al guardar'));
    } finally { setGuardando(false); }
  };

  const handleEdit = (p: Precio) => {
    setEditId(p.id);
    setEditForm({
      costoUnitario: String(p.costoUnitario),
      costoAdicional: String(p.costoAdicional),
      precioPublico: p.precioPublico != null ? String(p.precioPublico) : '',
      precioCierre: p.precioCierre != null ? String(p.precioCierre) : '',
    });
  };

  const [editError, setEditError] = useState('');

  const handleEditSave = async (id: string) => {
    setGuardando(true);
    setEditError('');
    try {
      await preciosApi.actualizar(id, {
        costoUnitario: editForm.costoUnitario ? Number(editForm.costoUnitario) : undefined,
        costoAdicional: editForm.costoAdicional ? Number(editForm.costoAdicional) : undefined,
        precioPublico: editForm.precioPublico ? Number(editForm.precioPublico) : undefined,
        precioCierre: editForm.precioCierre ? Number(editForm.precioCierre) : undefined,
      });
      setEditId(null);
      preciosQuery.refetch();
    } catch (err) {
      setEditError(mensajeDeError(err, 'Error al guardar'));
    } finally { setGuardando(false); }
  };

  const inp = "bg-[#0A0A0A] border border-white/10 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-[#C9A84C]/60 w-full";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Cálculo de Precios</h1>
          <p className="text-sm text-white/40">{items.length} variantes (modelo y estilo)</p>
        </div>
        <div className="flex gap-2">
        <button onClick={() => { setAvisoActualizados(''); setImportando(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-medium text-white/60 hover:text-white border border-white/10">
          Importar desde Excel
        </button>
        <button onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-medium"
          style={{ background: 'rgba(201,168,76,0.15)', color: '#C9A84C', border: '1px solid rgba(201,168,76,0.3)' }}>
          {showForm ? <X size={15} /> : <Plus size={15} />}
          {showForm ? 'Cancelar' : 'Nuevo producto'}
        </button>
        </div>
      </div>

      {avisoActualizados && (
        <p role="status" className="text-sm text-green-400 bg-green-500/10 rounded px-3 py-2 mb-4">{avisoActualizados}</p>
      )}
      {importando && (
        <ImportarPrecios
          onCerrar={() => setImportando(false)}
          onActualizados={(n) => {
            setAvisoActualizados(`${n} ${n === 1 ? 'precio actualizado' : 'precios actualizados'}`);
            preciosQuery.refetch();
          }}
        />
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-lg border p-5 mb-5" style={{ background: '#161616', borderColor: 'rgba(201,168,76,0.2)' }}>
          <h2 className="text-sm font-medium text-[#C9A84C] mb-4">Agregar producto a tabla de precios</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
            <div><label className="text-xs text-white/40 mb-1 block">Marca *</label>
              {modoMarcaNueva ? (
                <div className="flex gap-2">
                  <input type="text" required placeholder="Naviforce..." value={form.marca} onChange={e => setForm(f => ({...f, marca: e.target.value}))} className={inp} />
                  {marcas.length > 0 && (
                    <button type="button" onClick={() => { setModoMarcaNueva(false); setForm(f => ({...f, marca: ''})); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                      Elegir existente
                    </button>
                  )}
                </div>
              ) : (
                <select required value={form.marca} onChange={e => handleMarcaChange(e.target.value)} className={inp + ' cursor-pointer'}>
                  <option value="">Seleccionar marca…</option>
                  {marcas.map(m => <option key={m} value={m}>{m}</option>)}
                  <option value={NUEVA_MARCA}>+ Nueva marca</option>
                </select>
              )}
            </div>
            <div className="md:col-span-2"><label className="text-xs text-white/40 mb-1 block">Modelo *</label>
              {modoModeloNuevo ? (
                <div className="flex gap-2">
                  <input type="text" required placeholder="NF 7105..." value={form.modelo} onChange={e => setForm(f => ({...f, modelo: e.target.value}))} className={inp} />
                  {modelosDisponibles.length > 0 && (
                    <button type="button" onClick={() => { setModoModeloNuevo(false); setForm(f => ({...f, modelo: ''})); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                      Elegir existente
                    </button>
                  )}
                </div>
              ) : (
                <select required value={form.modelo} onChange={e => handleModeloChange(e.target.value)} className={inp + ' cursor-pointer'}>
                  <option value="">Seleccionar modelo…</option>
                  {modelosDisponibles.map(m => <option key={m} value={m}>{m}</option>)}
                  <option value={NUEVO_MODELO}>+ Nuevo modelo (no listado)</option>
                </select>
              )}
            </div>
            <div><label className="text-xs text-white/40 mb-1 block">Estilo *</label>
              {escribirEstilo ? (
                <div className="flex gap-2">
                  <input type="text" required placeholder="Silver Green..." value={form.estilo} onChange={e => setForm(f => ({...f, estilo: e.target.value}))} className={inp} />
                  {estilosDisponibles.length > 0 && (
                    <button type="button" onClick={() => { setModoEstiloNuevo(false); setForm(f => ({...f, estilo: ''})); }} className="text-xs text-white/40 hover:text-white whitespace-nowrap px-2">
                      Elegir existente
                    </button>
                  )}
                </div>
              ) : (
                <select required value={form.estilo} onChange={e => handleEstiloChange(e.target.value)} className={inp + ' cursor-pointer'}>
                  <option value="">Seleccionar estilo…</option>
                  {estilosDisponibles.map(e => <option key={e} value={e}>{e}</option>)}
                  <option value={NUEVO_ESTILO}>+ Nuevo estilo</option>
                </select>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <div><label className="text-xs text-white/40 mb-1 block">Costo Unitario *</label><input type="number" required min="0" placeholder="80000" value={form.costoUnitario} onChange={e => setForm(f => ({...f, costoUnitario: e.target.value}))} className={inp} /></div>
            <div><label className="text-xs text-white/40 mb-1 block">Costo Adicional</label><input type="number" min="0" value={form.costoAdicional} onChange={e => setForm(f => ({...f, costoAdicional: e.target.value}))} className={inp} /></div>
            <div className="flex flex-col justify-end">
              <label className="text-xs text-white/40 mb-1 block">Costo Total (auto)</label>
              <div className="px-3 py-2 rounded text-sm font-medium text-[#C9A84C]" style={{ background: 'rgba(201,168,76,0.06)', border: '1px solid rgba(201,168,76,0.2)' }}>
                {COP(costoTotalPreview)}
              </div>
            </div>
            <div><label className="text-xs text-white/40 mb-1 block">Precio Público</label><input type="number" min="0" placeholder="180000" value={form.precioPublico} onChange={e => setForm(f => ({...f, precioPublico: e.target.value}))} className={inp} /></div>
            <div><label className="text-xs text-white/40 mb-1 block">Precio Cierre</label><input type="number" min="0" placeholder="150000" value={form.precioCierre} onChange={e => setForm(f => ({...f, precioCierre: e.target.value}))} className={inp} /></div>
          </div>
          {formError && <p className="text-xs text-red-400 mb-3">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-white/50 hover:text-white">Cancelar</button>
            <button type="submit" disabled={guardando} className="px-5 py-2 rounded text-sm font-medium" style={{ background: '#C9A84C', color: '#000' }}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border overflow-x-auto" style={{ background: '#161616', borderColor: 'rgba(255,255,255,0.08)' }}>
        {cargando ? (
          <div className="flex items-center justify-center py-16"><div className="w-5 h-5 border-2 border-white/20 border-t-[#C9A84C] rounded-full animate-spin" /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-white/30 text-center py-16">Sin productos. Agrega una compra para poblar esta tabla automáticamente.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                {['Marca','Modelo','Estilo','Costo U.','Costo Adicional','Costo Total','Precio Público','Precio Cierre','Gan. Mínima',''].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs text-white/40 uppercase tracking-wider font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
              {items.map(p => {
                const isEditing = editId === p.id;
                const editTotal = isEditing ? Number(editForm.costoUnitario || 0) + Number(editForm.costoAdicional || 0) : 0;
                const editGanancia = isEditing && editForm.precioCierre ? Number(editForm.precioCierre) - editTotal : null;
                return (
                  <tr key={p.id} className="hover:bg-white/5 transition-colors">
                    <td className="px-4 py-3 text-white/60 whitespace-nowrap">{p.marca}</td>
                    <td className="px-4 py-3 text-white max-w-[180px] truncate">{p.modelo}</td>
                    <td className="px-4 py-3 text-white/70 whitespace-nowrap">
                      {estiloValido(p.estilo) ? p.estilo : '—'}
                      {!estiloValido(p.estilo) && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(250,204,21,0.1)', color: '#facc15' }}>falta estilo</span>
                      )}
                    </td>
                    {isEditing ? (
                      <>
                        <td className="px-4 py-2"><input type="number" value={editForm.costoUnitario} onChange={e => setEditForm(f => ({...f, costoUnitario: e.target.value}))} className="bg-black border border-white/20 rounded px-2 py-1 text-sm text-white w-24" /></td>
                        <td className="px-4 py-2"><input type="number" value={editForm.costoAdicional} onChange={e => setEditForm(f => ({...f, costoAdicional: e.target.value}))} className="bg-black border border-white/20 rounded px-2 py-1 text-sm text-white w-24" /></td>
                        <td className="px-4 py-3 text-[#C9A84C] whitespace-nowrap">{COP(editTotal)}</td>
                        <td className="px-4 py-2"><input type="number" value={editForm.precioPublico} onChange={e => setEditForm(f => ({...f, precioPublico: e.target.value}))} className="bg-black border border-white/20 rounded px-2 py-1 text-sm text-white w-28" /></td>
                        <td className="px-4 py-2"><input type="number" value={editForm.precioCierre} onChange={e => setEditForm(f => ({...f, precioCierre: e.target.value}))} className="bg-black border border-white/20 rounded px-2 py-1 text-sm text-white w-28" /></td>
                        <td className="px-4 py-3 text-white/60 whitespace-nowrap">{editGanancia != null ? COP(editGanancia) : '—'}</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-col gap-1">
                            <div className="flex gap-1">
                              <button onClick={() => handleEditSave(p.id)} disabled={guardando} className="p-1.5 rounded hover:bg-green-500/20 text-green-400"><Check size={14} /></button>
                              <button onClick={() => { setEditId(null); setEditError(''); }} className="p-1.5 rounded hover:bg-white/10 text-white/40"><X size={14} /></button>
                            </div>
                            {editError && <p className="text-xs text-red-400 whitespace-nowrap">{editError}</p>}
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 text-white/70 whitespace-nowrap">{COP(p.costoUnitario)}</td>
                        <td className="px-4 py-3 text-white/50 whitespace-nowrap">{COP(p.costoAdicional)}</td>
                        <td className="px-4 py-3 text-white font-medium whitespace-nowrap">{COP(p.costoTotal)}</td>
                        <td className="px-4 py-3 text-white/70 whitespace-nowrap">{p.precioPublico != null ? COP(p.precioPublico) : '—'}</td>
                        <td className="px-4 py-3 text-white/70 whitespace-nowrap">{p.precioCierre != null ? COP(p.precioCierre) : '—'}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {p.gananciaMinima != null
                            ? <span className={p.gananciaMinima >= 0 ? 'text-green-400' : 'text-red-400'}>{COP(p.gananciaMinima)}</span>
                            : <span className="text-white/30">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleEdit(p)} className="p-1.5 rounded hover:bg-white/10 text-white/40 hover:text-white"><Pencil size={14} /></button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
