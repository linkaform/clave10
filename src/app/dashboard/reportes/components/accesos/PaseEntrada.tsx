"use client";

import React, { useState } from "react";
import { Car, IdCard, User, Wrench } from "lucide-react";
import { VisorFotosModal } from "@/components/transportista/visor-fotos-modal";
import { Skeleton } from "@/components/ui/skeleton";
import { thumbUrl } from "../shared/fotos";
import type { Dato } from "../shared/drawer/tipos";
import type { Detalle } from "../../reporte_accesos/lib/api";

const ETIQUETA = "text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint";

// Sección "Pase de entrada" del panel: datos del pase, fotografía e identificación
export const PaseEntrada = ({ campos, detalle, cargando }: { campos: Dato[]; detalle?: Detalle; cargando: boolean }) => {
  const [i, setI] = useState<number | null>(null);
  const fotos = [{ t: "Fotografía", src: detalle?.foto[0], Ic: User }, { t: "Identificación", src: detalle?.identificacion[0], Ic: IdCard }];
  const visor = fotos.flatMap(f => (f.src ? [{ id: f.t, src: f.src, etiqueta: f.t }] : []));
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1fr)] gap-x-3 gap-y-3.5 border-b border-c10-line pb-3.5">
        {campos.map(c => {
          const Ic = c.ic === "equipo" ? Wrench : Car;
          return (
            <div key={c.t} className="flex min-w-0 flex-col gap-1">
              <span className={ETIQUETA}>{c.t}</span>
              {c.ic
                ? <span title={c.v} className="inline-flex h-[22px] max-w-full items-center gap-1.5 self-start rounded-full bg-c10-sunken px-[9px] text-[11px] font-semibold text-c10-label"><Ic size={12} className="flex-none" aria-hidden="true" /><span className="truncate">{c.v}</span></span>
                : <span className="whitespace-pre-line text-sm font-medium tabular-nums text-c10-title [overflow-wrap:anywhere]" style={c.col ? { color: c.col } : undefined}>{c.v}</span>}
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
        {fotos.map(({ t, src, Ic }) => (
          <div key={t} className="flex min-w-0 flex-col gap-1.5">
            <span className={ETIQUETA}>{t}</span>
            {cargando ? <Skeleton className="aspect-[4/3] rounded-xl" /> : src ? (
              <button type="button" aria-label={`Ampliar ${t.toLowerCase()}`} onClick={() => setI(visor.findIndex(v => v.id === t))} className="aspect-[4/3] cursor-zoom-in overflow-hidden rounded-xl bg-c10-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbUrl(src)} onError={e => { if (e.currentTarget.src !== src) e.currentTarget.src = src; }} alt={t} className="h-full w-full object-cover" />
              </button>
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl bg-c10-sunken text-c10-faint"><Ic size={28} strokeWidth={1.6} aria-hidden="true" /><span className="text-xs italic">Sin imagen</span></div>
            )}
          </div>
        ))}
      </div>
      <VisorFotosModal fotos={visor} indice={i} onIndice={setI} />
    </div>
  );
};
