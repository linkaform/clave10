"use client";

import React, { useState } from "react";
import { FileText } from "lucide-react";
import { kind } from "@/components/Operaciones/tarea-media";
import { VisorFotosModal } from "@/components/transportista/visor-fotos-modal";
import { thumbUrl } from "../fotos";
import type { Archivo, Foto } from "./tipos";

// Piezas que comparten las secciones del panel (Panel.tsx) y la línea de tiempo (Avances.tsx)

export const Chip = ({ children, bg = "#DBEAFE", fg = "#1E6FDB", dot }: { children: React.ReactNode; bg?: string; fg?: string; dot?: string }) => (
  <span className="inline-flex h-[22px] flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-[9px] text-[11px] font-semibold tabular-nums" style={{ background: bg, color: fg }}>
    {dot && <i className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
    {children}
  </span>
);

export const ETIQUETA = "text-[11px] font-medium uppercase leading-[1.35] tracking-[.05em] text-c10-faint";

export const Fotos = ({ fotos }: { fotos: Foto[] }) => {
  const [i, setI] = useState<number | null>(null);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {fotos.map((f, k) => (
          <button key={k} type="button" aria-label={`Ampliar ${f.cap ?? `fotografía ${k + 1}`}`} onClick={() => setI(k)} className="flex w-28 flex-none cursor-zoom-in flex-col gap-1 text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbUrl(f.src)} onError={e => { if (e.currentTarget.src !== f.src) e.currentTarget.src = f.src; }} alt={f.cap ?? `Fotografía ${k + 1}`} className="h-28 w-28 rounded-lg bg-c10-sunken object-cover hover:shadow-[0_0_0_2px_var(--button-primary)]" />
            {f.cap && <span className="line-clamp-2 text-[11px] leading-[1.3] text-c10-secondary">{f.cap}</span>}
          </button>
        ))}
      </div>
      <VisorFotosModal fotos={fotos.map((f, k) => ({ id: String(k), src: f.src, etiqueta: f.cap }))} indice={i} onIndice={setI} />
    </>
  );
};

// Fotografías, notas de voz y documentos. Una imagen subida como documento sale con las fotos.
export const Adjuntos = ({ fotos = [], archivos = [] }: { fotos?: Foto[]; archivos?: Archivo[] }) => {
  const tipo = (a: Archivo) => kind({ name: a.nombre, url: a.url });
  const imgs = [...fotos, ...archivos.filter(a => tipo(a) === "image").map(a => ({ src: a.url }))];
  const audios = archivos.filter(a => tipo(a) === "audio"), docs = archivos.filter(a => !["image", "audio"].includes(tipo(a)));
  return (
    <div className="flex flex-col gap-2">
      {imgs.length > 0 && <Fotos fotos={imgs} />}
      {audios.map(a => <audio key={a.url} controls preload="metadata" src={a.url} aria-label={a.nombre || "Nota de voz"} className="h-10 w-full max-w-[300px]" />)}
      {docs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {docs.map(a => (
            <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" title={a.nombre || "Documento"} className="flex h-12 w-60 max-w-full items-center gap-2.5 rounded-full bg-c10-sunken pl-2 pr-4 transition-colors hover:bg-c10-line">
              <span className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-button-primary text-white"><FileText size={14} aria-hidden="true" /></span>
              <span className="truncate text-sm text-c10-title">{a.nombre || "Documento"}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
};
