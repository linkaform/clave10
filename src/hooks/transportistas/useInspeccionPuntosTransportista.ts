"use client";

import { useQuery } from "@tanstack/react-query";
import { getFormFieldsTransportista, getFormasInspeccionTransportista } from "@/services/endpoints";
import type { InspeccionesConfiguradas } from "@/components/transportista/agregar-unidad-modal";

// field_id de los 3 campos de medida interior — estables aunque se renombre el label.
const CONTENEDOR_MEDIDA_FIELD_IDS = {
  altura: "d412fb9f428dfc231c9bc3f0",
  ancho: "6477c73222d9b7e8dd1de3b9",
  longitud: "d7c19cbd2cfe6b19f848d697",
};

// field_id de los campos de la forma de Inspección de Sello default. Una forma de
// sello custom se resuelve por estos ids o, si no los tiene, por tipo y label
// (ver resolverSello).
const SELLO_ISO_FIELD_ID = "1e534c51db80d867b1922c86";
const SELLO_VVTT_FIELD_ID = "92ab37dbe06381e6100f88f0";
const SELLO_FISICO_FIELD_ID = "ad57d9e43537244dc2f66280";
const SELLO_ESPERADO_FIELD_ID = "22e2974e099b937e4c9c7094";
const SELLO_COMENTARIOS_FIELD_ID = "0e009f7829544463cbf89e1e";
const SELLO_EVIDENCIA_FIELD_IDS: Record<string, string> = {
  foto_sello: "1defc3e446a9ebd00c649dbc",
  sello_puertas: "26f5f07d55f304e9015ae64d",
  puertas_completas: "be928c48d8a6353077ec5eba",
  placas_economico: "d7479071e6aabdeaa10ce41b",
  identificacion_operador: "718a0a37c5a6965b2127d2c0",
};

export interface ApiFormField {
  field_id: string;
  label: string;
  field_type: string;
  options: { label: string; value: string }[];
  required?: boolean;
}

export interface ApiFormPage {
  page_name: string;
  fields: ApiFormField[];
}

export interface ApiFormFieldsResult {
  form_id: string;
  pages: ApiFormPage[];
}

export interface MedidasLabels {
  altura: string;
  ancho: string;
  longitud: string;
}

export interface SelloClasificacionOption {
  value: string;
  sigla: string;
  label: string;
}

export interface SelloVvttPunto {
  key: string;
  sigla: string;
  label: string;
  descripcion: string;
}

export interface PuntoConId {
  field_id: string;
  label: string;
  // Detectados por adyacencia (ver extractPuntos): el radio de cada punto,
  // en la forma real de cuenta 10, va seguido de su propio textarea de
  // comentario y su propio campo de imágenes de evidencia. Cualquier forma
  // custom que replique ese patrón (radio → textarea → images consecutivos)
  // se beneficia igual, sin depender de una lista fija por posición/slug.
  comentarioFieldId?: string;
  evidenciaFieldId?: string;
  // El value real de las opciones "Sí"/"No" de ESTE campo en Linkaform — no se
  // puede asumir que siempre sea el string "sí"/"no": la forma default de
  // cuenta 10 usa "sí" (con acento) porque así se escribió el label ahí, pero
  // una forma custom puede tener "si" (sin acento) u otra variante. Se resuelve
  // por opciones reales del campo, no por texto fijo (ver resolverSiNo).
  siValue?: string;
  noValue?: string;
  // `required` real del campo en Linkaform (get_form_fields) — si el punto ya
  // fue contestado, el comentario/evidencia marcado como requerido debe
  // exigirse antes de guardar (ver validarPuntosRequeridos en page.tsx). Un
  // punto sin tocar nunca se bloquea por esto.
  comentarioRequired?: boolean;
  evidenciaRequired?: boolean;
  // Título del bloque al que pertenece el punto: el último campo `description`
  // que lo antecede en la forma (ej. "Trailer", "Contenedores Refrigerados").
  seccion?: string;
}

