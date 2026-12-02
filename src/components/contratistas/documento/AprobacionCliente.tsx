"use client";
// MX-02 · Aprobación por cliente: un documento lo aprueban todos los clientes con quien
// se compartió ("2 de 3 aprobaron"). Lo usan el popover de las matrices (ME-07, MX-01)
// y el panel del documento (F0-13).
// Ficha: lkf-claude, contratistas_mx02_aprobacion_cliente.md. Diseño: plataforma.dc.html,
// ccRqTipApr (~2870) y su lógica APR / aprSum / aprFg (~5934). Datos: MX-02-B
// (aprobaciones y resumen_aprobacion del documento).
import { useQuery } from "@tanstack/react-query";
import { Building2, CircleCheck, CircleX, Clock } from "lucide-react";
import { getDocumento } from "@/services/contratistas/documentos";
import type { DecisionAprobacion, Documento, ResumenAprobacion } from "@/types/contratistas";
import { fmtFechaHora } from "./formato";

/** "2 de 3 aprobaron" / "1 de 1 aprobó". */
export const textoResumenAprobacion = (r: ResumenAprobacion) =>
  `${r.aprobados} de ${r.total} ${r.aprobados === 1 ? "aprobó" : "aprobaron"}`;

/** Verde si todos aprobaron, rojo si alguno rechazó, ámbar en otro caso. */
export const tonoResumenAprobacion = (r: ResumenAprobacion) =>
  r.total > 0 && r.aprobados === r.total ? "text-green-700" : r.rechazados > 0 ? "text-red-700" : "text-amber-700";

const DECISION: Record<DecisionAprobacion, { icono: typeof CircleCheck; color: string; texto: string }> = {
  Aprobado: { icono: CircleCheck, color: "text-green-600", texto: "Aprobó" },
  Rechazado: { icono: CircleX, color: "text-red-600", texto: "Rechazó" },
  Pendiente: { icono: Clock, color: "text-c10-faint", texto: "Pendiente de revisión" },
};

export function AprobacionCliente({ documento: d, conTitulo = true }: { documento: Documento; conTitulo?: boolean }) {
  const r = d.resumen_aprobacion;
  return (
    <section className="flex flex-col gap-2.5">
      {conTitulo && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] font-medium uppercase tracking-[.05em] text-c10-faint">Aprobación por cliente</span>
          {r.total > 0 && <span className={`whitespace-nowrap text-xs font-semibold tabular-nums ${tonoResumenAprobacion(r)}`}>{textoResumenAprobacion(r)}</span>}
        </div>
      )}
      {d.compartido_con.length === 0 ? (
        <span className="text-sm text-c10-faint">No se ha compartido con ningún cliente</span>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {d.compartido_con.map((c) => {
            const a = d.aprobaciones.find((x) => x.cliente.id === c.id);
            const dec = DECISION[a?.decision ?? "Pendiente"];
            const Icono = dec.icono;
            const quien = a && a.decision !== "Pendiente" ? [a.revisor, a.fecha && fmtFechaHora(a.fecha)].filter(Boolean).join(" · ") : "";
            return (
              <li key={c.id} className="flex min-w-0 items-start gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-c10-sunken text-c10-label">
                  <Building2 className="size-3.5" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[13px] font-medium text-c10-title">{c.nombre}</span>
                  <span className={`flex min-w-0 items-center gap-1 text-xs ${dec.color}`}>
                    <Icono className="size-3.5 shrink-0" aria-hidden />
                    <span className="shrink-0 font-medium">{dec.texto}</span>
                    {quien && <span className="truncate text-c10-meta">{quien}</span>}
                  </span>
                  {a?.decision === "Rechazado" && a.motivo && <span className="text-xs text-c10-meta">{a.motivo}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Para el popover de las matrices: carga el documento completo (aprobaciones) al abrir la pestaña. */
export function AprobacionDeDocumento({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["contratistas", "documento", id], queryFn: () => getDocumento(id) });
  if (q.isLoading) return <span className="text-sm text-c10-meta">Cargando…</span>;
  if (!q.data) return <span className="text-sm text-red-700">No se pudo cargar la aprobación</span>;
  return <AprobacionCliente documento={q.data} />;
}
