"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import {
  Ban,
  CheckCircle2,
  Flag,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  UserRoundCog,
} from "lucide-react";
import { formatDate } from "@/components/ScriptLogs/ScriptLogsTable";
import {
  TareaComment,
  TareaDetail,
  TareaEventDetails,
  TareaOption,
} from "@/lib/tareas-sdk";
import { useTareaOptions } from "@/hooks/Operaciones/useTareas";
import {
  TAREA_STATUS_LABELS,
  TAREA_TYPE_LABELS,
} from "@/hooks/Operaciones/useTareasFilters";
import { formatDay, formatPausa } from "./tareas-columns";

// Historial de la tarea (misma línea de tiempo que el de Incidencias). Sale de los
// renglones del sistema del grupo Comentarios: los de la 002 traen su evento y su
// detalle (se arma el texto con ellos), los de la 001 solo su texto.

/** "2026-10-02 02:47:31" -> "2026-10-02 02:47" */
export const fechaCorta = (f?: string) =>
  (f || "").replace(/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}):\d{2}.*$/, "$1") || "-";

/** Etiqueta de una opción (motivo de espera, de descarte...); si ya no existe, el valor tal cual. */
export const labelOf = (
  list: TareaOption[] | undefined,
  value: string | null | undefined,
) => (list ?? []).find((o) => o.value === value)?.label ?? value ?? "";

// Nombre en pantalla de cada campo que deja el evento `editada` (los mismos del back).
const CAMPO_EDITADO: Record<string, string> = {
  title: "Título",
  description: "Descripción",
  root_cause: "Causa raíz",
  type: "Tipo",
  priority: "Prioridad",
  due_date: "Fecha compromiso",
  location: "Ubicación",
  area: "Área",
  specialty: "Especialidad",
  photos: "Fotos",
  evidences: "Evidencias",
  // Datos propios de una solicitud (spec 013).
  occurrence_state: "Estado de ocurrencia",
  claim: "Siniestro",
  affected: "Afectado",
  origin_state: "Estado origen",
  destination_state: "Estado destino",
  trip_start: "Fecha inicio de viaje",
  trip_end: "Fecha término de viaje",
  trip_reason: "Motivo de viaje",
};

interface Visual {
  icono: LucideIcon;
  clase: string;
}

const VISUAL: Record<string, Visual> = {
  creada: { icono: Flag, clase: "bg-red-50 text-red-600" },
  iniciada: { icono: Play, clase: "bg-blue-50 text-blue-600" },
  pausada: { icono: Pause, clase: "bg-amber-50 text-amber-600" },
  reanudada: { icono: RotateCcw, clase: "bg-blue-50 text-blue-600" },
  completada: { icono: CheckCircle2, clase: "bg-green-50 text-green-600" },
  descartada: { icono: Ban, clase: "bg-red-50 text-red-600" },
  reasignada: { icono: UserRoundCog, clase: "bg-amber-50 text-amber-600" },
  editada: { icono: Pencil, clase: "bg-slate-100 text-slate-600" },
  // Renglones de la 001, sin evento.
  estatus: { icono: RefreshCw, clase: "bg-blue-50 text-blue-600" },
  responsable: { icono: UserRoundCog, clase: "bg-amber-50 text-amber-600" },
};

interface Evento {
  clave: string;
  titulo: string;
  /** Renglones de detalle bajo el título. */
  detalle: string[];
  antes?: string;
  despues?: string;
  usuario: string;
  fecha: string;
}

interface Contexto {
  waitReasons?: TareaOption[];
  discardReasons?: TareaOption[];
  /** Los tipos de solicitud de la cuenta (get_tarea_options). */
  requestTypes?: Set<string>;
  tarea: TareaDetail;
}

const detalleDe = <K extends keyof TareaEventDetails>(c: TareaComment) =>
  (c.detail ?? {}) as Partial<TareaEventDetails[K]>;

const compacto = (lineas: (string | false | null | undefined)[]) =>
  lineas.filter((l): l is string => !!l);

