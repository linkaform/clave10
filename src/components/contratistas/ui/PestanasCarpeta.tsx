"use client";
// Pestañas de carpeta. Diseño: c10-ftab.js (laterales) y las superiores del editor de
// perfil (Inicio.dc.html ~2452, ~4748); spec CLAUDE.md del prototipo §3.5.1.
//
// La activa se funde con la tarjeta: toma su color, y un indicador se desliza a la nueva
// en 300ms cubic-bezier(.2,.8,.2,1) con curvas invertidas a los lados. El contenido
// entra 28px desde el lado de la nueva pestaña (280ms).
//
//   <MarcoCarpeta orientacion="lateral" pestanas={P} activa={k} onCambio={setK}>
//     …contenido de la pestaña k…
//   </MarcoCarpeta>
//
// Si la maquetación no permite el marco (p. ej. la lista va sticky), usa <PestanasCarpeta>
// suelta y <ContenidoPestana> para el deslizamiento.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Pestana<K extends string = string> {
  clave: K;
  etiqueta: string;
  /** Navega en lugar de llamar onCambio (pestañas por ruta). */
  href?: string;
  deshabilitada?: boolean;
  /** title: p. ej. por qué está deshabilitada. */
  titulo?: string;
  /** Chip contador junto al nombre (solo superiores). */
  conteo?: number;
  /** Algo antes del nombre, p. ej. la bolita roja de "por atender". */
  insignia?: ReactNode;
}

type Orientacion = "lateral" | "superior";

const CURVA = "cubic-bezier(.2,.8,.2,1)";

/** Posición de la activa dentro de la lista, para el indicador. */
function useIndicador(lista: RefObject<HTMLDivElement | null>, activa: string, orientacion: Orientacion) {
  const [pos, setPos] = useState<{ a: number; b: number; primera: boolean; ultima: boolean } | null>(null);
  const [animar, setAnimar] = useState(false);
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    const medir = () => {
      const tabs = [...el.querySelectorAll<HTMLElement>("[role=tab]")];
      const i = tabs.findIndex((t) => t.dataset.clave === activa);
      const t = tabs[i];
      if (!t) return setPos(null);
      setPos(
        orientacion === "lateral"
          ? { a: t.offsetTop, b: t.offsetHeight, primera: i === 0, ultima: i === tabs.length - 1 }
          : { a: t.offsetLeft, b: t.offsetWidth, primera: i === 0, ultima: i === tabs.length - 1 },
      );
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [lista, activa, orientacion]);
  // La primera vez aparece en su lugar; después se desliza.
  useLayoutEffect(() => {
    if (pos && !animar) requestAnimationFrame(() => setAnimar(true));
  }, [pos, animar]);
  return { pos, animar };
}

/**
 * Lista de pestañas de carpeta. `color` es el de la tarjeta a la que se pega (la activa
 * toma ese color): blanco en las laterales, el gris de cabecera en las superiores.
 */
export function PestanasCarpeta<K extends string>({
  pestanas, activa, onCambio, orientacion = "lateral", etiqueta, color, anchoPestana = 180, className,
}: {
  pestanas: Pestana<K>[];
  activa: K;
  onCambio?: (k: K) => void;
  orientacion?: Orientacion;
  /** aria-label de la lista. */
  etiqueta: string;
  color?: string;
  /** Superiores: todas del mismo ancho. */
  anchoPestana?: number;
  className?: string;
}) {
  const lista = useRef<HTMLDivElement>(null);
  const lateral = orientacion === "lateral";
  const c = color ?? (lateral ? "var(--c10-surface)" : "var(--c10-thead)");
  const { pos, animar } = useIndicador(lista, activa, orientacion);
  const t = animar ? `${CURVA} 300ms` : "0ms";

  return (
    <div
      ref={lista}
      role="tablist"
      aria-label={etiqueta}
      aria-orientation={lateral ? "vertical" : "horizontal"}
      style={{ ["--ftc" as string]: c }}
      className={cn("relative flex gap-1", lateral ? "w-10 shrink-0 flex-col" : "items-end", className)}
    >
      {pos && (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute z-0 bg-[var(--ftc)] motion-reduce:!transition-none",
            lateral ? "-left-px right-0 rounded-r-xl" : "bottom-0 h-[45px] rounded-t-xl",
          )}
          style={
            lateral
              ? { top: pos.a, height: pos.b, transition: `top ${t}, height ${t}` }
              : { left: pos.a, width: pos.b, transition: `left ${t}, width ${t}` }
          }
        >
          {lateral ? (
            <>
              <span
                className="absolute -top-2 left-0 size-2 transition-opacity duration-200 [background:radial-gradient(circle_at_100%_0,transparent_7.5px,var(--ftc)_8px)]"
                style={{ opacity: pos.primera ? 0 : 1 }}
              />
              <span className="absolute -bottom-2 left-0 size-2 [background:radial-gradient(circle_at_100%_100%,transparent_7.5px,var(--ftc)_8px)]" />
            </>
          ) : (
            <>
              <span className="absolute -left-3 bottom-0 size-3 [background:radial-gradient(circle_at_0_0,transparent_11.5px,var(--ftc)_12px)]" />
              <span
                className="absolute -right-3 bottom-0 size-3 transition-opacity duration-200 [background:radial-gradient(circle_at_100%_0,transparent_11.5px,var(--ftc)_12px)]"
                style={{ opacity: pos.ultima ? 0 : 1 }}
              />
            </>
          )}
        </span>
      )}
      {pestanas.map((p) => {
        const on = p.clave === activa;
        const clase = cn(
          "relative z-[1] flex items-center justify-center gap-2 whitespace-nowrap text-sm transition-colors duration-200",
          lateral ? "w-10 flex-col py-4" : "h-[45px] px-3",
          on ? "font-semibold text-c10-title" : cn("text-c10-secondary", lateral ? "font-medium" : "font-semibold text-c10-meta"),
          p.deshabilitada ? "cursor-not-allowed opacity-40" : !on && "hover:text-c10-title",
        );
        const contenido = (
          <>
            {p.insignia}
            <span className={cn(lateral && "[writing-mode:vertical-rl]")}>{p.etiqueta}</span>
            {!lateral && p.conteo != null && (
              <span
                className={cn(
                  "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-semibold tabular-nums",
                  on ? "bg-c10-surface text-c10-label" : "bg-c10-sunken text-c10-meta",
                )}
              >
                {p.conteo.toLocaleString("es-MX")}
              </span>
            )}
          </>
        );
        const comunes = {
          role: "tab",
          "aria-selected": on,
          "aria-disabled": p.deshabilitada || undefined,
          "data-clave": p.clave,
          title: p.titulo,
          className: clase,
          style: lateral ? undefined : { width: anchoPestana },
        } as const;
        if (p.href && !p.deshabilitada && !on) {
          return (
            <Link key={p.clave} href={p.href} scroll={false} {...comunes}>
              {contenido}
            </Link>
          );
        }
        return (
          <button
            key={p.clave}
            type="button"
            disabled={p.deshabilitada}
            onClick={() => !on && onCambio?.(p.clave)}
            {...comunes}
          >
            {contenido}
          </button>
        );
      })}
    </div>
  );
}

