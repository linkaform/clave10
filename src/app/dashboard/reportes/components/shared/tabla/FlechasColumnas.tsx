"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const ESPERA = 320; // ms con el botón presionado para empezar a recorrer solo

// Flechas para recorrer las columnas de una tabla ancha. Van en el encabezado de la primera columna
// (fija). Un clic recorre dos columnas; con el botón presionado recorre solo. Se ocultan si todo cabe.
export const FlechasColumnas = () => {
  const ref = useRef<HTMLSpanElement>(null);
  const [e, setE] = useState({ hay: false, ini: true, fin: false });
  const caja = () => ref.current?.closest<HTMLElement>(".overflow-x-auto") ?? null;

  useEffect(() => {
    const el = caja();
    if (!el) return;
    const medir = () => {
      const max = el.scrollWidth - el.clientWidth;
      setE({ hay: max > 4, ini: el.scrollLeft <= 1, fin: el.scrollLeft >= max - 1 });
    };
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", medir); ro.disconnect(); };
  }, []);

  const paso = (el: HTMLElement, dir: 1 | -1) => {
    const ths = [...el.querySelectorAll<HTMLElement>("thead th")];
    const fija = ths[0]?.offsetWidth ?? 0, xs = ths.slice(1).map(t => t.offsetLeft - fija), s = el.scrollLeft;
    const i = dir > 0 ? xs.findIndex(x => x >= s - 1) : xs.filter(x => x < s - 1).length;
    const to = dir > 0 ? (i < 0 ? el.scrollWidth : xs[i + 2] ?? el.scrollWidth) : xs[i - 2] ?? 0;
    el.scrollTo({ left: Math.max(0, to), behavior: "smooth" });
  };

  const presionar = (dir: 1 | -1) => (ev: React.PointerEvent) => {
    const el = caja();
    if (!el || ev.button !== 0) return;
    ev.preventDefault();
    let solo = false, raf = 0;
    const t = setTimeout(() => {
      solo = true;
      const run = () => { el.scrollLeft += dir * 9; raf = requestAnimationFrame(run); };
      run();
    }, ESPERA);
    const fin = () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerup", fin);
      window.removeEventListener("pointercancel", fin);
      if (!solo) paso(el, dir);
    };
    window.addEventListener("pointerup", fin);
    window.addEventListener("pointercancel", fin);
  };

  // detail 0 = clic con teclado (el del mouse ya lo atiende presionar)
  const tecla = (dir: 1 | -1) => (ev: React.MouseEvent) => { const el = caja(); if (el && ev.detail === 0) paso(el, dir); };
  const cls = "inline-flex h-[22px] w-[22px] touch-none items-center justify-center rounded-md text-c10-secondary transition-colors hover:bg-blue-200 hover:text-button-primary disabled:cursor-not-allowed disabled:text-c10-faint disabled:hover:bg-transparent";
  return (
    <span ref={ref} className={`ml-2 items-center gap-0.5 align-middle ${e.hay ? "inline-flex" : "hidden"}`}>
      <button type="button" disabled={e.ini} onPointerDown={presionar(-1)} onClick={tecla(-1)} title="Columnas anteriores · mantén presionado para recorrer" aria-label="Columnas anteriores" className={cls}><ChevronLeft size={14} /></button>
      <button type="button" disabled={e.fin} onPointerDown={presionar(1)} onClick={tecla(1)} title="Columnas siguientes · mantén presionado para recorrer" aria-label="Columnas siguientes" className={cls}><ChevronRight size={14} /></button>
    </span>
  );
};
