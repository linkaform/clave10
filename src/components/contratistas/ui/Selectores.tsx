"use client";
// Dropdowns con buscador. Diseño: c10-select.js y c10-pop.js de Inicio.dc.html; spec
// CLAUDE.md del prototipo, "Dropdown" y "Dropdown con búsqueda (multiselección)".
//
// - Selector: uno solo. Al abrir, el campo se vuelve buscador; al elegir se cierra.
//   `sinBusqueda` (p. ej. "Mostrar 10" de la paginación) abre solo la lista.
// - SelectorMultiple: buscador fijo; lo elegido sale de la lista y queda abajo como chip.
//   Enter agrega la primera coincidencia, Backspace con el campo vacío quita el último.
//
// La lista es una <Capa>: nunca se recorta dentro de modales ni del panel de filtros.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASE_MENU, Capa } from "./Capa";
import { ANILLO, CONTROL, borde, coincide, useCampo } from "./control";

export interface Opcion<V extends string = string> {
  valor: V;
  etiqueta: string;
  icono?: ReactNode;
  /** Chip contador a la derecha ("N registros" del filtro). */
  conteo?: number;
  /** Texto gris a la derecha (p. ej. "Empresa" / "Empleado"). También se busca por él. */
  detalle?: string;
}

/** "Selecciona el tipo" → "Buscar tipo…", como phOf de c10-select.js. */
const textoBuscar = (s?: string) => {
  const t = (s ?? "").trim();
  if (!t) return "Buscar…";
  if (/^buscar/i.test(t)) return t;
  const sin = t.replace(/^(selecciona|seleccionar|elige|agregar|agrega)\s+(un|una|el|la|los|las)?\s*/i, "");
  return `Buscar ${(sin === t ? t.toLowerCase() : sin).replace(/…$/, "")}…`;
};

function ChipConteo({ n }: { n: number }) {
  return (
    <span className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-c10-acc-l px-[5px] text-[11px] font-semibold tabular-nums text-c10-acc-h">
      {n.toLocaleString("es-MX")}
    </span>
  );
}

function Chevron({ abierto, onClick }: { abierto: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      // Sin esto el clic le da foco al chevron y, al cerrar, el foco de regreso al input lo reabre.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={abierto ? "Cerrar lista" : "Abrir lista"}
      aria-label={abierto ? "Cerrar lista" : "Abrir lista"}
      className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg"
    >
      <ChevronDown
        className={cn("size-4 transition-[transform,color] duration-200 ease-in-out", abierto ? "rotate-180 text-c10-acc" : "text-c10-faint")}
        aria-hidden
      />
    </button>
  );
}