// Fila del modo "filas": un checkbox cuyas opciones son las columnas.
export interface FilaConOpciones extends PuntoConId {
  opciones: { label: string; value: string }[];
}

export interface ColumnaFila {
  value: string;
  label: string;
}

// field_id que cumple cada dato de la inspección de sello en la forma resuelta.
// Los nombres son los que espera save_inspecciones_sello.
export interface SelloFieldIds {
  numero_de_sello_fisico?: string;
  numero_de_sello_esperado_revisado?: string;
  tipo_de_sello_clasificacion_iso_17712?: string;
  matriz_vttt_marca_cada_accion_verificada?: string;
  comentarios?: string;
  evidencias: Record<string, string>;
}

export type NormaInspeccion = "basc" | "ctpat" | "oea";

// Normaliza quitando acentos/mayúsculas para comparar "Sí"/"si"/"SI" como iguales.
const MAPA_ACENTOS: Record<string, string> = {
  á: "a", é: "e", í: "i", ó: "o", ú: "u", ñ: "n",
};
function normalizarTexto(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[áéíóúñ]/g, (c) => MAPA_ACENTOS[c] ?? c);
}

// Resuelve, para un campo radio tipo Sí/No, cuál de sus 2 opciones reales
// corresponde a "sí" y cuál a "no" — comparando value y label normalizados,
// en vez de asumir que el value literal sea "sí"/"no".
function resolverSiNo(options: { label: string; value: string }[]): { siValue?: string; noValue?: string } {
  const si = options.find((o) => normalizarTexto(o.value) === "si" || normalizarTexto(o.label) === "si");
  const no = options.find((o) => normalizarTexto(o.value) === "no" || normalizarTexto(o.label) === "no");
  return { siValue: si?.value, noValue: no?.value };
}

// Una forma de contenedor resuelta para un subtipo dado (caja_seca/refrigerado).
// `modo` decide cómo se renderiza/guarda:
//  - "puntos" (ej. formas BASC, custom): mismo patrón que tractor — radio
//    Sí/No + comentario + evidencia propios por punto.
//  - "filas" (forma CTPAT default): grid de columnas fijas suciedad/plagas/fauna.
//
// Comentario y evidencia "generales" son campos de la forma que no le
// pertenecen a ningún punto. `admiteEvidenciaGeneral` dice si las fotos de la
// sección tienen dónde guardarse: un campo de imágenes libre o, en la forma
// default, su grupo "Fotos y Documentos" (lo escribe el back).
export type ContenedorFormResuelta =
  | {
      formId: string;
      modo: "puntos";
      puntos: PuntoConId[];
      comentarioGeneralFieldId: string | null;
      evidenciaGeneralFieldId: string | null;
      admiteEvidenciaGeneral: boolean;
    }
  | {
      formId: string;
      modo: "filas";
      filas: FilaConOpciones[];
      columnas: ColumnaFila[];
      medidasLabelsContenedor: MedidasLabels;
      comentarioGeneralFieldId: string | null;
      evidenciaGeneralFieldId: string | null;
      admiteEvidenciaGeneral: boolean;
    };

