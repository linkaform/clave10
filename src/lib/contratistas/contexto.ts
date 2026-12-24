// Contexto de Contratistas (F0-03): modo, lado, etiquetas espejo y pestañas.
// Todo sale de la URL, así que funciona con atrás/adelante, ligas y recarga.
// Diseño: plataforma.dc.html, kLbl() (línea ~5713), EMP_TABS/CTR_TABS/CLI_TABS/
// CTO_TABS (~4775) y empTabs (~8503). Spec del modelo: clave10-sdk/specs.

export const BASE = "/dashboard/contratistas";

/**
 * propio   = Mi empresa
 * lista    = lista de clientes o contratistas
 * detalle  = un cliente o contratista (solo lectura)
 * contrato = detalle de un contrato
 */
export type Modo = "propio" | "lista" | "detalle" | "contrato";

/** Lado de la relación que se está viendo: contratistas o clientes. */
export type Lado = "ctr" | "cli";

/** Acento de color: azul propio, naranja contratista, violeta cliente. */
export type Acento = "propio" | Lado;

export interface Etiquetas {
  cli: boolean;
  /** Cliente / Contratista */
  kSg: string;
  /** cliente / contratista */
  kSgL: string;
  /** Clientes / Contratistas */
  kPl: string;
  /** clientes / contratistas */
  kPlL: string;
}

export interface Pestana {
  key: string;
  label: string;
  /** Tarea del plan que construye esta pestaña (se muestra mientras no exista). */
  tarea: string;
  /** Texto de la miga cuando no es el de la pestaña ("Cumplimiento documental"). */
  miga?: string;
}

/** Key de Cumplimiento en Mi empresa: matriz documental de la empresa (ME-07). */
export const CUMPLIMIENTO = "cumplimiento";

/** Pestañas de Mi empresa. Cumplimiento va al final, como en el diseño de Claude Design. */
const EMP: Pestana[] = [
  { key: "generales", label: "Generales", tarea: "ME-01" },
  { key: "ubicaciones", label: "Ubicaciones", tarea: "ME-02" },
  { key: "empleados", label: "Empleados", tarea: "ME-03" },
  { key: "documentos", label: "Documentos", tarea: "ME-06" },
  { key: "activos", label: "Activos", tarea: "ME-08" },
  { key: "contratos", label: "Contratos", tarea: "ME-09" },
  { key: CUMPLIMIENTO, label: "Cumplimiento", tarea: "ME-07", miga: "Cumplimiento documental" },
];

const CTO: Pestana[] = [
  { key: "generales", label: "Generales", tarea: "ME-10" },
  { key: "empleados", label: "Empleados", tarea: "ME-11" },
  { key: "activos", label: "Activos", tarea: "ME-11" },
  { key: "documentos", label: "Documentos", tarea: "ME-11" },
  { key: "requerimientos", label: "Requerimientos", tarea: "ME-11" },
  { key: "incidencias", label: "Incidencias & Fallas", tarea: "ME-11" },
];

const listaPestanas = (lado: Lado): Pestana[] =>
  lado === "cli"
    ? [
        { key: "clientes", label: "Clientes", tarea: "R-04" },
        { key: "contratos", label: "Contratos", tarea: "ME-09" },
      ]
    : [
        { key: "contratistas", label: "Contratistas", tarea: "R-04" },
        { key: "contratos", label: "Contratos", tarea: "ME-09" },
        { key: "empleados", label: "Empleados", tarea: "R-06" },
      ];

/** Key de la matriz de cumplimiento de empleados de Mi empresa (MX-04). */
export const CUMPLIMIENTO_EMPLEADOS = "cumplimiento-empleados";
export const CUMPLIMIENTO_SESIONES = "cumplimiento-sesiones";

/**
 * Pestañas que no van en la barra pero sí existen: se abren desde otra y
 * resaltan a su "dueña" (en el diseño, `on` de empTabs).
 */
