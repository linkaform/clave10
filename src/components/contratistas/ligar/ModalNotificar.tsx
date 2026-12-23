"use client";
// F0-15 · Notificar incumplimiento a uno o varios contratistas: destinatarios, motivo
// prellenado y editable, envío. Diseño: plataforma.dc.html, ccNtf (~2921, ~5891) y
// cmNtfVals (~5819, desde el detalle del contratista). El envío real (correo y portal) es de MX-03.
// Con varios destinatarios (Inicio.dc.html, ccNm ~3180): buscador "Buscar contratista" y
// "Quitar destinatario" por renglón; se envía solo a los que quedan.
import { useMemo, useState } from "react";
import { Loader2, Send, X } from "lucide-react";
import { AreaTexto, Boton, BotonIcono, Buscador, Campo, CLASE_CHIP, ChipEstado, Consejo, Etiqueta, Modal } from "../ui";
import { useGlobo } from "../ui/Globo";
import { coincide } from "../filtros";
import { Avatar } from "./piezas";
import { cuantos, useAlAbrir, useGuardar } from "./seleccion";

export interface DestinatarioNotificar {
  id: string;
  razonSocial: string;
  representante: string;
  correo: string;
  /** Cuántas obligaciones no cumplió. */
  incumplimientos: number;
  /** Requerimientos que no cumplió: se ven al pasar el cursor por el contador. */
  detalle?: string[];
}

export interface ModalNotificarProps {
  abierto: boolean;
  onCerrar: () => void;
  /** Usa descripcionNotificar() o un texto propio. */
  descripcion: string;
  destinatarios: DestinatarioNotificar[];
  /** Texto con el que arranca el motivo (motivoIncumplimiento()). */
  motivoInicial: string;
  /** Recibe el motivo y los ids de los destinatarios que quedaron (se pueden quitar). */
  onEnviar: (motivo: string, ids: string[]) => unknown;
}

