import { useRef, useState } from 'react';
import { mensajeDeError } from '../../api/common';
import { comprasApi } from '../../api/compras';
import type { ItemInventario } from '../../api/inventario';
import { marcasApi } from '../../api/marcas';
import { NUEVA_MARCA } from '../../hooks/useMarcaModeloToggle';
import { ModalImportar } from './ModalImportar';
import {
  ErrorImportacion, MAX_FILAS_IMPORTAR, aFilaImport, avisoEstiloNuevoImportado, conMarcaElegida, conservarInclusion, construirVista, filasParaRevisar,
  propagarMarca, puedeConfirmar, puedeIncluir,
  type EdicionCompra, type FilaVistaCompra,
} from './importar-compras';
import { parseFilasCompra, type FilaCompraPegada } from './parse-excel';

const ETIQUETA: Record<string, { texto: string; clase: string }> = {
  nueva: { texto: 'Nueva', clase: 'text-green-400' },
  repetida: { texto: 'Ya registrada', clase: 'text-red-400' },
  repetida_en_lo_pegado: { texto: 'Repetida en lo pegado', clase: 'text-yellow-400' },
  error: { texto: 'Error', clase: 'text-red-400' },
};

const campo = 'bg-[#0A0A0A] border border-white/10 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#C9A84C]/60';

