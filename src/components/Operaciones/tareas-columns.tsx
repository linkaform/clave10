import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/components/ScriptLogs/ScriptLogsTable";
import { CLASE_TIPO_TAREA } from "@/components/modals/add-accion-correctiva";
import { TareaRow } from "@/lib/tareas-sdk";
import {
  TAREA_PRIORITY_LABELS,
  TAREA_STATUS_LABELS,
  TAREA_TYPE_LABELS,
} from "@/hooks/Operaciones/useTareasFilters";
import { ColumnDef } from "@tanstack/react-table";
import { Eye, Pencil } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  asignada: "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100",
  en_progreso: "bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100",
  en_espera: "bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100",
  completada: "bg-green-100 text-green-700 border-green-200 hover:bg-green-100",
  descartada: "bg-red-100 text-red-700 border-red-200 hover:bg-red-100",
};

const PRIORITY_STYLES: Record<string, string> = {
  baja: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100",
  media: "bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-100",
  alta: "bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-100",
  critica: "bg-red-100 text-red-700 border-red-200 hover:bg-red-100",
};

export const TareaStatusBadge = ({ status }: { status: string }) => (
  <Badge className={STATUS_STYLES[status] ?? STATUS_STYLES.asignada}>
    {TAREA_STATUS_LABELS[status] ?? (status || "—")}
  </Badge>
);

export const TareaPriorityBadge = ({ priority }: { priority: string }) =>
  priority ? (
    <Badge className={PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.baja}>
      {TAREA_PRIORITY_LABELS[priority] ?? priority}
    </Badge>
  ) : (
    <span className="text-slate-400">—</span>
  );

// Los colores de cada tipo son los del modal de acciones de Incidencias (CLASE_TIPO_TAREA,
// hechos "para las tablas y el detalle"); las solicitudes (spec 013) suman los suyos.
const CLASE_TIPO_SOLICITUD: Record<string, string> = {
  investigacion: "bg-amber-50 text-amber-700",
  otro: "bg-slate-100 text-slate-600",
  analisis_zona: "bg-teal-50 text-teal-700",
  analisis_carretero: "bg-cyan-50 text-cyan-700",
};

export const TareaTypeBadge = ({ type }: { type: string }) => (
  <Badge
    variant="outline"
    className={`border-transparent ${CLASE_TIPO_TAREA[type] ?? CLASE_TIPO_SOLICITUD[type] ?? CLASE_TIPO_TAREA.tarea}`}
  >
    {TAREA_TYPE_LABELS[type] ?? (type || "—")}
  </Badge>
);

export const TareaOverdueBadge = () => (
  <Badge className="bg-red-600 text-white border-red-600 hover:bg-red-600">
    Vencida
  </Badge>
);

/** Estatus en los que todavía se puede editar y reasignar. */
export const OPEN_TAREA_STATUSES = ["asignada", "en_progreso", "en_espera"];

/** "2026-12-01" -> "01/12/2026" sin pasar por Date (evita el corrimiento de zona). */
export const formatDay = (value: string | null | undefined) => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
};

/** "2026-12-18 14:30:00" -> "18/12/2026 14:30"; sin hora, solo el día. No pasa por Date: las fechas de la tarea son de la zona del usuario y Date las correría. */
export const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return value;
  const day = `${m[3]}/${m[2]}/${m[1]}`;
  return m[4] ? `${day} ${m[4]}:${m[5]}` : day;
};

/** Fecha compromiso con su hora. Una sin hora vence al terminar el día (23:59:59) y se muestra solo con el día. */
export const formatDueDate = (value: string | null | undefined) =>
  value && value.slice(11, 19) === "23:59:59" ? formatDay(value) : formatDateTime(value);

/** 90061 -> "1 d 1 h": como mucho dos unidades, igual que el texto de los eventos. */
export const formatPausa = (seconds: number) => {
  const parts = [
    [Math.floor(seconds / 86400), "d"],
    [Math.floor((seconds % 86400) / 3600), "h"],
    [Math.floor((seconds % 3600) / 60), "min"],
  ]
    .filter(([n]) => n)
    .map(([n, unit]) => `${n} ${unit}`);
  return parts.slice(0, 2).join(" ") || `${Math.floor(seconds % 60)} s`;
};

interface TareasColumnsHandlers {
  /** Abre el panel. */
  onSelect: (id: string) => void;
  /** Abre el formulario de edición. */
  onEdit: (id: string) => void;
}

