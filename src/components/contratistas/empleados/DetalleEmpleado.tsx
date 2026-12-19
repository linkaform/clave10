"use client";
// Detalle del empleado en solo lectura, en el panel lateral (F0-07). Mi empresa abre el
// detalle con pestañas (ME-04, PanelEmpleado); este queda para dentro de un contrato
// (ME-11), donde suma la tarjeta "En este contrato".
import { ChipEstado, ChipFolio } from "@/components/contratistas/ui";
import { Dato, Datos, PanelDetalle, TarjetaPanel } from "@/components/contratistas/panel";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { fmtMoneda } from "@/components/contratistas/contratos/contratoEmpleados";
import type { Contrato, EmpleadoContratista } from "@/types/contratistas";
import { nombreContrato } from "./empleados";
import type { TabEmpleado } from "./panelEmpleado";

export interface EmpleadoAbierto {
  e: EmpleadoContratista;
  enTabla: boolean;
  /** Pestaña con la que abre el detalle con pestañas (la barra de cumplimiento abre Documentos). */
  tab?: TabEmpleado;
}

export function DetalleEmpleado({ abierto, contrato, onCerrar }: { abierto: EmpleadoAbierto | null; contrato?: Contrato; onCerrar: () => void }) {
  const e = abierto?.e;
  const enContrato = e && contrato ? contrato.empleados.filter((x) => x.empleado.id === e.id) : [];
  return (
    <PanelDetalle
      abierto={!!abierto} onCerrar={onCerrar} etiqueta="Detalle del empleado" enTabla={abierto?.enTabla} soloLectura
      titulo={e?.nombre ?? ""}
      chips={e && <><ChipEstado texto={e.estatus} tono={e.estatus === "Activo" ? "success" : "neutral"} />{e.folio && <ChipFolio folio={e.folio} />}</>}
    >
      {e && (
        <div className="flex flex-col gap-4">
          <TarjetaPanel titulo="Generales">
            <Datos>
              <Dato nombre="CURP">{e.curp}</Dato>
              <Dato nombre="RFC">{e.rfc}</Dato>
              <Dato nombre="NSS">{e.nss}</Dato>
              <Dato nombre="Puesto">{e.puesto}</Dato>
              <Dato nombre="Centro de trabajo">{e.centro_trabajo?.nombre}</Dato>
              <Dato nombre="Usuario">{e.usuario?.username}</Dato>
              {!contrato && <Dato nombre="Perfiles">{e.perfiles.map((p) => p.nombre).join(", ") || undefined}</Dato>}
            </Datos>
          </TarjetaPanel>
          <TarjetaPanel titulo="Seguridad social">
            <Datos>
              <Dato nombre="Registro patronal">{e.registro_patronal}</Dato>
              <Dato nombre="SBC">{fmtMoneda(e.salario_base_cotizacion)}</Dato>
              <Dato nombre="Alta IMSS">{e.alta_imss ? fmtFecha(e.alta_imss) : undefined}</Dato>
            </Datos>
          </TarjetaPanel>
          {contrato ? (
            <TarjetaPanel titulo={`En este contrato · #${contrato.folio}`}>
              <Datos>
                <Dato nombre="Perfiles">{enContrato.map((x) => x.perfil.nombre).join(", ") || undefined}</Dato>
                <Dato nombre="Ligado desde">{enContrato[0] ? fmtFecha(enContrato.map((x) => x.fecha_alta).sort()[0]) : undefined}</Dato>
                <Dato nombre="Ubicación">{enContrato.find((x) => x.ubicacion)?.ubicacion?.nombre}</Dato>
                <Dato nombre="Cumplimiento">{e.cumplimiento_pct == null ? "Sin requerimientos" : `${e.cumplimiento_pct}%`}</Dato>
              </Datos>
            </TarjetaPanel>
          ) : (
            <TarjetaPanel titulo="Contratos">
              <Datos>
                <Dato nombre="Ligado a">{e.contratos?.length ? e.contratos.map(nombreContrato).join(", ") : "Sin contratos asignados. El empleado está libre."}</Dato>
                <Dato nombre="Cumplimiento">{e.cumplimiento_pct == null ? "Sin requerimientos" : `${e.cumplimiento_pct}%`}</Dato>
              </Datos>
            </TarjetaPanel>
          )}
        </div>
      )}
    </PanelDetalle>
  );
}
