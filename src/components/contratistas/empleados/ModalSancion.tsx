"use client";
// ME-05 · Levantar / Editar sanción: motivo (Otro con texto), "Sin días de acceso" de 1 a 8
// días con fecha de inicio, y comentarios y evidencias en un hilo tipo chat (foto, video,
// archivo y nota de voz). Ficha: lkf-claude, contratistas_me05_empleado_contratos.md. Diseño:
// plataforma.dc.html, snOpen (~4149–4181) y snVals (~7830–7866).
//
// El back guarda el hilo como comentarios: al levantar, el primer mensaje va con la sanción y
// los demás con comment_sancion; al editar, los mensajes nuevos se agregan con comment_sancion.
// Los comentarios ya guardados no se pueden borrar (el back no lo permite).
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Camera, Info, Loader2, Mic, Minus, Paperclip, Plus, SendHorizontal, Square, Trash2, Video, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import useAuthStore from "@/store/useAuthStore";
import { Boton, Campo, Entrada, Interruptor, Modal, SelectorFecha, avisar } from "@/components/contratistas/ui";
import { commentSancion, getOpcionesSancion, saveSancion } from "@/services/contratistas";
import { subirArchivo } from "@/services/contratistas/analisis";
import type { Archivo, ComentarioSancion, EmpleadoContratista, MotivoSancion, Sancion, SancionInput } from "@/types/contratistas";
import { EvidenciasSancion } from "./EvidenciasSancion";
import {
  ETIQUETA_EVIDENCIA, MOTIVOS_SANCION, fechaComentario, fmtMb, limiteDe, mmss, nombreNotaVoz, tipoEvidencia, type TipoEvidencia,
} from "./sancionesEmpleado";

const MAX_DIAS = 8;
const hoyIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ahora = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const mensaje = (err: unknown, otro: string) => (err instanceof Error && err.message ? err.message : otro);

/** Mensaje nuevo del hilo, todavía sin guardar. */
interface Mensaje {
  id: number;
  texto: string;
  evidencias: Archivo[];
  hora: string;
}

/** Archivo subiéndose; al terminar pasa al hilo como mensaje (diseño: addFiles). */
interface Subida {
  id: number;
  nombre: string;
  tipo: TipoEvidencia;
  tam: number;
  ctrl: AbortController;
}

const COLOR_TIPO: Record<TipoEvidencia, string> = {
  foto: "bg-c10-acc-l text-c10-acc",
  video: "bg-violet-100 text-violet-600",
  voz: "bg-green-100 text-green-600",
  doc: "bg-c10-sunken text-c10-secondary",
};

const HERRAMIENTAS = [
  { k: "foto", titulo: "Agregar fotografía", Icono: Camera, accept: "image/*" },
  { k: "video", titulo: "Agregar video", Icono: Video, accept: "video/*" },
  { k: "doc", titulo: "Adjuntar archivo", Icono: Paperclip, accept: "*" },
] as const;

let siguiente = 1;
const nuevoId = () => siguiente++;

