// ME-08 · Activos de Mi empresa: claves de consulta, textos y tonos compartidos por la
// lista, el panel y los formularios.
import type { Activo, EstatusMantenimiento, PrioridadMantenimiento } from "@/types/contratistas";
import type { Tono } from "@/components/contratistas/ui";

export const CLAVE_ACTIVOS = ["contratistas", "activos"];

export const CLASES = ["Vehículo", "Equipo", "Herramienta"] as const;
export const DISPONIBILIDAD = ["Disponible", "No disponible"] as const;
export const ESTADOS = ["Activo", "Inactivo"] as const;
export const INVENTARIOS = ["Único", "Stock"] as const;
export const PRIORIDADES: PrioridadMantenimiento[] = ["Alta", "Media", "Baja"];
export const ESTATUS_MANT: EstatusMantenimiento[] = ["Abierta", "En proceso", "Cerrada"];

export const disponibilidad = (a: Activo) => (a.disponible && a.estado === "Activo" ? "Disponible" : "No disponible");

export const TONO_MANT: Record<EstatusMantenimiento, Tono> = { Abierta: "info", "En proceso": "warning", Cerrada: "success" };

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 });
export const fmtCosto = (n: number | null | undefined) => (n == null ? null : MXN.format(n));

export const fmtLectura = (valor: number | null | undefined, unidad: string) =>
  valor == null ? null : `${new Intl.NumberFormat("es-MX").format(valor)} ${unidad}`;

/** "Marca Modelo" o null. */
export const marcaModelo = (a: Pick<Activo, "marca" | "modelo">) => [a.marca, a.modelo].filter(Boolean).join(" ") || null;

/** "Ubicación · Área" o null. */
export const ubicacionArea = (a: Pick<Activo, "ubicacion" | "area">) => [a.ubicacion, a.area].filter(Boolean).join(" · ") || null;

export const inventarioTexto = (a: Pick<Activo, "inventario" | "cantidad">) =>
  a.inventario === "Stock" ? `Stock · ${a.cantidad ?? 0} ${a.cantidad === 1 ? "pieza" : "piezas"}` : "Único";

/** CSV de "Exportar Activos". */
export function csvActivos(lista: Activo[]) {
  const enc = ["Folio", "Activo", "Tipo", "Estado", "Concesionado", "Ubicación", "Área", "Asignado a", "Inventario", "Adquisición", "Costo", "Último mantenimiento"];
  const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
  const filas = lista.map((a) => [
    a.folio, a.nombre, a.clase, a.estado, disponibilidad(a), a.ubicacion, a.area, a.asignado?.nombre, inventarioTexto(a), a.adquisicion, a.costo, a.ultimo_mantenimiento,
  ]);
  return [enc, ...filas].map((f) => f.map(esc).join(",")).join("\n");
}
