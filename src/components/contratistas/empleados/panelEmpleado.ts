// ME-04 · Lógica del detalle del empleado (sin React): pestañas, secciones de Generales,
// renglones de Documentos y textos de Configuraciones. Ficha: lkf-claude,
// contratistas_me04_empleado_detalle.md. Diseño: plataforma.dc.html, emplVals (~8187–8370).
import type {
  CentroEmpleado, CentroEmpleadoInput, DocumentoEmpleadoRenglon, EmpleadoContratista, EmpleadoInput, EstadoCivil, EstatusDocumentoEmpleado, Genero,
  OrigenDocumentoEmpleado, PreferenciasEmpleado, TipoContratoEmpleado,
} from "@/types/contratistas";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { fmtMoneda } from "@/components/contratistas/contratos/contratoEmpleados";
import { LARGO_CURP, LARGO_NSS, LARGO_RFC, etiquetaTipo, type TipoDocumentoEmpleado } from "./altaEmpleado";

/* ---------------- Pestañas ---------------- */

export type TabEmpleado = "generales" | "centros" | "documentos" | "contratos" | "sanciones" | "configuraciones";

/**
 * `centros`: asignados (get_centros_empleado); mientras llega, su centro de trabajo.
 * `contratos` y `sanciones` (ME-05): total de cada lista; Sanciones va en rojo como en el
 * diseño (T de emplVals, ~8257). Sesiones no tiene tarea.
 */
export function tabsEmpleado(
  e: EmpleadoContratista,
  { pendientes, centros, contratos, sanciones }: { pendientes?: number; centros?: number; contratos?: number; sanciones?: number } = {},
) {
  return [
    { k: "generales", etiqueta: "Generales" },
    { k: "centros", etiqueta: "Centros", cuenta: centros ?? (e.centro_trabajo ? 1 : 0) },
    { k: "documentos", etiqueta: "Documentos", ...(pendientes ? { cuenta: pendientes, alerta: true } : {}) },
    { k: "contratos", etiqueta: "Contratos", ...(contratos != null ? { cuenta: contratos } : {}) },
    { k: "sanciones", etiqueta: "Sanciones", ...(sanciones ? { cuenta: sanciones, alerta: true } : {}) },
    { k: "configuraciones", etiqueta: "Configuraciones" },
  ];
}

/* ---------------- Generales ---------------- */

export const GENEROS: Genero[] = ["Femenino", "Masculino"];
export const ESTADOS_CIVILES: EstadoCivil[] = ["Soltero(a)", "Casado(a)", "Viudo(a)", "Unión libre"];
export const TIPOS_CONTRATO: TipoContratoEmpleado[] = ["Permanente", "Eventual", "Planta", "Becario"];

export type SeccionId = "personales" | "perfiles" | "domicilio" | "contratacion";

/** Campo de una sección. Sin `editable` es de solo lectura (catálogo o automático). */
export interface CampoSeccion {
  k: string;
  etiqueta: string;
  valor: string | undefined;
  /** Copiar con toast "Se copió la CURP". */
  copiar?: string;
  editable?: "texto" | "fecha" | "numero" | { opciones: string[] };
  /** Valor crudo para el borrador de edición. */
  crudo?: string;
  /** Marca "IA": documento del que salió el dato. */
  ia?: string;
}

export interface Seccion {
  id: SeccionId;
  titulo: string;
  /** Domicilio y Contratación se pliegan; Datos personales y Perfiles no. */
  plegable: boolean;
  /** Resumen junto al título cuando está plegada. */
  resumen?: string;
  nota?: string;
  campos: CampoSeccion[];
}

const vacio = (v?: string | number | null) => (v == null || v === "" ? undefined : String(v));
const unir = (xs: (string | undefined)[]) => xs.filter(Boolean).join(" · ") || undefined;

export function vacaciones(e: EmpleadoContratista) {
  const d = e.contratacion?.dias_vacaciones;
  if (d) return `${d} días por año`;
  return e.contratacion?.fecha_ingreso ? "Disponibles al cumplir 1 año" : undefined;
}