interface InspeccionPuntos {
  puntosTractor: PuntoConId[];
  // Indicador de siempre (basc si alguna fila de la ubicación es BASC). Se
  // conserva porque la app móvil lo usa igual; el badge usa normaResumen.
  norma: NormaInspeccion;
  // Norma de las formas que de verdad aplican (tractor, sello y contenedor de
  // cada subtipo): basc, ctpat o mixta. Una forma default cuenta como CTPAT.
  normaResumen: NormaInspeccion | "mixta";
  // Norma por forma efectiva; null si el back aún no la regresa.
  normaPorTipo: (Record<"tractor" | "caja_seca" | "refrigerado" | "sello", NormaInspeccion> & { remolque?: NormaInspeccion }) | null;
  // Problemas de la configuración de la ubicación (ej. filas duplicadas).
  avisos: string[];
  selloFormId: string;
  selloFieldIds: SelloFieldIds;
  // Datos que la forma de sello resuelta no tiene dónde guardar.
  selloFaltantes: string[];
  selloClasificaciones: SelloClasificacionOption[];
  selloVvttPuntos: SelloVvttPunto[];
  // Solo los slots de evidencia que la forma de sello tiene.
  selloEvidenciaLabels: Record<string, string>;
  // Forma resuelta para esta ubicación (default de cuenta 10, o una custom
  // configurada en "Configuración de Flujo de Transportistas").
  tractorFormId: string;
  // Comentario/evidencia generales: campos libres de la forma (que no son
  // comentario/evidencia de un punto). null si no tiene.
  tractorComentarioFieldId: string | null;
  tractorEvidenciaFieldId: string | null;
  tractorAdmiteEvidenciaGeneral: boolean;
  // Una entrada resuelta por subtipo — cada unidad de contenedor de la visita
  // usa la que corresponda a su propio tipo (ver inferSubtipoContenedor en
  // agregar-unidad-modal.tsx). Ambos subtipos se resuelven siempre, no solo
  // los presentes en la visita actual (el costo extra es nulo cuando ambos
  // caen al mismo form_id catch-all, vía el Map de fetch deduplicado).
  contenedorPorSubtipo: Record<"caja_seca" | "refrigerado", ContenedorFormResuelta>;
  // Forma de remolque de la ubicación; null si no la tiene configurada.
  remolque: ContenedorFormResuelta | null;
  configuradas: InspeccionesConfiguradas;
}

// Puntos de inspección (radio) con sus campos de comentario/evidencia propios,
// detectados por adyacencia en el orden real de la forma: un radio seguido de
// un textarea es su comentario; el campo de imágenes que sigue es su evidencia.
// Así el guardado deja de depender de una lista fija por posición — sobrevive
// a que se agreguen/quiten/reordenen puntos en Linkaform.
export function extractPuntos(fields: ApiFormField[]): PuntoConId[] {
  const puntos: PuntoConId[] = [];
  let seccion: string | undefined;
  fields.forEach((f, i) => {
    if (f.field_type === "description") {
      seccion = f.label?.trim() || undefined;
      return;
    }
    if (f.field_type !== "radio") return;
    let comentarioFieldId: string | undefined;
    let evidenciaFieldId: string | undefined;
    let comentarioRequired = false;
    let evidenciaRequired = false;
    let cursor = i + 1;
    if (fields[cursor]?.field_type === "textarea") {
      comentarioFieldId = fields[cursor].field_id;
      comentarioRequired = !!fields[cursor].required;
      cursor += 1;
    }
    if (fields[cursor]?.field_type === "images") {
      evidenciaFieldId = fields[cursor].field_id;
      evidenciaRequired = !!fields[cursor].required;
    }
    const { siValue, noValue } = resolverSiNo(f.options ?? []);
    puntos.push({
      field_id: f.field_id,
      label: f.label.replace(/^\d+\.\s*/, ""),
      comentarioFieldId,
      evidenciaFieldId,
      siValue,
      noValue,
      comentarioRequired,
      evidenciaRequired,
      seccion,
    });
  });
  return puntos;
}

// "Todos" es la opción de marcar la fila completa: en la UI es su propia
// columna y nunca se guarda como valor.
const esOpcionTodos = (o: { label: string; value: string }) =>
  normalizarTexto(o.value) === "todos" || normalizarTexto(o.label) === "todos";

function extractFilas(fields: ApiFormField[]): FilaConOpciones[] {
  return fields
    .filter((f) => f.field_type === "checkbox")
    .map((f) => ({
      field_id: f.field_id,
      label: f.label,
      opciones: (f.options ?? []).filter((o) => !esOpcionTodos(o)),
    }));
}

// Columnas del modo filas: las opciones de los checkbox, en el orden en que
// aparecen (en la CTPAT default: suciedad, plagas, fauna).
function extractColumnas(filas: FilaConOpciones[]): ColumnaFila[] {
  const columnas: ColumnaFila[] = [];
  for (const fila of filas) {
    for (const o of fila.opciones) {
      if (!columnas.some((c) => c.value === o.value)) columnas.push({ value: o.value, label: o.label });
    }
  }
  return columnas;
}