export function ModalNotificar({ abierto, onCerrar, descripcion, destinatarios, motivoInicial, onEnviar }: ModalNotificarProps) {
  const [motivo, setMotivo] = useState(motivoInicial);
  const [intento, setIntento] = useState(false);
  const [quitados, setQuitados] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const g = useGuardar(onCerrar);
  useAlAbrir(abierto, () => {
    setMotivo(motivoInicial);
    setIntento(false);
    setQuitados(new Set());
    setQ("");
  });
  const vacio = !motivo.trim();
  const quedan = useMemo(() => destinatarios.filter((d) => !quitados.has(d.id)), [destinatarios, quitados]);
  const visibles = useMemo(() => quedan.filter((d) => coincide(q, d.razonSocial, d.representante, d.correo)), [quedan, q]);
  const n = quedan.length;
  const varios = destinatarios.length > 1;

  const enviar = () => {
    if (vacio) {
      setIntento(true);
      return;
    }
    g.guardar(
      () => onEnviar(motivo.trim(), quedan.map((d) => d.id)),
      n === 1 ? "Se envió la notificación" : `Se enviaron ${n} notificaciones`,
      "No se pudo enviar la notificación. Intenta de nuevo.",
    );
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={g.cerrar}
      titulo="Notificar Incumplimientos"
      descripcion={descripcion}
      pie={
        <>
          <Boton variante="cancelar" flex onClick={g.cerrar} disabled={g.guardando}>
            Cancelar
          </Boton>
          <Boton flex onClick={enviar} disabled={g.guardando || !n} icono={g.guardando ? <Loader2 className="animate-spin" /> : <Send />}>
            Enviar Notificación
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Etiqueta>
          <span className="inline-flex items-center gap-1.5">
            Destinatarios
            {varios && <span className={`${CLASE_CHIP} bg-c10-acc-l tabular-nums normal-case text-c10-acc-h`}>{n}</span>}
          </span>
        </Etiqueta>
        {varios && (
          <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar contratista" aria-label="Buscar contratista" />
        )}
        <ul className="m-0 flex max-h-[196px] list-none flex-col gap-1.5 overflow-y-auto p-0 [scrollbar-width:thin]">
          {!visibles.length && <li className="py-4 text-center text-sm text-c10-meta">No se encontraron registros</li>}
          {visibles.map((d) => (
            <li key={d.id} className="flex items-center gap-2.5 rounded-[10px] bg-c10-panel px-2.5 py-2">
              <Avatar nombre={d.razonSocial} tam={32} />
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate text-sm font-medium text-c10-title">{d.razonSocial}</span>
                <span className="truncate text-xs text-c10-meta">
                  {d.representante} · {d.correo}
                </span>
              </span>
              <Incumplidos d={d} />
              {varios && (
                <BotonIcono
                  titulo="Quitar destinatario" icono={<X />} sinFondo disabled={n <= 1}
                  onClick={() => setQuitados((s) => new Set([...s, d.id]))}
                />
              )}
            </li>
          ))}
        </ul>
      </div>
      <Campo etiqueta="Mensaje" obligatorio error={intento && vacio && "Escribe el mensaje"}>
        <AreaTexto
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Describe por qué no cumplió"
          className="min-h-[180px] leading-normal"
        />
      </Campo>
      <Consejo>Se enviará por correo al representante legal y aparecerá en el portal del contratista.</Consejo>
    </Modal>
  );
}

/** Contador del destinatario; en el globo, los requerimientos que se le van a avisar. */
function Incumplidos({ d }: { d: DestinatarioNotificar }) {
  const chip = <ChipEstado texto={cuantos(d.incumplimientos, "incumplimiento")} tono="danger" className="tabular-nums" />;
  const { props, globo } = useGlobo(
    <>
      <span className="text-sm font-semibold text-c10-title">Requerimientos incumplidos</span>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {d.detalle?.slice(0, 8).map((x, i) => <li key={i} className="text-[13px] leading-[1.35] text-c10-label">{x}</li>)}
        {(d.detalle?.length ?? 0) > 8 && <li className="text-xs text-c10-meta">y {d.detalle!.length - 8} más</li>}
      </ul>
    </>,
  );
  if (!d.detalle?.length) return chip;
  return (
    <>
      <span {...props} aria-label={`Requerimientos incumplidos: ${d.detalle.join(", ")}`} className="shrink-0 cursor-default rounded-full">{chip}</span>
      {globo}
    </>
  );
}

/**
 * Descripción del modal según cuántos son:
 *   uno:    "Avisa al contratista qué requerimientos no cumplió en octubre 2026."
 *   varios: "Se enviará una alerta a los contratistas seleccionados por sus requerimientos incumplidos en octubre 2026."
 * Desde el detalle de un contratista (documento pendiente), pasa `documento`:
 *   "Avisa al contratista qué le falta cumplir en Opinión de cumplimiento IMSS."
 */
export function descripcionNotificar({
  cuantos: n, periodo, documento, sujeto = "contratista", plural = `${sujeto}s`,
}: { cuantos: number; periodo?: string; documento?: string; sujeto?: string; plural?: string }) {
  if (documento) return `Avisa al ${sujeto} qué le falta cumplir en ${documento}.`;
  return n === 1
    ? `Avisa al ${sujeto} qué requerimientos no cumplió en ${periodo}.`
    : `Se enviará una alerta a los ${plural} seleccionados por sus requerimientos incumplidos en ${periodo}.`;
}

/**
 * Motivo prellenado, como el diseño (msgFor). Con un contratista lista cada obligación
 * y su causa; con varios, un texto general.
 */
export function motivoIncumplimiento({
  periodo, representante, obligaciones,
}: { periodo: string; representante?: string; obligaciones?: { nombre: string; causa: string }[] }) {
  if (!representante || !obligaciones?.length) {
    return `Detectamos requerimientos incumplidos en el ejercicio ${periodo}.\n\nRevisa el detalle de cada uno en tu portal y carga o corrige los documentos a la brevedad para mantener vigente tu cumplimiento.`;
  }
  const lista = obligaciones.map((o) => `• ${o.nombre}: ${o.causa}`).join("\n");
  return `Hola, ${representante.split(" ")[0]}:\n\nDetectamos requerimientos incumplidos en el ejercicio ${periodo}:\n${lista}\n\nPor favor, carga o corrige los documentos a la brevedad.`;
}
