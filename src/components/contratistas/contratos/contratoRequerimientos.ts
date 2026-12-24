// ME-11 · Reglas de la pestaña Requerimientos del contrato. Las filas salen del motor
// (list_cumplimiento, ME-15): una por requerimiento × sujeto × periodo. Se cruzan con el
// documento (archivo, versiones, comentarios), el mapeo del contrato (ME-13) y los
// perfiles / equipos del contrato. Aquí no se recalcula el estado: se traduce.
import type { Tono } from "@/components/contratistas/ui";
import { decididoPorIA } from "@/components/contratistas/documento/formato";
import type {
  Contrato, CumplimientoFila, Documento, DocumentoInput, EmpleadoContratista, EstadoCumplimiento, FilaMapeo, Id, Ref,
  Requerimiento,
} from "@/types/contratistas";
import type { AnalisisIA } from "@/types/contratistas/uploader";

export type Seccion = "Empresa" | "Persona" | "Equipo";
export const SECCIONES: { k: Seccion; etiqueta: string }[] = [
  { k: "Empresa", etiqueta: "Empresa" },
  { k: "Persona", etiqueta: "Empleados" },
  { k: "Equipo", etiqueta: "Activos" },
];

export type EstatusRequerimiento = "Aceptado" | "Por revisar" | "Por subir" | "Rechazado" | "Vencido";
export const ESTATUS: EstatusRequerimiento[] = ["Aceptado", "Por revisar", "Por subir", "Rechazado", "Vencido"];
export const TONO_ESTATUS: Record<EstatusRequerimiento, Tono> = {
  Aceptado: "success",
  "Por revisar": "info",
  "Por subir": "neutral",
  Rechazado: "danger",
  Vencido: "warning",
};
/** Lo que cuenta la insignia roja de cada sub-pestaña. */
export const POR_ATENDER: EstatusRequerimiento[] = ["Por subir", "Rechazado", "Vencido"];
/** Orden del diseño: lo pendiente arriba. */
const ORDEN: Record<EstatusRequerimiento, number> = { "Por subir": 0, "Por revisar": 1, Rechazado: 2, Vencido: 3, Aceptado: 4 };

export const TIPOS: Record<Seccion, string[]> = {
  Empresa: [],
  Persona: ["Documento", "Examen", "Inspección", "Capacitación"],
  Equipo: ["Documento", "Inspección"],
};
export const CATEGORIAS = ["Vehículo", "Equipo", "Herramienta"];
export const MAPEADO = "Mapeado";
export const SIN_MAPEAR = "Sin mapear";

/**
 * Estado del motor → estatus de la tabla. "En plazo" todavía no vence pero no hay
 * archivo: se muestra Por subir. Lo futuro y lo que no aplica no entra.
 */
export const ESTATUS_DE: Partial<Record<EstadoCumplimiento, EstatusRequerimiento>> = {
  Cumplido: "Aceptado",
  "En ceros": "Aceptado",
  "Por revisar": "Por revisar",
  "Por subir": "Por subir",
  "En plazo": "Por subir",
  Rechazado: "Rechazado",
  Vencido: "Vencido",
};

export interface FilaRequerimiento {
  /** id de la fila del motor */
  id: Id;
  seccion: Seccion;
  requerimiento: Ref;
  tipo: string;
  /** "2026-10" en periódicos; null en únicos. */
  periodo: string | null;
  /** Periodo completo para subir el documento de ese periodo. */
  rango?: { clave: string; inicio: string; fin: string };
  estatus: EstatusRequerimiento;
  /** Empleado o equipo (en Empresa, la razón social del contratista). */
  sujeto: Ref;
  /** "NSS …" o la clase del equipo. */
  sujetoSub?: string;
  /** Perfiles del empleado en el contrato o clase del equipo. */
  grupo?: string;
  documento: Documento | null;
  /**
   * La fila cumple con lo aprobado antes, pero `documento` es uno más nuevo que el
   * cliente no ha aprobado: así va el nuevo.
   */
  nuevo?: "Por revisar" | "Rechazado";
  /** Con `nuevo`, si es otra versión del mismo documento: la aprobada que sigue contando. */
  previa?: Documento["aprobaciones"][number]["previa"];
  /** Fila homologada del mapeo (ME-13) para este requerimiento. */
  mapeo: FilaMapeo | null;
  /** Recién subido: se pinta Por revisar mientras el motor (del cliente) registra la fila. */
  optimista?: boolean;
}

