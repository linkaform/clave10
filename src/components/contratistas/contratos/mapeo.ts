// ME-13 · Reglas del panel de mapeo y homologación. La similitud y la sugerencia las
// calcula el back (sugerir_mapeo); aquí solo se arma lo que se manda y se muestra.
import type { FilaMapeo, FilaMapeoInput, NivelMapeo, RequerimientoCatalogo, SugerenciaMapeo } from "@/types/contratistas";

/** El modelo dice Persona y Equipo; en pantalla son Empleado y Activo. */
export const NIVELES: { k: NivelMapeo; etiqueta: string; clase: string }[] = [
  { k: "Empresa", etiqueta: "Empresa", clase: "bg-green-100 text-green-700" },
  { k: "Persona", etiqueta: "Empleado", clase: "bg-c10-blue-light text-blue-700" },
  { k: "Equipo", etiqueta: "Activo", clase: "bg-orange-100 text-orange-800" },
];
export const nivel = (k: NivelMapeo | null | undefined) => NIVELES.find((n) => n.k === k) ?? NIVELES[1];

/** Como el back: sin acentos, MAYÚSCULAS, "_" entre palabras, máx. 24. */
export const codigoSistema = (t: string, recortarOrillas = true) => {
  const c = t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 24);
  return recortarOrillas ? c.replace(/^_+|_+$/g, "") : c.replace(/^_+/, "");
};

export const aInput = (filas: FilaMapeo[]): FilaMapeoInput[] =>
  filas.map((f) => ({ origen: f.origen, nivel: f.nivel, requerimiento_id: f.requerimiento?.id ?? null, similitud: f.similitud }));

export const deSugerencia = ({ origen, nivel: n, requerimiento, similitud }: SugerenciaMapeo): FilaMapeo => ({
  origen, nivel: n, requerimiento, similitud,
});

/** Catálogo agrupado por nivel para el selector ("Nivel Empresa", "Nivel Empleado"…). */
export const porNivel = (catalogo: RequerimientoCatalogo[]) =>
  NIVELES.map((n) => ({ ...n, items: catalogo.filter((r) => (r.nivel ?? "Persona") === n.k) })).filter((g) => g.items.length);

/** ¿Cambió algo respecto a lo guardado? */
export const distinto = (a: FilaMapeo[], b: FilaMapeo[]) => JSON.stringify(aInput(a)) !== JSON.stringify(aInput(b));
