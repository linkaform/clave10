"use client";

import React from "react";
import { Download } from "lucide-react";
import { Card, DonaCard, HCard, HeatCard, HistCard, LCard, MatrixCard, TreeCard, VCard } from "./tipos";
import { useTooltip } from "./useTooltip";
import { ScrollBox } from "../tabla/ScrollBox";
import { repartir } from "./treemap";
import { n } from "../formato";

// Qué series se ven con los filtros rápidos activos
const visible = (k: string, act: string[], quick: string[]) => !act.length || !quick.includes(k) || act.includes(k);

const niceMax = (m: number) => {
  if (m <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};

// ───── Barras horizontales apiladas ─────
// Clic en una fila: (sel de la fila, serie del tramo si se hizo clic en un tramo)
export type OnSelect = (sel: string, serie?: string) => void;

const HBars = ({ card, act, quick, bind, onSelect }: { card: HCard; act: string[]; quick: string[]; bind: ReturnType<typeof useTooltip>["bind"]; onSelect?: OnSelect }) => {
  const fmt = card.fmt ?? n;
  const rows = card.rows.map(r => ({ ...r, vals: r.vals.map((v, i) => (visible(card.series[i].k, act, quick) ? v : 0)) }));
  const tot = (vals: number[]) => vals.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...rows.map(r => Math.max(tot(r.vals), r.mk ?? 0)));
  const lw = card.lw ?? 190, A = card.amplia, nom = A ? "text-sm font-medium" : "text-[13px] font-semibold";
  return (
    <div className={`flex flex-col ${A ? "gap-[22px] py-1.5" : "gap-2"}`}>
      {rows.map(r => {
        const t = tot(r.vals);
        const sel = onSelect && r.sel; // solo es seleccionable si la página pasa onSelect y la fila trae sel
        return (
          <div key={`${r.l}|${r.sub ?? ""}`} className="grid items-center gap-3" style={{ gridTemplateColumns: `minmax(90px, min(${lw}px, 32%)) minmax(80px, 1fr) minmax(56px, min(84px, 22%))` }}>
            <div className="min-w-0" title={r.l}>
              {sel ? (
                <button type="button" onClick={() => onSelect!(sel)} className={`block w-full truncate text-left ${nom} text-c10-title hover:text-button-primary hover:underline`}>{r.l}</button>
              ) : (
                <div className={`truncate ${nom} text-c10-title`}>{r.l}</div>
              )}
              {r.sub && <div className={`truncate ${A ? "text-xs" : "text-[11px]"} text-c10-meta`}>{r.sub}</div>}
            </div>
            <div {...bind(r.tip)} className={`relative h-3.5 rounded-full bg-c10-sunken ${sel ? "cursor-pointer" : ""}`} onClick={sel ? () => onSelect!(sel) : undefined}>
              <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${(t / max) * 100}%` }}>
                {r.vals.map((v, i) => (v ? (
                  <span
                    key={i}
                    className={`min-w-0 shadow-[inset_-1px_0_0_#fff] ${sel ? "hover:brightness-90" : ""}`}
                    style={{ flex: `${v} 1 0px`, background: r.cols?.[i] ?? card.series[i].col }}
                    onClick={sel ? e => { e.stopPropagation(); onSelect!(sel, card.series[i].k); } : undefined}
                  />
                ) : null))}
              </div>
              {!!r.mk && <span className="absolute -bottom-1 -top-1 -ml-px w-0.5 bg-red-600" style={{ left: `${(r.mk / max) * 100}%` }} />}
            </div>
            <b className={`whitespace-nowrap text-right ${A ? "text-sm font-semibold" : "text-[13px] font-bold"} tabular-nums text-c10-title`} style={r.tc ? { color: r.tc } : undefined}>{fmt(t)}</b>
          </div>
        );
      })}
    </div>
  );
};

// Etiqueta del eje X. Con sub va en dos renglones (sub arriba, x abajo), como la tendencia de asistencias
const EjeX = ({ x, sub, className = "" }: { x: string; sub?: string; className?: string }) =>
  sub == null ? (
    <span className={`whitespace-nowrap text-center text-[11px] text-c10-meta ${className}`}>{x}</span>
  ) : (
    <span className={`whitespace-nowrap text-center text-[10px] leading-tight text-c10-meta ${className}`}>
      <span className="block">{sub}</span>
      <span className="block tabular-nums">{x}</span>
    </span>
  );

