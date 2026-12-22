"use client";

import { Dispatch, SetStateAction, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { SearchFacet } from "@/components/common/FacetSearch";

// Lo que mandan por la URL los elementos de menú de Operaciones (spec operaciones-013), con el mismo
// contrato que los de Incidencias: `?action=nueva_tarea` / `?action=nueva_solicitud` abre el alta y
// `?status=abierto` / `?status=cerrado` filtra por estatus (Abiertas y Cerradas).

// Estatus de cada filtro del menú: abierta es lo que sigue en curso; cerrada, lo que ya terminó.
const STATUS_BY_PARAM: Record<string, string[]> = {
  abierto: ["asignada", "en_progreso", "en_espera"],
  cerrado: ["completada", "descartada"],
};

interface Options {
  /** Valor de `action` que abre el alta: nueva_tarea en Tareas, nueva_solicitud en Solicitudes. */
  createAction: string;
  /** Abre el modal del alta (debe ser estable: va en las dependencias de un efecto). */
  openCreate: () => void;
  setFacets: Dispatch<SetStateAction<SearchFacet[]>>;
}

export function useTareasMenuParams({ createAction, openCreate, setFacets }: Options) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const action = searchParams.get("action");
  const status = searchParams.get("status");

  // "+ Nueva ...": abre el alta.
  useEffect(() => {
    if (action === createAction) openCreate();
  }, [action, createAction, openCreate]);

  // "Abiertas" y "Cerradas": ponen el filtro de estatus; "Todas" (sin `status`) lo quita. Solo cuando
  // la URL cambia: entrar a la pantalla sin filtro de menú no toca lo que ya hubiera en el buscador.
  const lastStatus = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastStatus.current === status) return;
    const first = lastStatus.current === undefined;
    lastStatus.current = status;
    if (first && !status) return;
    const values = status ? STATUS_BY_PARAM[status] : undefined;
    setFacets((prev) => {
      const rest = prev.filter((f) => f.key !== "status");
      return values ? [...rest, { key: "status", values, exact: true }] : rest;
    });
  }, [status, setFacets]);

  /** Al cerrar el alta se quita `action` de la URL, para que el mismo menú pueda volver a abrirla. */
  const clearAction = useCallback(() => {
    if (!searchParams.get("action")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("action");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }, [pathname, router, searchParams]);

  return { clearAction };
}
