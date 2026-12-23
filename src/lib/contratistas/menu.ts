// Menú de Contratistas fijo en el front mientras no está en el catálogo de menús.
// Solo con NEXT_PUBLIC_CONTRATISTAS_MENU=1 (staging). Las keys son las que llevará
// el catálogo: al darlo de alta ahí, se borra este archivo y no cambia ninguna pantalla.
//
// Estructura completa del prototipo "MENÚ KARINA" (Mi empresa, Clientes y Contratistas).
// Cada opción abre la pestaña donde vive; los estatus todavía no llegan como filtro y
// las acciones ("+ …") abren la pantalla donde está su botón. Lo que el front aún no
// tiene va marcado `deshabilitado`: se ve en gris y no navega.
import type { MenuConfig, MenuItem, MenuModule, MenuSection } from "@/types/menu-types";

export const MENU_CONTRATISTAS_ACTIVO = process.env.NEXT_PUBLIC_CONTRATISTAS_MENU === "1";

const ME = "/contratistas/mi-empresa";
const CFG = "/contratistas/configuracion";
const CTR = "/contratistas/contratistas";
const CLI = "/contratistas/clientes";
const NUEVO_CONTRATO = "/contratistas/contratos/nuevo";

const ESTATUS_CONTRATO = ["Activos", "En documentación", "Por vencer", "Vencidos"];
const ESTATUS_DOCUMENTO = ["Aceptados", "Por revisar", "Rechazados", "Vencidos"];
const ESTATUS_INCIDENCIA = ["Abierto", "En proceso", "Cerrado"];
const ACTIVOS_INACTIVOS = ["Activos", "Inactivos"];
/** Texto en femenino con la misma key que ya tenían. */
const ACTIVAS_INACTIVAS: Opcion[] = [{ etiqueta: "Activas", clave: "Activos" }, { etiqueta: "Inactivas", clave: "Inactivos" }];

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** Acción "+ …": su etiqueta, o [etiqueta, ruta propia], o { etiqueta, deshabilitado } si aún no existe, o { etiqueta, clave } si cambió el texto y la key no. */
type Accion = string | [string, string] | { etiqueta: string; deshabilitado: true } | { etiqueta: string; clave: string };

/** Opción: su etiqueta, o { etiqueta, clave } si cambió el texto y la key no. */
type Opcion = string | { etiqueta: string; clave: string };

interface OpcionesSeccion {
  /** Base de la key cuando el texto cambió y la key no debe cambiar. */
  clave?: string;
  /** Estatus u opciones, en orden. */
  opciones?: Opcion[];
  acciones?: Accion[];
  /** Opciones de configuración que van al final (como "Tipo de áreas"). */
  extra?: { etiqueta: string; deshabilitado?: boolean }[];
  /** Toda la sección está deshabilitada: la pantalla todavía no existe. */
  deshabilitado?: boolean;
  /** Encabezado sin opciones ("Generales", "Configuraciones"). */
  soloEncabezado?: boolean;
}

function seccion(
  modulo: string,
  label: string,
  column: number,
  order: number,
  href: string | undefined,
  { clave = label, opciones = [], acciones = [], extra = [], deshabilitado, soloEncabezado }: OpcionesSeccion = {},
): MenuSection {
  const key = `${modulo}_${slug(clave)}`;
  const item = (etiqueta: string, ruta: string | undefined, esDeshabilitado?: boolean, claveItem = etiqueta): Omit<MenuItem, "order"> => ({
    key: `${key}_${slug(claveItem)}`,
    label: etiqueta,
    type: "link",
    href: esDeshabilitado || deshabilitado ? undefined : ruta,
    deshabilitado: esDeshabilitado || deshabilitado || undefined,
  });
  const todos = [
    ...acciones.map((a) =>
      typeof a === "string"
        ? item(`+ ${a}`, href)
        : Array.isArray(a)
          ? item(`+ ${a[0]}`, a[1])
          : "clave" in a
            ? item(`+ ${a.etiqueta}`, href, false, a.clave)
            : item(`+ ${a.etiqueta}`, undefined, true),
    ),
    ...opciones.map((o) => (typeof o === "string" ? item(o, href) : item(o.etiqueta, href, false, o.clave))),
    ...extra.map((e) => item(e.etiqueta, href, e.deshabilitado)),
  ];
  return {
    id: key,
    key,
    label,
    order,
    column,
    href: deshabilitado ? undefined : href,
    deshabilitado,
    soloEncabezado,
    items: todos.map((t, i) => ({ ...t, order: i + 1 })),
  };
}