// Campos que un punto ya usa como su comentario o evidencia: nunca pueden ser
// el comentario o la evidencia general (la foto general pisaba la del punto 1).
function camposDePuntos(puntos: PuntoConId[]): Set<string> {
  const usados = new Set<string>();
  for (const p of puntos) {
    if (p.comentarioFieldId) usados.add(p.comentarioFieldId);
    if (p.evidenciaFieldId) usados.add(p.evidenciaFieldId);
  }
  return usados;
}

// Primer campo libre de esos tipos: no hay convención de slug para el
// comentario o la evidencia general de una forma.
function extractCampoGeneral(fields: ApiFormField[], fieldTypes: string[], excluir: Set<string>): string | null {
  return fields.find((f) => fieldTypes.includes(f.field_type) && !excluir.has(f.field_id))?.field_id ?? null;
}

const SELLO_DATOS: { clave: Exclude<keyof SelloFieldIds, "evidencias">; nombre: string; defaultId: string; tipos: string[]; palabras: string[] }[] = [
  { clave: "numero_de_sello_fisico", nombre: "No. de sello físico", defaultId: SELLO_FISICO_FIELD_ID, tipos: ["text"], palabras: ["fisico"] },
  { clave: "numero_de_sello_esperado_revisado", nombre: "No. de sello esperado", defaultId: SELLO_ESPERADO_FIELD_ID, tipos: ["text"], palabras: ["esperado"] },
  { clave: "tipo_de_sello_clasificacion_iso_17712", nombre: "Clasificación ISO 17712", defaultId: SELLO_ISO_FIELD_ID, tipos: ["radio", "select"], palabras: ["iso", "clasificacion"] },
  { clave: "matriz_vttt_marca_cada_accion_verificada", nombre: "Matriz VVTT", defaultId: SELLO_VVTT_FIELD_ID, tipos: ["checkbox"], palabras: ["vttt", "vvtt", "verific"] },
  { clave: "comentarios", nombre: "Comentarios", defaultId: SELLO_COMENTARIOS_FIELD_ID, tipos: ["textarea", "text"], palabras: ["comentario", "observacion"] },
];

// Qué campo de la forma de sello guarda cada dato. Primero por el field_id de
// la forma default; si una forma custom no lo tiene, por tipo de campo y label.
// Las fotos van por field_id default o, si no, por orden de los campos de
// imágenes. Lo que no se encuentra queda en `faltantes` para avisarlo.
function resolverSello(fields: ApiFormField[]): { fieldIds: SelloFieldIds; faltantes: string[]; labels: Record<string, string> } {
  // Sin campos (no se pudo leer la forma) se usan los de la default, como antes.
  if (!fields.length) {
    return {
      fieldIds: {
        ...Object.fromEntries(SELLO_DATOS.map((d) => [d.clave, d.defaultId])),
        evidencias: { ...SELLO_EVIDENCIA_FIELD_IDS },
      },
      faltantes: [],
      labels: { ...FALLBACK_SELLO_EVIDENCIA_LABELS },
    };
  }
  const usados = new Set<string>();
  const fieldIds: SelloFieldIds = { evidencias: {} };
  const faltantes: string[] = [];
  for (const dato of SELLO_DATOS) {
    const campo = fields.find((f) => f.field_id === dato.defaultId)
      ?? fields.find((f) =>
        !usados.has(f.field_id)
        && dato.tipos.includes(f.field_type)
        && dato.palabras.some((p) => normalizarTexto(f.label ?? "").includes(p)));
    if (campo) {
      usados.add(campo.field_id);
      fieldIds[dato.clave] = campo.field_id;
    } else {
      faltantes.push(dato.nombre);
    }
  }
  const imagenes = fields.filter((f) => f.field_type === "images");
  const labels: Record<string, string> = {};
  const slotsSinCampo: string[] = [];
  for (const [slot, id] of Object.entries(SELLO_EVIDENCIA_FIELD_IDS)) {
    const campo = imagenes.find((f) => f.field_id === id);
    if (campo) fieldIds.evidencias[slot] = campo.field_id;
    else slotsSinCampo.push(slot);
  }
  const libres = imagenes.filter((f) => !Object.values(fieldIds.evidencias).includes(f.field_id));
  slotsSinCampo.forEach((slot, i) => {
    if (libres[i]) fieldIds.evidencias[slot] = libres[i].field_id;
    else faltantes.push(`Foto: ${FALLBACK_SELLO_EVIDENCIA_LABELS[slot]}`);
  });
  for (const [slot, id] of Object.entries(fieldIds.evidencias)) {
    const label = imagenes.find((f) => f.field_id === id)?.label;
    // El front ya antepone "N. " al pintar el slot — se quita el que trae la API.
    labels[slot] = label ? label.replace(/^\d+\.\s*/, "") : FALLBACK_SELLO_EVIDENCIA_LABELS[slot];
  }
  return { fieldIds, faltantes, labels };
}