export function seccionesGenerales(e: EmpleadoContratista): Seccion[] {
  const dom = e.domicilio ?? {};
  const con = e.contratacion ?? {};
  const ia = (k: "curp" | "rfc" | "nss") => (e.ia?.[k] ? etiquetaTipo(e.ia[k] as TipoDocumentoEmpleado) : undefined);
  return [
    {
      id: "personales", titulo: "Datos personales", plegable: false,
      campos: [
        { k: "curp", etiqueta: "CURP", valor: vacio(e.curp), copiar: "la CURP", editable: "texto", crudo: e.curp ?? "", ia: ia("curp") },
        { k: "rfc", etiqueta: "RFC", valor: vacio(e.rfc), copiar: "el RFC", editable: "texto", crudo: e.rfc ?? "", ia: ia("rfc") },
        { k: "nss", etiqueta: "NSS", valor: vacio(e.nss), copiar: "el NSS", editable: "texto", crudo: e.nss ?? "", ia: ia("nss") },
        { k: "fecha_nacimiento", etiqueta: "Fecha de nacimiento", valor: e.fecha_nacimiento ? fmtFecha(e.fecha_nacimiento) : undefined, editable: "fecha", crudo: e.fecha_nacimiento ?? "" },
        { k: "genero", etiqueta: "Sexo", valor: e.genero, editable: { opciones: GENEROS }, crudo: e.genero ?? "" },
        { k: "estado_civil", etiqueta: "Estado civil", valor: e.estado_civil, editable: { opciones: ESTADOS_CIVILES }, crudo: e.estado_civil ?? "" },
        // Correo y teléfono son de la cuenta: solo lectura.
        ...(e.cuenta
          ? [
              { k: "email", etiqueta: "Correo", valor: vacio(e.cuenta.email), copiar: "el correo" },
              { k: "telefono", etiqueta: "Teléfono", valor: vacio(e.cuenta.telefono), copiar: "el teléfono" },
            ]
          : []),
      ],
    },
    {
      id: "perfiles", titulo: "Perfiles de trabajo", plegable: false, campos: [],
      nota: "Los documentos requeridos para este empleado se determinan automáticamente según sus perfiles.",
    },
    {
      // Catálogo de direcciones de la forma: solo lectura.
      id: "domicilio", titulo: "Domicilio", plegable: true,
      resumen: unir([dom.direccion ?? dom.nombre_direccion, dom.estado]),
      campos: [
        { k: "nombre_direccion", etiqueta: "Nombre de la dirección", valor: vacio(dom.nombre_direccion) },
        { k: "direccion", etiqueta: "Calle y número", valor: vacio(dom.direccion) },
        { k: "colonia", etiqueta: "Colonia", valor: vacio(dom.colonia) },
        { k: "estado", etiqueta: "Estado", valor: vacio(dom.estado) },
        { k: "pais", etiqueta: "País", valor: vacio(dom.pais) },
      ],
    },
    {
      id: "contratacion", titulo: "Contratación", plegable: true,
      resumen: unir([con.tipo_contrato, con.antiguedad]),
      nota: "El salario base de cotización debe coincidir con el registrado en el SUA. Cualquier diferencia generará inconsistencias en los reportes ICSOE y SISUB.",
      campos: [
        { k: "compania", etiqueta: "Compañía", valor: vacio(con.compania) },
        { k: "jefe_directo", etiqueta: "Jefe directo", valor: vacio(con.jefe_directo) },
        { k: "tipo_contrato", etiqueta: "Tipo de contrato", valor: con.tipo_contrato, editable: { opciones: TIPOS_CONTRATO }, crudo: con.tipo_contrato ?? "" },
        { k: "registro_patronal", etiqueta: "Registro patronal", valor: vacio(e.registro_patronal), editable: "texto", crudo: e.registro_patronal ?? "" },
        {
          k: "salario_base_cotizacion", etiqueta: "Salario base de cotización", valor: fmtMoneda(e.salario_base_cotizacion), editable: "numero",
          crudo: e.salario_base_cotizacion == null ? "" : String(e.salario_base_cotizacion),
        },
        { k: "alta_imss", etiqueta: "Alta IMSS", valor: e.alta_imss ? fmtFecha(e.alta_imss) : undefined },
        { k: "fecha_ingreso", etiqueta: "Fecha de ingreso", valor: con.fecha_ingreso ? fmtFecha(con.fecha_ingreso) : undefined },
        { k: "antiguedad", etiqueta: "Antigüedad", valor: vacio(con.antiguedad) },
        { k: "vacaciones", etiqueta: "Vacaciones", valor: vacaciones(e) },
      ],
    },
  ];
}

