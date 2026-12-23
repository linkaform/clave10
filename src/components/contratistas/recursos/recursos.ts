// CF-02 · Servicios, Perfiles y Equipos: un mismo catálogo (RecursoContrato) con etiquetas,
// campos y filtros que cambian según la pestaña. Diseño: plataforma.dc.html, svVals
// (~7640–7767), SV_CATS / EQ_CATS (~4820–4822). Back: CF-02-B (configuracion_sdk.py →
// contratistas_recursos.py).
import type { Ambito, ClaseEquipo, RecursoContrato, RecursoInput, Requerimiento, TipoRecurso } from "@/types/contratistas";
import { compararNombre } from "@/lib/contratistas/matriz";
import { CLAVE_REQUERIMIENTOS } from "@/components/contratistas/requerimientos/requerimientos";

/** Prefijo de las consultas de recursos; al guardar también se invalidan los requerimientos (Aplicación de CF-01). */
export const CLAVE_RECURSOS = ["contratistas", "recursos"];
export const claveLista = (tipo: TipoRecurso) => [...CLAVE_RECURSOS, "lista", tipo];
export { CLAVE_REQUERIMIENTOS };

export const AMBITOS: Ambito[] = ["Empresa", "Persona", "Equipo"];
export const TIPOS_REQ = ["Documento", "Examen", "Inspección"] as const;

/** Para lo que no cabe en las demás; siempre al final de la lista. */
const OTROS = "Otros";
const alfabetico = (xs: string[]) => [...new Set(xs)].sort((a, b) => Number(a === OTROS) - Number(b === OTROS) || compararNombre(a, b));

/** Categorías de servicio (SV_CATS). */
export const CATEGORIAS_SERVICIO = [
  "Mantenimiento", "Construcción", "Limpieza y sanitización", "Instalaciones técnicas", "Logística y transporte", "Seguridad",
  "Tecnología y TI", "Jardinería y paisajismo", "Fumigación y control de plagas", OTROS,
];

/** Tipos de equipo del diseño (EQ_TI) y sus categorías (EQ_CATS). */
export const CLASES_EQUIPO: ClaseEquipo[] = ["Equipo", "Vehículo"];
export const CATEGORIAS_EQUIPO: Record<string, string[]> = {
  Equipo: [
    "Herramientas manuales", "Herramientas eléctricas portátiles", "Herramientas neumáticas e hidráulicas", "Equipos de soldadura y corte",
    "Equipos de generación y energía", "Equipos de izaje menor y accesorios", "Equipos para trabajo en altura", "Equipos de medición y prueba",
    "Equipos de limpieza y bombeo", "Equipo menor de construcción", OTROS,
  ],
  "Vehículo": [
    "Vehículos ligeros", "Vehículos de carga (transporte)", "Maquinaria de movimiento de tierras", "Equipos de izaje",
    "Equipos para trabajos en altura", "Equipos de manejo de materiales", "Maquinaria de compactación y pavimentación",
    "Vehículos especiales o de servicio", "Equipo menor o portátil", OTROS,
  ],
};

/** Lo que cambia entre pestañas (svLblName, svHasTp, svHasCat, rfabL, placeholders…). */
export interface ConfigRecurso {
  tipo: TipoRecurso;
  /** Sustantivo en minúsculas: "servicio", "perfil", "tipo de activo". */
  sustantivo: string;
  plural: string;
  etiqueta: string;
  etiquetaDesc: string;
  conTipo: boolean;
  conCategoria: boolean;
  /** Ámbito al que se limitan los requerimientos (Servicio: Empresa; Perfil: Persona; Equipo: Equipo; junta 2026-12-11). */
  ambito: Ambito;
  phNombre: string;
  phDesc: string;
  /** Mensaje del modal de ligar cuando ya no queda nada por ligar. */
  todoLigado: string;
}

export const CONFIG_RECURSO: Record<TipoRecurso, ConfigRecurso> = {
  Servicio: {
    tipo: "Servicio", sustantivo: "servicio", plural: "Servicios", etiqueta: "Servicio", etiquetaDesc: "Descripción de la actividad",
    conTipo: false, conCategoria: true, ambito: "Empresa",
    phNombre: "Ej. Mantenimiento de aires acondicionados", phDesc: "Qué incluye el servicio y dónde se realiza",
    todoLigado: "Todos los requerimientos de empresa ya están ligados a este servicio",
  },
  Perfil: {
    tipo: "Perfil", sustantivo: "perfil", plural: "Perfiles", etiqueta: "Perfil", etiquetaDesc: "Descripción",
    conTipo: false, conCategoria: false, ambito: "Persona",
    phNombre: "Ej. Técnico en mantenimiento", phDesc: "Funciones y responsabilidades de la persona asignada",
    todoLigado: "Todos los requerimientos de persona ya están ligados a este perfil",
  },
  Equipo: {
    tipo: "Equipo", sustantivo: "tipo de activo", plural: "Tipos de activos", etiqueta: "Tipo de Activo", etiquetaDesc: "Descripción",
    conTipo: true, conCategoria: true, ambito: "Equipo",
    phNombre: "Ej. Retroexcavadora", phDesc: "Uso, capacidad o características del activo",
    todoLigado: "Todos los requerimientos de activo ya están ligados a este tipo de activo",
  },
};

/** Pestaña de Configuraciones → tipo de recurso. */
export const TIPO_DE_PESTANA: Record<string, TipoRecurso> = { servicios: "Servicio", perfiles: "Perfil", equipos: "Equipo" };

/**
 * Requerimientos que acepta un tipo: Servicio solo Empresa, Perfil solo Persona, Equipo solo Equipo.
 * Un servicio de antes puede tener ligados de otro ámbito (`ligados`): se conservan, para que
 * editarlo no los quite sin avisar.
 */