/** dd/mm/aa desde YYYY-MM-DD. */
function fechaCorta(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a.slice(2)}`;
}

function CeldaMarca({ marcas, valor, deshabilitado, onCambiar }: {
  marcas: string[]; valor: string | null; deshabilitado: boolean; onCambiar: (marca: string | null) => void;
}) {
  const [nueva, setNueva] = useState(false);
  const [texto, setTexto] = useState('');
  const confirmarTexto = () => { if (texto.trim()) onCambiar(texto.trim()); };
  return (
    <div className="flex flex-col gap-1">
      <select
        value={nueva ? NUEVA_MARCA : (valor ?? '')} disabled={deshabilitado} className={campo}
        onChange={(e) => {
          if (e.target.value === NUEVA_MARCA) { setNueva(true); onCambiar(null); return; }
          setNueva(false);
          onCambiar(e.target.value || null);
        }}
      >
        <option value="">Elige la marca</option>
        {marcas.map((m) => <option key={m} value={m}>{m}</option>)}
        <option value={NUEVA_MARCA}>+ Nueva marca</option>
      </select>
      {nueva && (
        <input
          value={texto} disabled={deshabilitado} placeholder="Nombre de la marca" className={campo}
          onChange={(e) => setTexto(e.target.value)} onBlur={confirmarTexto}
          onKeyDown={(e) => { if (e.key === 'Enter') confirmarTexto(); }}
        />
      )}
    </div>
  );
}

export function ImportarCompras({ inventario, onCerrar, onImportadas }: {
  /** Inventario ya cargado: sirve para avisar de un estilo nuevo en un modelo existente. */
  inventario: ItemInventario[];
  onCerrar: () => void;
  /** Se llama con cuántas compras se importaron; quien llama recarga sus datos. */
  onImportadas: (cantidad: number) => void;
}) {
  const [marcas, setMarcas] = useState<string[]>([]);
  const [base, setBase] = useState<FilaCompraPegada[]>([]);
  const [ediciones, setEdiciones] = useState<Record<number, EdicionCompra>>({});
  const [filas, setFilas] = useState<FilaVistaCompra[]>([]);
  const [revisandoCambio, setRevisandoCambio] = useState(false);
  const [errorCambio, setErrorCambio] = useState('');
  // Cambia al fallar una re-revisión para que los campos de la fila vuelvan a su valor confirmado.
  const [version, setVersion] = useState(0);
  // Descarta respuestas de revisiones anteriores.
  const secuencia = useRef(0);

  const aplicar = (b: FilaCompraPegada[], ed: Record<number, EdicionCompra>) =>
    b.map((f) => (ed[f.linea] ? { ...f, ...ed[f.linea] } : f));

  /** Revisa todo con el servidor y reconstruye la vista. Devuelve false si llegó una revisión más nueva. */
  const revisar = async (pegadas: FilaCompraPegada[]) => {
    const mi = ++secuencia.current;
    if (pegadas.length > MAX_FILAS_IMPORTAR) {
      throw new ErrorImportacion(
        `Pegaste ${pegadas.length} filas y el máximo es ${MAX_FILAS_IMPORTAR} por importación. Divídelas en tandas.`,
      );
    }
    const { enviadas, posiciones } = filasParaRevisar(pegadas);
    const revisiones = enviadas.length > 0 ? await comprasApi.revisarImportacion(enviadas) : [];
    if (mi !== secuencia.current) return;
    setFilas((previas) => conservarInclusion(previas, construirVista(pegadas, posiciones, revisiones)));
  };

  const onRevisar = async (texto: string) => {
    let lista = marcas;
    if (lista.length === 0) {
      lista = await marcasApi.listar();
      setMarcas(lista);
    }
    const parseadas = parseFilasCompra(texto, lista);
    if (parseadas.length === 0) {
      throw new ErrorImportacion('No encontré filas en lo pegado.');
    }
    setBase(parseadas);
    setFilas([]);
    setEdiciones({});
    setErrorCambio('');
    await revisar(parseadas);
  };

  const editar = async (linea: number, cambio: Partial<EdicionCompra>) => {
    const original = base.find((f) => f.linea === linea);
    if (!original) return;
    const actual = ediciones[linea] ?? { marca: original.marca, modelo: original.modelo };
    const marca = cambio.marca;
    // Al elegir la marca, el modelo pierde la marca del inicio; las demás filas sin marca que la usan la reciben también.
    let nuevas = {
      ...ediciones,
      [linea]: marca !== undefined ? conMarcaElegida(original, actual, marca) : { ...actual, ...cambio },
    };
    if (marca) {
      nuevas = propagarMarca(base, nuevas, marca);
    }
    setEdiciones(nuevas);
    setErrorCambio('');
    setRevisandoCambio(true);
    try {
      await revisar(aplicar(base, nuevas));
      // La marca nueva entra en la lista solo si la revisión salió bien; si no, la edición se deshace y no queda en el desplegable.
      if (marca) setMarcas((previas) => (previas.some((m) => m.toLowerCase() === marca.toLowerCase()) ? previas : [...previas, marca]));
    } catch (err) {
      // La edición no se aplicó: se deshace para que la vista y lo que se enviará coincidan.
      setEdiciones(ediciones);
      setVersion((v) => v + 1);
      setErrorCambio(mensajeDeError(err, 'No se pudo volver a revisar'));
    } finally {
      setRevisandoCambio(false);
    }
  };

  const incluidas = filas.filter((f) => f.incluir);

  const onConfirmar = async () => {
    const cantidad = await comprasApi.importar(incluidas.map((f) => aFilaImport(f.pegada)));
    onImportadas(cantidad);
    onCerrar();
  };

  const alternar = (linea: number) =>
    setFilas((fs) => fs.map((f) => (f.pegada.linea === linea && puedeIncluir(f) ? { ...f, incluir: !f.incluir } : f)));

  const tabla = (
    <div>
      {errorCambio && <p role="alert" className="text-sm text-red-400 mb-2">{errorCambio}</p>}
      <div className="overflow-x-auto border border-white/10 rounded">
        <table className="w-full text-xs text-white/80">
          <thead>
            <tr className="text-left text-white/40 uppercase tracking-wider">
              {['', 'Fecha', 'Marca', 'Modelo', 'Estilo', 'Cant.', 'Costo', 'Estado', 'Mensajes'].map((h) => (
                <th key={h} className="px-2 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const p = f.pegada;
              const orig = base.find((b) => b.linea === p.linea);
              const editable = orig?.marca === null;
              const etiqueta = p.errores.length > 0
                ? ETIQUETA.error
                : f.revision ? ETIQUETA[f.revision.estado] : { texto: p.marca ? 'Sin revisar' : 'Elige la marca', clase: 'text-yellow-400' };
              const avisoEstilo = avisoEstiloNuevoImportado(p, inventario);
              const mensajes = [...p.errores, ...(f.revision?.mensajes ?? []), ...p.avisos, ...(avisoEstilo ? [avisoEstilo] : [])];
              return (
                <tr key={`${p.linea}-${version}`} className="border-t border-white/5 align-top">
                  <td className="px-2 py-2">
                    <input
                      type="checkbox" checked={f.incluir} aria-label={`Incluir línea ${p.linea}`}
                      disabled={!puedeIncluir(f) || revisandoCambio} onChange={() => alternar(p.linea)}
                    />
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{fechaCorta(p.fecha)}</td>
                  <td className="px-2 py-2">
                    {editable
                      ? <CeldaMarca marcas={marcas} valor={p.marca} deshabilitado={revisandoCambio} onCambiar={(m) => editar(p.linea, { marca: m })} />
                      : p.marca ?? '—'}
                  </td>
                  <td className="px-2 py-2">
                    {editable
                      ? <input
                          key={p.modelo} defaultValue={p.modelo} disabled={revisandoCambio} className={campo} aria-label={`Modelo línea ${p.linea}`}
                          onBlur={(e) => { if (e.target.value !== p.modelo) editar(p.linea, { modelo: e.target.value }); }}
                        />
                      : p.modelo}
                  </td>
                  <td className="px-2 py-2">{p.estilo || '—'}</td>
                  <td className="px-2 py-2">{p.cantidad ?? '—'}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{p.costoUnitario === null ? '—' : p.costoUnitario.toLocaleString('es-CO')}</td>
                  <td className={`px-2 py-2 whitespace-nowrap ${etiqueta.clase}`}>{etiqueta.texto}</td>
                  <td className="px-2 py-2 text-white/50">{mensajes.join(' ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <ModalImportar
      titulo="Importar compras desde Excel"
      onRevisar={onRevisar}
      tabla={tabla}
      textoConfirmar={`Importar ${incluidas.length} ${incluidas.length === 1 ? 'compra' : 'compras'}`}
      puedeConfirmar={puedeConfirmar(filas) && !revisandoCambio}
      onConfirmar={onConfirmar}
      onCerrar={onCerrar}
      placeholder="Pega aquí las filas de la hoja COMPRAS (fecha, modelo, estilo, cantidad, costo unitario, costo total, categoría)"
    />
  );
}