export type Borrador = Record<string, string>;

export const borradorDe = (s: Seccion): Borrador =>
  Object.fromEntries(s.campos.filter((c) => c.editable).map((c) => [c.k, c.crudo ?? ""]));

/** Errores del borrador (el back vuelve a validar, p. ej. CURP única). */
export function erroresSeccion(b: Borrador): Record<string, string> {
  const err: Record<string, string> = {};
  if ("curp" in b) {
    if (!b.curp) err.curp = "La CURP es obligatoria";
    else if (b.curp.length !== LARGO_CURP) err.curp = `La CURP debe tener ${LARGO_CURP} caracteres`;
  }
  if (b.rfc && b.rfc.length !== LARGO_RFC) err.rfc = `El RFC debe tener ${LARGO_RFC} caracteres`;
  if (b.nss && b.nss.length !== LARGO_NSS) err.nss = `El NSS debe tener ${LARGO_NSS} dígitos`;
  if (b.salario_base_cotizacion && !(Number(b.salario_base_cotizacion) >= 0)) err.salario_base_cotizacion = "Escribe un monto válido";
  return err;
}

/** Normaliza lo que se escribe: CURP y RFC en mayúsculas, NSS solo dígitos. */
export function limpiarCampo(k: string, v: string) {
  if (k === "curp") return v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LARGO_CURP);
  if (k === "rfc") return v.toUpperCase().replace(/[^A-ZÑ&0-9]/g, "").slice(0, LARGO_RFC);
  if (k === "nss") return v.replace(/\D/g, "").slice(0, LARGO_NSS);
  if (k === "salario_base_cotizacion") return v.replace(/[^\d.]/g, "");
  return v;
}

/** Solo las llaves que cambiaron, en el formato de update_empleado. */
export function cambiosSeccion(s: Seccion, b: Borrador): Partial<EmpleadoInput> {
  const out: Record<string, unknown> = {};
  for (const c of s.campos) {
    if (!c.editable || !(c.k in b) || (b[c.k] ?? "") === (c.crudo ?? "")) continue;
    const v = b[c.k].trim();
    // Vacío borra el dato: "" (texto, fecha, opción) o null (SBC); undefined no viajaría.
    out[c.k] = c.k === "salario_base_cotizacion" ? (v ? Number(v) : null) : v;
  }
  return out as Partial<EmpleadoInput>;
}

/* ---------------- Centros ---------------- */

/** Predeterminado primero, luego los asignados y al final el resto, por nombre. */
export const ordenCentros = <T extends { nombre: string; asignado: boolean; predeterminado: boolean }>(xs: T[]) =>
  [...xs].sort((a, b) => Number(b.predeterminado) - Number(a.predeterminado) || Number(b.asignado) - Number(a.asignado) || a.nombre.localeCompare(b.nombre, "es"));

/** Lo que se manda a update_centros_empleado: solo los asignados. */
export const centrosInput = (xs: CentroEmpleado[]): CentroEmpleadoInput[] =>
  xs.filter((c) => c.asignado).map((c) => ({ nombre: c.nombre, predeterminado: c.predeterminado, permiso: c.permiso, areas: c.areas_asignadas }));

/* ---------------- Documentos ---------------- */

/** Orden por urgencia (el back ya lo manda así; se respeta al filtrar). */
export const ESTATUS_DOC: EstatusDocumentoEmpleado[] = ["Rechazado", "Vencido", "Por subir", "Por revisar", "Aceptado"];
export const ORIGENES = ["Expediente base", "Perfil", "Contrato"] as const;

