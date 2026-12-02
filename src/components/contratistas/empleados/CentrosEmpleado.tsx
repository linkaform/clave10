"use client";
// ME-04 · Pestaña Centros del detalle del empleado: centros de trabajo (mínimo uno), estrella
// del predeterminado (va primero), permiso Lectura / Escritura por centro y, del centro
// elegido, sus áreas con filtro por tipo, "Seleccionar todas" y "N de M seleccionadas".
// Se guarda en configuracion_areas_y_empleados (la misma que usa Accesos).
// Diseño: plataforma.dc.html, edTCen (~3944–3963) y edLocs / edAreas (~8269–8290).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, Info, Minus, Pencil, RotateCw, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Boton, Buscador, ChipKpi, EstadoVacio, avisar, tipoVacio } from "@/components/contratistas/ui";
import { FiltroLista, FiltrosCabecera, coincide, useFiltros } from "@/components/contratistas/filtros";
import { getCentrosEmpleado, updateCentrosEmpleado } from "@/services/contratistas";
import type { CentroEmpleado, EmpleadoContratista } from "@/types/contratistas";
import { centrosInput, ordenCentros } from "./panelEmpleado";

/** Casilla de 18px: marcada, a medias o vacía. */
function Marca({ estado }: { estado: "si" | "medio" | "no" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border text-white transition-colors duration-150 [&_svg]:size-3",
        estado === "no" ? "border-c10-line-strong bg-c10-surface" : "border-c10-acc bg-c10-acc",
      )}
    >
      {estado === "si" ? <Check strokeWidth={3} /> : estado === "medio" ? <Minus strokeWidth={3} /> : null}
    </span>
  );
}

function BotonTodos({ estado, titulo, onClick }: { estado: "si" | "medio" | "no"; titulo: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={estado === "si" ? true : estado === "medio" ? "mixed" : false}
      aria-label={titulo}
      title={titulo}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-lg outline-none transition-colors duration-150 hover:bg-c10-sunken focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]"
    >
      <Marca estado={estado} />
    </button>
  );
}