// ───── Barras verticales (una o varias por columna, cada una apilada) ─────
const VBars = ({ card, act, quick, bind }: { card: VCard; act: string[]; quick: string[]; bind: ReturnType<typeof useTooltip>["bind"] }) => {
  const cols = card.cols.map(k => ({ ...k, bars: k.bars.map(b => b.map(s => ({ ...s, v: visible(s.k, act, quick) ? s.v : 0 }))) }));
  const sum = (b: { v: number }[]) => b.reduce((a, s) => a + s.v, 0);
  const max = niceMax(Math.max(1, ...cols.flatMap(k => k.bars.map(sum))));
  return (
    <div>
      <div className="relative ml-10 flex h-[220px] items-stretch gap-[3px] border-b border-c10-line">
        {[0, 0.5, 1].map(g => (
          <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-c10-sunken" style={{ bottom: `${g * 100}%` }}>
            <span className="absolute -left-10 -top-2 w-[34px] text-right text-[11px] text-c10-meta">{n(Math.round(max * g))}</span>
          </div>
        ))}
        {cols.map((k, i) => (
          <div key={i} {...bind(k.tip)} className="relative flex min-w-0 flex-1 items-end justify-center gap-0.5 rounded-t hover:bg-[rgba(47,128,237,.08)]">
            {k.bars.map((b, j) => (
              <div key={j} className="flex max-w-[18px] flex-1 flex-col-reverse overflow-hidden rounded-t-[3px]" style={{ height: `${(sum(b) / max) * 100}%` }}>
                {b.map((s, z) => <span key={z} className="min-h-0" style={{ flex: `${s.v} 1 0px`, background: s.col }} />)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="ml-10 flex gap-[3px] pt-1.5">
        {cols.map((k, i) => <EjeX key={i} x={k.x} sub={k.sub} className="min-w-0 flex-1" />)}
      </div>
    </div>
  );
};

// ───── Línea (porcentaje por día o semana) ─────
const Line = ({ card, bind }: { card: LCard; bind: ReturnType<typeof useTooltip>["bind"] }) => {
  const N = card.pts.length, max = niceMax(Math.max(1, ...card.pts.map(p => p.v)));
  const poly = card.pts.map((p, i) => `${(((i + 0.5) / N) * 1000).toFixed(1)},${(200 - (p.v / max) * 200).toFixed(1)}`).join(" ");
  const cols = `repeat(${N}, minmax(0, 1fr))`;
  return (
    <div>
      <div className="relative ml-11 mt-2 h-[200px] border-b border-c10-line">
        {[0, 0.5, 1].map(g => (
          <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-c10-sunken" style={{ bottom: `${g * 100}%` }}>
            <span className="absolute -left-11 -top-2 w-[38px] text-right text-[11px] text-c10-meta">{card.fmt(max * g)}</span>
          </div>
        ))}
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
          <polyline points={poly} fill="none" stroke="#DC2626" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: cols }}>
          {card.pts.map((p, i) => (
            <div key={i} {...bind(p.tip)} className="relative h-full hover:bg-[rgba(47,128,237,.08)]">
              <span className="absolute left-1/2 -mb-[4.5px] -ml-[4.5px] h-[9px] w-[9px] rounded-full bg-c10-surface shadow-[inset_0_0_0_2.5px_#DC2626]" style={{ bottom: `${(p.v / max) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className="ml-11 mt-1.5 grid" style={{ gridTemplateColumns: cols }}>
        {card.pts.map((p, i) => <EjeX key={i} x={p.x} sub={p.sub} />)}
      </div>
    </div>
  );
};

// ───── Líneas de varias series ─────
const Lineas = ({ card, bind }: { card: LCard; bind: ReturnType<typeof useTooltip>["bind"] }) => {
  const series = card.series ?? [], N = card.pts.length;
  const val = (p: LCard["pts"][number], j: number) => (p.vs ? p.vs[j] ?? 0 : p.v);
  const m = niceMax(Math.max(2, ...card.pts.flatMap(p => series.map((_, j) => val(p, j))))), max = card.max ?? (m === 5 ? 6 : m); // par, para que la mitad sea entera
  const poly = (j: number) => card.pts.flatMap((p, i) => (p.fut ? [] : [`${(((i + 0.5) / N) * 1000).toFixed(1)},${(200 - (val(p, j) / max) * 200).toFixed(1)}`])).join(" ");
  const cols = `repeat(${N}, minmax(0, 1fr))`;
  // La primera serie se pinta al final para que quede encima
  const orden = series.map((s, j) => ({ ...s, j })).reverse();
  return (
    <div>
      <div className="relative ml-16 mt-2 h-[200px] border-b border-c10-line">
        {[0, 0.5, 1].map(g => (
          <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-c10-sunken" style={{ bottom: `${g * 100}%` }}>
            <span className="absolute -left-16 -top-2 w-[58px] whitespace-nowrap text-right text-[11px] text-c10-meta">{card.fmt(max * g)}</span>
          </div>
        ))}
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
          {orden.map(s => <polyline key={s.k} points={poly(s.j)} fill="none" stroke={s.col} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
        </svg>
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: cols }}>
          {card.pts.map((p, i) => (
            <div key={i} {...bind(p.tip)} className="relative h-full hover:bg-[rgba(47,128,237,.08)]">
              {!p.fut && orden.map(s => <span key={s.k} className="absolute left-1/2 -mb-[4.5px] -ml-[4.5px] h-[9px] w-[9px] rounded-full bg-c10-surface" style={{ bottom: `${(val(p, s.j) / max) * 100}%`, boxShadow: `inset 0 0 0 2.5px ${s.col}` }} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="ml-16 mt-1.5 grid" style={{ gridTemplateColumns: cols }}>
        {card.pts.map((p, i) => (
          <span key={i} className="flex min-w-0 flex-col items-center overflow-hidden whitespace-nowrap text-[10px] leading-[1.3] tabular-nums text-c10-meta" style={p.col ? { color: p.col } : undefined}>
            {p.wk && <span>{p.wk}</span>}
            <span>{p.x}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

// ───── Mapa de áreas (treemap) ─────
const TREE_W = 940, TREE_H = 360;
// Renglones que ocupa el nombre si cabe en el rectángulo; 0 = no cabe y se deja sin texto
const renglones = (t: string, w: number, h: number) => {
  const max = Math.floor((w - 16) / 7.4), caben = h >= 78 ? 3 : h >= 60 ? 2 : h >= 40 ? 1 : 0, palabras = t.split(" ");
  if (palabras.some(x => x.length > max)) return 0;
  let k = 1, cur = 0;
  palabras.forEach(x => { if (cur && cur + 1 + x.length > max) { k++; cur = x.length; } else cur += (cur ? 1 : 0) + x.length; });
  return k <= caben ? k : 0;
};
const Tree = ({ card, bind, onSelect }: { card: TreeCard; bind: ReturnType<typeof useTooltip>["bind"]; onSelect?: OnSelect }) => {
  const rects = repartir(card.items.map(i => i.v), TREE_W, TREE_H);
  return (
    <div className="relative h-[360px] overflow-hidden rounded-lg bg-c10-sunken">
      {card.items.map((it, i) => {
        const r = rects[i], k = renglones(it.l, r.w, r.h), sel = onSelect && it.sel;
        return (
          <button
            key={it.l}
            type="button"
            aria-label={`${it.l}: ${n(it.v)}`}
            onClick={sel ? () => onSelect!(sel) : undefined}
            {...bind(it.tip)}
            className={`absolute overflow-hidden shadow-[inset_0_0_0_1px_#fff] hover:brightness-110 ${sel ? "cursor-pointer" : "cursor-default"}`}
            style={{ left: `${(r.x / TREE_W) * 100}%`, top: `${(r.y / TREE_H) * 100}%`, width: `${(r.w / TREE_W) * 100}%`, height: `${(r.h / TREE_H) * 100}%`, background: it.col }}
          >
            {k > 0 && (
              <span className="pointer-events-none absolute left-2 right-1.5 top-1.5 flex flex-col gap-0.5 text-left text-white">
                <span className="overflow-hidden text-xs font-semibold leading-[1.25] [-webkit-box-orient:vertical] [display:-webkit-box]" style={{ WebkitLineClamp: k }}>{it.l}</span>
                <b className="text-[13px] font-bold tabular-nums">{n(it.v)}</b>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

// ───── Matriz con tonos ─────
const Matrix = ({ card, bind, onSelect }: { card: MatrixCard; bind: ReturnType<typeof useTooltip>["bind"]; onSelect?: OnSelect }) => {
  const k = Math.max(1, card.cols.length), chica = !!card.compacta;
  const grid = { gridTemplateColumns: chica ? `140px repeat(${k}, minmax(0, 1fr))` : `minmax(120px, 200px) repeat(${k}, minmax(150px, 1fr))` };
  return (
    <>
      {chica && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-c10-secondary">
          {card.legendT && <span>{card.legendT}</span>}
          {card.legend.map(l => <span key={l.t} className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="h-3 w-3 rounded-[3px]" style={{ background: l.col }} />{l.t}</span>)}
        </div>
      )}
      <ScrollBox className="pb-1">
        <div className="flex flex-col gap-[3px]" style={{ minWidth: chica ? Math.max(480, 140 + k * 26) : 210 + k * 153 }}>
          <div className="grid items-end gap-[3px]" style={grid}>
            <span />
            {card.cols.map((c, i) => chica
              ? <span key={i} className="whitespace-nowrap text-[10px] tabular-nums text-c10-meta">{c}</span>
              : <span key={i} title={c} className="mx-0.5 mb-1 line-clamp-2 min-w-0 text-balance text-center text-[11px] font-semibold leading-tight text-c10-secondary">{c}</span>)}
          </div>
          {card.rows.map(r => (
            <div key={r.l} className="grid gap-[3px]" style={grid}>
              <span title={r.l} className={`self-center truncate text-[13px] font-semibold text-c10-title ${chica ? "pr-1.5 text-right" : "pr-2"}`}>{r.l}</span>
              {r.cells.map((x, i) => {
                const sel = onSelect && x.sel, cls = `flex items-center justify-center rounded font-bold tabular-nums hover:shadow-[inset_0_0_0_2px_#192A4E] ${chica ? "h-[26px] text-[10px]" : "h-7 text-xs"}`, style = { background: x.bg, color: x.fg };
                return sel
                  ? <button key={i} type="button" aria-label={`${r.l} · ${x.tip?.s ?? card.cols[i]}${x.v === undefined ? "" : ` · ${x.v}`}`} onClick={() => onSelect!(sel)} {...bind(x.tip)} className={cls} style={style}>{x.v}</button>
                  : <div key={i} {...bind(x.tip)} className={cls} style={style}>{x.v}</div>;
              })}
            </div>
          ))}
        </div>
      </ScrollBox>
    </>
  );
};

// ───── Mapa de calor día × hora ─────
const Heat = ({ card, bind }: { card: HeatCard; bind: ReturnType<typeof useTooltip>["bind"] }) => {
  const k = card.hrs.length || 24;
  const grid = { gridTemplateColumns: `64px repeat(${k}, minmax(0, 1fr))`, minWidth: k < 20 ? 560 : 640 };
  return (
    <div className="flex flex-col gap-[3px] overflow-x-auto">
      <div className="grid gap-[3px]" style={grid}>
        <span />
        {card.hrs.map((h, i) => <span key={i} className="overflow-visible whitespace-nowrap text-[10px] text-c10-meta">{h}</span>)}
      </div>
      {card.rows.map(fr => (
        <div key={fr.l} className="grid gap-[3px]" style={grid}>
          <span className="self-center whitespace-nowrap pr-1.5 text-right text-[13px] font-semibold text-c10-title">{fr.l}</span>
          {fr.cells.map((x, i) => (
            <div key={i} {...bind(x.tip)} className={`relative flex h-[26px] items-center justify-center rounded text-[11px] font-bold hover:shadow-[inset_0_0_0_2px_#192A4E] ${x.v ? "" : "bg-c10-sunken"}`} style={x.v ? { background: x.bg, color: x.fg } : undefined}>
              {x.v || ""}
              {x.dot && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-red-600 shadow-[0_0_0_1px_#fff]" style={card.punto ? { background: card.punto } : undefined} />}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

// ───── Dona con sus partes a la derecha (clicables si traen sel) ─────
const DonaParts = ({ card, onSelect }: { card: DonaCard; onSelect?: OnSelect }) => {
  const tot = card.partes.reduce((a, p) => a + p.v, 0);
  let acc = 0;
  const cg = card.partes.filter(p => p.v > 0).map(p => { const a = acc; acc += (p.v / tot) * 100; return `${p.col} ${a.toFixed(2)}% ${acc.toFixed(2)}%`; }).join(", ");
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-[132px] w-[132px] flex-none rounded-full" style={{ background: `conic-gradient(${cg || "var(--c10-sunken) 0% 100%"})` }}>
        <div className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-c10-surface">
          <b className="text-xl font-bold leading-tight tabular-nums text-c10-title">{n(tot)}</b>
          <span className="text-[11px] text-c10-meta">{tot === 1 ? card.unidad[0] : card.unidad[1]}</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-[1_1_160px] flex-col gap-0.5">
        {card.partes.map(p => {
          const sel = onSelect && p.sel, cont = (
            <>
              <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: p.col }} />
              <span title={p.l} className="min-w-0 flex-1 truncate">{p.l}</span>
              <b className="font-semibold tabular-nums text-c10-title">{n(p.v)}</b>
              <span className="w-10 flex-none text-right tabular-nums text-c10-meta">{tot ? Math.round((p.v / tot) * 100) : 0}%</span>
            </>
          ), cls = "-mx-2 flex items-center gap-2 rounded-lg px-2 py-[5px] text-left text-[13px] text-c10-label";
          return sel
            ? <button key={p.l} type="button" title={`Ver detalle de ${p.l}`} onClick={() => onSelect!(sel)} className={`${cls} transition-colors hover:bg-[rgba(47,128,237,.08)]`}>{cont}</button>
            : <div key={p.l} className={cls}>{cont}</div>;
        })}
      </div>
    </div>
  );
};

// ───── Histograma: cuántos hay en cada rango, con el promedio (línea punteada) y la franja media ─────
const Hist = ({ card, bind }: { card: HistCard; bind: ReturnType<typeof useTooltip>["bind"] }) => {
  const sum = (b: { v: number }[]) => b.reduce((a, s) => a + s.v, 0);
  const m = niceMax(Math.max(2, ...card.bins.map(b => sum(b.bars)))), max = card.max ?? (m === 5 ? 6 : m);
  const cols = { gridTemplateColumns: `repeat(${card.bins.length}, minmax(0, 1fr))` };
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {card.stats.map(s => (
          <span key={s.t} className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full bg-c10-sunken px-2.5 text-xs text-c10-secondary">{s.t}<b className="font-semibold tabular-nums text-c10-title">{s.v}</b></span>
        ))}
      </div>
      <div>
        <div className="relative ml-12 mt-2 h-[208px] border-b border-c10-line">
          {[0, 0.5, 1].map(g => (
            <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-c10-sunken" style={{ bottom: `${g * 100}%` }}>
              <span className="absolute -left-12 -top-2 w-10 text-right text-[11px] tabular-nums text-c10-faint">{n(max * g)}</span>
            </div>
          ))}
          <div className="absolute inset-y-0 bg-[rgba(47,128,237,.07)]" style={{ left: `${card.franja[0]}%`, width: `${card.franja[1] - card.franja[0]}%` }} />
          <div className="absolute inset-0 grid gap-0.5" style={cols}>
            {card.bins.map((b, i) => (
              <div key={i} {...bind(b.tip)} className="flex min-w-0 items-end rounded-t hover:bg-[rgba(47,128,237,.06)]">
                <span className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(sum(b.bars) / max) * 100}%` }}>
                  {b.bars.map(s => <span key={s.k} className="shadow-[inset_0_1px_0_rgba(255,255,255,.6)]" style={{ flex: `${s.v} 1 0px`, background: s.col }} />)}
                </span>
              </div>
            ))}
          </div>
          <div className="pointer-events-none absolute inset-y-0 border-l-2 border-dashed border-[#192A4E]" style={{ left: `${card.promedio}%` }} />
        </div>
        <div className="ml-12 mt-1.5 grid gap-0.5" style={cols}>
          {card.bins.map((b, i) => <span key={i} className="min-w-0 overflow-visible whitespace-nowrap text-[10px] tabular-nums text-c10-meta">{b.x}</span>)}
        </div>
      </div>
    </>
  );
};

// onSelect (opcional): hace clicables las filas de barras horizontales que traen `sel`.
// Sin él la gráfica se comporta igual que siempre.
// onPdf (opcional): agrega el botón para descargar la gráfica; recibe la tarjeta (graficas/imprimir.tsx).
export const ChartCard = ({ card, act, quick, onSelect, onPdf }: { card: Card; act: string[]; quick: string[]; onSelect?: OnSelect; onPdf?: (tarjeta: HTMLElement) => void }) => {
  const { bind, node } = useTooltip();
  const nota = card.kind === "h" ? card.nota : "";
  // En papel no hay tooltip: con onPdf, los colores de las series se explican solo al imprimir
  const series = onPdf && !card.empty && (card.kind === "h" || card.kind === "l") ? card.series ?? [] : [];
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-c10-line-card bg-c10-surface p-4 shadow-[0_1px_2px_rgba(15,23,42,.06),0_4px_10px_rgba(15,23,42,.06)]">
      <div className={`flex items-start justify-between gap-4 ${onPdf ? "" : "flex-wrap"}`}>
        {/* Con botón de descarga, la simbología que no cabe baja sola y el botón se queda en su lugar */}
        <div className={onPdf ? "flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-2" : "contents"}>
        <div className="min-w-0 flex-[1_1_360px]">
          <h2 className="m-0 text-base font-semibold leading-tight text-c10-title">{card.title}</h2>
          <p className="m-0 mt-0.5 text-xs text-c10-meta">{card.cap}</p>
        </div>
        {card.kind === "heat" && !card.empty && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-xs text-c10-secondary">
            <span>{card.legendT ?? "Préstamos en esa hora:"}</span>
            {card.legend.map(l => (
              <span key={l.t} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <i className={`h-2.5 w-2.5 ${l.round ? "rounded-full" : "rounded-sm"}`} style={{ background: l.col }} />{l.t}
              </span>
            ))}
          </div>
        )}
        {card.kind === "matrix" && !card.compacta && !card.empty && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-xs text-c10-secondary">
            {card.legend.map(l => <span key={l.t} className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: l.col }} />{l.t}</span>)}
          </div>
        )}
        </div>
        {onPdf && (
          <button
            type="button"
            title="Descargar gráfica en PDF"
            aria-label={`Descargar en PDF: ${card.title}`}
            onClick={e => { const s = e.currentTarget.closest("section"); if (s) onPdf(s); }}
            className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg bg-c10-sunken text-c10-secondary transition-colors hover:bg-c10-blue-light hover:text-button-primary print:hidden"
          >
            <Download size={18} />
          </button>
        )}
      </div>
      {series.length > 0 && (
        <div className="hidden flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-c10-secondary print:flex">
          {series.map(s => <span key={s.k} className="inline-flex items-center gap-1.5 whitespace-nowrap"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: s.col }} />{s.t}</span>)}
        </div>
      )}
      {card.empty ? (
        <div className="px-3 py-9 text-center text-[13px] text-c10-meta">{card.emptyT ?? "Sin datos en este periodo con estos filtros"}</div>
      ) : card.kind === "h" ? (
        <HBars card={card} act={act} quick={quick} bind={bind} onSelect={onSelect} />
      ) : card.kind === "v" ? (
        <VBars card={card} act={act} quick={quick} bind={bind} />
      ) : card.kind === "l" ? (
        card.series ? <Lineas card={card} bind={bind} /> : <Line card={card} bind={bind} />
      ) : card.kind === "tree" ? (
        <Tree card={card} bind={bind} onSelect={onSelect} />
      ) : card.kind === "matrix" ? (
        <Matrix card={card} bind={bind} onSelect={onSelect} />
      ) : card.kind === "dona" ? (
        <DonaParts card={card} onSelect={onSelect} />
      ) : card.kind === "hist" ? (
        <Hist card={card} bind={bind} />
      ) : (
        <Heat card={card} bind={bind} />
      )}
      {nota && <p className="m-0 text-xs text-c10-meta">{nota}</p>}
      {node}
    </section>
  );
};
