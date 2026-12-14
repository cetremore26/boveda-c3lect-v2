import { useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { mensajeDeError } from '../../api/common';
import { ErrorImportacion } from './importar-compras';

type Fase = 'escribiendo' | 'revisando' | 'revisado' | 'enviando';

/** Mensaje de una importación fallida; un 409 pide volver a revisar. */
export function mensajeImportacion(err: unknown, fallback: string): string {
  if (err instanceof ErrorImportacion) return err.message;
  const base = mensajeDeError(err, fallback);
  const status = (err as { response?: { status?: number } } | null)?.response?.status;
  // El servidor ya pide volver a revisar en algunos 409.
  return status === 409 && !/vuelve a revisar/i.test(base) ? `${base} Vuelve a revisar.` : base;
}

interface Props {
  titulo: string;
  /** Interpreta y revisa el texto; si falla, el modal muestra el error y sigue en "escribiendo". */
  onRevisar: (texto: string) => Promise<void>;
  /** Tabla de la vista previa; se muestra al terminar de revisar. */
  tabla: ReactNode;
  textoConfirmar: string;
  puedeConfirmar: boolean;
  /** Si falla, el modal muestra el error. Quien llama cierra el modal al terminar bien. */
  onConfirmar: () => Promise<void>;
  onCerrar: () => void;
  placeholder?: string;
}

/** Estructura común: área de texto → Revisar → tabla → Confirmar. */
export function ModalImportar({
  titulo, onRevisar, tabla, textoConfirmar, puedeConfirmar, onConfirmar, onCerrar, placeholder,
}: Props) {
  const [texto, setTexto] = useState('');
  const [fase, setFase] = useState<Fase>('escribiendo');
  const [error, setError] = useState('');
  const ocupado = fase === 'revisando' || fase === 'enviando';

  const revisar = async () => {
    setError('');
    setFase('revisando');
    try {
      await onRevisar(texto);
      setFase('revisado');
    } catch (err) {
      setError(mensajeImportacion(err, 'No se pudo revisar lo pegado'));
      setFase('escribiendo');
    }
  };

  const confirmar = async () => {
    setError('');
    setFase('enviando');
    try {
      await onConfirmar();
    } catch (err) {
      setError(mensajeImportacion(err, 'No se pudo importar'));
      setFase('revisado');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        role="dialog" aria-modal="true" aria-label={titulo}
        className="rounded-lg p-6 w-full max-w-5xl mx-4 max-h-[90vh] flex flex-col border"
        style={{ background: '#161616', borderColor: 'rgba(255,255,255,0.1)' }}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-medium text-white">{titulo}</h3>
          <button onClick={onCerrar} disabled={ocupado} aria-label="Cerrar" className="text-white/40 hover:text-white disabled:opacity-40">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 min-h-0">
          <textarea
            value={texto}
            onChange={(e) => { setTexto(e.target.value); if (fase === 'revisado') setFase('escribiendo'); }}
            disabled={ocupado}
            rows={fase === 'revisado' ? 3 : 10}
            placeholder={placeholder ?? 'Pega aquí las filas copiadas desde el Excel'}
            className="bg-[#0A0A0A] border border-white/10 rounded px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-[#C9A84C]/60 w-full mb-3"
          />
          {fase === 'revisado' || fase === 'enviando' ? tabla : null}
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-400 bg-red-500/10 rounded px-3 py-2 mt-3 whitespace-pre-line">{error}</p>
        )}

        <div className="flex gap-3 justify-end mt-4">
          <button onClick={onCerrar} disabled={ocupado} className="px-4 py-2 text-sm text-white/60 hover:text-white transition-colors disabled:opacity-40">
            Cancelar
          </button>
          <button
            onClick={revisar}
            disabled={ocupado || texto.trim() === ''}
            className="px-4 py-2 rounded text-sm font-medium disabled:opacity-40"
            style={{ background: 'rgba(201,168,76,0.15)', color: '#C9A84C', border: '1px solid rgba(201,168,76,0.3)' }}
          >
            {fase === 'revisando' ? 'Revisando…' : 'Revisar'}
          </button>
          {(fase === 'revisado' || fase === 'enviando') && (
            <button
              onClick={confirmar}
              disabled={ocupado || !puedeConfirmar}
              className="px-4 py-2 rounded text-sm font-medium bg-[#C9A84C] text-black disabled:opacity-40"
            >
              {fase === 'enviando' ? 'Importando…' : textoConfirmar}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
