"use client";

import React, { useRef, useState } from "react";
import { ChevronDown, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useOutside } from "../shared/ui";
import { addDias } from "../shared/formato";
import { toISO } from "../shared/periodo/period";
import { Accion, useCorregirAcceso, useDetalleAcceso } from "../../reporte_accesos/lib/api";
import { Acceso, Ctx, excede, fechaL, folioT, hm, juntar, lugar } from "../../reporte_accesos/lib/core";
import { Desplegable } from "./piezas";

const ETIQUETA = "text-[13px] font-semibold text-c10-label";
const p2 = (v: number) => String(v).padStart(2, "0");

// Hora en 12 h: columnas de hora, minutos (de 5 en 5) y a. m. / p. m. v = minutos del día o null
const Hora = ({ label, v, base, onChange }: { label: string; v: number | null; base: number; onChange: (m: number) => void }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, open, () => setOpen(false));
  const m0 = v ?? base, h = Math.floor(m0 / 60), min = m0 % 60, pm = h >= 12;
  const op = (t: string, on: boolean, pick: () => void) => (
    <button key={t} type="button" aria-pressed={on} onClick={pick} className={`h-9 flex-none rounded-lg text-sm ${on ? "bg-button-primary font-bold text-white" : "text-c10-title hover:bg-c10-sunken"}`}>{t}</button>
  );
  return (
    <div ref={ref} className="relative flex flex-col gap-2.5" onKeyDown={e => { if (open && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); setOpen(false); } }}>
      <span className={ETIQUETA}>{label}</span>
      <button type="button" aria-label={`Hora de ${label.toLowerCase()}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(o => !o)} className={`flex h-10 w-full items-center gap-2 rounded-lg border bg-c10-surface px-2.5 text-sm ${open ? "border-button-primary shadow-[0_0_0_3px_rgba(59,130,246,.15)]" : "border-c10-line"}`}>
        <Clock size={16} className="flex-none text-c10-meta" aria-hidden="true" />
        <span className={`flex-1 text-left tabular-nums ${v === null ? "text-c10-faint" : "text-c10-title"}`}>{v === null ? "--:-- --" : `${h % 12 || 12}:${p2(min)} ${pm ? "p. m." : "a. m."}`}</span>
        <ChevronDown size={16} aria-hidden="true" className={`flex-none transition-transform duration-200 ${open ? "rotate-180 text-button-primary" : "text-c10-meta"}`} />
      </button>
      {open && (
        <div role="dialog" aria-label={`Elegir hora de ${label.toLowerCase()}`} className="absolute left-0 top-[calc(100%+6px)] z-30 flex w-[232px] flex-col gap-2.5 rounded-xl bg-c10-surface p-2.5 shadow-[0_0_0_1px_var(--c10-line),0_12px_28px_rgba(15,23,42,.12)]">
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-semibold text-c10-faint"><span>HORA</span><span>MIN</span><span /></div>
          <div className="grid grid-cols-3 gap-1.5">
            <div className="flex max-h-[216px] flex-col gap-1 overflow-y-auto">{[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => op(p2(k), v !== null && k % 12 === h % 12, () => onChange(((k % 12) + (pm ? 12 : 0)) * 60 + min)))}</div>
            <div className="flex max-h-[216px] flex-col gap-1 overflow-y-auto">{Array.from({ length: 12 }, (_, k) => k * 5).map(k => op(p2(k), v !== null && k === min, () => onChange(h * 60 + k)))}</div>
            <div className="flex flex-col gap-1">{([["a. m.", 0], ["p. m.", 12]] as const).map(([t, k]) => op(t, v !== null && pm === !!k, () => onChange(((h % 12) + k) * 60 + min)))}</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="h-9 w-full rounded-lg bg-button-primary text-sm font-bold text-white hover:bg-button-primary-hover">Listo</button>
        </div>
      )}
    </div>
  );
};

type Borrador = { acc?: Accion; ent?: number; sal?: number; motivo?: string; ok?: boolean };

// Sección "Corregir entrada y salida" del panel. Solo se enseña a administradores (ver page.tsx); el
// back lo vuelve a validar. accesos: los de ese día; con varios se elige cuál.
export const Corregir = ({ x, accesos }: { x: Ctx; accesos: Acceso[] }) => {
  const [id, setId] = useState(accesos[accesos.length - 1].id);
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({});
  const r = accesos.find(q => q.id === id) ?? accesos[accesos.length - 1], b = borradores[r.id] ?? {};
  const { data } = useDetalleAcceso(r.id);
  const guardar = useCorregirAcceso();
  const poner = (o: Borrador) => setBorradores(s => ({ ...s, [r.id]: { ...s[r.id], ok: false, ...o } }));

  const acciones: [Accion, string][] = [
    ["fix", "Corregir entrada y salida"], ["in", "Corregir solo entrada"],
    r.outM === null ? ["out", "Registrar salida faltante"] : ["so", "Corregir solo salida"],
    ...(excede(x, r) > 0 ? [["jus", "Justificar tiempo excedido"] as [Accion, string]] : []),
  ];
  const acc = acciones.find(a => a[0] === b.acc)?.[0] ?? "fix", usaE = acc === "fix" || acc === "in", usaS = acc === "fix" || acc === "so" || acc === "out";
  // La salida puede ser de un día posterior: se conserva ese día y solo cambia la hora
  const dias = Math.floor((r.outM ?? 0) / 1440), ent = b.ent ?? r.inM, horaS = b.sal ?? (r.outM === null ? null : r.outM % 1440), sal = horaS === null ? null : dias * 1440 + horaS;
  const tope = Math.floor((x.ahora - r.d) / 6e4), fut = (usaS && sal !== null && sal > tope) || (usaE && ent > tope);
  const mal = acc === "jus" ? false : fut || (acc === "in" ? r.outM !== null && ent >= r.outM : acc === "fix" ? sal !== null && sal <= ent : sal === null || sal <= r.inM);
  const error = fut ? `La hora no puede ser posterior a la hora actual (${hm(x.ahoraM)}).` : acc === "in" ? `La entrada debe ser antes de la salida (${hm(r.outM ?? 0)}).` : acc === "fix" ? "La salida debe ser después de la entrada." : `La salida debe ser después de la entrada (${hm(r.inM)}).`;
  const motivo = (b.motivo ?? "").trim(), listo = !!motivo && !mal && !guardar.isPending, folio = folioT(r);
  const iso = (m: number) => `${toISO(new Date(addDias(r.d, Math.floor(m / 1440))))} ${hm(m)}`;

  const enviar = () => {
    if (!listo) return;
    guardar.mutate({ record_id: r.id, accion: acc, motivo, entrada: usaE ? iso(ent) : undefined, salida: usaS && sal !== null ? iso(sal) : undefined }, {
      onSuccess: () => { setBorradores(s => ({ ...s, [r.id]: { ok: true } })); toast.success(`Se guardó el cambio en el registro ${folio === "Gafete" ? "del gafete" : folio}`); },
      onError: e => toast.error(e.message),
    });
  };

  return (
    <div className="flex flex-col gap-3.5">
      <p className="-mt-1 mb-0 text-xs tabular-nums text-c10-meta">{juntar(fechaL(r.d), lugar(x, r), folio === "Gafete" ? folio : `Folio ${folio}`)}.</p>
      {accesos.length > 1 && <div className="flex flex-col gap-2.5"><span className={ETIQUETA}>Acceso</span><Desplegable label="Acceso" valor={r.id} onChange={setId} opciones={accesos.map(q => [q.id, `Entrada ${hm(q.inM)} · ${q.outM !== null ? `Salida ${hm(q.outM)}` : "Sin salida"}`])} /></div>}
      <div className="flex flex-col gap-2.5"><span className={ETIQUETA}>Acción</span><Desplegable label="Acción" valor={acc} onChange={k => poner({ acc: k })} opciones={acciones} /></div>
      {acc !== "jus" && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3">
          {usaE && <Hora label="Entrada" v={ent} base={ent} onChange={m => poner({ ent: m })} />}
          {usaS && <Hora label="Salida" v={horaS} base={r.inM} onChange={m => poner({ sal: m })} />}
        </div>
      )}
      {mal && (b.ent !== undefined || b.sal !== undefined) && <span role="alert" className="text-xs font-semibold text-red-700">{error}</span>}
      <label className="flex flex-col gap-2.5">
        <span className={ETIQUETA}>Motivo</span>
        <input type="text" placeholder="Ej. olvidó registrar su salida en caseta" value={b.motivo ?? ""} onChange={e => poner({ motivo: e.target.value })} className="h-10 rounded-lg border border-c10-line bg-c10-surface px-3 text-sm text-c10-title outline-none placeholder:text-c10-faint focus:border-button-primary focus:shadow-[0_0_0_3px_rgba(59,130,246,.15)]" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!listo} onClick={enviar} className="inline-flex h-10 items-center gap-2 rounded-lg bg-button-primary px-4 text-sm font-semibold text-white hover:bg-button-primary-hover disabled:cursor-not-allowed disabled:bg-blue-300">
          {guardar.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}Guardar Cambio
        </button>
        {b.ok && <span role="status" className="text-[13px] font-semibold text-green-700">Se guardó el cambio.</span>}
      </div>
      {!!data?.correcciones.length && (
        <div className="flex flex-col gap-1.5 border-t border-c10-sunken pt-2.5">
          <span className="text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint">Cambios registrados</span>
          {data.correcciones.map((c, i) => <span key={i} className="text-xs tabular-nums text-c10-secondary">{c}</span>)}
        </div>
      )}
    </div>
  );
};
