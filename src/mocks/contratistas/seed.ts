// Datos de ejemplo para avanzar el front sin back. Coherentes entre sí:
// la empresa activa (propia) es Grupo Ejemplo; tiene dos contratistas, un
// cliente y una subcontratación. Nombres y RFC son inventados.
import type {
  Activo,
  Sancion,
  Contrato,
  Mantenimiento,
  DocumentoBase,
  EmpleadoContratista,
  Empresa,
  EventoContrato,
  IncidenciaContrato,
  RecursoContrato,
  Relacion,
  Requerimiento,
  Sesion,
} from "@/types/contratistas";

const pdf = (name: string) => ({ name, file_url: `https://example.com/mock/${name}`, size: 182_000 });

const empresaBase = {
  actividades_stps: [],
  registros_patronales: [],
  contactos: [],
  estatus: "Activo" as const,
  es_propia: false,
};

export const EMPRESAS: Empresa[] = [
  {
    ...empresaBase,
    id: "emp-propia",
    folio: "CL-0001",
    razon_social: "Grupo Ejemplo SA de CV",
    rfc: "GEJ010101AB1",
    tipo_persona: "moral",
    regimen_fiscal: "General de Ley Personas Morales",
    estatus_sat: "Activo",
    domicilio_fiscal: { cp: "64000", vialidad: "Av. Constitución", num_exterior: "100", municipio: "Monterrey", estado: "Nuevo León" },
    contactos: [{ nombre: "Laura Méndez", rol: "Representante legal", email: "laura@grupoejemplo.mx", telefono: "8180000000" }],
    registros_patronales: [{ nrp: "A1234567890", descripcion: "Monterrey", trabajadores_registrados: 120 }],
    es_propia: true,
  },
  {
    ...empresaBase,
    id: "emp-limpieza",
    folio: "CT-0001",
    razon_social: "Limpieza Integral del Norte SA de CV",
    rfc: "LIN150301KZ2",
    tipo_persona: "moral",
    estatus_sat: "Activo",
    repse: { folio: "AR12345/2023", folio_ingreso: "67430", inicio: "2023-06-01", fin: "2026-12-20", estatus: "Por vencer", aviso: pdf("repse-limpieza.pdf") },
    actividades_stps: [{ clave: "8121", descripcion: "Servicios de limpieza de inmuebles" }],
    contactos: [{ nombre: "Jorge Salinas", rol: "Representante legal", email: "jorge@limpiezanorte.mx" }],
    registros_patronales: [{ nrp: "B9876543210", trabajadores_registrados: 45 }],
  },
  {
    ...empresaBase,
    id: "emp-vigilancia",
    folio: "CT-0002",
    razon_social: "Vigilancia Táctica SA de CV",
    rfc: "VTA180715PL3",
    tipo_persona: "moral",
    estatus_sat: "Activo",
    repse: { folio: "AR67890/2024", inicio: "2024-02-01", fin: "2027-02-01", estatus: "Vigente" },
    contactos: [{ nombre: "Ana Torres", rol: "Representante legal", email: "ana@vigilanciatactica.mx" }],
  },
  {
    ...empresaBase,
    id: "emp-jardineria",
    folio: "CT-0003",
    razon_social: "Jardines y Áreas Verdes SA de CV",
    rfc: "JAV200110QW4",
    tipo_persona: "moral",
    contactos: [{ nombre: "Pedro Rangel", rol: "Representante legal", email: "pedro@jardinesyav.mx" }],
  },
  {
    ...empresaBase,
    id: "emp-cliente",
    folio: "CL-0002",
    razon_social: "Corporativo Industrial Delta SA de CV",
    rfc: "CID990505RT5",
    tipo_persona: "moral",
    contactos: [{ nombre: "Sofía Garza", rol: "Representante legal", email: "sofia@delta.mx" }],
  },
];

