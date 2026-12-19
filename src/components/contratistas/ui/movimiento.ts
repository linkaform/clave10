"use client";
// Movimiento de contratistas. Diseño: Inicio.dc.html (MENÚ KARINA, Flujo industrial),
// <style> del inicio y c10-ftab.js / c10-tbl.js. Las clases CSS (.c10-new-card,
// .c10-pop, .c10-sl-r…) viven en app/globals.css, sección "Contratistas · movimiento";
// aquí van los mismos tiempos para lo que se anima desde JS (WAAPI, transiciones inline).
import { useEffect, useState } from "react";

/** Duraciones en ms. */
export const DURACION = {
  color: 150,
  menu: 200,
  panel: 250,
  pestana: 300,
  contenidoPestana: 280,
  pop: 280,
  rielEntra: 320,
  rielSale: 300,
  resaltado: 2600,
  celda: 3600,
  inactiva: 2400,
} as const;

/** Curvas. `suave` es la de las pestañas de carpeta y los modales que suben. */
export const CURVA = {
  normal: "ease-in-out",
  suave: "cubic-bezier(.2,.8,.2,1)",
  entra: "cubic-bezier(.22,1,.36,1)",
  sale: "cubic-bezier(.4,0,.2,1)",
} as const;

const CONSULTA = "(prefers-reduced-motion: reduce)";

/** true si la persona pidió reducir el movimiento. Se actualiza si cambia la preferencia. */
export function useMovimientoReducido() {
  const [reducido, setReducido] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(CONSULTA);
    setReducido(mq.matches);
    const cambio = (e: MediaQueryListEvent) => setReducido(e.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return reducido;
}

/** Para animaciones WAAPI fuera de React: con movimiento reducido duran 0. */
export const duracion = (ms: number) =>
  typeof window !== "undefined" && window.matchMedia(CONSULTA).matches ? 0 : ms;
