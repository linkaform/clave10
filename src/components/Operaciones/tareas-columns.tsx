import { Badge } from "@/components/ui/badge";
import { TareaRow } from "@/lib/tareas-sdk";
import {
  TAREA_PRIORITY_LABELS,
  TAREA_STATUS_LABELS,
} from "@/hooks/Operaciones/useTareasFilters";
import { ColumnDef } from "@tanstack/react-table";
import { Eye, Pencil } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  pendiente: "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100",
  en_proceso: "bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100",
  completada: "bg-green-100 text-green-700 border-green-200 hover:bg-green-100",
  cancelada: "bg-red-100 text-red-700 border-red-200 hover:bg-red-100",
};

const PRIORITY_STYLES: Record<string, string> = {
  baja: "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100",
  media: "bg-yellow-100 text-yellow-700 border-yellow-200 hover:bg-yellow-100",
  alta: "bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-100",
  critica: "bg-red-100 text-red-700 border-red-200 hover:bg-red-100",
};

export const TareaStatusBadge = ({ status }: { status: string }) => (
  <Badge className={STATUS_STYLES[status] ?? STATUS_STYLES.pendiente}>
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

export const TareaOverdueBadge = () => (
  <Badge className="bg-red-600 text-white border-red-600 hover:bg-red-600">
    Vencida
  </Badge>
);

/** Estatus en los que todavía se puede editar y reasignar. */
export const OPEN_TAREA_STATUSES = ["pendiente", "en_proceso"];

/** "2026-12-01" -> "01/12/2026" sin pasar por Date (evita el corrimiento de zona). */
export const formatDay = (value: string | null | undefined) => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
};

interface TareasColumnsHandlers {
  /** Abre el panel. */
  onSelect: (id: string) => void;
  /** Abre el formulario de edición. */
  onEdit: (id: string) => void;
}

// Mismo esquema que users-columns.tsx: las columnas viven aparte de la tabla.
export const getTareasColumns = ({
  onSelect,
  onEdit,
}: TareasColumnsHandlers): ColumnDef<TareaRow>[] => [
  {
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
  },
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
      <span className="inline-flex items-center gap-1.5">
        {formatDay(row.original.due_date) || "—"}
        {row.original.overdue && <TareaOverdueBadge />}
      </span>
    ),
  },
  {
    accessorKey: "priority",
    header: "Prioridad",
    cell: ({ row }) => <TareaPriorityBadge priority={row.original.priority} />,
  },
  {
    accessorKey: "status",
    header: "Estatus",
    cell: ({ row }) => <TareaStatusBadge status={row.original.status} />,
  },
];
