"use client";
// Selectores de fecha y de hora. Sustituyen a <input type="date"> y <input type="time">
// en contratistas. Diseño: c10-datepicker.js y tpT (Inicio.dc.html ~6439); spec
// CLAUDE.md del prototipo, "Selector de fecha" y "Selector de hora".
//
//   <SelectorFecha valor={f} onCambio={setF} min="2026-01-01" />   // "aaaa-mm-dd" o ""
//   <SelectorHora valor={h} onCambio={setH} />                     // "HH:MM" (24 h) o ""
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { Capa } from "./Capa";
import { ANILLO, CONTROL, borde, useCampo } from "./control";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS = ["L", "M", "M", "J", "V", "S", "D"];
const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const leer = (s?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

/** Capa de fecha y hora: tarjeta blanca con sombra de tooltip. */
const TARJETA = "bg-c10-surface shadow-[0_12px_32px_rgba(15,23,42,.18),0_0_0_1px_rgba(15,23,42,.06)]";

// ---------- Fecha ----------

/** Campo de fecha (aaaa-mm-dd). No se escribe a mano; Backspace lo limpia. Respeta min y max. */
export function SelectorFecha({
  valor, onCambio, min, max, placeholder = "aaaa-mm-dd", deshabilitado, invalido, id, className, etiqueta,
}: {
  valor: string | null | undefined;
  onCambio: (v: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  deshabilitado?: boolean;
  invalido?: boolean;
  id?: string;
  className?: string;
  etiqueta?: string;
}) {
  const { inv, ...a } = useCampo(id, invalido);
  const [abierto, setAbierto] = useState(false);
  const sel = leer(valor);
  const [vista, setVista] = useState(() => sel ?? new Date());
  useEffect(() => {
    if (abierto) setVista(leer(valor) ?? new Date());
  }, [abierto, valor]);

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const dMin = leer(min);
  const dMax = leer(max);
  const valido = (d: Date) => (!dMin || d >= dMin) && (!dMax || d <= dMax);

  // Semanas de lunes a domingo, con los días del mes anterior y siguiente para completar.
  const dias = useMemo(() => {
    const y = vista.getFullYear();
    const m = vista.getMonth();
    const desde = (new Date(y, m, 1).getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - desde + i));
  }, [vista]);
  const semanas = dias[35].getMonth() === vista.getMonth() ? 6 : 5;

  const elegir = (d: Date) => {
    onCambio(iso(d));
    setAbierto(false);
  };
  const mover = (k: number) => setVista((v) => new Date(v.getFullYear(), v.getMonth() + k, 1));

  const control = (
    <button
      type="button"
      {...a}
      disabled={deshabilitado}
      aria-haspopup="dialog"
      aria-expanded={abierto}
      aria-label={etiqueta}
      onClick={() => setAbierto(!abierto)}
      onKeyDown={(e) => {
        if ((e.key === "Backspace" || e.key === "Delete") && valor) {
          e.preventDefault();
          onCambio("");
        }
      }}
      className={cn(
        CONTROL,
        "flex h-10 items-center justify-between gap-2 rounded-lg px-3 text-left tabular-nums",
        borde(inv),
        abierto && ANILLO,
        !sel && "text-c10-faint",
      )}
    >
      <span className="truncate">{sel ? iso(sel) : placeholder}</span>
      <CalendarDays className={cn("size-4 shrink-0", abierto ? "text-c10-acc" : "text-c10-meta")} aria-hidden />
    </button>
  );

  const flecha = (k: number, t: string) => (
    <button
      type="button"
      onClick={() => mover(k)}
      title={t}
      aria-label={t}
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-c10-sunken text-c10-secondary transition-colors duration-150 hover:bg-c10-acc-l hover:text-c10-acc"
    >
      {k < 0 ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
    </button>
  );

  return (
    <div className={cn("min-w-0", className)}>
      <Capa abierto={abierto} onCambio={setAbierto} ancla={control} ancho={312} etiqueta="Elegir fecha" enfocarAlAbrir>
        <div className={cn(TARJETA, "rounded-2xl p-3")}>
          <button
            type="button"
            disabled={!valido(hoy)}
            onClick={() => elegir(hoy)}
            className="h-10 w-full rounded-xl text-sm font-medium text-c10-title shadow-[inset_0_0_0_1px_var(--c10-line)] transition-[box-shadow,color] duration-150 hover:text-c10-acc hover:shadow-[inset_0_0_0_1px_var(--c10-acc)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Hoy
          </button>
          <div className="mb-2.5 mt-3 flex items-center justify-between gap-2">
            {flecha(-1, "Mes anterior")}
            <span className="text-[15px] font-bold text-c10-title" aria-live="polite">
              {MESES[vista.getMonth()]} {vista.getFullYear()}
            </span>
            {flecha(1, "Mes siguiente")}
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {DIAS.map((d, i) => (
              <span key={i} aria-hidden className="flex h-8 items-center justify-center text-xs font-semibold text-c10-faint">
                {d}
              </span>
            ))}
            {dias.slice(0, semanas * 7).map((d) => {
              const fuera = d.getMonth() !== vista.getMonth();
              const ok = valido(d);
              const on = !!sel && iso(d) === iso(sel);
              const esHoy = iso(d) === iso(hoy);
              return (
                <button
                  key={iso(d)}
                  type="button"
                  aria-pressed={on}
                  aria-label={iso(d)}
                  disabled={!ok}
                  onClick={() => elegir(d)}
                  className={cn(
                    "flex size-10 items-center justify-center rounded-[10px] text-sm tabular-nums transition-colors duration-150",
                    on
                      ? "bg-c10-acc font-semibold text-white"
                      : !ok
                        ? "cursor-not-allowed text-c10-grip"
                        : cn("hover:bg-c10-sunken", fuera ? "text-c10-faint" : esHoy ? "font-semibold text-c10-acc" : "text-c10-title"),
                  )}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      </Capa>
    </div>
  );
}

// ---------- Hora ----------

const HORAS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTOS = Array.from({ length: 12 }, (_, i) => i * 5);

/** "15:30" → "3:30 p. m." */
export const hora12 = (v?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(v ?? "");
  if (!m) return "";
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "a. m." : "p. m."}`;
};

/** Campo de hora: panel HORA / MIN / a. m.-p. m. y "Listo", lo único que guarda. Valor "HH:MM" (24 h). */
export function SelectorHora({
  valor, onCambio, deshabilitado, invalido, id, className, etiqueta,
}: {
  valor: string | null | undefined;
  onCambio: (v: string) => void;
  deshabilitado?: boolean;
  invalido?: boolean;
  id?: string;
  className?: string;
  etiqueta?: string;
}) {
  const { inv, ...a } = useCampo(id, invalido);
  const [abierto, setAbierto] = useState(false);
  // Borrador: se edita en el panel y solo "Listo" lo guarda. Vacío abre en 12:00 a. m.
  const [h, setH] = useState(12);
  const [min, setMin] = useState(0);
  const [pm, setPm] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const abrir = (v: boolean) => {
    if (v) {
      const m = /^(\d{1,2}):(\d{2})/.exec(valor ?? "");
      const hh = m ? +m[1] : 0;
      setH(hh % 12 || 12);
      // Un minuto guardado que no es múltiplo de 5 (08:58) se conserva: "Listo" no lo cambia.
      setMin(m ? Math.min(59, +m[2]) : 0);
      setPm(hh >= 12);
    }
    setAbierto(v);
  };

  // Al abrir, centra la hora y el minuto elegidos.
  useEffect(() => {
    if (!abierto) return;
    requestAnimationFrame(() =>
      panel.current?.querySelectorAll<HTMLElement>("[aria-selected=true]").forEach((el) => el.scrollIntoView({ block: "center" })),
    );
  }, [abierto]);

  // Scroll de la página o cambio de tamaño: se cierra sin guardar.
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: Event) => !panel.current?.contains(e.target as Node) && setAbierto(false);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    return () => {
      window.removeEventListener("scroll", cerrar, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [abierto]);

  const listo = () => {
    onCambio(`${p2((h % 12) + (pm ? 12 : 0))}:${p2(min)}`);
    setAbierto(false);
  };
  const texto = hora12(valor);

  const control = (
    <button
      type="button"
      {...a}
      disabled={deshabilitado}
      aria-haspopup="dialog"
      aria-expanded={abierto}
      aria-label={etiqueta}
      onClick={() => abrir(!abierto)}
      className={cn(
        CONTROL,
        "flex h-10 items-center gap-2 rounded-lg pl-3 pr-2.5 text-left tabular-nums",
        borde(inv),
        abierto && ANILLO,
      )}
    >
      <Clock className={cn("size-4 shrink-0", abierto ? "text-c10-acc" : "text-c10-meta")} aria-hidden />
      <span className={cn("min-w-0 flex-1 truncate", !texto && "text-c10-faint")}>{texto || "--:-- --"}</span>
      <ChevronDown
        className={cn("size-4 shrink-0 transition-[transform,color] duration-200", abierto ? "rotate-180 text-c10-acc" : "text-c10-meta")}
        aria-hidden
      />
    </button>
  );

  const opcion = (on: boolean, txt: string, onClick: () => void) => (
    <button
      key={txt}
      type="button"
      role="option"
      aria-selected={on}
      onClick={onClick}
      className={cn(
        "flex h-9 w-full shrink-0 items-center justify-center rounded-lg text-sm tabular-nums transition-colors duration-150",
        on ? "bg-c10-acc font-bold text-white" : "font-medium text-c10-label hover:bg-c10-acc-s hover:text-c10-acc",
      )}
    >
      {txt}
    </button>
  );
  const columna = (titulo: string, hijos: ReactNode, scroll = true) => (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-center text-[11px] font-semibold uppercase tracking-[.06em] text-c10-faint">{titulo}</span>
      <div role="listbox" aria-label={titulo} className={cn("flex flex-col gap-0.5", scroll && "max-h-[220px] overflow-y-auto [scrollbar-width:thin]")}>
        {hijos}
      </div>
    </div>
  );

  return (
    <div className={cn("min-w-0", className)}>
      <Capa abierto={abierto} onCambio={abrir} ancla={control} ancho={236} etiqueta="Elegir hora" enfocarAlAbrir className="c10-fade-in">
        <div ref={panel} className={cn(TARJETA, "flex flex-col gap-2.5 rounded-[14px] px-2.5 pb-2.5 pt-3")}>
          <div className="flex gap-1.5">
            {columna("Hora", HORAS.map((x) => opcion(h === x, p2(x), () => setH(x))))}
            {columna(
              "Min",
              (MINUTOS.includes(min) ? MINUTOS : [...MINUTOS, min].sort((x, y) => x - y)).map((x) => opcion(min === x, p2(x), () => setMin(x))),
            )}
            {columna(
              "a. m./p. m.",
              <>
                {opcion(!pm, "a. m.", () => setPm(false))}
                {opcion(pm, "p. m.", () => setPm(true))}
              </>,
              false,
            )}
          </div>
          <button
            type="button"
            onClick={listo}
            className="h-10 w-full rounded-lg bg-c10-acc text-sm font-semibold text-white transition-colors duration-150 hover:bg-c10-acc-h"
          >
            Listo
          </button>
        </div>
      </Capa>
    </div>
  );
}