const eventoDe = (c: TareaComment, ctx: Contexto): Evento => {
  const base = { usuario: c.author, fecha: c.date };
  switch (c.event) {
    case "creada": {
      const d = detalleDe<"creada">(c);
      return {
        ...base,
        clave: "creada",
        // Una solicitud (spec 013) no es "una tarea" para quien la pidió.
        titulo: d.tipo && ctx.requestTypes?.has(d.tipo) ? "Se creó la solicitud" : "Se creó la tarea",
        detalle: compacto([
          d.tipo && `Tipo: ${TAREA_TYPE_LABELS[d.tipo] ?? d.tipo}`,
          d.responsable?.name && `Responsable: ${d.responsable.name}`,
        ]),
      };
    }
    case "iniciada":
      return { ...base, clave: "iniciada", titulo: "Tarea iniciada", detalle: [] };
    case "pausada": {
      const d = detalleDe<"pausada">(c);
      return {
        ...base,
        clave: "pausada",
        titulo: "Tarea en espera",
        detalle: compacto([
          d.motivo && `Motivo: ${labelOf(ctx.waitReasons, d.motivo)}`,
          d.proxima_revision && `Próxima revisión: ${formatDay(d.proxima_revision)}`,
        ]),
      };
    }
    case "reanudada": {
      const d = detalleDe<"reanudada">(c);
      return {
        ...base,
        clave: "reanudada",
        titulo: "Tarea reanudada",
        detalle: compacto([
          typeof d.segundos_pausada === "number" &&
            `Estuvo en espera ${formatPausa(d.segundos_pausada)}`,
        ]),
      };
    }
    case "completada": {
      const d = detalleDe<"completada">(c);
      const fotos = d.fotos ?? 0;
      const archivos = d.archivos ?? 0;
      return {
        ...base,
        clave: "completada",
        titulo: "Tarea completada",
        detalle: compacto([
          fotos
            ? `${fotos} foto${fotos === 1 ? "" : "s"} de cierre`
            : !archivos && "Sin fotos de cierre",
          archivos > 0 && `${archivos} archivo${archivos === 1 ? "" : "s"} de cierre (informe)`,
        ]),
      };
    }
    case "descartada": {
      const d = detalleDe<"descartada">(c);
      return {
        ...base,
        clave: "descartada",
        titulo: "Tarea descartada",
        // La justificación vive en la tarea, no en el detalle del evento; una descartada es final: hay una sola.
        detalle: compacto([
          d.motivo && `Motivo: ${labelOf(ctx.discardReasons, d.motivo)}`,
          ctx.tarea.discard_justification &&
            `Justificación: ${ctx.tarea.discard_justification}`,
        ]),
      };
    }
    case "reasignada": {
      const d = detalleDe<"reasignada">(c);
      return {
        ...base,
        clave: "reasignada",
        titulo: "Tarea reasignada",
        detalle: compacto([
          d.estatus && `Quedó ${TAREA_STATUS_LABELS[d.estatus] ?? d.estatus}`,
        ]),
        antes: d.de?.name || "sin responsable",
        despues: d.a?.name,
      };
    }
    case "editada": {
      const d = detalleDe<"editada">(c);
      return {
        ...base,
        clave: "editada",
        titulo: "Tarea editada",
        detalle: d.campos?.length
          ? [`Cambió: ${d.campos.map((k) => CAMPO_EDITADO[k] ?? k).join(", ")}`]
          : [],
      };
    }
    default: {
      // Renglones de la 001 ("Estatus: A → B", "Responsable: A → B") y eventos que el panel no conoce.
      const m = c.text.match(/^(Estatus|Responsable):\s*(.*?)\s*→\s*(.*)$/);
      const clave = m?.[1] === "Responsable" ? "responsable" : "estatus";
      return {
        ...base,
        clave,
        titulo: c.event
          ? c.text
          : clave === "responsable"
            ? "Cambio de responsable"
            : "Cambio de estatus",
        detalle: [],
        antes: m?.[2],
        despues: m?.[3],
      };
    }
  }
};

const historialDe = (t: TareaDetail, ctx: Contexto): Evento[] => [
  // Lo más nuevo arriba; el alta al final.
  ...t.comments
    .filter((c) => c.system)
    .map((c) => eventoDe(c, ctx))
    .reverse(),
  // Las tareas de la 001 no tienen evento `creada`: el alta sale de la fecha de creación del registro.
  ...(t.comments.some((c) => c.system && c.event === "creada")
    ? []
    : [
        {
          clave: "creada",
          titulo: "Se creó la tarea",
          detalle: [],
          usuario: t.created_by?.name ?? "",
          fecha: t.created_at ? formatDate(t.created_at) : "",
        },
      ]),
];

export function Historial({ tarea }: { tarea: TareaDetail }) {
  const { data: options } = useTareaOptions();
  const eventos = historialDe(tarea, {
    waitReasons: options?.wait_reasons,
    discardReasons: options?.discard_reasons,
    requestTypes: new Set((options?.types ?? []).filter((x) => x.request).map((x) => x.value)),
    tarea,
  });
  return (
    <LineaDeTiempo
      titulo="Historial de cambios"
      descripcion="Cada acción de la tarea: estatus, pausas, responsable y cambios."
      eventos={eventos}
    />
  );
}

/** Línea de tiempo sin datos propios: también la usa el detalle de transportistas. */
export function LineaDeTiempo({ titulo, descripcion, eventos }: { titulo: string; descripcion: string; eventos: Evento[] }) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-4 flex items-baseline gap-2">
        <h3 className="text-sm font-semibold text-slate-700">{titulo}</h3>
        <span className="text-xs text-slate-500">{descripcion}</span>
      </div>
      <ol>
        {eventos.map((e, i) => {
          const { icono: Icono, clase } = VISUAL[e.clave] ?? VISUAL.estatus;
          const ultimo = i === eventos.length - 1;
          return (
            <li key={i} className="relative pl-11">
              {!ultimo && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-slate-200" />}
              <span className={`absolute left-0 top-2 flex h-8 w-8 items-center justify-center rounded-full ${clase}`}>
                <Icono className="h-4 w-4" />
              </span>
              <div className="pb-5 pt-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-slate-900">{e.titulo}</span>
                  <span className="text-xs text-slate-500">{fechaCorta(e.fecha)}</span>
                </div>
                {e.usuario && <p className="text-xs text-slate-500">{e.usuario}</p>}
                {e.detalle.map((linea, j) => (
                  <p key={j} className="mt-0.5 break-words whitespace-pre-wrap text-sm text-slate-700">
                    {linea}
                  </p>
                ))}
                {(e.antes || e.despues) && (
                  <p className="mt-1 break-words text-sm">
                    <span className="text-slate-400 line-through">{e.antes || "vacío"}</span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="text-slate-900">{e.despues || "vacío"}</span>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
