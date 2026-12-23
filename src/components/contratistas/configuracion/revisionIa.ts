// Revisión con IA: qué se revisa siempre y criterios sugeridos por documento.

/** Igual que MAX_PROMPT_IA en el back. */
export const MAX_PROMPT_IA = 2000;

/** Lo que la IA revisa en todos los documentos, sin configurarse (doc_auto_decision). */
export const SIEMPRE = [
  "Se puede leer completo",
  "Es el documento que se pidió",
  "Pertenece al contratista o empleado correcto",
  "Está vigente",
];

// La IA solo recibe el documento y la fecha de hoy. Un criterio que compara con otros datos
// (RFC del contratista, periodo que se pide, vehículo del empleado) sale "no se pudo confirmar"
// y deja el documento por revisar: no van aquí.
// Un requerimiento nuevo nace con ellos y uno que no se cumple rechaza: patrones acotados.
const SUGERIDOS: [RegExp, string[]][] = [
  [/32-?D|opini[oó]n.*\bSAT\b/i, ["El sentido de la opinión es positivo", "Se emitió en los últimos 30 días"]],
  [/opini[oó]n.*\bIMSS\b/i, ["El sentido de la opinión es positivo", "Se emitió en los últimos 30 días"]],
  [/opini[oó]n.*INFONAVIT/i, ["Indica que no tiene adeudos"]],
  [/situaci[oó]n fiscal|\bCSF\b/i, ["El estatus en el padrón es activo", "Se emitió en los últimos 90 días"]],
  [/REPSE/i, ["Incluye el folio de registro"]],
  [/ICSOE|SISUB/i, ["Es el acuse con sello o folio de recepción"]],
  [/SIPARE|(pago|aportaci|cuota).*(INFONAVIT|\bIMSS\b)/i, ["Trae el comprobante de pago del banco"]],
  [/(declaraci|pago|acuse).*(\bISR\b|\bIVA\b)|\bDIOT\b/i, ["Es el acuse del SAT con folio de operación"]],
  [/licencia.*(federal|conducir|manejo)/i, ["Es una licencia federal", "Indica la categoría"]],
  [/identificaci[oó]n oficial|\bINE\b/i, ["Se ven el frente y el reverso", "La foto se distingue"]],
  [/DC-?3/i, ["Incluye el nombre del curso y su duración", "Tiene la firma del instructor", "Trae la CURP del trabajador"]],
  [/p[oó]liza|seguro de/i, ["Indica la suma asegurada", "Trae el comprobante de pago o dice que está pagada"]],
  [/comprobante de domicilio/i, ["Muestra la dirección completa", "Se emitió en los últimos 90 días"]],
  [/acta constitutiva|poder (notarial|del representante)/i, ["Está notariada", "Incluye los datos de inscripción en el Registro Público"]],
];

export const sugeridosDe = (nombre: string) => SUGERIDOS.find(([re]) => re.test(nombre))?.[1] ?? [];

export type Origen = "Sugerido" | "Personalizado" | "Solo lo básico";

export const origenDe = (nombre: string, criterios: string[], prompt?: string): Origen => {
  if (prompt?.trim()) return "Personalizado";
  if (!criterios.length) return "Solo lo básico";
  return criterios.join("|") === sugeridosDe(nombre).join("|") ? "Sugerido" : "Personalizado";
};
