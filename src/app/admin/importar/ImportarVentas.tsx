import { useMemo, useRef, useState } from 'react';
import type { ItemInventario } from '../../api/inventario';
import { marcasApi } from '../../api/marcas';
import { ventasApi } from '../../api/ventas';
import { formatPrecio as COP } from '../../lib/format';
import { ETIQUETA_ESTADO, fechaCorta, validarMaxFilas } from './comun';
import { ModalImportar } from './ModalImportar';
import { ErrorImportacion } from './importar-compras';
import {
  conservarInclusion, construirVista, datosParaImportar, estadoMostrado, filasParaRevisar, mensajeInventario, puedeConfirmar,
  puedeIncluir, textoBotonImportar, vistaConStock, type FilaVistaVenta,
} from './importar-ventas';
import { parseFilasVenta, type FilaVentaPegada } from './parse-excel';

const ETIQUETA: Record<string, { texto: string; clase: string }> = {
  ...ETIQUETA_ESTADO,
  cambia_abono: { texto: 'Cambia el abono', clase: 'text-[#C9A84C]' },
  sin_stock: { texto: 'Sin stock', clase: 'text-red-400' },
};

export function ImportarVentas({ inventario, errorInventario, onCerrar, onImportadas }: {
  /** Inventario ya cargado: sirve para avisar de falta de stock antes de confirmar. null = aún no disponible. */
  inventario: ItemInventario[] | null;
  /** El inventario no se pudo cargar. */
  errorInventario: boolean;
  onCerrar: () => void;
  /** Se llama con lo que hizo la importación; quien llama recarga sus datos. */
  onImportadas: (resultado: { creadas: number; actualizadas: number }) => void;
}) {
  const [marcas, setMarcas] = useState<string[]>([]);
  const [revisadas, setRevisadas] = useState<FilaVistaVenta[]>([]);
  // El stock se calcula al mostrar, con el inventario de ese momento.
  const filas = useMemo(() => vistaConStock(revisadas, inventario), [revisadas, inventario]);
  const avisoInventario = mensajeInventario(inventario !== null, errorInventario);
  // Descarta respuestas de revisiones anteriores.
  const secuencia = useRef(0);

  const onRevisar = async (texto: string) => {
    let lista = marcas;
    if (lista.length === 0) {
      lista = await marcasApi.listar();
      setMarcas(lista);
    }
    const pegadas: FilaVentaPegada[] = parseFilasVenta(texto, lista);
    if (pegadas.length === 0) throw new ErrorImportacion('No encontré filas en lo pegado.');
    validarMaxFilas(pegadas.length);
    const mi = ++secuencia.current;
    const enviadas = filasParaRevisar(pegadas);
    const revisiones = enviadas.length > 0 ? await ventasApi.revisarImportacion(enviadas) : [];
    if (mi !== secuencia.current) return;
    setRevisadas((previas) => conservarInclusion(previas, construirVista(pegadas, revisiones)));
  };

  const onConfirmar = async () => {
    const { filas: enviadas, incluidas } = datosParaImportar(filas);
    const resultado = await ventasApi.importar(enviadas, incluidas);
    onImportadas(resultado);
    onCerrar();
  };

  const alternar = (linea: number) =>
    setRevisadas((fs) => fs.map((f) => (f.pegada.linea === linea && puedeIncluir(f) ? { ...f, incluir: !f.incluir } : f)));

  const tabla = (
    <>
    {avisoInventario && (
      <p role="status" className="text-xs text-[#C9A84C] bg-[#C9A84C]/10 rounded px-3 py-2 mb-2">{avisoInventario}</p>
    )}
    <div className="overflow-x-auto border border-white/10 rounded">
      <table className="w-full text-xs text-white/80">
        <thead>
          <tr className="text-left text-white/40 uppercase tracking-wider">
            {['', 'Fecha', 'Cliente', 'Producto', 'Estilo', 'Precio', 'Abono', 'Estado', 'Mensajes'].map((h) => (
              <th key={h} className="px-2 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const p = f.pegada;
            const r = f.revision;
            const etiqueta = ETIQUETA[estadoMostrado(f)];
            const mensajes = [...p.errores, ...(r?.mensajes ?? []), ...(r?.avisos ?? []), ...(f.errorStock ? [f.errorStock] : [])];
            return (
              <tr key={p.linea} className="border-t border-white/5 align-top">
                <td className="px-2 py-2">
                  <input
                    type="checkbox" checked={f.incluir} aria-label={`Incluir línea ${p.linea}`}
                    disabled={!puedeIncluir(f)} onChange={() => alternar(p.linea)}
                  />
                </td>
                <td className="px-2 py-2 whitespace-nowrap">{fechaCorta(p.fecha)}</td>
                <td className="px-2 py-2">{p.cliente || '—'}</td>
                <td className="px-2 py-2">{p.marca ? `${p.marca} ${p.modelo}` : p.textoProducto}</td>
                <td className="px-2 py-2">{p.estilo || '—'}</td>
                <td className="px-2 py-2 whitespace-nowrap">{p.precioVenta === null ? '—' : COP(p.precioVenta)}</td>
                <td className="px-2 py-2 whitespace-nowrap">
                  {r?.estado === 'cambia_abono' && r.cambio
                    ? `${COP(r.cambio.abonoAntes)} → ${COP(r.cambio.abonoDespues)}`
                    : COP(p.abono)}
                </td>
                <td className={`px-2 py-2 whitespace-nowrap ${etiqueta.clase}`}>
                  {etiqueta.texto}
                  {r?.estado === 'cambia_abono' && r.cambio && (
                    <span className="block text-white/50">{r.cambio.estadoAntes} → {r.cambio.estadoDespues}</span>
                  )}
                </td>
                <td className="px-2 py-2 text-white/50">{mensajes.join(' ')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );

  return (
    <ModalImportar
      titulo="Importar ventas desde Excel"
      onRevisar={onRevisar}
      tabla={tabla}
      textoConfirmar={textoBotonImportar(filas)}
      puedeConfirmar={inventario !== null && puedeConfirmar(filas)}
      onConfirmar={onConfirmar}
      onCerrar={onCerrar}
      placeholder="Pega aquí las filas de la hoja VENTAS (fecha, cliente, celular, producto, estilo, precio, costo, envío, abono, …, fuente, estado)"
    />
  );
}