interface Oculta extends Pestana {
  resalta: string;
}

const ocultas = (modo: Modo, lado: Lado | null): Oculta[] => {
  if (modo === "propio") {
    return [
      // MX-04: sección lateral "Empleados" de Cumplimiento.
      { key: CUMPLIMIENTO_EMPLEADOS, label: "Cumplimiento de empleados", tarea: "MX-04", resalta: CUMPLIMIENTO },
      { key: CUMPLIMIENTO_SESIONES, label: "Cumplimiento de sesiones", tarea: "MX-04", resalta: CUMPLIMIENTO },
    ];
  }
  if (modo === "detalle" && lado === "ctr") {
    // R-05: "Ver cumplimiento" del contratista (matriz de ME-07 acotada a él).
    return [{ key: "cumplimiento", label: "Cumplimiento documental", tarea: "ME-07", resalta: "generales" }];
  }
  if (modo === "lista" && lado === "ctr") {
    return [
      { key: "cumplimiento", label: "Cumplimiento de contratistas", tarea: "MX-01", resalta: "contratistas" },
      { key: "asignacion", label: "Asignación de requerimientos", tarea: "MX-05", resalta: "contratistas" },
    ];
  }
  return [];
};

/** Pestañas del detalle que construye R-05 (las demás conservan la tarea de Mi empresa). */
const TAREA_DETALLE: Record<string, string> = { generales: "R-05", documentos: "R-05" };

/** Junta 12-18: requerimientos generales del contratista (los asignados a la relación, sin contrato). */
const REQUERIMIENTOS: Pestana = { key: "requerimientos", label: "Requerimientos", tarea: "R-05" };

/** Qué requerimiento mío cubre cada uno que me pide ese cliente. */
const MAPEO: Pestana = { key: "mapeo", label: "Mapeo", tarea: "R-05" };

export const pestanasDe = (modo: Modo, lado: Lado | null): Pestana[] => {
  if (modo === "propio") return EMP;
  if (modo === "contrato") return CTO;
  if (modo === "lista") return listaPestanas(lado ?? "ctr");
  // detalle: lo de Mi empresa sin Ubicaciones ni Cumplimiento (que se abre con "Ver
  // cumplimiento"), en solo lectura (R-05). Empleados y Activos siguen a cargo de su
  // tarea de Mi empresa; Contratos es ME-09.
  const detalle = EMP.filter((p) => p.key !== "ubicaciones" && p.key !== CUMPLIMIENTO).map((p) => ({ ...p, tarea: TAREA_DETALLE[p.key] ?? p.tarea }));
  return [...detalle, lado === "ctr" ? REQUERIMIENTOS : MAPEO];
};

export const etiquetasEspejo = (lado: Lado | null, modo: Modo): Etiquetas => {
  const cli = lado === "cli" && modo !== "propio";
  return {
    cli,
    kSg: cli ? "Cliente" : "Contratista",
    kSgL: cli ? "cliente" : "contratista",
    kPl: cli ? "Clientes" : "Contratistas",
    kPlL: cli ? "clientes" : "contratistas",
  };
};

export interface RutaContratistas {
  modo: Modo;
  lado: Lado | null;
  relacionId: string | null;
  contratoId: string | null;
  /** Ruta a la que regresa el detalle de un contrato (ctoBackMode). */
  desde: string;
}

const segmentoLado = (s?: string): Lado | null =>
  s === "contratistas" ? "ctr" : s === "clientes" ? "cli" : null;

/** Solo rutas internas de contratistas; cualquier otra cosa regresa a Mi empresa. */
export const desdeSeguro = (desde: string | null): string =>
  desde && desde.startsWith(`${BASE}/`) && !desde.includes("//") ? desde : `${BASE}/mi-empresa`;

