import React from "react";

// Descarga en PDF con la impresión del navegador ("Guardar como PDF"): una gráfica sola o todo lo
// que esté dentro de AREA_IMPRESION. La página que lo use pone <EstiloImpresion /> una vez.
// En los elementos que no deben salir en papel se usa print:hidden.

export const AREA_IMPRESION = "c10-prn-area";

const CSS = `@media print {
  body.c10-prn *, body.c10-prn-all * { visibility: hidden !important; }
  body.c10-prn .c10-prn-on, body.c10-prn .c10-prn-on *,
  body.c10-prn-all .${AREA_IMPRESION}, body.c10-prn-all .${AREA_IMPRESION} * { visibility: visible !important; }
  /* Una sola hoja: lo fijo se repite en cada página */
  body.c10-prn, body.c10-prn > * { height: 0 !important; min-height: 0 !important; overflow: hidden !important; }
  body.c10-prn .c10-prn-on { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; box-shadow: none !important; }
  body.c10-prn-all .${AREA_IMPRESION} { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; padding: 0 !important; }
  body.c10-prn-all aside { display: none !important; }
  body.c10-prn-all section { break-inside: avoid; box-shadow: none !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;
export const EstiloImpresion = () => <style dangerouslySetInnerHTML={{ __html: CSS }} />;

const imprimir = (clase: string, limpiar?: () => void) => {
  document.body.classList.add(clase);
  window.addEventListener("afterprint", () => { document.body.classList.remove(clase); limpiar?.(); }, { once: true });
  window.print();
};

export const imprimirGrafica = (tarjeta: HTMLElement) => {
  tarjeta.classList.add("c10-prn-on");
  imprimir("c10-prn", () => tarjeta.classList.remove("c10-prn-on"));
};
export const imprimirTodas = () => imprimir("c10-prn-all");