/** Contenido que entra deslizándose 28px desde el lado de la pestaña nueva. */
export function ContenidoPestana<K extends string>({
  activa, claves, orientacion = "lateral", className, children,
}: {
  activa: K;
  /** En orden, para saber hacia qué lado se movió. */
  claves: readonly K[];
  orientacion?: Orientacion;
  className?: string;
  children: ReactNode;
}) {
  const previa = useRef(activa);
  const dir = useRef<string>("");
  if (previa.current !== activa) {
    const adelante = claves.indexOf(activa) > claves.indexOf(previa.current);
    dir.current = orientacion === "lateral" ? (adelante ? "c10-sl-d" : "c10-sl-u") : adelante ? "c10-sl-r" : "c10-sl-l";
    previa.current = activa;
  }
  return (
    <div key={activa} className={cn("min-w-0", dir.current, className)}>
      {children}
    </div>
  );
}

/**
 * Tarjeta con pestañas de carpeta pegadas: a la derecha (lateral) o arriba a la derecha
 * (superior). La esquina donde se pega la activa queda recta para que no haya hueco.
 */
export function MarcoCarpeta<K extends string>({
  pestanas, activa, onCambio, orientacion = "lateral", etiqueta, color, anchoPestana, className, tarjetaClassName, encabezado, children,
}: {
  pestanas: Pestana<K>[];
  activa: K;
  onCambio?: (k: K) => void;
  orientacion?: Orientacion;
  etiqueta: string;
  /** Color de la tarjeta (y de la pestaña activa). */
  color?: string;
  anchoPestana?: number;
  className?: string;
  tarjetaClassName?: string;
  /** Superiores: lo que va a la izquierda de las pestañas (buscador, filtros). */
  encabezado?: ReactNode;
  children: ReactNode;
}) {
  const lateral = orientacion === "lateral";
  const c = color ?? (lateral ? "var(--c10-surface)" : "var(--c10-thead)");
  const primera = pestanas[0]?.clave === activa;
  const claves = pestanas.map((p) => p.clave);
  const tabs = (
    <PestanasCarpeta
      pestanas={pestanas}
      activa={activa}
      onCambio={onCambio}
      orientacion={orientacion}
      etiqueta={etiqueta}
      color={c}
      anchoPestana={anchoPestana}
      className={lateral ? undefined : "relative z-[2] -mb-px shrink-0 self-end"}
    />
  );
  const tarjeta = (
    <div
      style={{ background: c }}
      className={cn(
        "min-w-0 flex-1 overflow-hidden transition-[border-radius] duration-300",
        lateral ? cn("rounded-xl", primera && "rounded-tr-none") : "rounded-xl rounded-tr-none",
        tarjetaClassName,
      )}
    >
      <ContenidoPestana activa={activa} claves={claves} orientacion={orientacion}>
        {children}
      </ContenidoPestana>
    </div>
  );
  if (lateral) {
    return (
      // La tarjeta se estira al alto de las pestañas (y al revés), como en el diseño.
      <div className={cn("flex min-w-0 items-stretch", className)}>
        {tarjeta}
        {tabs}
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 flex-col", className)}>
      <div className="flex items-end gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 pb-2">{encabezado}</div>
        {tabs}
      </div>
      {tarjeta}
    </div>
  );
}
