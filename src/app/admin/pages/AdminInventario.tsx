import { Fragment, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { inventarioApi, type ItemInventario } from '../../api/inventario';
import { productsApi, type ProductoAdmin } from '../../api/products';
import { agruparInventario } from '../inventario-grupos';
import { formatPrecio as COP } from '../../lib/format';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useRefetchOnFocus } from '../../hooks/useRefetchOnFocus';



export default function AdminInventario() {
  const [filtro, setFiltro] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState('');

  const inventarioQuery = useApiQuery<ItemInventario[]>(async (signal) => {
    return inventarioApi.listar(signal);
  }, []);
  useRefetchOnFocus(inventarioQuery.refetch);
  const productosQuery = useApiQuery<ProductoAdmin[]>(async (signal) => {
    return productsApi.listar({}, signal);
  }, []);
  const items = inventarioQuery.data ?? [];
  const cargando = inventarioQuery.loading;

  const handleSeed = async () => {
    setSeeding(true);
    setSeedMsg('');
    try {
      const data = await inventarioApi.recalcular();
      const omitidos = data.omitidos?.length ?? 0;
      const aviso =
        omitidos > 0
          ? omitidos === 1
            ? ' 1 modelo con stock por estilo no se tocó.'
            : ` ${omitidos} modelos con stock por estilo no se tocaron.`
          : '';
      setSeedMsg(`${data.seeded} modelos importados desde compras históricas.${aviso}`);
      inventarioQuery.refetch();
    } catch {
      setSeedMsg('Error al poblar el inventario.');
    } finally {
      setSeeding(false);
    }
  };

  const filtrados = filtro
    ? items.filter(i => i.categoria === filtro)
    : items;

  const grupos = useMemo(
    () => agruparInventario(filtrados, productosQuery.data ?? []),
    [filtrados, productosQuery.data],
  );

  const totalCapital = filtrados.reduce((s, i) => s + i.capitalItem, 0);
  const totalUnidades = filtrados.reduce((s, i) => s + i.stock, 0);

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-white mb-1">Inventario Maestro</h1>
          <p className="text-sm text-white/40">
            <span className="text-[#C9A84C]">{grupos.length}</span> modelos
            {' · '}{totalUnidades} unidades
            {' · '}Capital: <span className="text-[#C9A84C]">{COP(totalCapital)}</span>
          </p>
          {seedMsg && <p className="text-xs text-green-400 mt-1">{seedMsg}</p>}
        </div>
        <button
          onClick={handleSeed}
          disabled={seeding}
          className="flex items-center gap-2 px-4 py-2 rounded text-sm font-medium"
          style={{ background: 'rgba(201,168,76,0.15)', color: '#C9A84C', border: '1px solid rgba(201,168,76,0.3)' }}
        >
          <RefreshCw size={15} className={seeding ? 'animate-spin' : ''} />
          {seeding ? 'Recalculando…' : 'Recalcular inventario'}
        </button>
      </div>

      <div className="flex gap-3 mb-5">
        {['', 'Reloj', 'Perfume', 'Accesorio'].map(c => (
          <button key={c} onClick={() => setFiltro(c)}
            className="px-3 py-1.5 rounded text-sm transition-colors"
            style={{
              background: filtro === c ? 'rgba(201,168,76,0.15)' : 'rgba(255,255,255,0.05)',
              color: filtro === c ? '#C9A84C' : 'rgba(255,255,255,0.5)',
              border: `1px solid ${filtro === c ? 'rgba(201,168,76,0.3)' : 'rgba(255,255,255,0.1)'}`,
            }}>
            {c || 'Todos'}
          </button>
        ))}
      </div>

      <div className="rounded-lg border overflow-x-auto" style={{ background: '#161616', borderColor: 'rgba(255,255,255,0.08)' }}>
        {cargando ? (
          <div className="flex items-center justify-center py-16"><div className="w-5 h-5 border-2 border-white/20 border-t-[#C9A84C] rounded-full animate-spin" /></div>
        ) : filtrados.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-white/30 mb-2">Sin datos de inventario</p>
            <p className="text-xs text-white/20">El inventario se actualiza automáticamente al registrar compras y ventas</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                {['Marca','Modelo','Estilo','Categoría','Stock','Costo Unitario','Capital'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs text-white/40 uppercase tracking-wider font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
              {grupos.map(grupo => (
                <Fragment key={grupo.modelo.trim().toLowerCase()}>
                  {grupo.filas.map(item => (
                    <tr key={item.id} className="hover:bg-white/5 transition-colors">
                      <td className="px-4 py-3 text-white/60 whitespace-nowrap">{item.marca ?? '—'}</td>
                      <td className="px-4 py-3 text-white">{item.modelo}</td>
                      <td className="px-4 py-3 text-white/70 whitespace-nowrap">
                        {item.estilo || '—'}
                        {grupo.sinDesglosar && !item.estilo && (
                          <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(250,204,21,0.1)', color: '#facc15' }}>sin desglosar</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(201,168,76,0.1)', color: '#C9A84C' }}>{item.categoria}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-sm font-medium ${item.stock === 0 ? 'text-red-400' : item.stock <= 2 ? 'text-yellow-400' : 'text-white'}`}>
                          {item.stock} ud{item.stock !== 1 ? 's' : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-white/70 whitespace-nowrap">{COP(item.costoUnitario)}</td>
                      <td className="px-4 py-3 text-white font-medium whitespace-nowrap">{COP(item.capitalItem)}</td>
                    </tr>
                  ))}
                  {grupo.filas.length > 1 && (
                    <tr style={{ background: 'rgba(255,255,255,0.03)' }}>
                      <td colSpan={4} className="px-4 py-2 text-xs text-white/40 uppercase tracking-wider">Subtotal {grupo.modelo}</td>
                      <td className="px-4 py-2 text-white/70 text-sm font-medium">{grupo.total} uds</td>
                      <td colSpan={2} />
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                <td colSpan={4} className="px-4 py-3 text-xs text-white/40 uppercase tracking-wider">Total</td>
                <td className="px-4 py-3 text-white font-medium">{totalUnidades} uds</td>
                <td />
                <td className="px-4 py-3 text-[#C9A84C] font-semibold whitespace-nowrap">{COP(totalCapital)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <p className="text-xs text-white/25 mt-4">El inventario se actualiza automáticamente al registrar compras y ventas.</p>
    </div>
  );
}
