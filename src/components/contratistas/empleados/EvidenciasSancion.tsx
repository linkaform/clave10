"use client";
// ME-05 · Evidencias de una sanción: miniaturas de fotos y videos, notas de voz con
// reproductor y documentos descargables. Se usa en el detalle y en el hilo del formulario.
// Diseño: plataforma.dc.html, svMedia / svAudios / svDocs (~4136–4142, lógica ~8238).
import { useEffect, useRef, useState } from "react";
import { Download, FileText, Image as ImageIcon, Pause, Play, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Archivo } from "@/types/contratistas";
import { agruparEvidencias, duracionDeNombre, metaEvidencia, mmss, tipoEvidencia } from "./sancionesEmpleado";

const abrir = (a: Archivo) => window.open(a.file_url, "_blank", "noopener");

function descargar(a: Archivo) {
  const l = document.createElement("a");
  l.href = a.file_url;
  l.download = a.name;
  l.target = "_blank";
  l.rel = "noopener";
  l.click();
}

export function EvidenciasSancion({ evidencias, className }: { evidencias: Archivo[]; className?: string }) {
  const { media, audios, docs } = agruparEvidencias(evidencias);
  if (!evidencias.length) return null;
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {!!media.length && (
        <div className="grid grid-cols-[repeat(auto-fill,112px)] gap-1.5">
          {media.map((a, i) => (
            <Miniatura key={`${a.file_url}-${i}`} a={a} />
          ))}
        </div>
      )}
      {!!audios.length && (
        <div className="flex flex-col gap-1.5">
          {audios.map((a, i) => (
            <NotaVoz key={`${a.file_url}-${i}`} a={a} />
          ))}
        </div>
      )}
      {!!docs.length && (
        <div className="flex flex-col gap-1.5">
          {docs.map((a, i) => (
            <div key={`${a.file_url}-${i}`} className="group flex items-center gap-2.5 rounded-lg bg-c10-sunken px-2.5 py-2 transition-colors hover:bg-c10-line">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-c10-surface text-c10-secondary">
                <FileText className="size-4" aria-hidden />
              </span>
              <button type="button" onClick={() => abrir(a)} className="flex min-w-0 flex-1 flex-col text-left" title={`Abrir ${a.name}`}>
                <span className="truncate text-[13px] font-medium text-c10-title">{a.name}</span>
                <span className="text-xs text-c10-meta">{metaEvidencia(a)}</span>
              </button>
              <button
                type="button"
                title="Descargar"
                aria-label={`Descargar ${a.name}`}
                onClick={() => descargar(a)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-c10-secondary opacity-0 transition-opacity hover:text-c10-acc focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Download className="size-4" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Miniatura({ a }: { a: Archivo }) {
  const video = tipoEvidencia(a) === "video";
  const [falla, setFalla] = useState(false);
  return (
    <button
      type="button"
      title={a.name}
      aria-label={`Abrir ${a.name}`}
      onClick={() => abrir(a)}
      className="relative aspect-square overflow-hidden rounded-lg bg-c10-sunken transition-[filter] hover:brightness-95"
    >
      {!video && !falla ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={a.file_url} alt="" className="size-full object-cover" onError={() => setFalla(true)} />
      ) : (
        <span className="flex size-full items-center justify-center text-c10-faint">
          {video ? <Video className="size-6" aria-hidden /> : <ImageIcon className="size-6" aria-hidden />}
        </span>
      )}
      {video && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-8 items-center justify-center rounded-full bg-slate-900/55 text-white">
            <Play className="ml-0.5 size-4" fill="currentColor" aria-hidden />
          </span>
        </span>
      )}
    </button>
  );
}

/** Alturas fijas de las barras (diseño: HB). */
const BARRAS = [6, 10, 14, 9, 16, 12, 18, 13, 8, 12, 17, 15, 10, 7, 11, 15, 18, 12, 9, 13, 16, 10, 7, 5];

/** Una sola nota suena a la vez. */
let sonando: HTMLAudioElement | null = null;

function NotaVoz({ a }: { a: Archivo }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [play, setPlay] = useState(false);
  const [avance, setAvance] = useState(0);
  const [dur, setDur] = useState<string | null>(duracionDeNombre(a.name));

  useEffect(() => () => audio.current?.pause(), []);

  const alternar = () => {
    if (!audio.current) {
      const el = new Audio(a.file_url);
      el.onloadedmetadata = () => Number.isFinite(el.duration) && !duracionDeNombre(a.name) && setDur(mmss(el.duration));
      el.ontimeupdate = () => Number.isFinite(el.duration) && el.duration > 0 && setAvance(el.currentTime / el.duration);
      el.onended = () => { setPlay(false); setAvance(0); };
      el.onpause = () => setPlay(false);
      el.onplay = () => setPlay(true);
      audio.current = el;
    }
    const el = audio.current;
    if (el.paused) {
      if (sonando && sonando !== el) sonando.pause();
      sonando = el;
      void el.play().catch(() => setPlay(false));
    } else el.pause();
  };

  return (
    <div className={cn("flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3.5", play ? "bg-c10-acc-l" : "bg-c10-sunken")}>
      <button
        type="button"
        onClick={alternar}
        title={play ? "Pausar" : "Reproducir"}
        aria-label={play ? "Pausar nota de voz" : "Reproducir nota de voz"}
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-acc text-white transition-colors hover:bg-c10-acc-h"
      >
        {play ? <Pause className="size-4" fill="currentColor" aria-hidden /> : <Play className="ml-0.5 size-4" fill="currentColor" aria-hidden />}
      </button>
      <span className="flex h-5 flex-1 items-center gap-[3px]" aria-hidden>
        {BARRAS.map((h, i) => (
          <span
            key={i}
            style={{ height: h }}
            className={cn("w-[3px] shrink-0 rounded-full", (i + 0.5) / BARRAS.length <= avance ? "bg-c10-acc" : "bg-c10-line-strong")}
          />
        ))}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-c10-meta">{dur ?? "0:00"}</span>
    </div>
  );
}
