"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { InspeccionRecordContent, tipoLabelCorto } from "@/components/transportista/InspeccionRecordModal";
import { useGetInspeccionRecord } from "@/hooks/useGetInspeccionRecord";
import type { MaterialVisita, VisitaTransportista } from "@/hooks/useGetVisitTransportista";
import { Chip, ETIQUETA, Fotos } from "../shared/drawer/piezas";
import { plural } from "../shared/formato";
import { SegTabs } from "../shared/ui";
import { AMBAR, ROJO, VERDE, cantidad, conDiferencias } from "../../reporte_accesos/lib/paneles";

// Una inspección del panel: una pestaña por unidad (tractor, remolques) y el mismo contenido que se
// ve en la bitácora de transportistas
export const Inspeccion = ({ registros }: { registros: VisitaTransportista["inspecciones"] }) => {
  const [i, setI] = useState("0");
  const { url = "", tipo } = registros[+i] ?? registros[0];
  const { data } = useGetInspeccionRecord(url, tipo);
  const puntos = data?.secciones.flatMap(s => s.campos).flatMap(c => (c.value.kind === "bool" ? [c.value.value] : [])) ?? [], no = puntos.filter(v => !v).length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 empty:hidden">
        {registros.length > 1 && <div className="max-w-full overflow-x-auto"><SegTabs label="Unidad" value={i} onChange={setI} options={registros.map((r, k) => ({ value: String(k), label: tipoLabelCorto(r.tipo) }))} /></div>}
        {puntos.length > 0 && <Chip {...(no ? ROJO : VERDE)}>{no ? `${no} ${no === 1 ? "punto" : "puntos"} con No` : "Todo en Sí"}</Chip>}
      </div>
      <InspeccionRecordContent url={url} tipo={tipo} />
    </div>
  );
};

const datosLote = (m: MaterialVisita): [string, string, string?][] => [
  ["Esperada", cantidad(m.cantidad)], ["Empaque", m.desglose.map(d => `${cantidad(d.cantidad)} ${d.tipo_unidad_empaque ?? ""}`).join(" → ") || "---"], ["Total", cantidad(m.desglose[m.desglose.length - 1]?.cantidad_acumulada ?? m.cantidad)],
  ["Cantidad física", cantidad(m.cantidad_fisica)], ["Buenas", cantidad(m.cantidad_buena), VERDE.fg],
  ["Dañadas", cantidad(m.cantidad_danada), Number(m.cantidad_danada) ? ROJO.fg : undefined], ["Faltantes", cantidad(m.cantidad_faltante), Number(m.cantidad_faltante) ? AMBAR.fg : undefined],
];

// Inspección de materiales: un renglón plegable por lote
export const Materiales = ({ materiales }: { materiales: MaterialVisita[] }) => (
  <div className="flex flex-col divide-y divide-c10-sunken">
    {materiales.map((m, i) => {
      const mal = conDiferencias(m);
      return (
        <details key={i} className="group py-3">
          <summary className="flex cursor-pointer list-none flex-col gap-[3px] [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <b className="min-w-0 flex-1 text-sm font-semibold text-c10-title">{[m.lote && `Lote ${m.lote}`, m.producto].filter(Boolean).join(" · ") || `Material ${i + 1}`}</b>
              <Chip {...(mal ? AMBAR : VERDE)}>{mal ? "Con diferencias" : "Completo"}</Chip>
              <ChevronDown size={18} aria-hidden="true" className="flex-none text-c10-meta transition-transform duration-200 group-open:rotate-180" />
            </span>
            <span className="text-xs text-c10-secondary">{cantidad(m.cantidad)} esperadas · {plural(Number(m.cantidad_danada) || 0, "dañada", "dañadas")} · {plural(Number(m.cantidad_faltante) || 0, "faltante", "faltantes")}</span>
          </summary>
          <div className="mt-2 flex flex-col gap-3.5 rounded-xl bg-c10-panel p-4">
            <div className="grid grid-cols-4 gap-x-4 gap-y-3.5 max-sm:grid-cols-2">
              {datosLote(m).map(([t, v, col]) => (
                <div key={t} className="flex min-w-0 flex-col gap-1">
                  <span className={ETIQUETA}>{t}</span>
                  <span className="text-sm font-medium tabular-nums text-c10-title [overflow-wrap:anywhere]" style={{ color: col }}>{v}</span>
                </div>
              ))}
            </div>
            {(m.evidencia.length > 0 || m.comentario) && <span className={ETIQUETA}>Evidencia y comentario</span>}
            {m.evidencia.length > 0 && <Fotos fotos={m.evidencia.map(f => ({ src: f.file_url }))} />}
            {m.comentario && <p className="m-0 text-sm text-c10-title">{m.comentario}</p>}
          </div>
        </details>
      );
    })}
  </div>
);