/** Lista de opciones con la activa (teclado) marcada. El mousedown no le quita el foco al buscador. */
function Lista<V extends string>({
  opciones, valor, activa, onElegir, onActiva, vacio, id,
}: {
  opciones: Opcion<V>[];
  valor?: V | null;
  activa: number;
  onElegir: (v: V) => void;
  onActiva: (i: number) => void;
  vacio: string;
  id: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(`[data-i="${activa}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activa]);
  return (
    <div ref={ref} id={id} role="listbox" onMouseDown={(e) => e.preventDefault()} className={cn(CLASE_MENU, "max-h-[240px] p-1.5")}>
      {opciones.map((o, i) => {
        const on = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="option"
            id={`${id}-${i}`}
            data-i={i}
            aria-selected={on}
            title={o.etiqueta}
            onClick={() => onElegir(o.valor)}
            onMouseEnter={() => onActiva(i)}
            className={cn(
              "flex min-h-9 shrink-0 items-center gap-2 rounded-lg pl-3 pr-2.5 text-left text-sm transition-colors duration-150 [&_svg]:size-4 [&_svg]:shrink-0",
              on ? "bg-c10-acc-s font-semibold text-c10-acc" : cn("text-c10-title", i === activa && "bg-c10-sunken"),
            )}
          >
            {o.icono}
            <span className="min-w-0 flex-1 truncate">{o.etiqueta}</span>
            {o.detalle && <span className="shrink-0 text-xs font-normal text-c10-faint">{o.detalle}</span>}
            {o.conteo != null && <ChipConteo n={o.conteo} />}
            {on && <Check className="!size-3.5 text-c10-acc" aria-hidden />}
          </button>
        );
      })}
      {!opciones.length && <span className="px-3 py-2.5 text-[13px] text-c10-faint">{vacio}</span>}
    </div>
  );
}

/** Flechas y Enter sobre la lista filtrada (Esc lo maneja la Capa). */
function useTeclado<V extends string>(lista: Opcion<V>[], elegir: (v: V) => void, abrir: () => void, abierto: boolean, listaId: string) {
  const [activa, setActiva] = useState(0);
  useEffect(() => setActiva(0), [lista.length]);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!abierto) return abrir();
      const n = lista.length;
      if (n) setActiva((a) => (a + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Enter" && abierto) {
      // Solo con la lista abierta: cerrada, Enter sigue enviando el formulario.
      e.preventDefault();
      const o = lista[activa] ?? lista[0];
      if (o) elegir(o.valor);
    }
  };
  /** Para el lector de pantalla: la opción marcada con flechas. */
  const descendiente = abierto && lista.length ? `${listaId}-${Math.min(activa, lista.length - 1)}` : undefined;
  return { activa, setActiva, onKeyDown, descendiente };
}

/** Dropdown de una opción: chevron que gira, lista 6px abajo, la elegida en el acento con check. */
export function Selector<V extends string>({
  opciones, valor, onCambio, placeholder = "Selecciona", deshabilitado, invalido, id, className, compacto, arriba, etiqueta, sinBusqueda = compacto,
}: {
  opciones: Opcion<V>[];
  valor: V | null | undefined;
  onCambio: (v: V) => void;
  placeholder?: string;
  deshabilitado?: boolean;
  invalido?: boolean;
  id?: string;
  className?: string;
  /** 32px y del ancho de su texto (p. ej. "Mostrar 10" de la paginación). Sin buscador. */
  compacto?: boolean;
  /** Prefiere abrir hacia arriba (al pie de la pantalla). Si no cabe, se voltea sola. */
  arriba?: boolean;
  /** aria-label cuando no hay <Campo> con etiqueta. */
  etiqueta?: string;
  /** Solo la lista, sin buscador. */
  sinBusqueda?: boolean;
}) {
  const { inv, ...a } = useCampo(id, invalido);
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const sel = opciones.find((o) => o.valor === valor);
  const lista = useMemo(() => (q ? opciones.filter((o) => coincide(`${o.etiqueta} ${o.detalle ?? ""}`, q)) : opciones), [opciones, q]);

  const uid = useId();
  const listaId = `${a.id ?? uid}-lista`;

  // Al cerrar, la Capa regresa el foco al botón (salvo que se haya ido a otro lado).
  const cambiar = (v: boolean) => {
    setAbierto(v);
    setQ("");
  };
  const elegir = (v: V) => {
    onCambio(v);
    cambiar(false);
  };
  const { activa, setActiva, onKeyDown, descendiente } = useTeclado(lista, elegir, () => cambiar(true), abierto, listaId);
  useEffect(() => {
    if (abierto && !sinBusqueda) input.current?.focus();
  }, [abierto, sinBusqueda]);

  const control =
    abierto && !sinBusqueda ? (
      <div className="relative">
        <input
          ref={input}
          {...a}
          role="combobox"
          aria-expanded
          aria-controls={listaId}
          aria-activedescendant={descendiente}
          aria-label={etiqueta}
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={textoBuscar(placeholder)}
          className={cn(CONTROL, "h-10 rounded-lg pl-3 pr-10", ANILLO)}
        />
        <Chevron abierto onClick={() => cambiar(false)} />
      </div>
    ) : (
      <button
        ref={boton}
        type="button"
        {...a}
        disabled={deshabilitado}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? listaId : undefined}
        aria-activedescendant={descendiente}
        aria-label={etiqueta}
        onClick={() => cambiar(!abierto)}
        // Cerrado, flecha abajo abre. Abierto (solo pasa sin buscador): flechas y Enter eligen.
        onKeyDown={(e) => {
          if (abierto || e.key === "ArrowDown") onKeyDown(e);
        }}
        className={cn(
          CONTROL,
          "flex items-center justify-between gap-2 rounded-lg text-left",
          compacto ? "h-8 min-w-16 pl-3 pr-2 font-medium tabular-nums" : "h-10 px-3",
          borde(inv),
          abierto && ANILLO,
          !sel && "text-c10-faint",
        )}
      >
        <span className="flex min-w-0 items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-c10-meta">
          {sel?.icono}
          <span className="truncate">{sel?.etiqueta ?? placeholder}</span>
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 transition-[transform,color] duration-200", abierto ? "rotate-180 text-c10-acc" : "text-c10-faint")}
          aria-hidden
        />
      </button>
    );

  return (
    <div className={cn("min-w-0", className)}>
      <Capa abierto={abierto} onCambio={cambiar} ancla={control} lado={arriba ? "top" : "bottom"} rol="presentation">
        <Lista
          id={listaId}
          opciones={lista}
          valor={valor}
          activa={activa}
          onActiva={setActiva}
          onElegir={elegir}
          vacio="No se encontraron resultados"
        />
      </Capa>
    </div>
  );
}

/** Dropdown con búsqueda y varias opciones: lo elegido queda abajo como chips con "x". */
export function SelectorMultiple<V extends string>({
  opciones, valores, onCambio, placeholder, deshabilitado, invalido, id, className, etiqueta, vacio = "No se encontraron resultados",
}: {
  opciones: Opcion<V>[];
  valores: readonly V[];
  onCambio: (v: V[]) => void;
  /** "Buscar categoría". Sin él, se arma desde la etiqueta. */
  placeholder?: string;
  deshabilitado?: boolean;
  invalido?: boolean;
  id?: string;
  className?: string;
  etiqueta?: string;
  vacio?: string;
}) {
  const { inv, ...a } = useCampo(id, invalido);
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const elegidas = valores.map((v) => opciones.find((o) => o.valor === v)).filter((o): o is Opcion<V> => !!o);
  const lista = useMemo(
    () => opciones.filter((o) => !valores.includes(o.valor) && (!q || coincide(o.etiqueta, q))),
    [opciones, valores, q],
  );
  const agregar = (v: V) => {
    onCambio([...valores, v]);
    setQ("");
  };
  const quitar = (v: V) => onCambio(valores.filter((x) => x !== v));
  const uid = useId();
  const listaId = `${a.id ?? uid}-lista`;
  const { activa, setActiva, onKeyDown, descendiente } = useTeclado(lista, agregar, () => setAbierto(true), abierto, listaId);

  const control = (
    <div className="relative">
      <input
        ref={input}
        {...a}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={abierto ? listaId : undefined}
        aria-activedescendant={descendiente}
        aria-label={etiqueta}
        autoComplete="off"
        disabled={deshabilitado}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onClick={() => setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === "Backspace" && !q && valores.length) quitar(valores[valores.length - 1]);
          else onKeyDown(e);
        }}
        placeholder={placeholder ?? textoBuscar(etiqueta)}
        className={cn(CONTROL, "h-10 rounded-lg pl-3 pr-11", borde(inv), abierto && ANILLO)}
      />
      <Chevron
        abierto={abierto}
        onClick={() => {
          setAbierto(!abierto);
          if (!abierto) input.current?.focus();
        }}
      />
    </div>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <Capa abierto={abierto} onCambio={setAbierto} ancla={control} rol="presentation">
        <Lista id={listaId} opciones={lista} activa={activa} onActiva={setActiva} onElegir={agregar} vacio={vacio} />
      </Capa>
      {!!elegidas.length && (
        <div className="flex flex-wrap gap-1.5">
          {elegidas.map((o) => (
            <span
              key={o.valor}
              className="inline-flex h-[30px] max-w-full items-center gap-1 rounded-full bg-c10-acc-l pl-3 pr-1 text-[13px] font-semibold text-c10-acc-h"
            >
              <span className="min-w-0 truncate">{o.etiqueta}</span>
              <button
                type="button"
                onClick={() => quitar(o.valor)}
                title={`Quitar ${o.etiqueta}`}
                aria-label={`Quitar ${o.etiqueta}`}
                className="flex size-[22px] shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-c10-surface hover:text-red-600"
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