function extractMedidasLabels(
  fields: ApiFormField[],
  fieldIds: { altura: string; ancho: string; longitud: string },
  fallback: MedidasLabels,
): MedidasLabels {
  const labelOf = (fieldId: string, defaultLabel: string) =>
    fields.find((f) => f.field_id === fieldId)?.label ?? defaultLabel;
  return {
    altura: labelOf(fieldIds.altura, fallback.altura),
    ancho: labelOf(fieldIds.ancho, fallback.ancho),
    longitud: labelOf(fieldIds.longitud, fallback.longitud),
  };
}

function extractSelloClasificaciones(
  fields: ApiFormField[],
  fieldId: string,
  fallback: SelloClasificacionOption[],
): SelloClasificacionOption[] {
  const options = fields.find((f) => f.field_id === fieldId)?.options;
  if (!options?.length) return fallback;
  return options.map((o) => ({
    value: o.value,
    label: o.label,
    sigla: o.label.charAt(0).toUpperCase(),
  }));
}

function extractSelloVvttPuntos(
  fields: ApiFormField[],
  fieldId: string,
  fallback: SelloVvttPunto[],
): SelloVvttPunto[] {
  const options = fields.find((f) => f.field_id === fieldId)?.options;
  if (!options?.length) return fallback;
  return options.map((o) => {
    const [label, ...rest] = o.label.split(":");
    const trimmedLabel = label.trim();
    return {
      key: o.value,
      label: trimmedLabel,
      descripcion: rest.join(":").trim(),
      sigla: trimmedLabel.charAt(0).toUpperCase(),
    };
  });
}

const FALLBACK_MEDIDAS_LABELS: MedidasLabels = {
  altura: "Altura Interior",
  ancho: "Ancho Interior",
  longitud: "Longitud Interior",
};

const FALLBACK_SELLO_CLASIFICACIONES: SelloClasificacionOption[] = [
  { value: "indicative", sigla: "I", label: "Indicative" },
  { value: "security", sigla: "S", label: "Security" },
  { value: "high_security", sigla: "H", label: "High Security" },
];

const FALLBACK_SELLO_VVTT_PUNTOS: SelloVvttPunto[] = [
  { key: "view", sigla: "V", label: "View", descripcion: "Verificar visualmente el sello" },
  { key: "verify", sigla: "V", label: "Verify", descripcion: "Confirmar que el número coincide con documentos y sistemas" },
  { key: "tug", sigla: "T", label: "Tug", descripcion: "Jalar el sello para confirmar que está asegurado" },
  { key: "twist", sigla: "T", label: "Twist", descripcion: "Girar para detectar manipulación" },
];

const FALLBACK_SELLO_EVIDENCIA_LABELS: Record<string, string> = {
  foto_sello: "Foto del sello",
  sello_puertas: "Sello colocado en las puertas",
  puertas_completas: "Puertas completas del remolque",
  placas_economico: "Placas o económico",
  identificacion_operador: "Identificación del operador",
};

const SUBTIPOS_CONTENEDOR = ["caja_seca", "refrigerado"] as const;