export function armarFilas({
  c, filas, documentos, requerimientos, mapeo, empleados,
}: {
  c: Contrato;
  filas: CumplimientoFila[];
  documentos: Documento[];
  requerimientos: Requerimiento[];
  mapeo: FilaMapeo[];
  empleados: EmpleadoContratista[];
}): FilaRequerimiento[] {
  const docs = new Map(documentos.map((d) => [d.id, d]));
  const tipos = new Map(requerimientos.map((r) => [r.id, r.tipo as string]));
  const nss = new Map(empleados.map((e) => [e.id, e.nss]));
  const homologado = new Map(mapeo.filter((m) => m.requerimiento).map((m) => [m.requerimiento!.id, m]));
  const perfiles = (id: Id) => c.empleados.filter((x) => x.empleado.id === id).map((x) => x.perfil.nombre).join(", ");
  // El sujeto es el activo ligado o, si aún no hay ninguno, el tipo de activo.
  const clase = (id: Id) => {
    const tipo = c.activos?.find((x) => x.activo.id === id)?.equipo.id ?? id;
    return c.equipos.find((q) => q.equipo.id === tipo)?.clase;
  };

  const out: FilaRequerimiento[] = [];
  for (const f of filas) {
    const estatus = ESTATUS_DE[f.estado];
    if (!estatus) continue;
    const s = f.sujeto;
    const seccion = s.tipo as Seccion;
    const sujeto: Ref = s.empleado ?? s.equipo ?? s.empresa;
    const grupo = seccion === "Persona" ? perfiles(sujeto.id) : seccion === "Equipo" ? clase(sujeto.id) : undefined;
    const n = seccion === "Persona" ? nss.get(sujeto.id) : undefined;
    const documento = (f.documento && docs.get(f.documento)) || null;
    out.push({
      id: f.id,
      seccion,
      requerimiento: f.requerimiento,
      tipo: tipos.get(f.requerimiento.id) ?? "Documento",
      periodo: f.periodo.clave === "unico" ? null : f.periodo.clave,
      rango: f.periodo.clave === "unico" ? undefined : { clave: f.periodo.clave, inicio: f.periodo.inicio, fin: f.periodo.fin },
      estatus,
      sujeto,
      sujetoSub: n ? `NSS ${n}` : seccion === "Equipo" ? grupo : undefined,
      grupo: grupo || undefined,
      documento,
      nuevo: estadoDelNuevo(estatus, documento, c.cliente.id),
      previa: documento?.aprobaciones.find((a) => a.cliente.id === c.cliente.id)?.previa,
      mapeo: homologado.get(f.requerimiento.id) ?? null,
    });
  }
  return ordenar(out);
}

/** Cómo va el documento nuevo de una fila que sigue cumpliendo con lo aprobado antes. */
function estadoDelNuevo(estatus: EstatusRequerimiento, d: Documento | null, clienteId: Id): FilaRequerimiento["nuevo"] {
  if (estatus !== "Aceptado" || !d) return undefined;
  const decision = d.aprobaciones.find((a) => a.cliente.id === clienteId)?.decision;
  return decision === "Pendiente" ? "Por revisar" : decision === "Rechazado" ? "Rechazado" : undefined;
}

export const ordenar = (filas: FilaRequerimiento[]) =>
  filas
    .map((f, i) => [f, i] as const)
    .sort(([a, i], [b, j]) => ORDEN[a.nuevo ?? a.estatus] - ORDEN[b.nuevo ?? b.estatus] || i - j)
    .map(([f]) => f);

/* ---------- Subidas recién hechas (contrato espejo) ---------- */

/**
 * En el contrato espejo la fila la recalcula y la manda el cliente (~25 s): mientras
 * tanto el motor sigue diciendo Por subir. Se guarda lo subido por id de fila y se pinta
 * Por revisar hasta que el motor lo alcance o pase el plazo.
 */
export interface Subida {
  doc: Documento;
  hasta: number;
  /** No es una subida: el cliente lo acaba de aprobar o rechazar. Trae el estatus que tenía la fila. */
  antes?: EstatusRequerimiento;
}
export const PLAZO_SUBIDA_MS = 90_000;
export const CONSULTA_SUBIDA_MS = 5_000;

/** Con muchos contratos el motor tarda en alcanzar la decisión. */
export const PLAZO_DECISION_MS = 180_000;

/** Sigue esperando: el motor aún no refleja la subida o la decisión y no venció el plazo. */
export const subidaPendiente = (f: FilaRequerimiento | undefined, s: Subida, ahora: number) =>
  !!f && (s.antes ? f.estatus === s.antes && f.documento?.id === s.doc.id : POR_ATENDER.includes(f.estatus)) && ahora < s.hasta;

export function conSubidas(filas: FilaRequerimiento[], subidas: Record<Id, Subida>, ahora: number): FilaRequerimiento[] {
  let cambio = false;
  const out = filas.map((f) => {
    const s = subidas[f.id];
    if (!s || !subidaPendiente(f, s, ahora)) return f;
    cambio = true;
    return { ...f, estatus: s.antes ? (s.doc.estatus as EstatusRequerimiento) : ("Por revisar" as const), documento: s.doc, nuevo: undefined, optimista: true };
  });
  return cambio ? ordenar(out) : filas;
}

