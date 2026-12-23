"use client";
// ME-04 · Pestaña Generales del detalle del empleado: secciones con Editar / Guardar
// (una a la vez). Domicilio y Contratación se pliegan y muestran un resumen.
// Diseño: plataforma.dc.html, edTGen (~3928–3943) y edSecs (~8209–8225).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, Info, Loader2, Pencil, Save } from "lucide-react";
import { cn } from "@/lib/utils";
import { Campo, Entrada, Selector, SelectorFecha, avisar } from "@/components/contratistas/ui";
import { listRecursos } from "@/services/contratistas";
import type { EmpleadoContratista, EmpleadoInput, Ref } from "@/types/contratistas";
import {
  borradorDe, cambiosSeccion, erroresSeccion, limpiarCampo, seccionesGenerales, type Borrador, type CampoSeccion, type Seccion, type SeccionId,
} from "./panelEmpleado";
import { MarcaIA } from "./DatosEmpleado";

/** Copiar con el artículo correcto: "Se copió la CURP". */
export function Copiar({ valor, texto, etiqueta }: { valor: string; texto: string; etiqueta: string }) {
  const [hecho, setHecho] = useState(false);
  return (
    <button
      type="button"
      title="Copiar"
      aria-label={`Copiar ${etiqueta}`}
      onClick={(ev) => {
        ev.stopPropagation();
        navigator.clipboard?.writeText(valor).catch(() => {});
        avisar(`Se copió ${texto}`);
        setHecho(true);
        setTimeout(() => setHecho(false), 1500);
      }}
      className="-my-[3px] flex size-6 shrink-0 items-center justify-center rounded-full text-c10-faint transition-colors duration-150 hover:bg-c10-acc-l hover:text-c10-acc"
    >
      {hecho ? <Check className="size-[13px]" /> : <Copy className="size-[13px]" />}
    </button>
  );
}

const BOTON_LIGA =
  "flex h-7 items-center gap-1.5 border-b border-transparent text-[13px] font-semibold transition-colors duration-150 disabled:opacity-50";

