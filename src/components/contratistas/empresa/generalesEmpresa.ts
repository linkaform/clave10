// Reglas de Generales de una empresa (R-05 y Mi empresa, ME-01): contactos
// visibles, textos del REPSE y del acta. Diseño: plataforma.dc.html, empIsGen (~2457)
// y empresaVals (~8476).
import type { Contacto, Empresa, Repse } from "@/types/contratistas";
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import { plural } from "@/components/contratistas/contratos/contratosLista";

export const TIPO_PERSONA: Record<Empresa["tipo_persona"], string> = {
  moral: "Persona moral",
  fisica: "Persona física",
};

/**
 * Contactos que se muestran. En el detalle de un cliente/contratista solo va el
 * representante legal (empresaVals, `cts` con `CR`); en Mi empresa, todos.
 */
export const contactosVisibles = (contactos: Contacto[], soloRepresentante: boolean): Contacto[] =>
  soloRepresentante ? contactos.filter((c) => c.rol === "Representante legal").slice(0, 1) : contactos;

/**
 * Vigencia del REPSE: rango, cuánto falta y el aviso si está por vencer o vencido.
 * `propia` (Mi empresa, ME-01) usa los textos del diseño: "N meses restantes" y "Tu registro…".
 */
export function vigenciaRepse(r: Repse, propia = false) {
  const dias = r.dias_restantes;
  const rango = r.inicio ? `${fmtFechaCorta(r.inicio)} – ${fmtFechaCorta(r.fin)}` : `Hasta ${fmtFechaCorta(r.fin)}`;
  const pct = r.transcurrido_pct === undefined ? null : Math.min(100, Math.max(0, Math.round(r.transcurrido_pct)));
  if (propia) {
    const meses = dias === undefined ? 0 : Math.floor(dias / 30.44);
    const resta =
      dias === undefined ? null
        : dias < 0 ? `Venció hace ${plural(-dias, "día", "días")}`
          : meses <= 1 ? (dias === 1 ? "1 día restante" : `${dias} días restantes`)
            : `${meses} meses restantes`;
    const aviso =
      r.estatus === "Vencido"
        ? `Tu registro REPSE venció el ${fmtFechaCorta(r.fin)}. Solicita la renovación en la plataforma de la STPS; sin registro vigente no podrás prestar servicios especializados.`
        : r.estatus === "Por vencer"
          ? `Tu registro REPSE vence el ${fmtFechaCorta(r.fin)}. Solicita la renovación en la plataforma de la STPS antes de esa fecha; sin registro vigente no podrás prestar servicios especializados.`
          : null;
    return { rango, resta, aviso, pct };
  }
  const resta =
    dias === undefined ? null : dias < 0 ? `Venció hace ${plural(-dias, "día", "días")}` : `Restan ${plural(dias, "día", "días")}`;
  const aviso =
    r.estatus === "Vencido"
      ? "El registro REPSE está vencido: no puede celebrar contratos de servicios especializados hasta renovarlo."
      : r.estatus === "Por vencer"
        ? `El registro REPSE vence el ${fmtFechaCorta(r.fin)}. La renovación debe tramitarse antes de esa fecha.`
        : null;
  return { rango, resta, aviso, pct };
}

/** Filas del acta constitutiva (vacío = no se ha cargado). */
export const datosActa = (a: Empresa["acta"]): { k: string; v: string }[] =>
  a
    ? [
        { k: "Número de escritura", v: a.num_escritura },
        { k: "Fecha de protocolización", v: a.fecha_protocolizacion ? fmtFechaCorta(a.fecha_protocolizacion) : "" },
        { k: "Notario", v: a.notario },
        { k: "Número de notaría", v: a.num_notaria },
        { k: "Entidad", v: a.entidad },
      ]
    : [];
