// ME-05 · Pestaña Contratos del empleado (sin React): textos de la tabla y paso de los
// contratos del back al modal de ligar (F0-15). Ficha: lkf-claude,
// contratistas_me05_empleado_contratos.md. Diseño: plataforma.dc.html, edTCtr (~3999) y su
// lógica (~8332–8355).
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import type { ContratoLigar } from "@/components/contratistas/ligar";
import type { ContratoEmpleado, ContratoParaLigar, EmpresaRef, Id } from "@/types/contratistas";

export const ESTATUS_CONTRATO_EMPLEADO = ["Activo", "Inactivo"] as const;

/**
 * La otra empresa del contrato. Para un empleado de Mi empresa es el cliente; el diseño
 * llena esta columna con el cliente (EMP_CTR.cliente: Ternium, Pemex…).
 */
export const contraparte = (c: { cliente: EmpresaRef; contratista?: EmpresaRef }, miEmpresa?: Id): EmpresaRef =>
  c.contratista && c.cliente.id === miEmpresa ? c.contratista : c.cliente;

export const servicioDe = (c: { servicios?: { nombre: string }[] }) => c.servicios?.map((s) => s.nombre).join(", ") ?? "";

/** "1 de 2 pendientes" (rojo) o "2 de 2" (azul). */
export function textoRequerimientos({ pendientes, total }: ContratoEmpleado["requerimientos"]) {
  return { texto: pendientes ? `${pendientes} de ${total} pendientes` : `${total} de ${total}`, pendiente: pendientes > 0 };
}

const DIA = 864e5;
const hoy = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** "aa-mm-dd a aa-mm-dd"; ámbar si el contrato activo vence en 30 días o menos. */
export function vigenciaContrato(c: ContratoEmpleado) {
  const texto = `${fmtFechaCorta(c.vigencia.inicio) || "---"} a ${fmtFechaCorta(c.vigencia.fin) || "---"}`;
  const fin = c.vigencia.fin ? new Date(`${c.vigencia.fin.slice(0, 10)}T00:00:00`) : null;
  const dias = fin && !Number.isNaN(fin.getTime()) ? Math.round((fin.getTime() - hoy().getTime()) / DIA) : null;
  const activo = c.estatus === "Activo";
  return { texto, color: !activo ? "text-c10-faint" : dias != null && dias >= 0 && dias <= 30 ? "text-amber-700" : "text-c10-title" };
}

/** Contrato del back → opción del modal de ligar (el modal trabaja con nombres de perfil). */
export const aContratoLigar = (c: ContratoParaLigar | ContratoEmpleado, perfiles: string[]): ContratoLigar => ({
  folio: c.folio,
  cliente: c.cliente.razon_social,
  servicio: servicioDe(c),
  nombre: c.objeto,
  perfiles,
});

/** Nombres elegidos en el modal → ids que pide el back. */
export const idsDePerfiles = (nombres: string[], perfiles: { id: Id; nombre: string }[]) =>
  nombres.map((n) => perfiles.find((p) => p.nombre === n)?.id).filter((x): x is Id => !!x);