export const TONO_DOC: Record<EstatusDocumentoEmpleado, "success" | "info" | "danger" | "warning" | "neutral"> = {
  Aceptado: "success",
  "Por revisar": "info",
  "Por subir": "neutral",
  Rechazado: "danger",
  Vencido: "danger",
};

/** "Carga" = documento subido sin requerimiento: cuenta como Expediente base. */
export const origenFiltro = (o: OrigenDocumentoEmpleado) => (o.tipo === "Carga" ? "Expediente base" : o.tipo);

export const textoOrigen = (o: OrigenDocumentoEmpleado) =>
  o.tipo === "Perfil" ? `Perfil: ${o.nombre}` : o.tipo === "Contrato" ? `Contrato ${o.nombre}` : o.tipo === "Carga" ? "Expediente base" : o.nombre || o.tipo;

export const nombreDoc = (r: DocumentoEmpleadoRenglon) => r.requerimiento?.nombre ?? r.documento?.nombre ?? "Documento";

export const claveDoc = (r: DocumentoEmpleadoRenglon) => `${r.requerimiento?.id ?? "x"}|${r.documento?.id ?? "x"}|${r.periodo?.clave ?? ""}`;

/** Subir: solo Por subir, Vencido o Rechazado. */
export const puedeSubir = (r: DocumentoEmpleadoRenglon) => r.estatus === "Por subir" || r.estatus === "Vencido" || r.estatus === "Rechazado";
/** Eliminar: solo Por revisar. */
export const puedeEliminar = (r: DocumentoEmpleadoRenglon) => r.estatus === "Por revisar" && !!r.documento;

export function vigenciaDoc(r: DocumentoEmpleadoRenglon) {
  if (!r.documento) return { texto: "Sin dato", vacio: true };
  const fin = r.documento.vigencia_fin ?? r.periodo?.vence;
  return fin ? { texto: fmtFecha(fin), vacio: false } : { texto: "Sin vencimiento", vacio: true };
}

export function textoTambien(r: DocumentoEmpleadoRenglon) {
  return r.tambien_lo_requiere.map(textoOrigen);
}

/* ---------------- Configuraciones ---------------- */

export interface Preferencia {
  k: keyof PreferenciasEmpleado;
  etiqueta: string;
  descripcion: string;
  deshabilitada: boolean;
}

export function preferencias(e: EmpleadoContratista): Preferencia[] {
  const vetado = !!e.vetado;
  return [
    {
      k: "disponible_para_contratos", etiqueta: "Disponible para contratos", deshabilitada: vetado,
      descripcion: vetado ? "No disponible mientras el empleado esté vetado." : "Permite asignarlo a contratos y servicios de contratistas.",
    },
    { k: "notificaciones_correo", etiqueta: "Notificaciones por correo", deshabilitada: false, descripcion: "Recibe avisos de documentos por vencer y cambios en sus contratos." },
    { k: "acceso_app", etiqueta: "Acceso a la app móvil", deshabilitada: !e.usuario, descripcion: "Requiere cuenta de Clave 10." },
    { k: "checkin_foto", etiqueta: "Check In con fotografía", deshabilitada: false, descripcion: "Solicita una foto al registrar su entrada." },
  ];
}

export const valorPreferencia = (e: EmpleadoContratista, k: keyof PreferenciasEmpleado) =>
  k === "disponible_para_contratos" ? (e.preferencias?.disponible_para_contratos ?? e.disponible_para_contratos) : !!e.preferencias?.[k];

export const CONSECUENCIAS_VETO = [
  { texto: "No podrá ser asignado a ningún contrato nuevo.", tipo: "no" as const },
  { texto: "No podrá ser asignado a ningún centro de trabajo.", tipo: "no" as const },
  { texto: "Las asignaciones activas no se cancelan automáticamente; deberás revisarlas manualmente.", tipo: "aviso" as const },
];
