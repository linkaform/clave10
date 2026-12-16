"use client";

import React, { useEffect, useRef, useState } from "react";
import { Car, ChevronDown, ExternalLink, IdCard, Maximize2, Minimize2, User, Wrench, X } from "lucide-react";
import { VisorFotosModal } from "@/components/transportista/visor-fotos-modal";
import { initials } from "../ui";
import { Dona } from "../graficas/Dona";
import { n } from "../formato";
import { thumbUrl } from "../fotos";
import type { Foto, Icono, PanelSpec, Seccion as Sec } from "./tipos";

// Cuerpo y encabezado de los paneles de resumen y de detalle (fallas y accesos). Solo pinta un
// PanelSpec (tipos.ts), que cada reporte arma en su lib/paneles.ts. Lo usan el resumen de la
// pestaña (PanelResumen) y los paneles de detalle (PanelesDetalle).

export type Acciones<R, V> = {
  onGo: (r: R) => void;
  onVer?: (v: V) => void;
  verTitulo?: string;
  aparte?: (cual: string) => React.ReactNode; // cuerpo de las secciones con `aparte`
};

const ICONO: Record<Icono, typeof Car> = { vehiculo: Car, equipo: Wrench, persona: User, identificacion: IdCard };
const Tag = ({ t, ic }: { t: string; ic: Icono }) => {
  const Ic = ICONO[ic];
  return (
    <span title={t} className="inline-flex h-[22px] max-w-full items-center gap-1.5 rounded-full bg-c10-sunken px-[9px] text-[11px] font-semibold text-c10-label">
      <Ic size={12} className="flex-none" aria-hidden="true" /><span className="truncate">{t}</span>
    </span>
  );
};

