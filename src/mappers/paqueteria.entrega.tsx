import Image from "next/image";
import { CalendarDays, Camera, PenLine, User } from "lucide-react";
import { DetailsListItem } from "@/types/bitacoras";

type Archivo = { file_url?: string; file_name?: string };

const urls = (valor: unknown): string[] =>
  Array.isArray(valor)
    ? (valor as Archivo[]).map((f) => f?.file_url ?? "").filter(Boolean)
    : [];

// Miniaturas que abren la imagen completa en otra pestaña. Va dentro del <p> del
// detalle del modal, así que solo usa elementos en línea (span, a, img).
function Miniaturas({ imagenes, firma }: { imagenes: string[]; firma?: boolean }) {
  return (
    <span className="flex flex-wrap gap-2">
      {imagenes.map((src, i) => (
        <a
          key={src + i}
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="block overflow-hidden rounded-lg border border-slate-200 bg-white hover:border-blue-400"
        >
          <Image
            src={src}
            alt={firma ? "Firma de entrega" : "Fotografía de la entrega"}
            width={firma ? 160 : 96}
            height={firma ? 40 : 96}
            className={firma ? "h-10 w-40 object-contain" : "h-24 w-24 object-cover"}
          />
        </a>
      ))}
    </span>
  );
}

/**
 * Detalle de la entrega para el modal de un paquete. Si ya se entregó: fecha,
 * a quién, la foto de la identificación y la firma (estas dos solo si existen).
 * Si no, se conserva "No entregado" / "Pendiente".
 */
export function detallesEntrega(raw: any): DetailsListItem[] {
  const entregado = raw?.estatus_paqueteria?.toLowerCase() === "entregado";
  if (!entregado) {
    return [
      { icon: <CalendarDays className="h-3 w-3" />, label: "Fecha entregado", value: raw?.fecha_entregado_paqueteria || "No entregado" },
      { icon: <User className="h-3 w-3" />, label: "Entregado a", value: raw?.entregado_a_paqueteria || "Pendiente" },
    ];
  }
  const fotos = urls(raw?.fotografia_entrega_paqueteria);
  const firmas = urls(raw?.firma_entrega_paqueteria);
  return [
    { icon: <CalendarDays className="h-3 w-3" />, label: "Fecha entregado", value: raw?.fecha_entregado_paqueteria },
    { icon: <User className="h-3 w-3" />, label: "Entregado a", value: raw?.entregado_a_paqueteria },
    ...(fotos.length
      ? [{ icon: <Camera className="h-3 w-3" />, label: "Fotografía de la entrega", value: <Miniaturas imagenes={fotos} /> }]
      : []),
    ...(firmas.length
      ? [{ icon: <PenLine className="h-3 w-3" />, label: "Firma de entrega", value: <Miniaturas imagenes={firmas} firma /> }]
      : []),
  ];
}
