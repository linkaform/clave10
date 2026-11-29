  import { AddRondinModal } from "@/components/modals/add-rondin";
  import { ColumnDef } from "@tanstack/react-table";
  import { Checkbox } from "@/components/ui/checkbox";
  import { MAX_BORRADO_LOTE } from "@/hooks/Rondines/useEliminarRondinesLote";
  import { Eye, Pencil, Trash, Play, Pause } from "lucide-react";

  export interface Recorrido {
    _id: string;
    folio: string;
    recurrencia: string;
    asignado_a?: string;
    checkpoints: number;
    nombre_del_rondin: string;
    ubicacion: string;
    duracion_estimada?: string;
    duracion_esperada_rondin?: string;
    fecha_hora_programada: string;
    cada_cuantos_dias_se_repite?: string;
    areas: any[];
    areas_name?: string[];
    estatus_rondin?: string;
    estatus_recorrido?: string;
    dag_id: string;
    id_grupo?: string | null;
    se_repite_cada?: string;
    fecha_final_rondin?: string;
    tipo_rondin?: string;
    que_dias_de_la_semana?: string[];
    accion_recurrencia?: string;
    ubicacion_geolocation?: { latitude: number; longitude: number };
    fecha_inicio_rondin?: string;
    programar_anticipacion?: string;
    tiempo_para_ejecutar_tarea_expresado_en?: string;
    sucede_recurrencia?: string[];
    grupo_asignado?: string;
    cantidad_de_puntos?: number;
    images_data?: {
      nombre_area: string;
      geolocation_area: { latitude: number; longitude: number };
      id: string;
      foto_area: { file_name: string; file_url: string; file_path?: string }[];
    }[];
    map_data?: {
      nombre_area: string;
      geolocation_area: { latitude: number; longitude: number };
      id: string;
      foto_area: { file_name: string; file_url: string; file_path?: string }[];
    }[];
    tipo_asignacion?: string;
    empleados_asignado?: string[];
    roles?: string[];
    en_que_semana_sucede?: string;
    tiempo_para_ejecutar_tarea?: number;
    duracion_promedio?: any;
    la_recurrencia_cuenta_con_fecha_final?: string;
  }

  type TipoAsignacion = "responsable_en_turno" | "persona_especifica" | "grupo";

  const TIPO_ASIGNACION_LABEL: Record<TipoAsignacion, string> = {
    responsable_en_turno: "Responsable en turno",
    persona_especifica: "Persona específica",
    grupo: "Grupo",
  };

  // Los recorridos viejos no guardaron el tipo: se deduce de lo que tengan asignado.
  const getTipoAsignacion = (r: Recorrido): TipoAsignacion => {
    if (r.tipo_asignacion === "grupo" || r.tipo_asignacion === "persona_especifica" || r.tipo_asignacion === "responsable_en_turno") {
      return r.tipo_asignacion;
    }
    if (r.grupo_asignado) return "grupo";
    if (r.roles?.length) return "responsable_en_turno";
    if (r.empleados_asignado?.length) return "persona_especifica";
    return "responsable_en_turno";
  };

  const RECURRENCIA_LABEL: Record<string, string> = {
    diario: "Por Día",
    semana: "Semanal",
    mes: "Mensual",
    configurable: "Configurable",
  };

  export const getRecorridosColumns = (
    onEliminarClick: (rondin: Recorrido) => void,
    handleVerRondin: (rondin: Recorrido) => void,
    handlePlayPause?: (rondin: Recorrido, paused: boolean) => void
  ): ColumnDef<Recorrido>[] => [
    {
      id: "select",
      header: ({ table }) => {
        const filas = table.getRowModel().rows;
        const tope = filas.slice(0, MAX_BORRADO_LOTE);
        const seleccionadas = table.getSelectedRowModel().rows.length;
        const todas = tope.length > 0 && seleccionadas === tope.length;
        return (
          <Checkbox
            checked={todas || (seleccionadas > 0 && "indeterminate")}
            onCheckedChange={(value) =>
              table.setRowSelection(
                value ? Object.fromEntries(tope.map((r) => [r.id, true])) : {},
              )
            }
            aria-label="Seleccionar todos"
            title={filas.length > MAX_BORRADO_LOTE ? `Máximo ${MAX_BORRADO_LOTE} a la vez` : "Seleccionar todos"}
          />
        );
      },
      cell: ({ row, table }) => {
        const tope = table.getSelectedRowModel().rows.length >= MAX_BORRADO_LOTE;
        return (
          <Checkbox
            checked={row.getIsSelected()}
            disabled={!row.getIsSelected() && tope}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Seleccionar recorrido"
            title={!row.getIsSelected() && tope ? `Máximo ${MAX_BORRADO_LOTE} a la vez` : undefined}
          />
        );
      },
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: "options",
      header: "Opciones",
      cell: ({ row }) => {
        const estatus = row.original.estatus_rondin?.toLowerCase();
        const isCorriendo = estatus === "corriendo";
        const isPausado = estatus === "pausado";
        const showPlayPause = isCorriendo || isPausado;

        return (
          <div className="flex space-x-2 items-center">
            <div className="cursor-pointer" onClick={() => handleVerRondin(row.original)} title="Ver Rondin">
              <Eye className="w-5 h-5" />
            </div>
            <AddRondinModal
              title="Editar Rondín"
              mode="edit"
              rondinData={row.original}
              rondinId={row.original._id}
              folio={row.original.folio}>
              <div className="cursor-pointer" title="Editar Rondin">
                <Pencil className="w-5 h-5" />
              </div>
            </AddRondinModal>

            {handlePlayPause && showPlayPause && (
              isCorriendo ? (
                <div
                  className="cursor-pointer text-yellow-500 hover:text-yellow-700 transition-colors"
                  title="Pausar Rondín"
                  onClick={() => handlePlayPause(row.original, true)}>
                  <Pause className="w-5 h-5" />
                </div>
              ) : (
                <div
                  className="cursor-pointer text-green-500 hover:text-green-700 transition-colors"
                  title="Reanudar Rondín"
                  onClick={() => handlePlayPause(row.original, false)}>
                  <Play className="w-5 h-5" />
                </div>
              )
            )}

            <div className="cursor-pointer" title="Eliminar Rondin" onClick={() => onEliminarClick(row.original)}>
              <Trash className="w-5 h-5" />
            </div>
          </div>
        );
      },
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: "folio",
      header: "Folio",
      cell: ({ row }) => (
        <div className="capitalize">{row.getValue("folio")}</div>
      ),
      enableSorting: true,
    },
    {
      accessorKey: "nombre_del_rondin",
      header: "Nombre del recorrido",
      cell: ({ row }) => <div>{row.getValue("nombre_del_rondin")}</div>,
      enableSorting: true,
    },
    {
      accessorKey: "estatus_rondin",
      header: "Estatus",
      cell: ({ row }) => {
        const estatus = row.getValue("estatus_rondin") as string;
        const statusStyles: Record<string, string> = {
          corriendo: "bg-green-100 text-green-700 border border-green-200",
          pausado:   "bg-yellow-50 text-yellow-700 border border-yellow-200",
          cancelado: "bg-red-50 text-red-700 border border-red-200",
          cerrado:   "bg-slate-50 text-slate-500 border border-slate-200",
          programado:"bg-purple-50 text-purple-700 border border-purple-200",
        };
        const style = statusStyles[estatus?.toLowerCase()] ?? "bg-slate-50 text-slate-500 border border-slate-200";
        return (
          <span className={`inline-flex items-center px-2.5  rounded-full text-xs font-semibold ${style} capitalize`}>
            {estatus}
          </span>
        );
      },
      enableSorting: true,
    },
    {
      // Es la misma recurrencia que se ve en el detalle (se_repite_cada).
      // "sucede_recurrencia" es solo el detalle interno (dia_de_la_semana, dia_del_mes).
      accessorKey: "se_repite_cada",
      header: "Recurrencia",
      cell: ({ row }) => {
        const valor = row.original.se_repite_cada;
        return (
          <div className="flex flex-wrap gap-1">
            {!valor ? (
              <span className="text-slate-400">—</span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-xs font-medium border border-blue-100">
                {RECURRENCIA_LABEL[valor] ?? valor.replace(/_/g, " ")}
              </span>
            )}
          </div>
        );
      },
      enableSorting: true,
    },
    {
      id: "tipo_asignacion",
      accessorKey: "tipo_asignacion",
      header: "Tipo de asignación",
      cell: ({ row }) => (
        <span className="px-2 py-0.5 rounded-full bg-gray-50 text-gray-600 text-xs font-medium border border-gray-100">
          {TIPO_ASIGNACION_LABEL[getTipoAsignacion(row.original)]}
        </span>
      ),
      enableSorting: true,
    },
    {
      accessorKey: "asignado_a",
      header: "Asignado a",
      cell: ({ row }) => {
        const r = row.original;
        const tipo = getTipoAsignacion(r);
        const unicos = (v?: string[]) => Array.from(new Set((v ?? []).filter(Boolean)));
        // persona -> nombre de la persona, grupo -> nombre del grupo,
        // responsable en turno -> los roles configurados (si los hay)
        const items =
          tipo === "persona_especifica" ? unicos(r.empleados_asignado)
          : tipo === "grupo" ? unicos(r.grupo_asignado ? [r.grupo_asignado] : [])
          : unicos(r.roles);
        const style =
          tipo === "grupo" ? "bg-indigo-50 text-indigo-600 border-indigo-100"
          : tipo === "persona_especifica" ? "bg-purple-50 text-purple-600 border-purple-100"
          : "bg-amber-50 text-amber-700 border-amber-100";

        if (items.length === 0) {
          return <span className="text-slate-400">—</span>;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {items.map((e, i) => (
              <span key={i} className={`px-2 py-0.5 rounded-full text-xs font-medium border capitalize ${style}`}>
                {e}
              </span>
            ))}
          </div>
        );
      },
      enableSorting: true,
    },{
      accessorKey: "checkpoints",
      header: "Checkpoints",
      cell: ({ row }) => (
        <div className="flex justify-start">
          <span className="px-2 py-.5 rounded-full bg-blue-50 text-blue-600 text-xs font-semibold border border-blue-100">
            {row.getValue("checkpoints")}
          </span>
        </div>
      ),
      enableSorting: true,
    },

    {
      accessorKey: "duracion_estimada",
      header: "Duracion",
      cell: ({ row }) => (
        <div className="capitalize">{row.getValue("duracion_estimada")}</div>
      ),
      enableSorting: true,
    },
    {
      accessorKey: "tipo_rondin",
      header: "Tipo",
      cell: ({ row }) => <div className="uppercase">{row.getValue("tipo_rondin")}</div>,
      enableSorting: true,
    },
  ];