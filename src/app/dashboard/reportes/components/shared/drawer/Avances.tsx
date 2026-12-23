import React from "react";
import { Check, Clock, Wrench } from "lucide-react";
import { initials } from "../ui";
import { Adjuntos, Chip, ETIQUETA } from "./piezas";
import type { Avance } from "./tipos";

// Línea de tiempo del seguimiento de un registro, en el orden en que llega
export const Avances = ({ avances }: { avances: Avance[] }) => (
  <ol className="m-0 flex list-none flex-col p-0">
    {avances.map((a, i) => {
      const ultimo = i === avances.length - 1, Ic = a.estado ? Check : Wrench;
      return (
        <li key={i} className="flex gap-3">
          <div className="flex w-8 flex-none flex-col items-center">
            <span aria-hidden="true" className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-c10-blue-light text-button-primary-hover" style={a.estado && { background: a.estado.bg, color: a.estado.fg }}><Ic size={16} strokeWidth={a.estado ? 2.6 : 2} /></span>
            {!ultimo && <span className="my-1 w-px flex-1 bg-c10-line" />}
          </div>
          <div className={`flex min-w-0 flex-1 flex-col gap-2 ${ultimo ? "" : "pb-5"}`}>
            <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
              <b className="text-sm font-semibold text-c10-title">{a.tit}</b>
              <span className="text-xs tabular-nums text-c10-faint">{a.cuando}</span>
              {a.lapso && (
                <span title={`Tiempo desde ${a.lapso.desde}`} className="inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full bg-c10-sunken px-2 text-[11px] font-semibold tabular-nums text-c10-label">
                  <Clock size={11} strokeWidth={2.4} aria-hidden="true" />{a.lapso.t}
                </span>
              )}
            </div>
            {!!a.involucrados?.length && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className={ETIQUETA}>Involucrados</span>
                {a.involucrados.map((p, k) => (
                  <span key={k} title={p} className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-c10-sunken pl-1 pr-2.5 text-[13px] text-c10-title">
                    <span aria-hidden="true" className="inline-flex h-5 w-5 flex-none items-center justify-center rounded-full bg-c10-blue-light text-[9px] font-bold text-button-primary-hover">{initials(p)}</span>
                    <span className="truncate">{p}</span>
                  </span>
                ))}
              </div>
            )}
            {a.t && <p className="m-0 whitespace-pre-line text-sm leading-normal text-c10-title [overflow-wrap:anywhere]">{a.t}</p>}
            {a.estado && <p className="m-0 flex flex-wrap items-center gap-1.5 text-sm text-c10-secondary">{a.estado.antes}<Chip {...a.estado}>{a.estado.t}</Chip></p>}
            {!!(a.fotos?.length || a.archivos?.length) && <Adjuntos fotos={a.fotos} archivos={a.archivos} />}
          </div>
        </li>
      );
    })}
  </ol>
);