export const RELACIONES: Relacion[] = [
  {
    id: "rel-limpieza",
    folio: "R-0001",
    cliente: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV", rfc: "GEJ010101AB1" },
    contratista: { id: "emp-limpieza", razon_social: "Limpieza Integral del Norte SA de CV", rfc: "LIN150301KZ2" },
    relacion_padre: null,
    nivel: 1,
    requerimientos_asignados: [{ id: "req-32d", nombre: "Opinión de cumplimiento SAT 32-D" }],
    estatus: "Activo",
    fecha_alta: "2026-01-15",
    num_contratos: 1,
    cumplimiento_pct: 0,
    ultima_notificacion: null,
  },
  {
    id: "rel-vigilancia",
    folio: "R-0002",
    cliente: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV", rfc: "GEJ010101AB1" },
    contratista: { id: "emp-vigilancia", razon_social: "Vigilancia Táctica SA de CV", rfc: "VTA180715PL3" },
    relacion_padre: null,
    nivel: 1,
    requerimientos_asignados: [],
    estatus: "Activo",
    fecha_alta: "2026-03-02",
    num_contratos: 1,
    cumplimiento_pct: 0,
    ultima_notificacion: null,
  },
  {
    id: "rel-cliente-delta",
    folio: "R-0003",
    cliente: { id: "emp-cliente", razon_social: "Corporativo Industrial Delta SA de CV", rfc: "CID990505RT5" },
    contratista: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV", rfc: "GEJ010101AB1" },
    relacion_padre: null,
    nivel: 1,
    // ME-07: Delta le exige a la empresa propia las obligaciones sin acuse (las de acuse salen solas),
    // para que Mi empresa › Cumplimiento tenga las pestañas del diseño.
    requerimientos_asignados: [
      { id: "req-sipare", nombre: "SIPARE / pago IMSS" },
      { id: "req-isr-ret", nombre: "Declaración ISR retenciones" },
      { id: "req-iva", nombre: "Declaración IVA" },
      { id: "req-infonavit-bim", nombre: "Pago de aportaciones INFONAVIT" },
      { id: "req-repse", nombre: "Registro REPSE" },
      { id: "req-acta", nombre: "Acta constitutiva" },
      { id: "req-poder", nombre: "Poder del representante legal" },
    ],
    estatus: "Activo",
    fecha_alta: "2025-11-01",
    num_contratos: 0,
    cumplimiento_pct: 0,
    ultima_notificacion: null,
  },
  {
    id: "rel-sub-jardineria",
    folio: "R-0004",
    cliente: { id: "emp-limpieza", razon_social: "Limpieza Integral del Norte SA de CV", rfc: "LIN150301KZ2" },
    contratista: { id: "emp-jardineria", razon_social: "Jardines y Áreas Verdes SA de CV", rfc: "JAV200110QW4" },
    relacion_padre: "rel-limpieza",
    nivel: 2,
    requerimientos_asignados: [],
    estatus: "Activo",
    fecha_alta: "2026-04-10",
    num_contratos: 0,
    cumplimiento_pct: 0,
    ultima_notificacion: null,
  },
];

/** Obligación de ámbito Empresa para ME-07 (las del diseño: Mi empresa › Cumplimiento). */
const obligacion = (
  id: string, nombre: string, plataforma: Requerimiento["plataforma"], extra: Partial<Requerimiento>,
): Requerimiento => ({
  id, nombre, tipo: "Documento", ambito: "Empresa", plataforma, vigencia_modo: "periodo", periodicidad: "Mensual",
  dia_limite: 17, requiere_acuse: false, limitante: false, criterios: [], estatus: "Activo", ...extra,
});

const OBLIGACIONES_EMPRESA: Requerimiento[] = [
  obligacion("req-sipare", "SIPARE / pago IMSS", "IMSS", {}),
  obligacion("req-cfdi-nomina", "CFDI de nómina", "SAT", { requiere_acuse: true }),
  obligacion("req-isr-ret", "Declaración ISR retenciones", "SAT", {}),
  obligacion("req-iva", "Declaración IVA", "SAT", {}),
  obligacion("req-infonavit", "Opinión de cumplimiento INFONAVIT", "INFONAVIT", { requiere_acuse: true }),
  obligacion("req-diot", "DIOT", "SAT", { requiere_acuse: true }),
  obligacion("req-infonavit-bim", "Pago de aportaciones INFONAVIT", "INFONAVIT", { periodicidad: "Bimestral" }),
  obligacion("req-repse", "Registro REPSE", "STPS", { vigencia_modo: "vigencia", periodicidad: undefined, dia_limite: undefined, vigencia: { n: 3, unidad: "años" } }),
  obligacion("req-acta", "Acta constitutiva", "Registro Público de Comercio", { vigencia_modo: "vigencia", periodicidad: undefined, dia_limite: undefined, vigencia: null }),
  obligacion("req-poder", "Poder del representante legal", "Registro Público de Comercio", { vigencia_modo: "vigencia", periodicidad: undefined, dia_limite: undefined, vigencia: null }),
];

export const REQUERIMIENTOS: Requerimiento[] = [
  {
    id: "req-32d",
    nombre: "Opinión de cumplimiento SAT 32-D",
    tipo: "Documento",
    ambito: "Empresa",
    plataforma: "SAT",
    vigencia_modo: "periodo",
    periodicidad: "Mensual",
    dia_limite: 17,
    requiere_acuse: true,
    limitante: true,
    criterios: ["Sentido positivo", "RFC coincide con el contratista"],
    estatus: "Activo",
  },
  {
    id: "req-imss",
    nombre: "Opinión de cumplimiento IMSS",
    tipo: "Documento",
    ambito: "Empresa",
    plataforma: "IMSS",
    vigencia_modo: "periodo",
    periodicidad: "Mensual",
    dia_limite: 17,
    requiere_acuse: true,
    limitante: false,
    criterios: [],
    estatus: "Activo",
  },
  {
    id: "req-icsoe",
    nombre: "ICSOE",
    descripcion: "Informativa de contratos de servicios u obras especializadas; se presenta en el portal del IMSS.",
    tipo: "Documento",
    ambito: "Empresa",
    plataforma: "IMSS",
    vigencia_modo: "periodo",
    periodicidad: "Cuatrimestral",
    meses_periodo: [1, 5, 9],
    dia_limite: 17,
    requiere_acuse: true,
    limitante: false,
    criterios: [],
    estatus: "Activo",
  },
  {
    id: "req-ine",
    nombre: "Identificación oficial",
    tipo: "Documento",
    ambito: "Persona",
    plataforma: "INE",
    vigencia_modo: "vigencia",
    vigencia: null,
    requiere_acuse: false,
    limitante: true,
    criterios: ["Legible por ambos lados"],
    estatus: "Activo",
  },
  {
    id: "req-dc3",
    nombre: "Constancia DC-3 trabajo en alturas",
    tipo: "Documento",
    ambito: "Persona",
    plataforma: "STPS",
    vigencia_modo: "vigencia",
    vigencia: { n: 1, unidad: "años" },
    requiere_acuse: false,
    limitante: false,
    criterios: [],
    estatus: "Activo",
  },
  {
    id: "req-examen-seguridad",
    nombre: "Examen de inducción de seguridad",
    tipo: "Examen",
    ambito: "Persona",
    plataforma: "Sin plataforma",
    vigencia_modo: "vigencia",
    vigencia: { n: 1, unidad: "años" },
    requiere_acuse: false,
    limitante: true,
    criterios: [],
    examen: {
      modalidad: "digital",
      intentos: 3,
      calificacion_minima: 80,
      preguntas_aleatorias: true,
      respuestas_aleatorias: true,
    },
    estatus: "Activo",
  },
  {
    id: "req-verificacion",
    nombre: "Verificación vehicular",
    tipo: "Inspección",
    ambito: "Equipo",
    plataforma: "Sin plataforma",
    vigencia_modo: "vigencia",
    vigencia: { n: 6, unidad: "meses" },
    requiere_acuse: false,
    limitante: false,
    criterios: [],
    inspeccion: "Inspección de unidad",
    estatus: "Activo",
  },
  ...OBLIGACIONES_EMPRESA,
];

