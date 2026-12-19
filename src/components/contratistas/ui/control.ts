"use client";
// Lo que comparten los controles de formulario (Campo.tsx, Selectores.tsx, Fecha y Hora):
// el contexto de <Campo> (id, error) y las clases de borde, foco y error.
import { createContext, useContext } from "react";

export const CampoCtx = createContext<{ id?: string; errorId?: string; invalido?: boolean }>({});

/** Lo que comparten input, select y textarea: borde, foco y error. */
export const CONTROL =
  "w-full border bg-c10-surface text-sm text-c10-title outline-none transition-[border-color,box-shadow] duration-150 ease-in-out placeholder:text-c10-faint " +
  "focus:border-c10-acc focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)] disabled:cursor-not-allowed disabled:opacity-50";

/** Anillo de foco o de abierto. */
export const ANILLO = "border-c10-acc shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)]";

export const borde = (invalido?: boolean) => (invalido ? "border-red-600" : "border-c10-line");

export const useCampo = (id?: string, invalido?: boolean) => {
  const c = useContext(CampoCtx);
  const inv = invalido ?? c.invalido;
  return { id: id ?? c.id, inv, "aria-invalid": inv || undefined, "aria-describedby": c.errorId };
};

/** Búsqueda del diseño (c10-select.js): por palabras, sin acentos, sin importar el orden ni el plural. */
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const coincide = (texto: string, q: string) => {
  const t = norm(texto);
  return norm(q)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .every((w) => t.includes(w.length > 4 ? w.replace(/(es|s)$/, "") : w));
};