export function useInspeccionPuntosTransportista(ubicacion?: string | null) {
  const { data, isLoading, error } = useQuery<InspeccionPuntos>({
    queryKey: ["inspeccionPuntosTransportista", ubicacion ?? null],
    // Sin ubicación no se puede resolver la forma: la query espera a que llegue.
    enabled: !!ubicacion,
    queryFn: async () => {
      // Los form_id salen siempre del back: get_formas_inspeccion_transportista
      // regresa la forma custom de la ubicación o, si no hay, la default de la
      // cuenta en curso. El front no guarda ids propios — los de una cuenta no
      // existen en otra (get_form_fields_transportista daría 404).
      const formasRes = await getFormasInspeccionTransportista(ubicacion as string);
      const formasRaw = ((formasRes as Record<string, unknown>)?.response as Record<string, unknown>)?.data
        ?? (formasRes as Record<string, unknown>)?.data;
      const formas = formasRaw as {
        tractor?: string;
        contenedor?: string;
        sello?: string;
        remolque?: string;
        contenedor_por_subtipo?: Record<string, string>;
        norma?: NormaInspeccion;
        norma_por_tipo?: {
          tractor?: NormaInspeccion;
          contenedor?: NormaInspeccion;
          sello?: NormaInspeccion;
          remolque?: NormaInspeccion;
          contenedor_por_subtipo?: Record<string, NormaInspeccion>;
        };
        norma_resumen?: NormaInspeccion | "mixta";
        defaults?: { tractor?: string; contenedor?: string; sello?: string };
        avisos?: string[];
      } | undefined;
      if (!formas?.tractor || !formas?.contenedor || !formas?.sello) {
        throw new Error("get_formas_inspeccion_transportista no regresó las formas de inspección");
      }
      const tractorFormId = formas.tractor;
      const selloFormId = formas.sello;
      const norma: NormaInspeccion = formas.norma || "ctpat";
      const npt = formas.norma_por_tipo;
      const normaPorTipo = npt
        ? {
            tractor: npt.tractor || "ctpat",
            caja_seca: npt.contenedor_por_subtipo?.["caja_seca"] || npt.contenedor || "ctpat",
            refrigerado: npt.contenedor_por_subtipo?.["refrigerado"] || npt.contenedor || "ctpat",
            sello: npt.sello || "ctpat",
            ...(npt.remolque && { remolque: npt.remolque }),
          }
        : null;
      // Con un back anterior (sin norma_resumen) se usa el indicador de siempre.
      const normaResumen = formas.norma_resumen || norma;
      // La forma default guarda las fotos generales en su grupo "Fotos y
      // Documentos" (lo escribe el back). Sin `defaults` (back anterior) se
      // muestra la evidencia general como siempre.
      const esDefault = (tipo: "tractor" | "contenedor" | "sello", formId: string) =>
        formas.defaults ? formas.defaults[tipo] === formId : true;
      // Catch-all: fila de contenedor sin subtipo especificado, o la default de
      // la cuenta si no hay nada configurado para esta ubicación.
      const contenedorFormIdPorSubtipo: Record<string, string> = {
        caja_seca: formas.contenedor_por_subtipo?.["caja_seca"] || formas.contenedor,
        refrigerado: formas.contenedor_por_subtipo?.["refrigerado"] || formas.contenedor,
      };

      const formIdsUnicos = Array.from(new Set([
        tractorFormId,
        selloFormId,
        ...SUBTIPOS_CONTENEDOR.map((s) => contenedorFormIdPorSubtipo[s]),
        ...(formas.remolque ? [formas.remolque] : []),
      ]));
      const res = await getFormFieldsTransportista(formIdsUnicos);
      const raw = ((res as Record<string, unknown>)?.response as Record<string, unknown>)?.data
        ?? (res as Record<string, unknown>)?.data;
      const forms = (raw as ApiFormFieldsResult[]) ?? [];
      const byId = new Map(forms.map((f) => [f.form_id, f]));
      const fieldsOf = (formId: string) =>
        byId.get(formId)?.pages.flatMap((p) => p.fields) ?? [];

      // El modo se detecta por la estructura real de la forma resuelta, no por
      // convención de nombre: un campo "radio" indica Patrón A (puntos, como
      // tractor); si no hay ninguno, se asume Patrón B (filas, como CTPAT).
      const resolverContenedor = (formId: string): ContenedorFormResuelta => {
        const fields = fieldsOf(formId);
        if (fields.some((f) => f.field_type === "radio")) {
          const puntos = extractPuntos(fields);
          const usados = camposDePuntos(puntos);
          const evidenciaGeneralFieldId = extractCampoGeneral(fields, ["images"], usados);
          return {
            formId,
            modo: "puntos",
            puntos,
            comentarioGeneralFieldId: extractCampoGeneral(fields, ["text", "textarea"], usados),
            evidenciaGeneralFieldId,
            admiteEvidenciaGeneral: esDefault("contenedor", formId) || !!evidenciaGeneralFieldId,
          };
        }
        // Se excluyen los 3 field_id de medidas — también son field_type "text"
        // y no deben confundirse con un campo de comentario general.
        const medidas = new Set(Object.values(CONTENEDOR_MEDIDA_FIELD_IDS));
        const filas = extractFilas(fields);
        const evidenciaGeneralFieldId = extractCampoGeneral(fields, ["images"], new Set());
        return {
          formId,
          modo: "filas",
          filas,
          columnas: extractColumnas(filas),
          medidasLabelsContenedor: extractMedidasLabels(fields, CONTENEDOR_MEDIDA_FIELD_IDS, FALLBACK_MEDIDAS_LABELS),
          comentarioGeneralFieldId: extractCampoGeneral(fields, ["text", "textarea"], medidas),
          evidenciaGeneralFieldId,
          admiteEvidenciaGeneral: esDefault("contenedor", formId) || !!evidenciaGeneralFieldId,
        };
      };

      const puntosTractor = extractPuntos(fieldsOf(tractorFormId));
      const usadosTractor = camposDePuntos(puntosTractor);
      const tractorEvidenciaFieldId = extractCampoGeneral(fieldsOf(tractorFormId), ["images"], usadosTractor);
      const sello = resolverSello(fieldsOf(selloFormId));

      return {
        puntosTractor,
        norma,
        normaResumen,
        normaPorTipo,
        avisos: formas.avisos ?? [],
        selloFormId,
        selloFieldIds: sello.fieldIds,
        selloFaltantes: sello.faltantes,
        selloClasificaciones: extractSelloClasificaciones(
          fieldsOf(selloFormId),
          sello.fieldIds.tipo_de_sello_clasificacion_iso_17712 ?? SELLO_ISO_FIELD_ID,
          FALLBACK_SELLO_CLASIFICACIONES,
        ),
        selloVvttPuntos: extractSelloVvttPuntos(
          fieldsOf(selloFormId),
          sello.fieldIds.matriz_vttt_marca_cada_accion_verificada ?? SELLO_VVTT_FIELD_ID,
          FALLBACK_SELLO_VVTT_PUNTOS,
        ),
        selloEvidenciaLabels: sello.labels,
        tractorFormId,
        tractorComentarioFieldId: extractCampoGeneral(fieldsOf(tractorFormId), ["text", "textarea"], usadosTractor),
        tractorEvidenciaFieldId,
        tractorAdmiteEvidenciaGeneral: esDefault("tractor", tractorFormId) || !!tractorEvidenciaFieldId,
        contenedorPorSubtipo: {
          caja_seca: resolverContenedor(contenedorFormIdPorSubtipo.caja_seca),
          refrigerado: resolverContenedor(contenedorFormIdPorSubtipo.refrigerado),
        },
        remolque: formas.remolque ? resolverContenedor(formas.remolque) : null,
        configuradas: {
          refrigerado: !!formas.contenedor_por_subtipo?.["refrigerado"],
          remolque: !!formas.remolque,
        },
      };
    },
    staleTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
  });

  return { data, isLoading, error };
}