export const requerimientosPermitidos = (tipo: TipoRecurso, reqs: Requerimiento[], ligados: string[] = []) =>
  reqs.filter((r) => r.ambito === CONFIG_RECURSO[tipo].ambito || (tipo === "Servicio" && ligados.includes(r.id)));

/* ---------- Requerimientos ligados, completos ---------- */

export type MapaReqs = Map<string, Requerimiento>;

/** Los ligados con su ámbito (lo trae el back) o, si no, el del catálogo. */
export function reqsDe(rec: RecursoContrato, mapa: MapaReqs) {
  return rec.requerimientos.map((x) => {
    const r = mapa.get(x.id);
    return { id: x.id, nombre: r?.nombre ?? x.nombre, ambito: (x.ambito ?? r?.ambito) as Ambito | undefined, tipo: r?.tipo, limitante: !!r?.limitante };
  });
}

/* ---------- Filtros de la lista ---------- */

export interface DefFiltro {
  titulo: string;
  opciones: string[];
  /** Valores que tiene el registro (un servicio puede tener varios ámbitos). */
  de: (rec: RecursoContrato) => string[];
}

const CON_LIM = "Con limitantes";
const SIN_LIM = "Sin limitantes";

/** Filtros por pestaña (SECS del diseño). */
export function filtrosDe(tipo: TipoRecurso, lista: RecursoContrato[], mapa: MapaReqs): Record<string, DefFiltro> {
  const reqs = (rec: RecursoContrato) => reqsDe(rec, mapa);
  const limitantes: DefFiltro = {
    titulo: "Requerimientos limitantes", opciones: [CON_LIM, SIN_LIM],
    de: (rec) => [reqs(rec).some((r) => r.limitante) ? CON_LIM : SIN_LIM],
  };
  const tiposReq: DefFiltro = {
    titulo: "Tipo de requerimiento", opciones: [...TIPOS_REQ],
    de: (rec) => [...new Set(reqs(rec).map((r) => r.tipo).filter((t): t is NonNullable<typeof t> => !!t))],
  };
  if (tipo === "Perfil") return { tiporeq: tiposReq, limitante: limitantes };
  if (tipo === "Equipo") {
    return {
      clase: { titulo: "Tipo", opciones: CLASES_EQUIPO, de: (rec) => (rec.clase ? [rec.clase] : []) },
      categoria: { titulo: "Categoría", opciones: categoriasEn(lista), de: (rec) => (rec.categoria ? [rec.categoria] : []) },
      tiporeq: tiposReq,
      limitante: limitantes,
    };
  }
  return {
    categoria: { titulo: "Categoría", opciones: alfabetico([...CATEGORIAS_SERVICIO, ...categoriasEn(lista)]), de: (rec) => (rec.categoria ? [rec.categoria] : []) },
    tiporeq: tiposReq,
    limitante: limitantes,
  };
}

const categoriasEn = (lista: RecursoContrato[]) =>
  alfabetico(lista.map((r) => r.categoria).filter((c): c is string => !!c));

/** Categorías que ofrece el editor; una que ya no está en el catálogo (dato viejo) se conserva. */
export const categoriasDe = (tipo: TipoRecurso, clase: ClaseEquipo | null, actual: string) =>
  alfabetico([...(tipo === "Equipo" ? (clase ? CATEGORIAS_EQUIPO[clase] ?? [] : []) : CATEGORIAS_SERVICIO), ...(actual ? [actual] : [])]);

/* ---------- Editor ---------- */

export interface RecursoEd {
  nombre: string;
  descripcion: string;
  clase: ClaseEquipo | null;
  categoria: string;
  requerimientos: string[];
}

export const recursoEditor = (r?: RecursoContrato): RecursoEd => ({
  nombre: r?.nombre ?? "",
  descripcion: r?.descripcion ?? "",
  clase: r?.clase ?? null,
  categoria: r?.categoria ?? "",
  requerimientos: r?.requerimientos.map((x) => x.id) ?? [],
});

export type ErroresRecurso = Partial<Record<"nombre" | "clase" | "categoria" | "requerimientos", string>>;

export function erroresRecurso(tipo: TipoRecurso, e: RecursoEd): ErroresRecurso {
  const c = CONFIG_RECURSO[tipo];
  const x: ErroresRecurso = {};
  if (!e.nombre.trim()) x.nombre = `Escribe el nombre del ${c.sustantivo}`;
  if (c.conTipo && !e.clase) x.clase = "Selecciona el tipo";
  if (c.conCategoria && !e.categoria) x.categoria = "Selecciona la categoría";
  if (!e.requerimientos.length) x.requerimientos = "Selecciona al menos un requerimiento";
  return x;
}

export function recursoInput(tipo: TipoRecurso, e: RecursoEd, estatus: RecursoContrato["estatus"] = "Activo"): RecursoInput {
  const c = CONFIG_RECURSO[tipo];
  return {
    tipo,
    nombre: e.nombre.trim(),
    descripcion: e.descripcion.trim() || undefined,
    categoria: c.conCategoria ? e.categoria || undefined : undefined,
    clase: c.conTipo ? e.clase ?? undefined : undefined,
    requerimientos: e.requerimientos,
    estatus,
  };
}

/** Guardar el recurso tal cual con otros requerimientos (ligar / remover) o con otro estatus (eliminar). */
export const recursoCon = (rec: RecursoContrato, cambios: { requerimientos?: string[]; estatus?: RecursoContrato["estatus"] }) =>
  recursoInput(rec.tipo, { ...recursoEditor(rec), ...(cambios.requerimientos ? { requerimientos: cambios.requerimientos } : {}) }, cambios.estatus ?? rec.estatus);