const M_EMP = "contratistas_mi_empresa";
const M_CLI = "contratistas_clientes";
const M_CTR = "contratistas_contratistas";

const MI_EMPRESA: MenuModule = {
  id: M_EMP,
  key: M_EMP,
  label: "Mi empresa",
  order: 898,
  sections: [
    seccion(M_EMP, "Generales", 1, 1, `${ME}?tab=generales`, { soloEncabezado: true }),
    seccion(M_EMP, "Cumplimiento documental", 1, 2, `${ME}?tab=cumplimiento`, {
      acciones: ["Subir Documento", "Subir Acuse", "Generar Cumplimiento", "Descargar Cumplimiento Masivo"],
      opciones: ["Mensuales", "Bimestrales", "Cuatrimestrales", "Por vigencia", "Sin vencimiento"],
    }),
    seccion(M_EMP, "Ubicaciones", 2, 1, `${ME}?tab=ubicaciones`, { acciones: ["Nueva Ubicación"], opciones: ACTIVAS_INACTIVAS }),
    seccion(M_EMP, "Áreas", 2, 2, `${ME}?tab=ubicaciones&vista=areas`, {
      acciones: ["Nueva Área"],
      opciones: ACTIVAS_INACTIVAS,
      extra: [{ etiqueta: "Tipo de áreas", deshabilitado: true }],
    }),
    seccion(M_EMP, "Empleados", 3, 1, `${ME}?tab=empleados`, { acciones: ["Nuevo Empleado"], opciones: ACTIVOS_INACTIVOS }),
    seccion(M_EMP, "Usuarios", 3, 2, "/users", { acciones: ["Nuevo Usuario"], opciones: ACTIVOS_INACTIVOS }),
    seccion(M_EMP, "Documentos", 4, 1, `${ME}?tab=documentos`, { acciones: ["Subir Documento"], opciones: ESTATUS_DOCUMENTO }),
    seccion(M_EMP, "Activos", 4, 2, `${ME}?tab=activos`, { acciones: ["Nuevo Activo"], opciones: ["Equipos", "Vehículos", "Herramientas"] }),
    seccion(M_EMP, "Contratos", 5, 1, `${ME}?tab=contratos`, { acciones: [["Nuevo Contrato", NUEVO_CONTRATO]], opciones: ESTATUS_CONTRATO }),
    seccion(M_EMP, "Configuraciones", 6, 1, CFG, { soloEncabezado: true }),
    seccion(M_EMP, "Requerimientos", 6, 2, `${CFG}?tab=requerimientos`, {
      acciones: ["Nuevo Requerimiento"],
      opciones: ["Documentos", "Exámenes", "Inspecciones", "Asignaciones", "Cumplimiento"],
    }),
    seccion(M_EMP, "Servicios", 6, 3, `${CFG}?tab=servicios`, { acciones: ["Nuevo Servicio"] }),
    seccion(M_EMP, "Perfiles", 6, 4, `${CFG}?tab=perfiles`, { acciones: ["Nuevo Perfil"] }),
    seccion(M_EMP, "Tipos de activos", 6, 5, `${CFG}?tab=equipos`, { clave: "Equipos", acciones: [{ etiqueta: "Nuevo Tipo de Activo", clave: "Nuevo Equipo" }] }),
    seccion(M_EMP, "Sesiones", 6, 6, `${CFG}?tab=sesiones`, {
      acciones: ["Nueva Sesión"],
      opciones: ["Cursos", "Capacitaciones", "Pláticas", "Inducciones"],
    }),
  ],
};

