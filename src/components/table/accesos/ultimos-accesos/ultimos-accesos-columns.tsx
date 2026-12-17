import { ColumnDef } from "@tanstack/react-table";

// Comentario de un movimiento de la bitácora (get_list_last_user_move los
// regresa con tipo_comentario en Title: "Salida" para los de la salida y el
// tipo que mandó el front, p.ej. "Pase", para los de la entrada).
export interface ComentarioAcceso {
  comentario: string;
  tipo_comentario?: string;
}

const ComentariosCell = ({ comentarios }: { comentarios?: ComentarioAcceso[] }) => {
  if (!comentarios?.length) return <span className="text-gray-300">—</span>;
  return (
    <ul className="flex flex-col gap-1 whitespace-normal min-w-[160px] max-w-[260px]">
      {comentarios.map((c, i) => {
        const esSalida = c.tipo_comentario?.toLowerCase() === "salida";
        return (
          <li key={i} className="text-xs leading-snug">
            <span
              className={`mr-1 rounded px-1 py-px text-[10px] font-semibold uppercase ${
                esSalida ? "bg-red-50 text-red-600" : "bg-green-50 text-green-700"
              }`}>
              {esSalida ? "Salida" : "Entrada"}
            </span>
            {c.comentario}
          </li>
        );
      })}
    </ul>
  );
};

export const UltimosAccesosColumns: ColumnDef<any>[] = [
  {
    accessorKey: "visita_a", // Se mantiene la clave principal
    header: "Visitó",
    cell: ({ row }) => (
      <div className="capitalize">
        {row.original.visita_a?.[0]?.nombre || "Desconocido"}
      </div>
    ),
    enableSorting: true,
  },
  {
    accessorKey: "fecha",
    header: "Fecha",
    cell: ({ row }) => (
      <div>{row.getValue("fecha")}</div>
    ),
    enableSorting: true,
  },
  {
    accessorKey: "duration",
    header: "Duración",
    cell: ({ row }) => (
      <div>{row.getValue("duration")}</div>
    ),
    enableSorting: true,
  },
  {
    accessorKey: "comentarios",
    header: "Comentarios",
    cell: ({ row }) => <ComentariosCell comentarios={row.original.comentarios} />,
    enableSorting: false,
  },
];
