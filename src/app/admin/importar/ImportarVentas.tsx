import { useRef, useState } from 'react';
import type { ItemInventario } from '../../api/inventario';
import { marcasApi } from '../../api/marcas';
import { ventasApi } from '../../api/ventas';
import { formatPrecio as COP } from '../../lib/format';
import { ModalImportar } from './ModalImportar';
import { ErrorImportacion, MAX_FILAS_IMPORTAR } from './importar-compras';
import {
  conErroresDeStock, conservarInclusion, construirVista, datosParaImportar, filasParaRevisar, puedeConfirmar,
  puedeIncluir, textoBotonImportar, type FilaVistaVenta,
} from './importar-ventas';
import { parseFilasVenta, type FilaVentaPegada } from './parse-excel';

const ETIQUETA: Record<string, { texto: string; clase: string }> = {
  nueva: { texto: 'Nueva', clase: 'text-green-400' },
  cambia_abono: { texto: 'Cambia el abono', clase: 'text-[#C9A84C]' },
  repetida: { texto: 'Ya registrada', clase: 'text-red-400' },
  repetida_en_lo_pegado: { texto: 'Repetida en lo pegado', clase: 'text-yellow-400' },
  error: { texto: 'Error', clase: 'text-red-400' },
};

/** dd/mm/aa desde YYYY-MM-DD. */
function fechaCorta(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a.slice(2)}`;
}

export function ImportarVentas({ inventario, onCerrar, onImportadas }: {
  /** Inventario ya cargado: sirve para avisar de falta de stock antes de confirmar. */
  inventario: ItemInventario[];
  onCerrar: () => void;
  /** Se llama con lo que hizo la importación; quien llama recarga sus datos. */
  onImportadas: (resultado: { creadas: number; actualizadas: number }) => void;
}) {
  const [marcas, setMarcas] = useState<string[]>([]);
  const [filas, setFilas] = useState<FilaVistaVenta[]>([]);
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
    if (pegadas.length > MAX_FILAS_IMPORTAR) {
      throw new ErrorImportacion(
        `Pegaste ${pegadas.length} filas y el máximo es ${MAX_FILAS_IMPORTAR} por importación. Divídelas en tandas.`,
      );
    }
    const mi = ++secuencia.current;
    const enviadas = filasParaRevisar(pegadas);
    const revisiones = enviadas.length > 0 ? await ventasApi.revisarImportacion(enviadas) : [];
    if (mi !== secuencia.current) return;
    setFilas((previas) =>
      conErroresDeStock(conservarInclusion(previas, construirVista(pegadas, revisiones, inventario)), inventario),
    );
  };

  const onConfirmar = async () => {
    const { filas: enviadas, incluidas } = datosParaImportar(filas);
    const resultado = await ventasApi.importar(enviadas, incluidas);
    onImportadas(resultado);
    onCerrar();
  };

  const alternar = (linea: number) =>
    setFilas((fs) =>
      conErroresDeStock(
        fs.map((f) => (f.pegada.linea === linea && puedeIncluir(f) ? { ...f, incluir: !f.incluir } : f)),
        inventario,
      ),
    );

  const tabla = (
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
            const etiqueta = p.errores.length > 0 || !r ? ETIQUETA.error : ETIQUETA[r.estado];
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
  );

  return (
    <ModalImportar
      titulo="Importar ventas desde Excel"
      onRevisar={onRevisar}
      tabla={tabla}
      textoConfirmar={textoBotonImportar(filas)}
      puedeConfirmar={puedeConfirmar(filas)}
      onConfirmar={onConfirmar}
      onCerrar={onCerrar}
      placeholder="Pega aquí las filas de la hoja VENTAS (fecha, cliente, celular, producto, estilo, precio, costo, envío, abono, …, fuente, estado)"
    />
  );
}
