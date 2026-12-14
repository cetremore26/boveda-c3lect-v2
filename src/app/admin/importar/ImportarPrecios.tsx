import { useState } from 'react';
import { marcasApi } from '../../api/marcas';
import { preciosApi, type CampoPrecio } from '../../api/precios';
import { ModalImportar } from './ModalImportar';
import { ErrorImportacion, MAX_FILAS_IMPORTAR } from './importar-compras';
import {
  cantidadQueCambia, construirVista, erroresLocales, filasParaRevisar, marcaDesconocida, puedeConfirmar,
  type FilaVistaPrecio,
} from './importar-precios';
import { parseFilasPrecio } from './parse-excel';

const ETIQUETA_ESTADO: Record<string, { texto: string; clase: string }> = {
  cambia: { texto: 'Cambia', clase: 'text-green-400' },
  sin_cambios: { texto: 'Sin cambios', clase: 'text-white/40' },
  sin_compra: { texto: 'Sin compra', clase: 'text-red-400' },
  error: { texto: 'Error', clase: 'text-red-400' },
};

const ETIQUETA_CAMPO: Record<CampoPrecio, string> = {
  precioPublico: 'Público',
  precioCierre: 'Cierre',
  costoAdicional: 'Adicional',
};

const dinero = (n: number | null) => (n === null ? '—' : n.toLocaleString('es-CO'));

export function ImportarPrecios({ onCerrar, onActualizados }: {
  onCerrar: () => void;
  /** Se llama con cuántos precios se actualizaron; quien llama recarga sus datos. */
  onActualizados: (cantidad: number) => void;
}) {
  const [filas, setFilas] = useState<FilaVistaPrecio[]>([]);

  const onRevisar = async (texto: string) => {
    const marcas = await marcasApi.listar();
    const pegadas = parseFilasPrecio(texto, marcas);
    if (pegadas.length === 0) throw new ErrorImportacion('No encontré filas en lo pegado.');
    if (pegadas.length > MAX_FILAS_IMPORTAR) {
      throw new ErrorImportacion(
        `Pegaste ${pegadas.length} filas y el máximo es ${MAX_FILAS_IMPORTAR} por importación. Divídelas en tandas.`,
      );
    }
    const { enviadas, posiciones } = filasParaRevisar(pegadas);
    const revisiones = enviadas.length > 0 ? await preciosApi.revisarImportacion(enviadas) : [];
    setFilas(construirVista(pegadas, posiciones, revisiones));
  };

  const cantidad = cantidadQueCambia(filas);

  const onConfirmar = async () => {
    const { enviadas } = filasParaRevisar(filas.map((f) => f.pegada));
    const actualizados = await preciosApi.importar(enviadas);
    onActualizados(actualizados);
    onCerrar();
  };

  const tabla = (
    <div className="overflow-x-auto border border-white/10 rounded">
      <table className="w-full text-xs text-white/80">
        <thead>
          <tr className="text-left text-white/40 uppercase tracking-wider">
            {['Modelo', 'Estilo', 'Estado', 'Cambios', 'Avisos'].map((h) => (
              <th key={h} className="px-2 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const p = f.pegada;
            const locales = erroresLocales(p);
            const r = f.revision;
            const etiqueta = locales.length > 0 ? ETIQUETA_ESTADO.error : marcaDesconocida(p)
              ? { texto: 'Sin compra · marca desconocida', clase: ETIQUETA_ESTADO.sin_compra.clase } : r ? ETIQUETA_ESTADO[r.estado] : ETIQUETA_ESTADO.error;
            const avisos = [
              ...locales,
              ...(r?.mensajes ?? []),
              ...(r?.avisoCostoUnitario
                ? [`Costo unitario: Excel ${dinero(r.avisoCostoUnitario.excel)} · app ${dinero(r.avisoCostoUnitario.app)}`]
                : []),
              ...(r?.noPublicado ? ['No está publicado en la tienda'] : []),
            ];
            return (
              <tr key={p.linea} className="border-t border-white/5 align-top">
                <td className="px-2 py-2">{p.modelo || '—'}</td>
                <td className="px-2 py-2">{p.estilo || '—'}</td>
                <td className={`px-2 py-2 whitespace-nowrap ${etiqueta.clase}`}>{etiqueta.texto}</td>
                <td className="px-2 py-2">
                  {r?.cambios.map((c) => (
                    <div key={c.campo} className="whitespace-nowrap" style={c.campo === 'precioPublico' ? { color: '#C9A84C' } : undefined}>
                      {ETIQUETA_CAMPO[c.campo]}: {dinero(c.antes)} → {dinero(c.despues)}
                    </div>
                  ))}
                </td>
                <td className="px-2 py-2 text-white/50">
                  {avisos.map((a, i) => <div key={i}>{a}</div>)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <ModalImportar
      titulo="Importar precios desde Excel"
      onRevisar={onRevisar}
      tabla={tabla}
      textoConfirmar={`Actualizar ${cantidad} ${cantidad === 1 ? 'precio' : 'precios'}`}
      puedeConfirmar={puedeConfirmar(filas)}
      onConfirmar={onConfirmar}
      onCerrar={onCerrar}
      placeholder="Pega aquí las filas de la hoja PRECIOS (modelo, estilo, costo unitario, costo adicional, precio público, precio cierre…)"
    />
  );
}
