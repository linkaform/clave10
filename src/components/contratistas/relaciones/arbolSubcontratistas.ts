// R-08 · Arma el árbol de subcontratación a partir de la lista plana de get_arbol_relacion.
import type { Id, Relacion } from "@/types/contratistas";

export interface NodoArbol {
  relacion: Relacion;
  hijos: NodoArbol[];
}

/**
 * Hijos de `raizId` en árbol, por `relacion_padre`. Un nodo cuyo padre no vino en la
 * lista (no debería pasar) se cuelga de la raíz para no perderlo.
 */
export const armarArbol = (raizId: Id, relaciones: Relacion[]): NodoArbol[] => {
  const ids = new Set(relaciones.map((r) => r.id));
  const porPadre = new Map<Id, Relacion[]>();
  for (const r of relaciones) {
    const padre = r.relacion_padre && ids.has(r.relacion_padre) ? r.relacion_padre : raizId;
    porPadre.set(padre, [...(porPadre.get(padre) ?? []), r]);
  }
  const bajar = (id: Id, vistos: Set<Id>): NodoArbol[] =>
    (porPadre.get(id) ?? [])
      .filter((r) => !vistos.has(r.id))
      .sort((a, b) => a.contratista.razon_social.localeCompare(b.contratista.razon_social, "es"))
      .map((r) => ({ relacion: r, hijos: bajar(r.id, new Set([...vistos, r.id])) }));
  return bajar(raizId, new Set([raizId]));
};