export function ModalSancion({
  abierto, onCerrar, empleado, sancion, onGuardada,
}: {
  abierto: boolean;
  onCerrar: () => void;
  empleado: EmpleadoContratista;
  /** Con sanción: Editar sanción. */
  sancion?: Sancion | null;
  onGuardada: (s: Sancion) => unknown;
}) {
  const editar = !!sancion;
  const autor = useAuthStore((s) => s.userNameSoter) || "Tú";
  const opcionesQ = useQuery({ queryKey: ["contratistas", "sanciones", "opciones"], queryFn: getOpcionesSancion, staleTime: Infinity, enabled: abierto });
  const motivos = opcionesQ.data?.motivos?.length ? opcionesQ.data.motivos : MOTIVOS_SANCION;
  const maxDias = opcionesQ.data?.max_dias_sin_acceso || MAX_DIAS;

  const [motivo, setMotivo] = useState<MotivoSancion | "">("");
  const [otro, setOtro] = useState("");
  const [sus, setSus] = useState(false);
  const [dias, setDias] = useState(1);
  const [ini, setIni] = useState(hoyIso);
  const [intento, setIntento] = useState(false);
  const [msgs, setMsgs] = useState<Mensaje[]>([]);
  const [com, setCom] = useState("");
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [arrastre, setArrastre] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const hilo = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const grab = useGrabadora((archivo) => subir([archivo]));

  // Al abrir: vacío para levantar, o con los datos de la sanción para editar.
  useEffect(() => {
    if (!abierto) return;
    setMotivo(sancion?.motivo ?? "");
    setOtro(sancion?.motivo_otro ?? "");
    setSus(!!sancion?.sin_acceso);
    setDias(sancion?.dias_sin_acceso || 1);
    setIni(sancion?.inicio_suspension?.slice(0, 10) || hoyIso());
    setIntento(false);
    setMsgs([]);
    setCom("");
    setSubidas([]);
    setArrastre(false);
  }, [abierto, sancion]);

  const alFondo = () => setTimeout(() => hilo.current && (hilo.current.scrollTop = hilo.current.scrollHeight), 30);

  /** Sube los archivos; cada tanda terminada entra al hilo como un mensaje. */
  async function subir(files: File[]) {
    const grandes = files.filter((f) => f.size > limiteDe(f));
    if (grandes.length)
      avisar(
        grandes.length === 1
          ? `${grandes[0].name} supera el límite (videos 500 MB, otros 50 MB)`
          : `${grandes.length} archivos superan el límite (videos 500 MB, otros 50 MB)`,
        "error",
      );
    const ok = files.filter((f) => f.size <= limiteDe(f));
    if (!ok.length) return;
    const tanda = ok.map((f) => ({ f, s: { id: nuevoId(), nombre: f.name, tipo: tipoEvidencia({ name: f.name }, f.type), tam: f.size, ctrl: new AbortController() } }));
    setSubidas((x) => [...x, ...tanda.map((t) => t.s)]);
    const res = await Promise.allSettled(tanda.map(({ f, s }) => subirArchivo(f, () => {}, s.ctrl.signal)));
    setSubidas((x) => x.filter((s) => !tanda.some((t) => t.s.id === s.id)));
    const listos = res.flatMap((r) => (r.status === "fulfilled" ? [{ name: r.value.name, file_url: r.value.file_url, size: r.value.size }] : []));
    const fallas = res.filter((r) => r.status === "rejected" && !(r.reason instanceof DOMException && r.reason.name === "AbortError"));
    if (fallas.length) avisar(fallas.length === 1 ? "No se pudo subir un archivo" : `No se pudieron subir ${fallas.length} archivos`, "error");
    if (listos.length) {
      setMsgs((m) => [...m, { id: nuevoId(), texto: "", evidencias: listos, hora: ahora() }]);
      alFondo();
    }
  }

  const enviarTexto = () => {
    const t = com.trim();
    if (!t) return;
    setMsgs((m) => [...m, { id: nuevoId(), texto: t, evidencias: [], hora: ahora() }]);
    setCom("");
    alFondo();
  };

  const alTeclear = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      enviarTexto();
    }
  };

  const elegir = (accept: string) => {
    if (!input.current) return;
    input.current.accept = accept;
    input.current.value = "";
    input.current.click();
  };

  const soltar = (ev: DragEvent) => {
    ev.preventDefault();
    setArrastre(false);
    const files = [...(ev.dataTransfer.files ?? [])];
    if (files.length) void subir(files);
  };

  const motivoMal = !motivo || (motivo === "Otro" && !otro.trim());

  const guardar = async () => {
    if (motivoMal) {
      setIntento(true);
      return;
    }
    if (subidas.length || grab.grabando) {
      avisar("Espera a que terminen de subir los archivos", "error");
      return;
    }
    // Lo que quedó escrito sin enviar también entra al hilo.
    const pendientes: Mensaje[] = [...msgs, ...(com.trim() ? [{ id: nuevoId(), texto: com.trim(), evidencias: [], hora: ahora() }] : [])];
    const datos: SancionInput = {
      motivo,
      motivo_otro: motivo === "Otro" ? otro.trim() : "",
      sin_acceso: sus,
      ...(sus ? { dias_sin_acceso: dias, inicio_suspension: ini } : {}),
    };
    setGuardando(true);
    try {
      let s: Sancion;
      let resto = pendientes;
      if (sancion) {
        s = await saveSancion(datos, sancion.id);
      } else {
        const [primero, ...demas] = pendientes;
        s = await saveSancion({
          ...datos,
          sujeto_tipo: "Empleado",
          empleado_id: empleado.id,
          ...(primero ? { comentario: primero.texto, evidencias: primero.evidencias } : {}),
        });
        resto = demas;
      }
      for (const m of resto) s = await commentSancion(s.id, m.texto, m.evidencias);
      await onGuardada(s);
      avisar(editar ? "Se actualizó la sanción" : "Se levantó la sanción");
      onCerrar();
    } catch (err) {
      avisar(mensaje(err, editar ? "No se pudo actualizar la sanción" : "No se pudo levantar la sanción"), "error");
    } finally {
      setGuardando(false);
    }
  };

  const cerrar = () => {
    if (guardando) return;
    subidas.forEach((s) => s.ctrl.abort());
    grab.cancelar();
    onCerrar();
  };

  const guardados: ComentarioSancion[] = sancion?.comentarios ?? [];
  const hayHilo = guardados.length > 0 || msgs.length > 0;

  return (
    <Modal
      abierto={abierto}
      onCerrar={cerrar}
      titulo={editar ? "Editar sanción" : "Levantar sanción"}
      descripcion={empleado.nombre}
      ancho={560}
      pie={
        <>
          <Boton variante="cancelar" className="ml-auto w-40" onClick={cerrar} disabled={guardando}>Cancelar</Boton>
          <Boton className={cn("w-40", !motivo && "opacity-50")} onClick={guardar} disabled={guardando}>
            {guardando && <Loader2 className="animate-spin" />}
            {editar ? "Guardar Cambios" : "Levantar Sanción"}
          </Boton>
        </>
      }
    >
      {/* Motivo */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">
          Motivo <span className="text-red-600">*</span>
        </span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Motivo">
          {motivos.map((m) => {
            const on = motivo === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setMotivo(m)}
                className={cn(
                  "h-8 rounded-full px-3 text-[13px] transition-colors",
                  on ? "bg-c10-acc font-semibold text-white hover:bg-c10-acc-h" : "bg-c10-sunken font-medium text-c10-label hover:bg-c10-acc-l",
                )}
              >
                {m}
              </button>
            );
          })}
        </div>
        {motivo === "Otro" && (
          <Entrada
            value={otro}
            onChange={(ev) => setOtro(ev.target.value)}
            placeholder="Describe el motivo"
            aria-label="Describe el motivo"
            invalido={intento && !otro.trim()}
            autoFocus
          />
        )}
        {intento && motivoMal && <span className="text-xs text-red-600">Selecciona un motivo.</span>}
      </div>

      {/* Sin días de acceso */}
      <div className="flex flex-col gap-3 rounded-xl bg-c10-panel p-3.5">
        <div className="flex items-start justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-c10-title">Sin días de acceso</span>
            <span className="text-[13px] text-c10-meta">Durante estos días no podrá laborar en las ubicaciones asignadas.</span>
          </span>
          <Interruptor valor={sus} onCambio={setSus} etiqueta="Sin días de acceso" />
        </div>
        {sus && (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">Días</span>
                <div className="flex h-10 items-center gap-1 rounded-lg bg-c10-surface px-1 shadow-[0_0_0_1px_var(--c10-line)]">
                  <button
                    type="button"
                    aria-label="Menos días"
                    disabled={dias <= 1}
                    onClick={() => setDias((d) => Math.max(1, d - 1))}
                    className="flex size-8 items-center justify-center rounded-md text-c10-secondary hover:bg-c10-sunken disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="min-w-[64px] text-center text-sm font-semibold tabular-nums text-c10-title" aria-live="polite">
                    {dias} {dias === 1 ? "día" : "días"}
                  </span>
                  <button
                    type="button"
                    aria-label="Más días"
                    disabled={dias >= maxDias}
                    onClick={() => setDias((d) => Math.min(maxDias, d + 1))}
                    className="flex size-8 items-center justify-center rounded-md text-c10-secondary hover:bg-c10-sunken disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
              <Campo etiqueta="Fecha de inicio" className="min-w-[180px] flex-1">
                <SelectorFecha valor={ini} onCambio={setIni} etiqueta="Fecha de inicio" />
              </Campo>
            </div>
            <span className="flex items-start gap-1.5 text-xs text-c10-acc-h">
              <Info className="mt-px size-3.5 shrink-0" aria-hidden />
              La Ley Federal del Trabajo permite una suspensión de hasta {maxDias} días.
            </span>
          </>
        )}
      </div>

      {/* Comentarios y evidencias */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-label">Comentarios y evidencias</span>
        <div
          onDragOver={(ev) => { ev.preventDefault(); setArrastre(true); }}
          onDragLeave={() => setArrastre(false)}
          onDrop={soltar}
          className={cn(
            "flex flex-col rounded-2xl border transition-[border-color,box-shadow,background] duration-150",
            arrastre ? "border-c10-acc bg-c10-acc-s shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)]" : "border-transparent bg-c10-sunken",
          )}
        >
          {hayHilo && (
            <div ref={hilo} className="flex max-h-[280px] flex-col gap-2.5 overflow-y-auto px-3 pb-1 pt-3">
              {guardados.map((c, i) => (
                <Burbuja key={`g-${i}`} texto={c.texto} evidencias={c.evidencias} meta={[c.autor, fechaComentario(c.fecha)].filter(Boolean).join(" · ")} />
              ))}
              {msgs.map((m) => (
                <Burbuja
                  key={m.id}
                  texto={m.texto}
                  evidencias={m.evidencias}
                  meta={`${autor} · ${m.hora}`}
                  onQuitar={() => setMsgs((x) => x.filter((y) => y.id !== m.id))}
                />
              ))}
            </div>
          )}

          {!!subidas.length && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2 px-2.5 pt-2.5">
              {subidas.map((s) => {
                return (
                  <div key={s.id} className="flex h-12 min-w-0 items-center gap-2.5 rounded-xl bg-c10-surface p-2">
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", COLOR_TIPO[s.tipo])}>
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[13px] font-medium text-c10-title">{s.nombre}</span>
                      <span className="text-xs text-c10-meta">Subiendo… · {ETIQUETA_EVIDENCIA[s.tipo]} · {fmtMb(s.tam)}</span>
                    </span>
                    <button
                      type="button"
                      title="Cancelar"
                      aria-label={`Cancelar ${s.nombre}`}
                      onClick={() => s.ctrl.abort()}
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-c10-faint hover:bg-c10-sunken hover:text-c10-secondary"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-end gap-2 p-2.5">
            {grab.grabando ? (
              <div className="mb-[11px] flex h-10 flex-1 items-center gap-2.5 px-1">
                <button
                  type="button"
                  title="Descartar nota de voz"
                  aria-label="Descartar nota de voz"
                  onClick={grab.cancelar}
                  className="flex size-8 items-center justify-center rounded-full text-c10-secondary hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-4" />
                </button>
                <span className="size-2 animate-pulse rounded-full bg-red-600" aria-hidden />
                <span className="text-[13px] font-medium tabular-nums text-c10-title">Grabando nota de voz · {mmss(grab.segundos)}</span>
              </div>
            ) : (
              <>
                <div className="mb-[11px] flex h-10 shrink-0 items-center gap-1.5 pr-2.5">
                  {HERRAMIENTAS.map(({ k, titulo, Icono, accept }) => (
                    <button
                      key={k}
                      type="button"
                      title={titulo}
                      aria-label={titulo}
                      onClick={() => elegir(accept)}
                      className="flex size-10 items-center justify-center rounded-full bg-c10-surface text-c10-acc transition-colors hover:bg-c10-acc-l"
                    >
                      <Icono className="size-[18px]" />
                    </button>
                  ))}
                </div>
                <textarea
                  value={com}
                  onChange={(ev) => setCom(ev.target.value)}
                  onKeyDown={alTeclear}
                  rows={2}
                  maxLength={2000}
                  placeholder="Escribe un comentario o arrastra archivos aquí"
                  aria-label="Comentario"
                  className="h-[62px] min-w-0 flex-1 resize-none rounded-xl border border-c10-line-strong bg-c10-surface px-3 py-2.5 text-sm leading-5 text-c10-title outline-none transition-[border-color,box-shadow] placeholder:text-c10-faint focus:border-c10-acc focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)]"
                />
              </>
            )}
            <button
              type="button"
              title={grab.grabando ? "Detener y enviar" : com.trim() ? "Enviar" : "Grabar nota de voz"}
              aria-label={grab.grabando ? "Detener y enviar" : com.trim() ? "Enviar" : "Grabar nota de voz"}
              onClick={grab.grabando ? grab.detener : com.trim() ? enviarTexto : grab.iniciar}
              className={cn(
                "mb-[11px] flex size-10 shrink-0 items-center justify-center rounded-full text-white transition-colors",
                grab.grabando ? "bg-red-600 hover:bg-red-700" : "bg-c10-acc hover:bg-c10-acc-h",
              )}
            >
              {grab.grabando ? <Square className="size-[18px]" fill="currentColor" /> : com.trim() ? <SendHorizontal className="size-[18px]" /> : <Mic className="size-[18px]" />}
            </button>
          </div>
        </div>
        <span className="text-xs text-c10-meta">
          Enter para enviar · Shift + Enter para nueva línea · Videos hasta 500 MB · otros archivos hasta 50 MB
        </span>
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(ev) => {
            const files = [...(ev.target.files ?? [])];
            if (files.length) void subir(files);
          }}
        />
      </div>
    </Modal>
  );
}

/** Mensaje del hilo; los nuevos se pueden quitar antes de guardar. */
function Burbuja({ texto, evidencias, meta, onQuitar }: { texto: string; evidencias: Archivo[]; meta: string; onQuitar?: () => void }) {
  return (
    <div className="group flex max-w-[86%] flex-col items-end gap-1 self-end">
      <div className="flex min-w-0 flex-col gap-2 rounded-2xl rounded-br bg-c10-surface px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,.06)]">
        <EvidenciasSancion evidencias={evidencias} />
        {texto && <span className="whitespace-pre-wrap break-words text-sm text-c10-title">{texto}</span>}
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-c10-faint">
        <span>{meta}</span>
        {onQuitar && (
          <button
            type="button"
            title="Quitar"
            aria-label="Quitar mensaje"
            onClick={onQuitar}
            className="flex size-5 items-center justify-center rounded text-c10-faint opacity-0 transition-opacity hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Nota de voz con MediaRecorder; al detener entrega el archivo (con su duración en el nombre). */
function useGrabadora(alTerminar: (f: File) => void) {
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const partes = useRef<Blob[]>([]);
  const descartar = useRef(false);
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);
  const inicio = useRef(0);
  const alTerminarRef = useRef(alTerminar);
  alTerminarRef.current = alTerminar;

  const parar = () => {
    if (reloj.current) clearInterval(reloj.current);
    reloj.current = null;
    setGrabando(false);
  };

  useEffect(() => () => {
    descartar.current = true;
    if (rec.current?.state === "recording") rec.current.stop();
    if (reloj.current) clearInterval(reloj.current);
  }, []);

  const iniciar = async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      avisar("Este navegador no permite grabar notas de voz", "error");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      avisar("Permite el acceso al micrófono para grabar", "error");
      return;
    }
    const r = new MediaRecorder(stream);
    partes.current = [];
    descartar.current = false;
    r.ondataavailable = (ev) => ev.data.size && partes.current.push(ev.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const seg = Math.round((Date.now() - inicio.current) / 1000);
      if (descartar.current || !partes.current.length) return;
      const tipo = r.mimeType || "audio/webm";
      const ext = tipo.includes("mp4") ? "m4a" : tipo.includes("ogg") ? "ogg" : "weba";
      alTerminarRef.current(new File(partes.current, nombreNotaVoz(seg, ext), { type: tipo }));
    };
    rec.current = r;
    inicio.current = Date.now();
    setSegundos(0);
    r.start();
    setGrabando(true);
    reloj.current = setInterval(() => setSegundos(Math.round((Date.now() - inicio.current) / 1000)), 500);
  };

  const detener = () => {
    descartar.current = false;
    if (rec.current?.state === "recording") rec.current.stop();
    parar();
  };

  const cancelar = () => {
    descartar.current = true;
    if (rec.current?.state === "recording") rec.current.stop();
    parar();
  };

  return { grabando, segundos, iniciar, detener, cancelar };
}