export function GeneralesEmpleado({
  e, editable, onGuardar,
}: {
  e: EmpleadoContratista;
  editable: boolean;
  /** update_empleado con solo lo que cambió. */
  onGuardar: (cambios: Partial<EmpleadoInput>, aviso: string) => Promise<boolean>;
}) {
  const secciones = useMemo(() => seccionesGenerales(e), [e]);
  const [abiertas, setAbiertas] = useState<Partial<Record<SeccionId, boolean>>>({});
  const [editando, setEditando] = useState<{ id: SeccionId; b: Borrador; perfiles: Ref[]; intento: boolean } | null>(null);
  const [guardando, setGuardando] = useState(false);

  const perfilesQ = useQuery({
    queryKey: ["contratistas", "recursos", "Perfil", "activos"],
    queryFn: () => listRecursos("Perfil", { estatus: "Activo", limit: 200 }),
    enabled: editando?.id === "perfiles",
  });

  const editar = (s: Seccion) => setEditando({ id: s.id, b: borradorDe(s), perfiles: [...e.perfiles], intento: false });

  const guardar = async (s: Seccion) => {
    if (!editando) return;
    let cambios: Partial<EmpleadoInput>;
    if (s.id === "perfiles") {
      const antes = e.perfiles.map((p) => p.id).sort().join();
      const ahora = editando.perfiles.map((p) => p.id).sort().join();
      cambios = antes === ahora ? {} : { perfiles: editando.perfiles.map((p) => p.id) };
    } else {
      if (Object.keys(erroresSeccion(editando.b)).length) return setEditando({ ...editando, intento: true });
      cambios = cambiosSeccion(s, editando.b);
    }
    if (!Object.keys(cambios).length) return setEditando(null);
    setGuardando(true);
    const ok = await onGuardar(cambios, "Se actualizó el empleado");
    setGuardando(false);
    if (ok) setEditando(null);
  };

  return (
    <div className="flex flex-col gap-4">
      {secciones.map((s) => {
        const enEdicion = editando?.id === s.id;
        const abierta = !s.plegable || enEdicion || !!abiertas[s.id];
        const puedeEditar = editable && !enEdicion && abierta && (s.id === "perfiles" || s.campos.some((c) => c.editable));
        const errores = enEdicion && editando.intento ? erroresSeccion(editando.b) : {};
        return (
          <section key={s.id} className="flex flex-col rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
            <div
              onClick={() => s.plegable && !enEdicion && setAbiertas((a) => ({ ...a, [s.id]: !abierta }))}
              className={cn("flex min-h-[56px] items-center gap-3 px-5 py-3", s.plegable && !enEdicion && "cursor-pointer")}
            >
              <h3 className="m-0 shrink-0 text-base font-semibold text-c10-title">{s.titulo}</h3>
              {s.plegable && !abierta && s.resumen && <span className="min-w-0 truncate text-[13px] text-c10-meta">{s.resumen}</span>}
              <span className="flex-1" />
              {puedeEditar && (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    editar(s);
                  }}
                  disabled={!!editando}
                  className={cn(BOTON_LIGA, "text-c10-acc hover:border-c10-acc")}
                >
                  <Pencil className="size-3.5" />
                  Editar
                </button>
              )}
              {enEdicion && (
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => setEditando(null)} disabled={guardando} className={cn(BOTON_LIGA, "text-c10-meta hover:border-c10-meta")}>
                    Cancelar
                  </button>
                  <button type="button" onClick={() => guardar(s)} disabled={guardando} className={cn(BOTON_LIGA, "text-c10-acc hover:border-c10-acc")}>
                    {guardando ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                    Guardar
                  </button>
                </div>
              )}
              {s.plegable && !enEdicion && (
                <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-c10-faint transition-transform duration-200", abierta && "rotate-180")} />
              )}
            </div>

            <div className={cn("grid transition-[grid-template-rows,opacity] duration-200", abierta ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
              <div className="min-h-0 overflow-hidden">
                <div className="flex flex-col gap-4 px-5 pb-5">
                  {s.id === "perfiles" ? (
                    enEdicion ? (
                      <ElegirPerfiles
                        catalogo={(perfilesQ.data?.items ?? []).map((p) => ({ id: p.id, nombre: p.nombre }))}
                        cargando={perfilesQ.isLoading}
                        valor={editando.perfiles}
                        onCambio={(perfiles) => setEditando({ ...editando, perfiles })}
                      />
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {e.perfiles.length ? (
                          e.perfiles.map((p) => (
                            <span key={p.id} className="inline-flex h-7 items-center rounded-full bg-c10-acc-l px-3 text-[13px] font-medium text-c10-acc-h">{p.nombre}</span>
                          ))
                        ) : (
                          <span className="text-sm text-c10-faint">Sin perfiles asignados</span>
                        )}
                      </div>
                    )
                  ) : enEdicion ? (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-3.5">
                      {s.campos.map((c) => (
                        <CampoEdicion
                          key={c.k}
                          c={c}
                          valor={editando.b[c.k] ?? ""}
                          error={errores[c.k]}
                          onCambio={(v) => setEditando({ ...editando, b: { ...editando.b, [c.k]: limpiarCampo(c.k, v) } })}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-6 gap-y-[18px]">
                      {s.campos.map((c) => (
                        <div key={c.k} className="flex min-w-0 flex-col gap-1">
                          <span className="flex items-center text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint">
                            {c.etiqueta}
                            {c.ia && <MarcaIA de={c.ia} />}
                          </span>
                          <span className="flex min-w-0 items-center gap-1 text-sm font-medium tabular-nums text-c10-title [overflow-wrap:anywhere]">
                            {c.valor ?? <span className="text-c10-faint">---</span>}
                            {c.copiar && c.valor && <Copiar valor={c.valor} texto={c.copiar} etiqueta={c.etiqueta} />}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {s.nota && (
                    <p className="m-0 flex gap-2 rounded-lg bg-c10-panel px-3 py-2.5 text-[13px] leading-snug text-c10-secondary">
                      <Info className="mt-px size-4 shrink-0 text-c10-meta" />
                      {s.nota}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function CampoEdicion({ c, valor, error, onCambio }: { c: CampoSeccion; valor: string; error?: string; onCambio: (v: string) => void }) {
  if (!c.editable) {
    return (
      <Campo etiqueta={c.etiqueta}>
        <div title="Se calcula automáticamente" className="flex h-10 items-center truncate rounded-lg bg-c10-panel px-3 text-sm text-c10-meta">
          {c.valor ?? "---"}
        </div>
      </Campo>
    );
  }
  const ed = c.editable;
  return (
    <Campo etiqueta={c.etiqueta} error={error}>
      {typeof ed === "object" ? (
        <Selector
          opciones={(ed.opciones.includes(valor) || !valor ? ed.opciones : [valor, ...ed.opciones]).map((o) => ({ valor: o, etiqueta: o }))}
          valor={valor || null}
          onCambio={onCambio}
          placeholder="Selecciona una opción"
        />
      ) : ed === "fecha" ? (
        <SelectorFecha valor={valor || null} onCambio={onCambio} invalido={!!error} etiqueta={c.etiqueta} />
      ) : (
        <Entrada
          type="text"
          inputMode={ed === "numero" ? "decimal" : undefined}
          value={valor}
          onChange={(ev) => onCambio(ev.target.value)}
        />
      )}
    </Campo>
  );
}

/** Perfiles como chips que se prenden y apagan (diseño: chipOpts). */
function ElegirPerfiles({ catalogo, cargando, valor, onCambio }: { catalogo: Ref[]; cargando: boolean; valor: Ref[]; onCambio: (v: Ref[]) => void }) {
  // Los que ya tiene aunque no estén activos en el catálogo.
  const opciones = [...catalogo, ...valor.filter((p) => !catalogo.some((c) => c.id === p.id))];
  if (cargando && !opciones.length) return <Loader2 className="size-4 animate-spin text-c10-faint" />;
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((p) => {
        const on = valor.some((x) => x.id === p.id);
        return (
          <button
            key={p.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => onCambio(on ? valor.filter((x) => x.id !== p.id) : [...valor, p])}
            className={cn(
              "inline-flex h-[30px] items-center rounded-full px-3 text-[13px] transition-colors duration-150",
              on ? "bg-c10-acc-l font-semibold text-c10-acc-h" : "bg-c10-sunken text-c10-label hover:bg-c10-line",
            )}
          >
            {p.nombre}
          </button>
        );
      })}
      {!opciones.length && <span className="text-sm text-c10-faint">No hay perfiles activos en Configuración.</span>}
    </div>
  );
}