/** Para el filtro: una fila Aceptada con un archivo nuevo sale también con el estatus del nuevo. */
export const tieneEstatus = (f: FilaRequerimiento, e: string) => f.estatus === e || f.nuevo === e;

export const porAtender = (filas: FilaRequerimiento[], seccion: Seccion) =>
  filas.filter((f) => f.seccion === seccion && POR_ATENDER.includes(f.estatus)).length;

export const mapeoDe = (f: FilaRequerimiento) => (f.mapeo ? MAPEADO : SIN_MAPEAR);

/* ---------- Acciones por fila: habilitada o el motivo (tooltip) ---------- */

export type Permiso = { ok: true } | { ok: false; motivo: string };
const si: Permiso = { ok: true };
const no = (motivo: string): Permiso => ({ ok: false, motivo });

export const puedeVer = (f: FilaRequerimiento): Permiso => (f.documento ? si : no("Todavía no hay archivo"));

export const puedeSubir = (f: FilaRequerimiento, somosContratista: boolean): Permiso => {
  if (!somosContratista) return no("Solo el contratista sube sus documentos");
  if (!POR_ATENDER.includes(f.estatus) && f.nuevo !== "Rechazado") return no(`El documento está ${f.estatus}: no hace falta subir otro`);
  return si;
};

/**
 * Revisar: solo Por revisar y solo el cliente que aún no decide, o lo que decidió su IA
 * (una persona puede cambiarlo). Mismo criterio que puedeRevisar de F0-13.
 */
export const puedeRevisarFila = (f: FilaRequerimiento): Permiso => {
  if (f.documento?.mi_decision !== undefined && decididoPorIA(f.documento)) return si;
  if (f.estatus !== "Por revisar" && f.nuevo !== "Por revisar") return no("Solo se revisan documentos Por revisar");
  if (!f.documento || f.documento.mi_decision !== "Pendiente") return no("Solo el cliente revisa documentos Por revisar");
  return si;
};

/**
 * Eliminar: solo Por revisar y solo el dueño. El diseño pide conservar las versiones
 * anteriores, pero delete_documento borra el documento completo: con versiones
 * anteriores se bloquea hasta que el back pueda quitar solo la última.
 */
export const puedeEliminar = (f: FilaRequerimiento, somosContratista: boolean): Permiso => {
  if (f.estatus !== "Por revisar" || !f.documento) return no("Solo se eliminan documentos Por revisar");
  if (f.optimista) return no("El cliente todavía está registrando el documento");
  if (!somosContratista) return no("Solo el contratista elimina sus documentos");
  if (f.documento.versiones.length > 1) return no("Tiene versiones anteriores: por ahora solo se puede subir una nueva versión");
  return si;
};

/* ---------- Subir ---------- */

/** El propietario que se precarga en el uploader. */
export const propietarioId = (f: FilaRequerimiento) => f.sujeto.id;

/**
 * Lo que se manda a upload_documento al subir desde una fila: el requerimiento y el
 * sujeto de la fila, ligado al contrato. Si ya había archivo (Rechazado o Vencido) va
 * como versión nueva del mismo documento. Sin compartido_con: el back lo comparte con
 * los clientes activos.
 */
export function documentoDeFila(
  c: Contrato,
  f: FilaRequerimiento,
  r: { archivo: DocumentoInput["archivo"]; nombre: string; analisis: AnalisisIA | null; reemplaza_id?: Id },
): DocumentoInput {
  const empresa_id = c.contratista.id;
  const dueno: DocumentoInput["dueno"] =
    f.seccion === "Persona"
      ? { tipo: "Persona", empresa_id, empleado_id: f.sujeto.id }
      : f.seccion === "Equipo"
        ? { tipo: "Equipo", empresa_id, equipo_id: f.sujeto.id, equipo_nombre: f.sujeto.nombre }
        : { tipo: "Empresa", empresa_id };
  const reemplaza = f.documento?.id ?? r.reemplaza_id;
  return {
    nombre: r.nombre,
    requerimiento_id: f.requerimiento.id,
    dueno,
    periodo: f.rango,
    vigencia_fin: r.analisis?.campos.vigencia_fin || undefined,
    archivo: r.archivo,
    contratos: reemplaza ? undefined : [c.id],
    reemplaza_id: reemplaza,
    lectura_ia: r.analisis ? { ...r.analisis } : undefined,
  };
}

/** "Constancia DC-3 · 2026-10" para el título del uploader o del modal. */
export const tituloFila = (f: FilaRequerimiento) => (f.periodo ? `${f.requerimiento.nombre} · ${f.periodo}` : f.requerimiento.nombre);