const req = (id: string) => {
  const r = REQUERIMIENTOS.find((x) => x.id === id)!;
  return { id: r.id, nombre: r.nombre };
};

export const RECURSOS: RecursoContrato[] = [
  { id: "srv-limpieza", tipo: "Servicio", nombre: "Limpieza de oficinas", categoria: "Limpieza", requerimientos: [req("req-imss")], estatus: "Activo" },
  { id: "srv-vigilancia", tipo: "Servicio", nombre: "Vigilancia intramuros", categoria: "Seguridad", requerimientos: [req("req-imss")], estatus: "Activo" },
  { id: "prf-afanador", tipo: "Perfil", nombre: "Afanador", requerimientos: [req("req-ine"), req("req-examen-seguridad")], estatus: "Activo" },
  { id: "prf-guardia", tipo: "Perfil", nombre: "Guardia de seguridad", requerimientos: [req("req-ine"), req("req-examen-seguridad"), req("req-dc3")], estatus: "Activo" },
  { id: "eq-camioneta", tipo: "Equipo", nombre: "Camioneta de patrullaje", clase: "Vehículo", categoria: "Vehículos ligeros", requerimientos: [req("req-verificacion")], estatus: "Activo" },
];

export const EMPLEADOS: EmpleadoContratista[] = [
  // Empresa propia (EMPRESA_ACTIVA de los mocks): uno de siempre (sin empresa) y uno con usuario.
  { id: "empl-p1", folio: "", nombre: "Laura Méndez Garza", curp: "MEGL880404MNLNRR07", rfc: "MEGL880404AB7", empresa: null, puesto: "Gerente de compras", perfiles: [], disponible_para_contratos: true, estatus: "Activo", usuario_id: 101, usuario: { id: 101, username: "laura.mendez", email: "laura@empresa.mx" } },
  { id: "empl-p2", folio: "E-0005", nombre: "Pedro Salinas Ruiz", curp: "SARP910606HNLLZD08", nss: "12345678908", empresa: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV" }, perfiles: [], disponible_para_contratos: true, estatus: "Activo", centro_trabajo: { id: "ubi-mty", nombre: "Planta Monterrey" } },
  // ME-11: ligados (o por ligar) al contrato C-0003, donde la empresa propia es la contratista.
  { id: "empl-p3", folio: "E-0006", nombre: "Ana Torres Villarreal", curp: "TOVA930808MNLRLN09", rfc: "TOVA930808HG2", nss: "12345678915", empresa: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV" }, puesto: "Afanadora", registro_patronal: "Y5412345109", salario_base_cotizacion: 412.5, alta_imss: "2025-11-15", perfiles: [{ id: "prf-afanador", nombre: "Afanador" }], disponible_para_contratos: true, estatus: "Activo", centro_trabajo: { id: "ubi-mty", nombre: "Planta Monterrey" } },
  { id: "empl-p4", folio: "E-0007", nombre: "Ricardo Garza Leal", curp: "GALR870130HNLRLC02", nss: "12345678923", empresa: { id: "emp-propia", razon_social: "Grupo Ejemplo SA de CV" }, puesto: "Afanador", perfiles: [{ id: "prf-afanador", nombre: "Afanador" }], disponible_para_contratos: true, estatus: "Activo", centro_trabajo: { id: "ubi-mty", nombre: "Planta Monterrey" } },
  { id: "empl-1", folio: "E-0001", nombre: "María López Hernández", curp: "LOHM900101MNLPRR01", nss: "12345678901", empresa: { id: "emp-limpieza", razon_social: "Limpieza Integral del Norte SA de CV" }, puesto: "Afanadora", perfiles: [{ id: "prf-afanador", nombre: "Afanador" }], disponible_para_contratos: true, estatus: "Activo" },
  { id: "empl-2", folio: "E-0002", nombre: "José Ramírez Cantú", curp: "RACJ880312HNLMNS02", empresa: { id: "emp-limpieza", razon_social: "Limpieza Integral del Norte SA de CV" }, puesto: "Afanador", perfiles: [{ id: "prf-afanador", nombre: "Afanador" }], disponible_para_contratos: true, estatus: "Activo" },
  { id: "empl-3", folio: "E-0003", nombre: "Luis Fernández Ortiz", curp: "FEOL850720HNLRRS03", empresa: { id: "emp-vigilancia", razon_social: "Vigilancia Táctica SA de CV" }, puesto: "Guardia", perfiles: [{ id: "prf-guardia", nombre: "Guardia de seguridad" }], disponible_para_contratos: true, estatus: "Activo" },
  { id: "empl-4", folio: "E-0004", nombre: "Carmen Ruiz Treviño", curp: "RUTC920215MNLZRR04", empresa: { id: "emp-vigilancia", razon_social: "Vigilancia Táctica SA de CV" }, puesto: "Guardia", perfiles: [{ id: "prf-guardia", nombre: "Guardia de seguridad" }], disponible_para_contratos: false, vetado: { fecha: "2026-10-02", motivo: "Abandono de puesto", por: "Laura Méndez" }, estatus: "Inactivo" },
];

const cumplimientoVacio = { total: null, contrato: null, empleados: null, periodicos: null };

export const CONTRATOS: Contrato[] = [
  {
    id: "cto-limpieza",
    folio: "C-0001",
    numero_contrato: "CPS/2026/014",
    relacion: "rel-limpieza",
    cliente: RELACIONES[0].cliente,
    contratista: RELACIONES[0].contratista,
    objeto: "Servicio de limpieza de oficinas corporativas",
    monto: 480000,
    inicio: "2026-02-01",
    fin: "2026-12-10",
    responsable: { id: 1, nombre: "Laura Méndez" },
    contrato_firmado: pdf("contrato-limpieza.pdf"),
    permite_subcontratacion: true,
    servicios: [{ id: "srv-limpieza", nombre: "Limpieza de oficinas" }],
    perfiles: [{ perfil: { id: "prf-afanador", nombre: "Afanador" }, cantidad: 4, requerimientos_excluidos: [] }],
    equipos: [],
    ubicaciones: [{ ubicacion: { id: "ubi-mty", nombre: "Planta Monterrey" }, estatus: "Activa" }],
    empleados: [
      { empleado: { id: "empl-1", nombre: "María López Hernández" }, perfil: { id: "prf-afanador", nombre: "Afanador" }, fecha_alta: "2026-02-01" },
      { empleado: { id: "empl-2", nombre: "José Ramírez Cantú" }, perfil: { id: "prf-afanador", nombre: "Afanador" }, fecha_alta: "2026-02-01" },
    ],
    recurrencia: { tipo: "Por día", dias_semana: [0, 1, 2, 3, 4], hora_desde: "07:00", hora_hasta: "16:00" },
    estatus: "Activo",
    cumplimiento: cumplimientoVacio,
  },
  {
    id: "cto-vigilancia",
    folio: "C-0002",
    relacion: "rel-vigilancia",
    cliente: RELACIONES[1].cliente,
    contratista: RELACIONES[1].contratista,
    objeto: "Vigilancia 24/7 en planta Apodaca",
    monto: 1250000,
    inicio: "2026-03-15",
    fin: "2027-03-14",
    permite_subcontratacion: false,
    servicios: [{ id: "srv-vigilancia", nombre: "Vigilancia intramuros" }],
    perfiles: [{ perfil: { id: "prf-guardia", nombre: "Guardia de seguridad" }, cantidad: 6, requerimientos_excluidos: ["req-dc3"] }],
    equipos: [{ equipo: { id: "eq-camioneta", nombre: "Camioneta de patrullaje" }, clase: "Vehículo", cantidad: 1, requerimientos_excluidos: [] }],
    ubicaciones: [
      { ubicacion: { id: "ubi-apo", nombre: "Planta Apodaca" }, estatus: "Activa" },
      { ubicacion: { id: "ubi-sta", nombre: "CEDIS Santa Catarina" }, estatus: "En apertura" },
    ],
    empleados: [
      { empleado: { id: "empl-3", nombre: "Luis Fernández Ortiz" }, perfil: { id: "prf-guardia", nombre: "Guardia de seguridad" }, ubicacion: { id: "ubi-apo", nombre: "Planta Apodaca" }, fecha_alta: "2026-03-15" },
    ],
    recurrencia: { tipo: "Por día", dias_semana: [0, 1, 2, 3, 4, 5, 6], hora_desde: "00:00", hora_hasta: "23:59" },
    estatus: "En documentación",
    cumplimiento: cumplimientoVacio,
  },
  // La empresa propia como contratista (relación R-0003): Subir, Eliminar y Ligar empleados de ME-11.
  {
    id: "cto-delta",
    folio: "C-0003",
    relacion: "rel-cliente-delta",
    cliente: RELACIONES[2].cliente,
    contratista: RELACIONES[2].contratista,
    objeto: "Limpieza industrial de naves de producción",
    monto: 690000,
    inicio: "2026-04-01",
    fin: "2027-03-31",
    permite_subcontratacion: false,
    servicios: [{ id: "srv-limpieza", nombre: "Limpieza de oficinas" }],
    perfiles: [{ perfil: { id: "prf-afanador", nombre: "Afanador" }, cantidad: 3, requerimientos_excluidos: [] }],
    equipos: [{ equipo: { id: "eq-camioneta", nombre: "Camioneta de patrullaje" }, clase: "Vehículo", cantidad: 2, requerimientos_excluidos: [] }],
    ubicaciones: [{ ubicacion: { id: "ubi-mty", nombre: "Planta Monterrey" }, estatus: "Activa" }],
    empleados: [
      { empleado: { id: "empl-p3", nombre: "Ana Torres Villarreal" }, perfil: { id: "prf-afanador", nombre: "Afanador" }, fecha_alta: "2026-04-01" },
    ],
    estatus: "Pendiente", // lo mandó el cliente desde su cuenta; falta aceptarlo
    cumplimiento: cumplimientoVacio,
  },
];

/** ME-11 · Incidencias y fallas por contrato (C-0001 se queda sin registros: vacío del diseño). */
export const INCIDENCIAS: Record<string, IncidenciaContrato[]> = {
  "cto-vigilancia": [
    { id: "inc-1", folio: "I-0012", tipo: "Incidencia", descripcion: "Persona ajena intentó ingresar por el acceso de proveedores sin gafete", ubicacion: "Planta Apodaca · Caseta 2", prioridad: "Alta", fecha: "2026-11-24 22:15:00", reporto: "Luis Fernández Ortiz", estatus: "En proceso" },
    { id: "inc-2", folio: "F-0004", tipo: "Falla", descripcion: "Cámara del andén 3 sin imagen desde el cambio de turno", ubicacion: "Planta Apodaca · Andén 3", prioridad: "Media", fecha: "2026-11-20 07:40:00", reporto: "Luis Fernández Ortiz", estatus: "Abierto" },
    { id: "inc-3", folio: "I-0009", tipo: "Incidencia", descripcion: "Rondín nocturno incompleto: faltó el punto de control del estacionamiento", ubicacion: "Planta Apodaca · Estacionamiento", prioridad: "Baja", fecha: "2026-11-12 03:05:00", reporto: "Supervisor de turno", estatus: "Cerrado" },
    { id: "inc-4", folio: "F-0002", tipo: "Falla", descripcion: "Radio portátil con batería que no retiene carga", ubicacion: "CEDIS Santa Catarina", prioridad: "Baja", fecha: "2026-10-30 18:20:00", reporto: "Luis Fernández Ortiz", estatus: "Cerrado" },
  ],
  "cto-delta": [
    { id: "inc-5", folio: "I-0003", tipo: "Incidencia", descripcion: "Derrame de solvente en la nave 2 durante la limpieza", ubicacion: "Planta Monterrey · Nave 2", prioridad: "Alta", fecha: "2026-11-18 11:30:00", reporto: "Ana Torres Villarreal", estatus: "Cerrado" },
  ],
};

export const HISTORIAL: EventoContrato[] = [
  { id: "ev-1", contrato: "cto-limpieza", evento: "Creación", detalle: "Contrato creado", autor: "Laura Méndez", fecha: "2026-01-20 10:12:00" },
  { id: "ev-2", contrato: "cto-limpieza", evento: "Monto", detalle: "Monto: 420,000 → 480,000", antes: { monto: 420000 }, despues: { monto: 480000 }, documento: pdf("modificatorio-1.pdf"), autor: "Laura Méndez", fecha: "2026-06-03 16:40:00" },
  { id: "ev-3", contrato: "cto-vigilancia", evento: "Creación", detalle: "Contrato creado", autor: "Laura Méndez", fecha: "2026-03-10 09:00:00" },
];

const propia = { id: "emp-propia", nombre: "Grupo Ejemplo SA de CV" };

/* ME-07: documentos de la empresa propia que revisa Delta (R-0003), para que Mi empresa ›
   Cumplimiento se vea como el diseño: casi todo aceptado, con algunos rechazos y huecos. */
const delta = { id: "emp-cliente", nombre: "Corporativo Industrial Delta SA de CV" };
type Decision = "Aprobado" | "Rechazado" | "Pendiente";

const docPropio = (
  n: number, reqId: string, archivo: string, decision: Decision, fecha: string,
  extra: { periodo?: DocumentoBase["periodo"]; vigencia?: [string, string]; motivo?: string } = {},
): DocumentoBase => {
  const r = req(reqId);
  const estatus = decision === "Aprobado" ? "Aceptado" : decision === "Rechazado" ? "Rechazado" : "Por revisar";
  return {
    id: `doc-p${n}`,
    folio: `D-${String(100 + n).padStart(4, "0")}`,
    nombre: extra.periodo ? `${r.nombre} ${extra.periodo.clave}` : r.nombre,
    categoria: "Fiscal",
    requerimiento: r,
    dueno: { tipo: "Empresa", empresa: propia },
    ...(extra.periodo ? { periodo: extra.periodo } : {}),
    ...(extra.vigencia ? { vigencia_inicio: extra.vigencia[0], vigencia_fin: extra.vigencia[1] } : {}),
    en_ceros: false,
    archivo: pdf(archivo),
    estatus,
    compartido_con: [delta],
    contratos: [{ id: "cto-delta", nombre: "C-0003" }],
    origen: "Carga",
    versiones: [{ numero: 1, archivo: pdf(archivo), estatus, subido_por: "Ana Torres Villarreal", fecha, ...(extra.motivo ? { motivo_rechazo: extra.motivo } : {}) }],
    comentarios: [],
    aprobaciones: [{
      cliente: delta, decision,
      ...(decision === "Pendiente" ? {} : { revisor: "Laura Méndez", fecha }),
      ...(extra.motivo ? { motivo: extra.motivo } : {}),
    }],
  };
};

/** Mensuales de enero a octubre del año en curso: rechazos y meses sin entregar por obligación. */
const HUECOS_MENSUALES: Record<string, { rechazados?: number[]; sinEntregar?: number[] }> = {
  "req-sipare": { rechazados: [3] },
  "req-cfdi-nomina": { rechazados: [1], sinEntregar: [4] },
  "req-isr-ret": { rechazados: [9] },
  "req-iva": { rechazados: [8], sinEntregar: [2] },
  "req-32d": {},
  "req-imss": { sinEntregar: [1] },
  "req-infonavit": { rechazados: [5] },
  "req-diot": { rechazados: [5], sinEntregar: [1] },
};

const documentosPropios = (): DocumentoBase[] => {
  const anio = new Date().getFullYear();
  const dd = (x: number) => String(x).padStart(2, "0");
  const docs: DocumentoBase[] = [];
  Object.entries(HUECOS_MENSUALES).forEach(([reqId, h]) => {
    for (let m = 1; m <= 10; m++) {
      if (h.sinEntregar?.includes(m)) continue;
      const clave = `${anio}-${dd(m)}`;
      const periodo = { clave, inicio: `${clave}-01`, fin: `${clave}-${dd(new Date(anio, m, 0).getDate())}` };
      const subida = `${anio}-${dd(m + 1)}-10 10:00:00`;
      // Octubre aún lo está revisando Delta.
      const decision: Decision = m === 10 ? "Pendiente" : h.rechazados?.includes(m) ? "Rechazado" : "Aprobado";
      docs.push(docPropio(docs.length + 1, reqId, `${reqId.slice(4)}-${clave}.pdf`, decision, subida, {
        periodo, ...(decision === "Rechazado" ? { motivo: "El documento no corresponde al periodo" } : {}),
      }));
    }
  });
  // Bimestrales B1–B4 y cuatrimestrales C1–C2 aceptados; B5 sin entregar (el pendiente del diseño).
  const fin = (m: number) => `${anio}-${dd(m)}-${dd(new Date(anio, m, 0).getDate())}`;
  [1, 2, 3, 4].forEach((b) => {
    const periodo = { clave: `${anio}-B${b}`, inicio: `${anio}-${dd(b * 2 - 1)}-01`, fin: fin(b * 2) };
    docs.push(docPropio(docs.length + 1, "req-infonavit-bim", `infonavit-${periodo.clave}.pdf`, "Aprobado", `${anio}-${dd(b * 2 + 1)}-12 10:00:00`, { periodo }));
  });
  [1, 2].forEach((c) => {
    const periodo = { clave: `${anio}-C${c}`, inicio: `${anio}-${dd(c * 4 - 3)}-01`, fin: fin(c * 4) };
    docs.push(docPropio(docs.length + 1, "req-icsoe", `icsoe-${periodo.clave}.pdf`, "Aprobado", `${anio}-${dd(c * 4 + 1)}-14 10:00:00`, { periodo }));
  });
  docs.push(docPropio(docs.length + 1, "req-repse", "repse.pdf", "Aprobado", `${anio}-02-15 09:00:00`, { vigencia: [`${anio - 1}-03-01`, `${anio + 2}-03-01`] }));
  docs.push(docPropio(docs.length + 1, "req-acta", "acta-constitutiva.pdf", "Aprobado", `${anio}-01-20 12:00:00`));
  return docs;
};

export const DOCUMENTOS: DocumentoBase[] = [
  {
    id: "doc-1",
    folio: "D-0001",
    nombre: "Opinión 32-D octubre 2026",
    categoria: "Fiscal",
    requerimiento: req("req-32d"),
    dueno: { tipo: "Empresa", empresa: { id: "emp-limpieza", nombre: "Limpieza Integral del Norte SA de CV" } },
    periodo: { clave: "2026-10", inicio: "2026-10-01", fin: "2026-10-31" },
    en_ceros: false,
    archivo: pdf("32d-2026-10.pdf"),
    estatus: "Aceptado",
    compartido_con: [propia],
    contratos: [{ id: "cto-limpieza", nombre: "C-0001" }],
    origen: "Carga",
    versiones: [{ numero: 1, archivo: pdf("32d-2026-10.pdf"), estatus: "Aceptado", subido_por: "Jorge Salinas", fecha: "2026-11-05 11:00:00" }],
    comentarios: [],
    aprobaciones: [{ cliente: propia, decision: "Aprobado", revisor: "Laura Méndez", fecha: "2026-11-06 09:30:00" }],
  },
  {
    id: "doc-2",
    folio: "D-0002",
    nombre: "INE María López",
    categoria: "Identificación",
    requerimiento: req("req-ine"),
    dueno: { tipo: "Persona", empresa: { id: "emp-limpieza", nombre: "Limpieza Integral del Norte SA de CV" }, empleado: { id: "empl-1", nombre: "María López Hernández" } },
    en_ceros: false,
    vigencia_fin: "2031-05-01",
    archivo: pdf("ine-maria.pdf"),
    estatus: "Por revisar",
    compartido_con: [propia],
    contratos: [{ id: "cto-limpieza", nombre: "C-0001" }],
    origen: "Carga",
    versiones: [{ numero: 1, archivo: pdf("ine-maria.pdf"), estatus: "Por revisar", subido_por: "Jorge Salinas", fecha: "2026-11-15 13:20:00" }],
    comentarios: [{ autor: "Jorge Salinas", fecha: "2026-11-15 13:21:00", texto: "Se sube por ambos lados." }],
    aprobaciones: [{ cliente: propia, decision: "Pendiente" }],
  },
  {
    id: "doc-3",
    folio: "D-0003",
    nombre: "INE Luis Fernández",
    categoria: "Identificación",
    requerimiento: req("req-ine"),
    dueno: { tipo: "Persona", empresa: { id: "emp-vigilancia", nombre: "Vigilancia Táctica SA de CV" }, empleado: { id: "empl-3", nombre: "Luis Fernández Ortiz" } },
    en_ceros: false,
    archivo: pdf("ine-luis-v2.pdf"),
    estatus: "Rechazado",
    compartido_con: [propia],
    contratos: [{ id: "cto-vigilancia", nombre: "C-0002" }],
    origen: "Carga",
    versiones: [
      { numero: 1, archivo: pdf("ine-luis.pdf"), estatus: "Rechazado", subido_por: "Ana Torres", fecha: "2026-10-20 10:00:00", motivo_rechazo: "Ilegible" },
      { numero: 2, archivo: pdf("ine-luis-v2.pdf"), estatus: "Rechazado", subido_por: "Ana Torres", fecha: "2026-11-02 10:00:00", motivo_rechazo: "Falta reverso" },
    ],
    comentarios: [],
    aprobaciones: [{ cliente: propia, decision: "Rechazado", revisor: "Laura Méndez", fecha: "2026-11-03 12:00:00", motivo: "Falta reverso" }],
  },
  ...documentosPropios(),
];

/* MX-04 · Sesiones del año con empleados de la empresa propia y su asistencia, para la matriz
   de Mi empresa › Cumplimiento › Sesiones (asistencia, faltas, programadas y no inscritos). */
const sesionPropia = (
  id: string, nombre: string, tipo: Sesion["tipo"], fecha: string, horas: [string, string], instructor: string,
  descripcion: string, extra: Partial<Sesion>, participantes: [string, string, Record<string, "Asistió" | "Faltó">][],
): Sesion => ({
  id, nombre, descripcion, tipo, instructor, fecha_inicio: fecha, fecha_fin: fecha, hora_inicio: horas[0], hora_fin: horas[1],
  lugar: "Sala de capacitación, Planta Monterrey", modalidad: "Presencial", areas: [{ id: "area-cap", nombre: "Sala de capacitación" }],
  cupo: 20, examenes: [], otorgados: [], recursos: [], temario: [], estatus: "Programada",
  participantes: participantes.map(([eid, enombre, asistencia]) => ({ empleado: { id: eid, nombre: enombre }, asistencia })),
  ...extra,
});

const sesionesPropias = (): Sesion[] => {
  const a = new Date().getFullYear();
  const pedro = "Pedro Salinas Ruiz", ana = "Ana Torres Villarreal", ricardo = "Ricardo Garza Leal", laura = "Laura Méndez Garza";
  return [
    sesionPropia("ses-p1", "Inducción a planta para personal de nuevo ingreso", "Inducción", `${a}-01-05`, ["08:00", "10:00"], "Ricardo Salinas Ortega",
      "Recorrido por instalaciones, reglas de acceso, rutas de evacuación y uso de EPP.",
      { examenes: [req("req-examen-seguridad")] },
      [["empl-p2", pedro, { [`${a}-01-05`]: "Asistió" }], ["empl-p3", ana, { [`${a}-01-05`]: "Asistió" }], ["empl-p4", ricardo, { [`${a}-01-05`]: "Faltó" }]]),
    sesionPropia("ses-p2", "Uso y cuidado del equipo de protección personal", "Capacitación", `${a}-03-12`, ["09:00", "12:00"], "Ing. Raúl Pérez",
      "Selección, ajuste, limpieza y reemplazo del EPP según el puesto.", {},
      [["empl-p3", ana, { [`${a}-03-12`]: "Asistió" }], ["empl-p4", ricardo, { [`${a}-03-12`]: "Asistió" }]]),
    sesionPropia("ses-p3", "Manejo de residuos peligrosos", "Plática", `${a}-06-20`, ["10:00", "11:00"], "Ing. Raúl Pérez",
      "Separación, etiquetado y almacenamiento temporal de residuos peligrosos.", {},
      [["empl-p2", pedro, { [`${a}-06-20`]: "Faltó" }], ["empl-p4", ricardo, { [`${a}-06-20`]: "Asistió" }], ["empl-p1", laura, { [`${a}-06-20`]: "Asistió" }]]),
    sesionPropia("ses-p4", "Plática de 5 minutos de seguridad", "Plática", `${a}-09-08`, ["07:30", "07:45"], "Supervisor de turno",
      "Repaso de los incidentes de la semana y medidas preventivas.", {},
      [["empl-p2", pedro, { [`${a}-09-08`]: "Asistió" }], ["empl-p3", ana, { [`${a}-09-08`]: "Asistió" }]]),
    sesionPropia("ses-p5", "Brigada contra incendios", "Capacitación", `${a}-12-15`, ["08:00", "14:00"], "Protección Civil Monterrey",
      "Uso de extintores, combate de conatos y coordinación de la brigada.",
      { otorgados: [req("req-dc3")] },
      [["empl-p2", pedro, {}], ["empl-p3", ana, {}]]),
  ];
};

export const SESIONES: Sesion[] = [
  {
    id: "ses-1",
    nombre: "Inducción de seguridad",
    tipo: "Curso",
    instructor: "Ing. Raúl Pérez",
    fecha_inicio: "2026-11-24",
    fecha_fin: "2026-11-24",
    hora_inicio: "09:00",
    hora_fin: "13:00",
    lugar: "Sala de capacitación, Planta Monterrey",
    modalidad: "Presencial",
    areas: [{ id: "area-cap", nombre: "Sala de capacitación" }],
    cupo: 20,
    examenes: [req("req-examen-seguridad")],
    otorgados: [req("req-examen-seguridad")],
    recursos: [],
    temario: [
      { tema: "Reglamento interno", leccion: "Accesos y gafetes", minutos: 30, material_tipo: "Presentación", material_origen: "Archivo", material: pdf("reglamento.pdf") },
      { tema: "Reglamento interno", leccion: "Zonas restringidas", minutos: 20, material_tipo: "Video", material_origen: "Enlace", material: "https://example.com/video" },
    ],
    participantes: [
      { empleado: { id: "empl-1", nombre: "María López Hernández" }, asistencia: {} },
      { empleado: { id: "empl-3", nombre: "Luis Fernández Ortiz" }, asistencia: {} },
    ],
    estatus: "Programada",
  },
  ...sesionesPropias(),
];

/* ME-08: activos de la empresa propia (EMPRESA_ACTIVA de los mocks). */
export const ACTIVOS: Activo[] = [
  {
    id: "act-1", folio: "A-0001", nombre: "Camioneta de supervisión", clase: "Vehículo",
    foto: { name: "pickup.jpg", file_url: "https://example.com/mock/pickup.jpg" },
    marca: "Nissan", modelo: "NP300", estado: "Activo", disponible: true, inventario: "Único", cantidad: null,
    ubicacion: "Planta Monterrey", area: "Patio de maniobras", asignado: { id: "empl-p2", nombre: "Pedro Salinas Ruiz" },
    adquisicion: "2025-03-10", costo: 420000, ultimo_mantenimiento: "2026-09-15",
    empresa: { id: "emp-propia", nombre: "Grupo Ejemplo SA de CV" },
    vehiculo: {
      tipo: "Pick up", serie_chasis: "3N6AD33A0KK800001", serie_motor1: "QR25-123456", serie_motor2: null,
      kilometraje: { valor: 48210, fecha: "2026-11-10" }, horometro: { valor: null, fecha: null },
      kilometraje2: { valor: null, fecha: null }, horometro2: { valor: null, fecha: null },
    },
  },
  {
    id: "act-2", folio: "A-0002", nombre: "Taladro percutor", clase: "Herramienta",
    foto: { name: "taladro.jpg", file_url: "https://example.com/mock/taladro.jpg" },
    marca: "Bosch", modelo: null, estado: "Activo", disponible: true, inventario: "Stock", cantidad: 4,
    ubicacion: "Planta Monterrey", area: "Almacén", asignado: null,
    adquisicion: "2026-01-20", costo: 2500, ultimo_mantenimiento: null,
    empresa: { id: "emp-propia", nombre: "Grupo Ejemplo SA de CV" },
  },
];

export const MANTENIMIENTOS: Mantenimiento[] = [
  {
    id: "mant-1", folio: "M-0001", activo: { id: "act-1", nombre: "Camioneta de supervisión" },
    asignado: { id: "empl-p2", nombre: "Pedro Salinas Ruiz" }, prioridad: "Media", fecha_limite: "2026-12-05",
    descripcion: "Servicio de 50,000 km", estatus: "Abierta", fecha_cierre: null,
    historial: [{ estatus: "Abierta", comentario: "Programar en taller autorizado", evidencias: [], autor: "Laura Méndez", fecha: "2026-11-20 09:00:00" }],
  },
];

/* R-07 / ME-05: una sanción vigente a un empleado de Limpieza (contratista de la empresa propia). */
export const SANCIONES: Sancion[] = [
  {
    id: "san-1", folio: "S-0001", sujeto_tipo: "Empleado",
    empleado: { id: "empl-2", nombre: "José Ramírez Cantú" },
    empresa: { id: "emp-limpieza", nombre: "Limpieza Integral del Norte SA de CV" },
    registra: { id: "emp-propia", nombre: "Grupo Ejemplo SA de CV" },
    relacion: { id: "rel-limpieza", nombre: "R-0001" }, contrato: null,
    motivo: "No portar EPP", motivo_otro: null, fecha: "2026-11-20",
    sin_acceso: true, dias_sin_acceso: 8, inicio_suspension: "2026-11-21", fin_suspension: "2026-11-28",
    registro: "Laura Méndez", acta: null,
    comentarios: [{ autor: "Laura Méndez", fecha: "2026-11-20 10:15:00", texto: "Sin casco en zona de carga", evidencias: [{ name: "foto.jpg", file_url: "https://example.com/mock/foto.jpg" }] }],
    evidencias: 1, estatus: "Vigente",
  },
];
