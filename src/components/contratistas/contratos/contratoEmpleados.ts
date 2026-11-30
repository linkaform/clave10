// ME-11 · Reglas de la pestaña Empleados del contrato: perfiles que cada empleado
// cubre en el contrato, quién se puede ligar y con qué perfiles (ligar_contrato_empleado
// exige al menos uno de los que pide el contrato).
import type { EmpleadoLigar } from "@/components/contratistas/ligar";
import type { Contrato, EmpleadoContratista, Id, Ref } from "@/types/contratistas";

/** Estados en los que ya no se liga a nadie (como list_contratos_para_ligar del back). */
export const NO_LIGABLE: Contrato["estatus"][] = ["Pausado", "Cancelado", "Vencido"];

/** Perfiles con los que el empleado está en este contrato (un renglón por perfil). */
export const perfilesEnContrato = (c: Contrato, empleadoId: Id): Ref[] =>
  c.empleados.filter((x) => x.empleado.id === empleadoId).map((x) => x.perfil);

/** Sus perfiles que el contrato pide: con ellos se liga. Vacío = no se puede ligar desde aquí. */
export const perfilesParaLigar = (c: Contrato, e: EmpleadoContratista): Id[] => {
  const pide = new Set(c.perfiles.map((p) => p.perfil.id));
  return e.perfiles.filter((p) => pide.has(p.id)).map((p) => p.id);
};

/** Activo, sin veto y disponible para contratos: lo único que el back deja ligar. */
export const ligable = (e: EmpleadoContratista) => e.estatus === "Activo" && !e.vetado && e.disponible_para_contratos;

/** Filas del modal Ligar empleados (F0-15). */
export const filasLigar = (c: Contrato, empleados: EmpleadoContratista[]): EmpleadoLigar[] =>
  empleados.filter(ligable).map((e) => {
    const otros = (e.contratos ?? []).filter((k) => k.id !== c.id);
    return {
      id: e.id,
      nombre: e.nombre,
      nss: e.nss,
      perfiles: e.perfiles.map((p) => p.nombre),
      contratos: otros.map((k) => `#${k.folio}`),
      ligado: c.empleados.some((x) => x.empleado.id === e.id),
    };
  });

/**
 * Antes de ligar: quién no tiene ningún perfil que pida el contrato. El diseño no lo
 * resuelve; se avisa en lugar de inventarle un perfil.
 */
export const sinPerfilDelContrato = (c: Contrato, empleados: EmpleadoContratista[]) =>
  empleados.filter((e) => !perfilesParaLigar(c, e).length);

export const fmtMoneda = (n?: number) =>
  n == null ? undefined : n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