const CLIENTES: MenuModule = {
  id: M_CLI,
  key: M_CLI,
  label: "Clientes",
  order: 899,
  sections: [
    // El alta de clientes y de sus contratos la hace el cliente (ME-12): aquí van deshabilitados.
    seccion(M_CLI, "Clientes", 1, 1, `${CLI}?tab=clientes`, {
      acciones: [{ etiqueta: "Invitar Cliente", deshabilitado: true }],
      opciones: ACTIVOS_INACTIVOS,
    }),
    seccion(M_CLI, "Activos", 1, 2, undefined, { clave: "Equipos", opciones: ["Equipos", "Vehículos", "Herramientas"], deshabilitado: true }),
    seccion(M_CLI, "Contratos", 2, 1, `${CLI}?tab=contratos`, {
      acciones: [{ etiqueta: "Nuevo Contrato", deshabilitado: true }],
      opciones: ESTATUS_CONTRATO,
    }),
    seccion(M_CLI, "Ubicaciones", 3, 1, undefined, { opciones: ACTIVAS_INACTIVAS, deshabilitado: true }),
    seccion(M_CLI, "Empleados", 4, 1, undefined, { opciones: ACTIVOS_INACTIVOS, deshabilitado: true }),
    seccion(M_CLI, "Documentos", 5, 1, undefined, { acciones: ["Subir Documento"], opciones: ESTATUS_DOCUMENTO, deshabilitado: true }),
    seccion(M_CLI, "Incidencias", 6, 1, undefined, { clave: "Incidentes/Fallas", acciones: ["Nueva Sanción"], opciones: ESTATUS_INCIDENCIA, deshabilitado: true }),
  ],
};

const CONTRATISTAS: MenuModule = {
  id: M_CTR,
  key: M_CTR,
  label: "Contratistas",
  order: 900,
  sections: [
    seccion(M_CTR, "Contratistas", 1, 1, `${CTR}?tab=contratistas`, { acciones: ["Invitar Contratista"], opciones: ACTIVOS_INACTIVOS }),
    seccion(M_CTR, "Cumplimiento de contratistas", 1, 2, `${CTR}?tab=cumplimiento`, {
      clave: "Cumplimiento de contratista",
      opciones: ["Aceptados", "Por revisar", "Por subir", "Rechazados", "Vencidos", "No entregados", "No aplica"],
    }),
    seccion(M_CTR, "Activos", 1, 3, undefined, { clave: "Equipos", opciones: ["Equipos", "Vehículos", "Herramientas"], deshabilitado: true }),
    seccion(M_CTR, "Contratos", 2, 1, `${CTR}?tab=contratos`, { acciones: [["Nuevo Contrato", NUEVO_CONTRATO]], opciones: ESTATUS_CONTRATO }),
    seccion(M_CTR, "Ubicaciones", 3, 1, undefined, { opciones: ACTIVAS_INACTIVAS, deshabilitado: true }),
    seccion(M_CTR, "Empleados", 4, 1, `${CTR}?tab=empleados`, { opciones: ACTIVOS_INACTIVOS }),
    seccion(M_CTR, "Documentos", 5, 1, undefined, { acciones: ["Subir Documento"], opciones: ESTATUS_DOCUMENTO, deshabilitado: true }),
    seccion(M_CTR, "Incidencias", 6, 1, undefined, { clave: "Incidentes/Fallas", acciones: ["Nueva Sanción"], opciones: ESTATUS_INCIDENCIA, deshabilitado: true }),
  ],
};

export const MODULOS_CONTRATISTAS: MenuModule[] = [MI_EMPRESA, CLIENTES, CONTRATISTAS];

/** Agrega los módulos si la bandera está prendida y el catálogo aún no los trae. */
export function conMenuContratistas(config: MenuConfig): MenuConfig {
  if (!MENU_CONTRATISTAS_ACTIVO || config.modules.some((m) => m.key.startsWith("contratistas"))) return config;
  return { ...config, modules: [...config.modules, ...MODULOS_CONTRATISTAS] };
}