// Las columnas que la lista de Tareas y la de Solicitudes comparten.
const optionsColumn = ({ onSelect, onEdit }: TareasColumnsHandlers): ColumnDef<TareaRow> => ({
  id: "options",
  header: "Opciones",
  cell: ({ row }) => (
    <div className="flex items-center gap-3">
      <button
        type="button"
        title="Ver detalle"
        data-tarea-eye
        className="text-slate-500 hover:text-blue-600"
        onClick={() => onSelect(row.original.id)}
      >
        <Eye className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Editar"
        data-tarea-eye
        className="text-slate-500 hover:text-blue-600"
        onClick={() => onEdit(row.original.id)}
      >
        <Pencil className="w-4 h-4" />
      </button>
    </div>
  ),
  enableSorting: false,
  enableHiding: false,
});

const statusColumn: ColumnDef<TareaRow> = {
  // Una tarea En espera muestra, bajo el badge, cuándo se vuelve a revisar.
  accessorKey: "status",
  header: "Estatus",
  cell: ({ row }) => (
    <div className="flex flex-col items-start gap-1">
      <TareaStatusBadge status={row.original.status} />
      {row.original.status === "en_espera" && row.original.next_review && (
        <span className="text-[11px] leading-none text-slate-500">
          Revisión {formatDay(row.original.next_review)}
        </span>
      )}
    </div>
  ),
};

// Operaciones > Solicitudes (spec operaciones-013): Folio, Tipo, Oficina, Resumen, Solicitante,
// Responsable, Estatus y Creada. El resumen es el título que arma el sistema con los datos.
export const getSolicitudesColumns = (
  handlers: TareasColumnsHandlers,
): ColumnDef<TareaRow>[] => [
  optionsColumn(handlers),
  { accessorKey: "folio", header: "Folio" },
  {
    accessorKey: "type",
    header: "Tipo",
    cell: ({ row }) => <TareaTypeBadge type={row.original.type} />,
  },
  {
    id: "office",
    header: "Oficina",
    cell: ({ row }) => row.original.location || "—",
  },
  { accessorKey: "title", header: "Resumen" },
  {
    id: "created_by",
    header: "Solicitante",
    cell: ({ row }) => row.original.created_by?.name || "—",
  },
  {
    id: "responsible",
    header: "Responsable",
    cell: ({ row }) => row.original.responsible?.name || "—",
  },
  statusColumn,
  {
    id: "created_at",
    header: "Creada",
    cell: ({ row }) => (row.original.created_at ? formatDate(row.original.created_at) : "—"),
  },
];

// Mismo esquema que users-columns.tsx: las columnas viven aparte de la tabla.
export const getTareasColumns = (
  handlers: TareasColumnsHandlers,
): ColumnDef<TareaRow>[] => [
  optionsColumn(handlers),
  { accessorKey: "folio", header: "Folio" },
  { accessorKey: "title", header: "Título" },
  {
    id: "responsible",
    header: "Responsable",
    cell: ({ row }) => row.original.responsible?.name || "—",
  },
  {
    id: "created_by",
    header: "Creador",
    cell: ({ row }) => row.original.created_by?.name || "—",
  },
  {
    accessorKey: "due_date",
    header: "Fecha compromiso",
    cell: ({ row }) => (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {formatDueDate(row.original.due_date) || "—"}
        {row.original.overdue && <TareaOverdueBadge />}
      </span>
    ),
  },
  {
    accessorKey: "priority",
    header: "Prioridad",
    cell: ({ row }) => <TareaPriorityBadge priority={row.original.priority} />,
  },
  statusColumn,
  // Tipo, Lugar y Especialidad van al final: las columnas de la 001 conservan su lugar y, en
  // pantallas angostas con el panel de filtros abierto, siguen a la vista (la tabla se desplaza).
  {
    accessorKey: "type",
    header: "Tipo",
    cell: ({ row }) => <TareaTypeBadge type={row.original.type} />,
  },
  {
    // Ubicación y, debajo, el área si la tarea trae una.
    id: "place",
    header: "Lugar",
    cell: ({ row }) =>
      row.original.location ? (
        <div className="leading-tight">
          <div>{row.original.location}</div>
          {row.original.area && <div className="text-slate-500">{row.original.area}</div>}
        </div>
      ) : (
        "—"
      ),
  },
  {
    id: "specialty",
    header: "Especialidad",
    cell: ({ row }) => row.original.specialty || "—",
  },
];