const Chip = ({ children, bg = "#DBEAFE", fg = "#1E6FDB", dot }: { children: React.ReactNode; bg?: string; fg?: string; dot?: string }) => (
  <span className="inline-flex h-[22px] flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-[9px] text-[11px] font-semibold tabular-nums" style={{ background: bg, color: fg }}>
    {dot && <i className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
    {children}
  </span>
);

const BotonIcono = ({ label, onClick, rojo, children }: { label: string; onClick: () => void; rojo?: boolean; children: React.ReactNode }) => (
  <button type="button" title={label} aria-label={label} onClick={onClick} className={`inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-c10-sunken text-c10-secondary transition-colors ${rojo ? "hover:bg-c10-red-subtle hover:text-red-600" : "hover:bg-c10-blue-light hover:text-button-primary"}`}>
    {children}
  </button>
);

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

// Lo que se lee junto al título cuando la sección está cerrada
const resumida = <R, V>(s: Sec<R, V>) => {
  if (s.stats?.length) return s.stats.slice(0, 2).map(x => x.v).join(" · ");
  if (s.bars?.length) return `${s.bars[0].l} · ${s.bars[0].v}`;
  return s.items?.[0]?.a ?? s.rows?.[0]?.s ?? s.rows?.[0]?.t ?? "";
};

const Seccion = <R, V>({ s, fija, onGo, onVer, verTitulo = "Ver todos en la tabla", aparte }: { s: Sec<R, V>; fija: boolean } & Acciones<R, V>) => {
  const [open, setOpen] = useState(true);
  return (
    <section data-sec={s.k} className="rounded-xl bg-c10-surface p-5 shadow-[0_1px_2px_rgba(15,23,42,.05)]">
      {s.title && (
        <div className="flex min-h-[22px] items-center gap-3">
          <h3 className={`m-0 whitespace-nowrap text-[15px] font-bold text-c10-title ${fija ? "" : "cursor-pointer"}`} onClick={fija ? undefined : () => setOpen(o => !o)}>{s.title}</h3>
          {s.cnt !== undefined && <Chip>{n(s.cnt)} {s.cnt === 1 ? "registro" : "registros"}</Chip>}
          <span className="min-w-0 flex-1 truncate text-[13px] text-c10-faint">{open ? "" : resumida(s)}</span>
          {s.ver && onVer && (
            <button type="button" title={verTitulo} onClick={() => onVer(s.ver!)} className="inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-button-primary hover:underline">
              <ExternalLink size={14} aria-hidden="true" />Ver Todos
            </button>
          )}
          {s.tag && <Chip {...s.tag}>{s.tag.t}</Chip>}
          {!fija && (
            <button type="button" aria-label="Mostrar u ocultar" aria-expanded={open} onClick={() => setOpen(o => !o)} className="inline-flex h-8 w-8 flex-none items-center justify-center rounded-full bg-c10-sunken text-c10-secondary transition-colors hover:bg-c10-blue-light">
              <ChevronDown size={16} strokeWidth={2.4} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      )}
      {open && (
        <div className={s.title ? "mt-2.5" : ""}>
          {s.desc && <p className="-mt-0.5 mb-1.5 text-xs text-c10-meta">{s.desc}</p>}
          {s.txt && <p className="m-0 text-[13px] text-c10-secondary">{s.txt}</p>}
          {s.donut && <Dona {...s.donut} fmt={s.donut.fmt ?? n} todas />}
          {s.rows && (
            <div className="-my-2 flex flex-col">
              {s.rows.map(r => {
                const go = r.go;
                return (
                  <div key={r.t} className="flex items-center justify-between gap-3 border-b border-c10-sunken py-[9px]">
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-[13px] text-c10-secondary">{r.t}</span>
                      {r.s && (go
                        ? <button type="button" title="Ver detalle" onClick={() => onGo(go)} className="text-left text-sm font-semibold leading-[1.4] text-button-primary [overflow-wrap:anywhere] hover:underline">{r.s}</button>
                        : <span className="text-xs leading-[1.4] text-c10-meta [overflow-wrap:anywhere]">{r.s}</span>)}
                    </span>
                    <b className="flex-none whitespace-nowrap text-sm font-semibold tabular-nums text-c10-title" style={r.col ? { color: r.col } : undefined}>{r.v}</b>
                  </div>
                );
              })}
            </div>
          )}
          {s.stats && (
            <div className={`grid gap-y-[18px] ${s.tres ? "grid-cols-3 gap-x-4 max-sm:grid-cols-2" : "grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-6"}`}>
              {s.stats.map(x => (
                <div key={x.t} className="min-w-0">
                  <span className="mb-1.5 block text-[11px] font-medium uppercase leading-[1.35] tracking-[.05em] text-c10-faint">{x.t}</span>
                  {x.ic
                    ? <Tag t={x.v} ic={x.ic} />
                    : <b className={`block text-sm font-medium tabular-nums text-c10-title [overflow-wrap:anywhere] ${s.tres ? "whitespace-pre-line" : ""}`} style={x.col ? { color: x.col } : undefined}>{x.v}</b>}
                </div>
              ))}
            </div>
          )}
          {s.bars?.map(b => (
            <div key={b.l} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-c10-sunken py-2.5">
              <b title={b.l} className="truncate text-[13px] font-semibold text-c10-title">{b.l}</b>
              <b className="text-right text-[13px] tabular-nums text-c10-title">{b.v}</b>
              <span className="text-xs text-c10-meta">{b.p}</span>
              <span className="h-1.5 w-[90px] self-center overflow-hidden rounded-full bg-c10-sunken"><span className="block h-full bg-button-primary" style={{ width: `${b.w}%` }} /></span>
            </div>
          ))}
          {s.items?.map((it, i) => {
            const go = it.go;
            return (
              <div key={i} className="flex flex-col gap-[3px] border-t border-c10-sunken py-2.5 text-[13px]">
                <div className="flex items-center gap-2">
                  {go
                    ? <button type="button" title="Ver detalle" onClick={() => onGo(go)} className="min-w-0 flex-auto text-left font-semibold text-button-primary hover:underline">{it.a}</button>
                    : <span className="min-w-0 flex-auto font-semibold text-c10-title">{it.a}</span>}
                  {it.barra ? <b className="text-sm font-semibold tabular-nums text-c10-title">{it.barra.v}</b> : it.pill && <Chip {...it.pill}>{it.pill.t}</Chip>}
                </div>
                {(it.sub || it.folio || it.barra) && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-xs tabular-nums text-c10-meta">{it.sub}</span>
                    {it.barra && <span className="h-1.5 w-[146px] flex-none overflow-hidden rounded-full bg-c10-sunken"><span className="block h-full rounded-full bg-button-primary" style={{ width: `${it.barra.w}%` }} /></span>}
                    {it.folio && <Chip>{it.folio}</Chip>}
                  </div>
                )}
                {it.lines.map((l, k) => <div key={k} className="text-xs text-c10-secondary">{l}</div>)}
                {it.alerta && <div className="text-xs font-semibold text-red-700">{it.alerta}</div>}
                {it.tags && it.tags.length > 0 && <div className="mt-0.5 flex flex-wrap gap-1.5">{it.tags.map(t => <Tag key={t.t} {...t} />)}</div>}
              </div>
            );
          })}
          {s.fotos && <Fotos fotos={s.fotos} />}
          {s.aparte && aparte?.(s.aparte)}
          {s.coms && (
            <div className="flex flex-col gap-3 rounded-2xl bg-c10-sunken p-4">
              {s.coms.map((m, i) => (
                <div key={i} className="flex flex-col items-end gap-1">
                  <div className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br bg-c10-surface px-3.5 py-2.5 text-sm leading-[1.45] text-c10-title shadow-[0_1px_2px_rgba(15,23,42,.06)] [overflow-wrap:anywhere]">
                    {m.ti && <div className="mb-0.5 text-xs font-semibold text-c10-secondary">{m.ti}</div>}
                    {m.t}
                  </div>
                  <span className="text-[11px] text-c10-faint">{m.who}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// Encabezado, pestañas internas (con 3 secciones o más) y cuerpo. full = pantalla completa
// onFull (opcional): sin él no se muestra el botón. desdeTabs: con cuántas secciones salen las pestañas.
export const PanelCuerpo = <R, V>({ spec, full, onFull, onClose, conTabs = true, desdeTabs = 3, ...acciones }: { spec: PanelSpec<R, V>; full: boolean; onFull?: () => void; onClose: () => void; conTabs?: boolean; desdeTabs?: number } & Acciones<R, V>) => {
  const body = useRef<HTMLDivElement>(null);
  const secs = spec.secs.filter(s => s.title);
  const [act, setAct] = useState<string | undefined>(secs[0]?.k);
  const tabs = conTabs && secs.length >= desdeTabs;
  useEffect(() => {
    setAct(spec.secs.find(s => s.title)?.k);
    body.current?.scrollTo({ top: 0 });
    // Solo al cambiar de registro, no al recalcular el mismo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.id]);
  const nodos = () => [...(body.current?.querySelectorAll<HTMLElement>("[data-sec]") ?? [])];
  const ir = (k: string) => { const s = nodos().find(e => e.dataset.sec === k); if (s) body.current?.scrollTo({ top: s.offsetTop - 20, behavior: "smooth" }); };
  const alRecorrer = () => {
    const el = body.current, l = nodos();
    if (!el || !tabs || !l.length) return;
    const fin = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    const cur = fin ? l[l.length - 1] : l.filter(e => e.offsetTop - el.scrollTop <= 28).pop() ?? l[0];
    setAct(cur.dataset.sec);
  };
  return (
    <>
      <header className="flex flex-none items-start justify-between gap-3 px-6 py-5">
        <div className="flex min-w-0 items-center gap-3.5">
          {spec.avatar && <span aria-hidden="true" className="inline-flex h-14 w-14 flex-none items-center justify-center rounded-full bg-violet-600 text-lg font-bold text-white" style={spec.avatarCol ? { background: spec.avatarCol } : undefined}>{initials(spec.avatar)}</span>}
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <h2 title={spec.tit} className="m-0 min-w-0 max-w-full truncate text-xl font-bold leading-[1.3] tracking-[-.02em] text-c10-title">{spec.tit}</h2>
              {spec.chips.map(c => <Chip key={c.t} bg={c.bg} fg={c.fg} dot={c.dot}>{c.t}</Chip>)}
            </div>
            <div className="flex min-w-0 text-[13px] leading-[18px] tabular-nums text-c10-meta">
              {spec.sub.map((t, i) => <span key={i} title={t} className={`truncate ${i ? "ml-2 flex-none border-l border-c10-line-strong pl-2" : "min-w-0"}`}>{t}</span>)}
            </div>
            {spec.desc && <div title={spec.desc} className="truncate text-xs text-c10-meta">{spec.desc}</div>}
          </div>
        </div>
        <div className="flex flex-none items-center gap-2">
          {onFull && <BotonIcono label={full ? "Salir de pantalla completa" : "Pantalla completa"} onClick={onFull}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</BotonIcono>}
          <BotonIcono label="Cerrar" rojo onClick={onClose}><X size={16} strokeWidth={2.2} /></BotonIcono>
        </div>
      </header>
      {tabs && (
        <div role="tablist" aria-label="Secciones del detalle" className="flex flex-none gap-5 overflow-x-auto px-6">
          {secs.map(s => (
            <button key={s.k} type="button" role="tab" aria-selected={act === s.k} onClick={() => ir(s.k)} className={`h-10 flex-none whitespace-nowrap border-b-2 text-sm transition-colors hover:text-button-primary ${act === s.k ? "border-button-primary font-semibold text-button-primary" : "border-transparent font-medium text-c10-secondary"}`}>{s.tab ?? s.title}</button>
          ))}
        </div>
      )}
      <div ref={body} onScroll={alRecorrer} className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border-t border-c10-line bg-c10-panel px-6 py-5">
        {/* key: al cambiar de registro se reinicia lo plegado */}
        {spec.secs.map((s, i) => <Seccion key={`${spec.id}|${s.k}`} s={s} fija={!i || !s.title || !!s.fija} {...acciones} />)}
      </div>
    </>
  );
};