/** Lee modo, lado e ids de la ruta `/dashboard/contratistas/...`. */
export const leerRuta = (pathname: string, desdeParam: string | null): RutaContratistas => {
  const partes = pathname.replace(/\/+$/, "").slice(BASE.length).split("/").filter(Boolean);
  const [primero, segundo] = partes;
  const desde = desdeSeguro(desdeParam);

  if (primero === "contratos" && segundo) {
    // El acento y el lado del contrato salen de desde dónde se abrió.
    const ladoDesde = segmentoLado(desde.slice(BASE.length).split("/").filter(Boolean)[0]);
    return { modo: "contrato", lado: ladoDesde, relacionId: null, contratoId: segundo, desde };
  }
  const lado = segmentoLado(primero);
  if (lado && segundo) return { modo: "detalle", lado, relacionId: segundo, contratoId: null, desde };
  if (lado) return { modo: "lista", lado, relacionId: null, contratoId: null, desde };
  return { modo: "propio", lado: null, relacionId: null, contratoId: null, desde };
};

export interface EstadoPestana {
  /** Pestaña que se está mostrando (puede ser una oculta). */
  activa: Pestana;
  /** Key que se marca en la barra. */
  resaltada: string;
}

/** Resuelve `?tab=`; una key inválida cae en la primera pestaña. */
export const resolverPestana = (modo: Modo, lado: Lado | null, tab: string | null): EstadoPestana => {
  const visibles = pestanasDe(modo, lado);
  const visible = visibles.find((p) => p.key === tab);
  if (visible) return { activa: visible, resaltada: visible.key };
  const oculta = ocultas(modo, lado).find((p) => p.key === tab);
  if (oculta) return { activa: oculta, resaltada: oculta.resalta };
  return { activa: visibles[0], resaltada: visibles[0].key };
};

export const acentoDe = (modo: Modo, lado: Lado | null): Acento =>
  modo === "propio" || !lado ? "propio" : lado;

/** Banderas de lo que se muestra u oculta según el modo (diseño: empRW, ccTgShow, invShow). */
export const banderasDe = (modo: Modo, lado: Lado | null, resaltada: string) => ({
  /** Detalle de cliente/contratista: todo en solo lectura, sin botones de alta. */
  soloLectura: modo === "detalle",
  /** Puede editar en esta pestaña (empRW). */
  editable: modo !== "detalle" && !(modo === "lista" && resaltada === "empleados"),
  /** Selector Lista / Cumplimiento / Asignación (solo lado contratista). */
  selectorCumplimiento: modo === "lista" && lado === "ctr" && resaltada === "contratistas",
  /** Invitar por correo (R-02): solo en la lista de Clientes o de Contratistas. */
  invitar: modo === "lista" && (resaltada === "contratistas" || resaltada === "clientes"),
  /** Botón "Ver cumplimiento" y panel lateral del detalle (R-05): solo de un contratista. */
  verCumplimiento: modo === "detalle" && lado === "ctr",
  /** Acciones de cumplimiento en tablas: en Clientes no hay. */
  accionesCumplimiento: lado !== "cli",
});

/** Quita el tipo de sociedad para títulos ("Aceros del Norte, S.A. de C.V." → "Aceros del Norte"). */
export const nombreCorto = (razon: string): string =>
  razon
    .replace(
      /(?:,\s*|\s+)(S\.?\s?A\.?\s*P\.?\s*I\.?|S\.?\s?A\.?\s*B\.?|S\.?\s?A\.?|S\.?\s?de\s?R\.?\s?L\.?|S\.?\s?C\.?)(\s*de\s*C\.?\s?V\.?)?\s*$/i,
      "",
    )
    .trim();

/** Ruta de una pestaña conservando el resto de la URL. */
export const hrefPestana = (pathname: string, key: string, desde?: string, extra: Record<string, string> = {}) => {
  const q = new URLSearchParams({ tab: key, ...extra });
  if (desde) q.set("desde", desde);
  return `${pathname}?${q.toString()}`;
};
