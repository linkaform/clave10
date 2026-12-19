"use client";
// ME-04 · Detalle del empleado › Sesiones: las sesiones en las que está inscrito, en Lista de
// cards (por defecto, agrupadas por mes y día con su detalle desplegable), Tabla y Calendario,
// con filtros Estatus, Tipo y Fecha, buscador e "Inscribir en sesión".
// Diseño: Inicio.dc.html, edTSes y sesData (spec CLAUDE.md §8 "Sesiones del empleado").
//
// Datos: list_sesiones con empleado_id (el back filtra antes de su tope de 500). La lista
// completa (misma caché que Configuraciones › Sesiones) solo se pide al abrir "Inscribir en
// sesión". Las dos claves cuelgan de CLAVE_SESIONES, así que invalidarla refresca ambas.
// Lógica en estadoSesionEmpleado.ts.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { CalendarDays, ChevronDown, Eye, GraduationCap, Link2, MapPin, Plus, RotateCw, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonIcono, Buscador, ChipEstado, ChipKpi, EstadoVacio, Modal, Paginacion, SelectorVista, Tabla, avisar, tipoVacio, useTabla, useVista,
} from "@/components/contratistas/ui";
import { FECHA_TODOS, FiltroChips, FiltroFecha, FiltrosCabecera, coincide, enFecha, enLista, useFiltros } from "@/components/contratistas/filtros";
import { CalendarioSesiones } from "@/components/contratistas/sesiones/CalendarioSesiones";
import { ChipModalidad, ChipTipoSesion, Linea } from "@/components/contratistas/sesiones/piezas";
import { CLAVE_SESIONES, COLOR_TIPO, TIPOS_SESION, horario, rangoFechas, urlSegura } from "@/components/contratistas/sesiones/sesiones";
import { MESES } from "@/components/contratistas/vigencia";
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import { inscribirParticipantes, listSesiones } from "@/services/contratistas";
import type { EmpleadoContratista, Sesion } from "@/types/contratistas";
import { marcasDe, participanteDe } from "./sesionesEmpleados";
import {
  ESTATUS_EN_SESION, TONO_EN_SESION, asistenciaEnSesion, calificacionEnSesion, estatusEnSesion, sesionesDe, sesionesParaInscribir,
} from "./estadoSesionEmpleado";

const SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function SesionesDelEmpleado({ e, editable }: { e: EmpleadoContratista; editable: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...CLAVE_SESIONES, "empleado", e.id],
    queryFn: () => listSesiones({ empleado_id: e.id, limit: 500 }),
  });
  const mias = useMemo(() => sesionesDe(q.data?.items ?? [], e.id), [q.data, e.id]);

  const [vista, setVista] = useVista("empleado-sesiones", "lista");
  const [busca, setBusca] = useState("");
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [inscribir, setInscribir] = useState(false);
  const qTodas = useQuery({ queryKey: CLAVE_SESIONES, queryFn: () => listSesiones({ limit: 1000 }), enabled: inscribir });
  const todas = useMemo(() => qTodas.data?.items ?? [], [qTodas.data]);
  const f = useFiltros({ estatus: [] as string[], tipo: [] as string[], fecha: FECHA_TODOS }, { url: false });
  const v = f.valores;

  const datos = useMemo(
    () =>
      mias.filter(
        (s) =>
          coincide(busca, s.nombre, s.instructor) && enLista(v.estatus, estatusEnSesion(s, e.id)) && enLista(v.tipo, s.tipo) && enFecha(s.fecha_inicio, v.fecha),
      ),
    [mias, busca, v, e.id],
  );

  const cuenta = (pasa: (s: Sesion) => boolean) => mias.filter(pasa).length;
  const controles = (
    <>
      <FiltroChips
        titulo="Estatus" valor={v.estatus} onCambio={(x) => f.poner("estatus", x)}
        opciones={ESTATUS_EN_SESION.map((x) => ({ valor: x, cuenta: cuenta((s) => estatusEnSesion(s, e.id) === x) }))}
      />
      <FiltroChips titulo="Tipo" valor={v.tipo} onCambio={(x) => f.poner("tipo", x)} opciones={TIPOS_SESION.map((t) => ({ valor: t, cuenta: cuenta((s) => s.tipo === t) }))} />
      <FiltroFecha valor={v.fecha} onCambio={(x) => f.poner("fecha", x)} />
    </>
  );

  // "Ver detalle" (tabla y calendario) lleva a la lista con la sesión desplegada, como el diseño.
  const ver = (s: Sesion) => {
    setVista("lista");
    setAbiertas((a) => new Set(a).add(s.id));
  };
  const alternar = (id: string) => setAbiertas((a) => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const columnas = useMemo<ColumnDef<Sesion, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Sesión", accessorFn: (s) => s.nombre, meta: { principal: true },
        cell: ({ row: { original: s } }) => (
          <span className="flex min-w-0 flex-col">
            <span className={cn("truncate font-semibold text-c10-title", s.estatus === "Cancelada" && "text-c10-faint line-through")} title={s.nombre}>{s.nombre}</span>
            <span className="truncate text-xs text-c10-meta">{s.tipo} · {s.modalidad}</span>
          </span>
        ),
      },
      {
        id: "estatus", header: "Estatus", accessorFn: (s) => ESTATUS_EN_SESION.indexOf(estatusEnSesion(s, e.id)),
        cell: ({ row: { original: s } }) => { const x = estatusEnSesion(s, e.id); return <ChipEstado texto={x} tono={TONO_EN_SESION[x]} />; },
      },
      {
        id: "fecha", header: "Fecha", accessorFn: (s) => `${s.fecha_inicio} ${s.hora_inicio ?? ""}`, meta: { minimo: 150 },
        cell: ({ row: { original: s } }) => (
          <span className="flex flex-col gap-px whitespace-nowrap">
            <span className="text-c10-title">{rangoFechas(s)}</span>
            <span className="text-xs tabular-nums text-c10-meta">{horario(s)}</span>
          </span>
        ),
      },
      {
        id: "asistencia", header: "Asistencia", accessorFn: (s) => asistenciaEnSesion(s, e.id).texto,
        cell: ({ row: { original: s } }) => {
          const a = asistenciaEnSesion(s, e.id);
          return <span className={cn("whitespace-nowrap", a.texto === "---" && "text-c10-faint")} title={a.detalle}>{a.texto}</span>;
        },
      },
      {
        id: "calificacion", header: "Calificación", accessorFn: (s) => participanteDe(s, e.id)?.calificacion ?? -1, meta: { derecha: true },
        cell: ({ row: { original: s } }) => { const c = calificacionEnSesion(s, e.id); return <span className={cn("tabular-nums", c === "---" && "text-c10-faint")}>{c}</span>; },
      },
    ],
    [e.id],
  );
  const tabla = useTabla({ datos, columnas, getId: (s) => s.id, porPagina: 25 });

  const filtrando = !!busca.trim() || f.activos;
  const vacio = q.error ? (
    <EstadoVacio
      tipo={tipoVacio({ error: q.error })}
      accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => q.refetch()}>Reintentar</Boton>}
    />
  ) : filtrando ? (
    <EstadoVacio tipo="sin-resultados" texto="No hay sesiones que coincidan con la búsqueda o los filtros." />
  ) : (
    <EstadoVacio tipo="sin-registros" titulo="Sin sesiones" texto="El empleado aún no tiene sesiones registradas." />
  );

  return (
    <>
      {/* Cabecera (diseño: título y KPI; a la derecha filtros, buscador, vistas e Inscribir en sesión). */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
        <div className="flex items-center gap-2.5">
          <h3 className="m-0 text-base font-semibold text-c10-title">Sesiones</h3>
          <ChipKpi n={datos.length} />
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <FiltrosCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
          <Buscador value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar sesión o instructor" className="w-[240px] max-w-full" />
          <SelectorVista vista={vista === "cards" ? "lista" : vista} onCambio={setVista} vistas={["lista", "tabla", "calendario"]} />
          {editable && <Boton icono={<Plus />} onClick={() => setInscribir(true)}>Inscribir en Sesión</Boton>}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {vista === "tabla" && (
          <>
            <Tabla
              tabla={tabla} fijarPrincipal claveAncho="empleado-sesiones" cargando={q.isLoading} vacio={vacio} nombreFila={(s) => s.nombre}
              acciones={(s) => <BotonIcono titulo="Ver detalle" icono={<Eye />} enTabla onClick={() => ver(s)} />}
            />
            <Paginacion tabla={tabla} />
          </>
        )}
        {vista === "calendario" && <CalendarioSesiones sesiones={datos} cargando={q.isLoading} onVer={ver} />}
        {(vista === "lista" || vista === "cards") &&
          (q.isLoading ? (
            <div className="h-[240px] rounded-xl c10-sk" />
          ) : !datos.length ? (
            <div className="rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">{vacio}</div>
          ) : (
            <ListaSesiones sesiones={datos} empleadoId={e.id} abiertas={abiertas} onAlternar={alternar} />
          ))}
      </div>

      {editable && (
        <ModalInscribirEmpleado
          abierto={inscribir} onCerrar={() => setInscribir(false)} e={e} sesiones={sesionesParaInscribir(todas, e.id)} cargando={qTodas.isLoading}
          onInscrito={() => qc.invalidateQueries({ queryKey: CLAVE_SESIONES })}
        />
      )}
    </>
  );
}