export function CentrosEmpleado({ e, editable: editablePanel }: { e: EmpleadoContratista; editable: boolean }) {
  const qc = useQueryClient();
  const clave = ["contratistas", "empleados", "centros", e.id];
  const q = useQuery({ queryKey: clave, queryFn: () => getCentrosEmpleado(e.id) });
  const editable = editablePanel && q.data?.editable !== false;
  const [local, setLocal] = useState<CentroEmpleado[] | null>(null);
  const centros = useMemo(() => local ?? q.data?.centros ?? [], [local, q.data]);
  const [qCentro, setQCentro] = useState("");
  const [qArea, setQArea] = useState("");
  const [foco, setFoco] = useState<string | null>(null);
  const f = useFiltros({ tipo: [] as string[] });
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  // Guarda medio segundo después del último cambio (varios clics seguidos = un guardado).
  const cambiar = (next: CentroEmpleado[], aviso?: string) => {
    setLocal(next);
    if (aviso) avisar(aviso);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const r = await updateCentrosEmpleado(e.id, centrosInput(next));
        qc.setQueryData(clave, r);
        setLocal(null);
        qc.invalidateQueries({ queryKey: ["contratistas", "empleados"], predicate: (x) => x.queryKey[2] !== "centros" });
      } catch (err) {
        avisar(err instanceof Error && err.message ? err.message : "No se pudieron guardar los centros", "error");
        setLocal(null);
        q.refetch();
      }
    }, 500);
  };
  const poner = (nombre: string, p: Partial<CentroEmpleado>) => centros.map((c) => (c.nombre === nombre ? { ...c, ...p } : c));

  const asignados = centros.filter((c) => c.asignado);
  const pred = asignados.find((c) => c.predeterminado) ?? asignados[0];
  // Sin edición solo se ven los suyos.
  const visibles = ordenCentros(centros.filter((c) => (editable || c.asignado) && coincide(qCentro, c.nombre, c.ciudad)));
  const enfocado = centros.find((c) => c.nombre === foco) ?? pred ?? centros[0];

  const alternar = (c: CentroEmpleado) => {
    if (c.asignado) {
      if (asignados.length === 1) return avisar("El empleado debe tener al menos un centro de trabajo", "info");
      // Si era el predeterminado, pasa al siguiente.
      const resto = asignados.filter((x) => x.nombre !== c.nombre);
      const nuevoPred = c.predeterminado ? ordenCentros(resto)[0].nombre : null;
      return cambiar(
        centros.map((x) =>
          x.nombre === c.nombre ? { ...x, asignado: false, predeterminado: false, areas_asignadas: [] } : nuevoPred === x.nombre ? { ...x, predeterminado: true } : x,
        ),
      );
    }
    if (e.vetado) return avisar("No disponible mientras el empleado esté vetado.", "info");
    setFoco(c.nombre);
    cambiar(poner(c.nombre, { asignado: true, predeterminado: !asignados.length, permiso: "Escritura", areas_asignadas: [] }));
  };

  const todosCentros = () => {
    if (asignados.length === centros.length) {
      // Quita todos menos el centro en foco (mínimo uno).
      const queda = enfocado?.asignado ? enfocado.nombre : pred?.nombre;
      return cambiar(centros.map((c) => (c.nombre === queda ? { ...c, predeterminado: true } : { ...c, asignado: false, predeterminado: false, areas_asignadas: [] })));
    }
    if (e.vetado) return avisar("No disponible mientras el empleado esté vetado.", "info");
    // Los nuevos entran con Solo lectura, como en el diseño.
    const todos = centros.map((c): CentroEmpleado => (c.asignado ? c : { ...c, asignado: true, permiso: "Lectura", areas_asignadas: [] }));
    const hayPred = todos.some((x) => x.predeterminado);
    cambiar(hayPred ? todos : todos.map((c, i) => ({ ...c, predeterminado: i === 0 })));
  };

  const predeterminar = (c: CentroEmpleado) => {
    if (c.predeterminado) return;
    cambiar(centros.map((x) => ({ ...x, predeterminado: x.nombre === c.nombre })), `${c.nombre} es el centro predeterminado`);
  };

  const permiso = (c: CentroEmpleado, p: CentroEmpleado["permiso"]) => {
    if (c.permiso === p) return;
    cambiar(poner(c.nombre, { permiso: p }), `Permiso en ${c.nombre}: ${p === "Lectura" ? "Solo lectura" : "Escritura"}`);
  };

  /* ---------- Áreas del centro en foco ---------- */

  const areas = enfocado?.areas ?? [];
  const sel = enfocado?.areas_asignadas ?? [];
  const tipos = [...new Set(areas.map((a) => a.tipo))].sort((a, b) => a.localeCompare(b, "es"));
  const vis = areas.filter((a) => coincide(qArea, a.nombre, a.tipo) && (!f.valores.tipo.length || f.valores.tipo.includes(a.tipo)));
  const lista = editable && enfocado?.asignado ? vis : vis.filter((a) => sel.includes(a.nombre));
  const puedeAreas = editable && !!enfocado?.asignado;
  const todasVis = vis.length > 0 && vis.every((a) => sel.includes(a.nombre));
  const algunaVis = vis.some((a) => sel.includes(a.nombre));
  const areasDe = (nombres: string[]) => enfocado && cambiar(poner(enfocado.nombre, { areas_asignadas: areas.map((a) => a.nombre).filter((n) => nombres.includes(n)) }));

  if (q.isLoading) return <EsqueletoCentros />;
  if (q.error)
    return (
      <EstadoVacio
        tipo={tipoVacio({ error: q.error })}
        accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
      />
    );

  return (
    <div className="grid min-h-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Centros */}
      <Columna
        titulo={<>Centros de trabajo</>}
        kpi={asignados.length}
        todos={editable && <BotonTodos estado={asignados.length === centros.length ? "si" : asignados.length ? "medio" : "no"} titulo="Seleccionar todos" onClick={todosCentros} />}
        busqueda={<Buscador value={qCentro} onChange={(ev) => setQCentro(ev.target.value)} placeholder="Buscar centro de trabajo" className="w-full" />}
      >
        {visibles.map((c) => {
          const enFoco = c.nombre === enfocado?.nombre;
          const n = c.areas_asignadas.length;
          return (
            <div
              key={c.nombre}
              role="button"
              tabIndex={0}
              aria-pressed={enFoco}
              onClick={() => {
                setFoco(c.nombre);
                setQArea("");
                f.limpiar();
              }}
              onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), setFoco(c.nombre))}
              className={cn(
                "flex gap-3 rounded-[10px] px-3 py-2.5 outline-none transition-colors duration-150 focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]",
                enFoco ? "bg-c10-acc-s" : "bg-c10-panel hover:bg-c10-acc-s",
              )}
            >
              {editable && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={c.asignado}
                  aria-label={`Asignar ${c.nombre}`}
                  title={!c.asignado && e.vetado ? "No disponible mientras el empleado esté vetado." : undefined}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    alternar(c);
                  }}
                  className={cn("mt-px h-fit rounded-[5px] outline-none focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]", !c.asignado && e.vetado && "opacity-50")}
                >
                  <Marca estado={c.asignado ? "si" : "no"} />
                </button>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={cn("truncate text-sm font-medium", enFoco ? "text-c10-acc" : "text-c10-title")}>{c.nombre}</span>
                  {c.asignado && editable && (
                    <button
                      type="button"
                      aria-pressed={c.predeterminado}
                      title={c.predeterminado ? "Este centro aparece siempre en primer lugar" : "Mostrar este centro siempre en primer lugar"}
                      aria-label={c.predeterminado ? "Centro predeterminado" : "Marcar como Predeterminado"}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        predeterminar(c);
                      }}
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-c10-acc-l hover:text-c10-acc [&_svg]:size-3.5",
                        c.predeterminado ? "text-amber-500" : "text-c10-faint",
                      )}
                    >
                      <Star className={cn(c.predeterminado && "fill-current")} />
                    </button>
                  )}
                  {c.asignado && !editable && c.predeterminado && (
                    <span title="Centro predeterminado" className="flex text-amber-500 [&_svg]:size-3.5"><Star className="fill-current" /></span>
                  )}
                  {c.asignado && editable && n > 0 && (
                    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-c10-acc-l px-[5px] text-[11px] font-semibold tabular-nums text-c10-acc-h">{n}</span>
                  )}
                </div>
                {c.ciudad && <span className="truncate text-xs text-c10-meta">{c.ciudad}</span>}
                {c.asignado &&
                  (editable ? (
                    <Permiso valor={c.permiso} onCambio={(p) => permiso(c, p)} />
                  ) : (
                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-c10-sunken px-2 py-0.5 text-[11px] font-medium text-c10-secondary [&_svg]:size-3">
                      {c.permiso === "Escritura" ? <Pencil /> : <Eye />}
                      {c.permiso === "Escritura" ? "Escritura" : "Solo lectura"}
                    </span>
                  ))}
              </div>
            </div>
          );
        })}
        {!visibles.length && <Nada>{qCentro.trim() ? "No hay centros que coincidan con la búsqueda." : "Sin centros de trabajo asignados."}</Nada>}
      </Columna>

      {/* Áreas del centro en foco */}
      <Columna
        titulo={<>Áreas en <span className="text-c10-acc">{enfocado?.nombre ?? "---"}</span></>}
        kpi={lista.length}
        todos={puedeAreas && vis.length > 0 && (
          <BotonTodos
            estado={todasVis ? "si" : algunaVis ? "medio" : "no"}
            titulo={todasVis ? "Quitar selección" : "Seleccionar todas"}
            onClick={() => areasDe(todasVis ? sel.filter((n) => !vis.some((a) => a.nombre === n)) : [...new Set([...sel, ...vis.map((a) => a.nombre)])])}
          />
        )}
        busqueda={
          <div className="flex items-center gap-2">
            <FiltrosCabecera
              cuenta={f.cuenta}
              onLimpiar={f.limpiar}
              filtros={
                <FiltroLista
                  titulo="Tipo de área"
                  placeholder="Buscar tipo de área"
                  opciones={tipos.map((t) => ({ valor: t, cuenta: areas.filter((a) => a.tipo === t).length }))}
                  valor={f.valores.tipo}
                  onCambio={(x) => f.poner("tipo", x)}
                />
              }
            />
            <Buscador value={qArea} onChange={(ev) => setQArea(ev.target.value)} placeholder="Buscar área" className="min-w-0 flex-1" />
          </div>
        }
        pie={
          enfocado?.asignado && (
            <div className="flex flex-col gap-1.5 pt-1">
              <span className="text-xs tabular-nums text-c10-meta">{sel.length} de {areas.length} seleccionadas</span>
              {puedeAreas && !sel.length && areas.length > 0 && (
                <span className="flex items-start gap-1.5 text-xs leading-snug text-c10-meta">
                  <Info className="mt-px size-3.5 shrink-0" />
                  Sin áreas elegidas tiene acceso a todas las áreas del centro.
                </span>
              )}
            </div>
          )
        }
      >
        {lista.map((a) => {
          const on = sel.includes(a.nombre);
          return (
            <div
              key={a.nombre}
              role={puedeAreas ? "checkbox" : undefined}
              aria-checked={puedeAreas ? on : undefined}
              tabIndex={puedeAreas ? 0 : undefined}
              onClick={() => puedeAreas && areasDe(on ? sel.filter((n) => n !== a.nombre) : [...sel, a.nombre])}
              onKeyDown={(ev) => puedeAreas && (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), areasDe(on ? sel.filter((n) => n !== a.nombre) : [...sel, a.nombre]))}
              className={cn(
                "flex items-center gap-3 rounded-[10px] px-3 py-2.5 outline-none transition-colors duration-150 focus-visible:shadow-[0_0_0_2px_var(--c10-acc)]",
                on ? "bg-c10-acc-s shadow-[inset_0_0_0_1px_var(--c10-acc-b)]" : "bg-c10-panel",
                puedeAreas && "cursor-pointer hover:bg-c10-sunken",
              )}
            >
              {puedeAreas && <Marca estado={on ? "si" : "no"} />}
              <div className="flex min-w-0 flex-col">
                <span className={cn("truncate text-sm font-medium", on ? "text-c10-acc" : "text-c10-title")}>{a.nombre}</span>
                <span className="truncate text-xs text-c10-meta">{a.tipo}</span>
              </div>
            </div>
          );
        })}
        {!lista.length && (
          <Nada>
            {!enfocado?.asignado && editable
              ? "Asigna este centro para elegir sus áreas."
              : !editable && !qArea.trim() && !f.activos
                ? "Sin áreas asignadas en este centro."
                : "No hay áreas que coincidan con la búsqueda."}
          </Nada>
        )}
      </Columna>
    </div>
  );
}

