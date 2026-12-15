// R-04 · Reglas de la lista única Clientes/Contratistas: bandas de cumplimiento,
// texto y color del REPSE, y búsqueda. Diseño: plataforma.dc.html, ctrVals (~5991).
import type { Direccion, RelacionFila } from "@/types/contratistas";
import { coincide } from "@/components/contratistas/filtros";
import type { Lado } from "@/lib/contratistas/contexto";
import { fmtFecha } from "@/components/contratistas/documento/formato";

export const ESTATUS_RELACION = ["Activo", "Inactivo"] as const;

/** Bandas del filtro de cumplimiento (mismo semáforo que BarraCumplimiento). */
export const BANDAS = ["90% o más", "51% a 89%", "50% o menos", "Sin requerimientos"] as const;
export type Banda = (typeof BANDAS)[number];

/** null = sin requerimientos que apliquen (no es 0% ni 100%). */
export const pctDe = (r: RelacionFila) => (r.cumplimiento_pct == null ? null : Math.round(r.cumplimiento_pct));

export const bandaDe = (r: RelacionFila): Banda => {
  const v = pctDe(r);
  if (v == null) return "Sin requerimientos";
  return v >= 90 ? "90% o más" : v > 50 ? "51% a 89%" : "50% o menos";
};

export const direccionDe = (lado: Lado | null): Direccion => (lado === "cli" ? "clientes" : "contratistas");

/** En el diseño el color cambia antes que el estatus del back: ámbar con menos de 90 días. */
const DIAS_AVISO = 90;

/** "Vigente hasta 20/12/2026" / "Venció …" con su color; null = sin REPSE. */
export const vigenciaRepse = (r: RelacionFila) => {
  const rp = r.repse;
  if (!rp || rp.estatus === "Sin REPSE" || !rp.folio || !rp.fin) return null;
  const vencido = rp.dias_restantes < 0;
  return {
    folio: rp.folio,
    texto: `${vencido ? "Venció" : "Vigente hasta"} ${fmtFecha(rp.fin)}`,
    color: vencido ? "text-red-600" : rp.dias_restantes < DIAS_AVISO ? "text-amber-700" : "text-c10-faint",
  };
};

/** Búsqueda de cabecera: razón social, RFC, folio REPSE y representante legal. */
export const enBusqueda = (q: string, r: RelacionFila) =>
  coincide(q, r.contraparte.razon_social, r.contraparte.rfc, r.repse?.folio, r.representante?.nombre);