/* ---------- Lista de cards: por mes y día, con el detalle desplegable ---------- */

const claveMes = (iso: string) => iso.slice(0, 7);
const textoMes = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

function ListaSesiones({
  sesiones, empleadoId, abiertas, onAlternar,
}: { sesiones: Sesion[]; empleadoId: string; abiertas: Set<string>; onAlternar: (id: string) => void }) {
  const meses = useMemo(() => {
    const m = new Map<string, Map<string, Sesion[]>>();
    for (const s of sesiones) {
      const dias = m.get(claveMes(s.fecha_inicio)) ?? new Map<string, Sesion[]>();
      dias.set(s.fecha_inicio, [...(dias.get(s.fecha_inicio) ?? []), s]);
      m.set(claveMes(s.fecha_inicio), dias);
    }
    return [...m.entries()];
  }, [sesiones]);

  return (
    <div className="flex flex-col gap-5">
      {meses.map(([mes, dias]) => (
        <section key={mes} className="flex flex-col gap-2">
          <h4 className="m-0 text-[13px] font-semibold uppercase tracking-[.05em] text-c10-secondary">{textoMes(mes)}</h4>
          {[...dias.entries()].map(([dia, lista]) => {
            const d = new Date(`${dia}T00:00:00`);
            return (
              <div key={dia} className="flex gap-3">
                <div className="flex w-11 shrink-0 flex-col items-center pt-2.5">
                  <span className="text-[11px] font-medium uppercase text-c10-meta">{SEMANA[d.getDay()]}</span>
                  <span className="text-lg font-semibold tabular-nums text-c10-title">{d.getDate()}</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {lista.map((s) => (
                    <TarjetaSesion key={s.id} s={s} empleadoId={empleadoId} abierta={abiertas.has(s.id)} onAlternar={() => onAlternar(s.id)} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function TarjetaSesion({ s, empleadoId, abierta, onAlternar }: { s: Sesion; empleadoId: string; abierta: boolean; onAlternar: () => void }) {
  const estatus = estatusEnSesion(s, empleadoId);
  const cancelada = s.estatus === "Cancelada";
  const p = participanteDe(s, empleadoId);
  const marcas = marcasDe(s, empleadoId);
  const asistencia = asistenciaEnSesion(s, empleadoId);
  const enlace = urlSegura(s.enlace);
  return (
    <div className="overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card),0_1px_2px_rgba(15,23,42,.05)]">
      <button
        type="button" aria-expanded={abierta} onClick={onAlternar}
        className={cn("flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-c10-panel", abierta && "bg-c10-sunken")}
      >
        <span className={cn("size-2.5 shrink-0 rounded-full", COLOR_TIPO[s.tipo].punto)} aria-hidden />
        <span className="w-[104px] shrink-0 text-[13px] tabular-nums text-c10-secondary">{horario(s)}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn("truncate text-sm font-semibold text-c10-title", cancelada && "text-c10-faint line-through")}>{s.nombre}</span>
          <span className="truncate text-xs text-c10-meta">{[s.tipo, s.modalidad, s.instructor].filter(Boolean).join(" · ")}</span>
        </span>
        <ChipEstado texto={estatus} tono={TONO_EN_SESION[estatus]} />
        <ChevronDown className={cn("size-4 shrink-0 text-c10-meta transition-transform duration-200", abierta && "rotate-180")} aria-hidden />
      </button>
      {abierta && (
        <div className="c10-sl-d flex flex-col gap-4 border-t border-c10-line-card bg-c10-panel p-4">
          <div className="flex flex-wrap gap-1.5">
            <ChipTipoSesion tipo={s.tipo} />
            <ChipModalidad modalidad={s.modalidad} />
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
            <Linea icono={<CalendarDays />} nombre="Fecha y horario" valor={`${rangoFechas(s)} · ${horario(s)}`} />
            {s.instructor && <Linea icono={<UserRound />} nombre="Responsable" valor={s.instructor} />}
            {s.lugar && <Linea icono={<MapPin />} nombre="Lugar" valor={s.lugar} />}
            {s.enlace && (
              <Linea
                icono={<Link2 />} nombre="Enlace"
                valor={enlace ? <a href={enlace} target="_blank" rel="noopener noreferrer" className="text-c10-acc hover:underline">{s.enlace}</a> : s.enlace}
              />
            )}
          </div>
          {cancelada && s.motivo_cancelacion && <p className="m-0 text-[13px] text-c10-secondary">Motivo de cancelación: {s.motivo_cancelacion}</p>}

          {/* Asistencia: una marca por día (el back no guarda hora de entrada ni retardo). */}
          <div className="flex flex-col gap-2 rounded-xl bg-c10-surface p-3.5 shadow-[0_0_0_1px_var(--c10-line-card)]">
            <span className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-secondary">Asistencia</span>
              {asistencia.detalle && <span className="text-xs text-c10-meta">{asistencia.detalle}</span>}
            </span>
            {marcas.length ? (
              <div className="flex flex-wrap gap-1.5">
                {marcas.map(([dia, m]) => (
                  <ChipEstado key={dia} texto={`${fmtFechaCorta(dia)} · ${m === "Asistió" ? "Asistencia" : "Falta"}`} tono={m === "Asistió" ? "success" : "danger"} />
                ))}
              </div>
            ) : (
              <span className="text-[13px] text-c10-meta">{asistencia.texto === "Falta" ? "Sin asistencia registrada" : "Sin asistencia"}</span>
            )}
          </div>

          {!!s.examenes.length && (
            <div className="flex flex-col gap-2 rounded-xl bg-c10-surface p-3.5 shadow-[0_0_0_1px_var(--c10-line-card)]">
              <span className="flex items-center gap-2">
                <GraduationCap className="size-4 text-c10-meta" aria-hidden />
                <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-secondary">Examen</span>
                {p?.resultado && <ChipEstado texto={p.resultado} tono={p.resultado === "Aprobado" ? "success" : "warning"} />}
              </span>
              <span className="flex items-baseline gap-1 tabular-nums">
                <span className="text-xl font-semibold text-c10-title">{p?.calificacion ?? "---"}</span>
                {p?.calificacion != null && <span className="text-xs text-c10-meta">/100</span>}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Inscribir en sesión ---------- */

function ModalInscribirEmpleado({
  abierto, onCerrar, e, sesiones, cargando, onInscrito,
}: { abierto: boolean; onCerrar: () => void; e: EmpleadoContratista; sesiones: Sesion[]; cargando?: boolean; onInscrito: () => unknown }) {
  const [sel, setSel] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [guardando, setGuardando] = useState(false);
  const lista = sesiones.filter((s) => coincide(busca, s.nombre, s.instructor, s.tipo));
  const cerrar = () => {
    if (guardando) return;
    setSel(null);
    setBusca("");
    onCerrar();
  };
  const guardar = async () => {
    const s = sesiones.find((x) => x.id === sel);
    if (!s) return avisar("Elige una sesión", "error");
    setGuardando(true);
    try {
      await inscribirParticipantes(s.id, [e.id]);
      await onInscrito();
      avisar(`Se inscribió a ${e.nombre} en ${s.nombre}`);
      setGuardando(false);
      cerrar();
    } catch (err) {
      avisar(err instanceof Error && err.message ? err.message : "No se pudo inscribir al empleado", "error");
      setGuardando(false);
    }
  };
  return (
    <Modal
      abierto={abierto} onCerrar={cerrar} titulo="Inscribir en Sesión" descripcion={`Elige la sesión para ${e.nombre}.`}
      onGuardar={guardar} etiquetaGuardar="Inscribir" guardando={guardando}
    >
      <div className="flex flex-col gap-3">
        <Buscador value={busca} onChange={(ev) => setBusca(ev.target.value)} placeholder="Buscar sesión o instructor" />
        {cargando ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg c10-sk" />)}
          </div>
        ) : !lista.length ? (
          <EstadoVacio tipo={busca.trim() ? "sin-resultados" : "sin-registros"} titulo="Sin sesiones disponibles" texto="No hay sesiones Programadas o En curso con lugar para este empleado." />
        ) : (
          <div role="radiogroup" aria-label="Sesiones" className="flex flex-col gap-1.5">
            {lista.map((s) => {
              const on = sel === s.id;
              return (
                <button
                  key={s.id} type="button" role="radio" aria-checked={on} onClick={() => setSel(s.id)}
                  className={cn(
                    "flex min-w-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left shadow-[0_0_0_1px_var(--c10-line)] transition-colors",
                    on ? "bg-c10-acc-s shadow-[0_0_0_2px_var(--c10-acc)]" : "hover:bg-c10-panel",
                  )}
                >
                  <span className={cn("size-2.5 shrink-0 rounded-full", COLOR_TIPO[s.tipo].punto)} aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold text-c10-title">{s.nombre}</span>
                    <span className="truncate text-xs text-c10-meta">{s.tipo} · {rangoFechas(s)} · {horario(s)}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-c10-meta">{s.cupo ? `${s.inscritos ?? s.participantes.length} / ${s.cupo}` : "Sin límite"}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