function Columna({ titulo, kpi, todos, busqueda, pie, children }: { titulo: ReactNode; kpi: number; todos?: ReactNode; busqueda: ReactNode; pie?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-xl bg-c10-surface p-4 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <div className="flex min-h-8 items-center gap-2">
        <h3 className="m-0 min-w-0 truncate text-[15px] font-semibold text-c10-title">{titulo}</h3>
        <ChipKpi n={kpi} />
        <span className="flex-1" />
        {todos}
      </div>
      {busqueda}
      <div className="flex max-h-[520px] flex-col gap-1.5 overflow-y-auto">{children}</div>
      {pie}
    </section>
  );
}

const Nada = ({ children }: { children: ReactNode }) => (
  <p className="m-0 rounded-[10px] bg-c10-panel px-3.5 py-6 text-center text-[13px] text-c10-faint">{children}</p>
);

/** Lectura / Escritura (diseño: radiogroup "Permisos"). */
function Permiso({ valor, onCambio }: { valor: CentroEmpleado["permiso"]; onCambio: (p: CentroEmpleado["permiso"]) => void }) {
  const op = [
    { k: "Lectura" as const, icono: <Eye />, titulo: "Solo consulta los registros del centro" },
    { k: "Escritura" as const, icono: <Pencil />, titulo: "Puede crear y editar registros del centro" },
  ];
  return (
    <span role="radiogroup" aria-label="Permisos" onClick={(ev) => ev.stopPropagation()} className="inline-flex w-fit rounded-lg bg-c10-sunken p-0.5">
      {op.map((o) => (
        <button
          key={o.k}
          type="button"
          role="radio"
          aria-checked={valor === o.k}
          title={o.titulo}
          onClick={() => onCambio(o.k)}
          className={cn(
            "inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors duration-150 [&_svg]:size-3",
            valor === o.k ? "bg-c10-surface text-c10-title shadow-[0_1px_2px_rgba(15,23,42,.12)]" : "text-c10-meta hover:text-c10-title",
          )}
        >
          {o.icono}
          {o.k}
        </button>
      ))}
    </span>
  );
}

function EsqueletoCentros() {
  return (
    <div aria-busy="true" aria-label="Cargando información" className="grid gap-4 md:grid-cols-2">
      {[5, 6].map((n, k) => (
        <div key={k} className="flex flex-col gap-2 rounded-xl bg-c10-surface p-4 shadow-[0_0_0_1px_var(--c10-line-card)]">
          <span className="mb-1 block h-3.5 w-1/2 animate-pulse rounded-full bg-c10-skeleton" />
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="block h-[52px] animate-pulse rounded-[10px] bg-c10-panel" />
          ))}
        </div>
      ))}
    </div>
  );
}
