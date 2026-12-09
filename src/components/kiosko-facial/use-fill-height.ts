import { useEffect, useRef, useState } from "react";

/**
 * Alto para que un bloque llene la pantalla desde donde empieza hasta abajo.
 * Se mide en vez de restar un número fijo porque el menú de arriba cambia de
 * alto según el tamaño de pantalla.
 */
export function useFillHeight<T extends HTMLElement>(bottomGap = 16, min = 420, minWidth = 768) {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const medir = () => {
      const el = ref.current;
      if (!el) return;
      // en pantallas angostas los bloques se apilan y la página hace scroll normal
      if (window.innerWidth < minWidth) return setHeight(undefined);
      const top = el.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(min, window.innerHeight - top - bottomGap));
    };
    medir();
    window.addEventListener("resize", medir);
    // el menú puede terminar de pintarse después del primer render
    const t = setTimeout(medir, 300);
    return () => {
      window.removeEventListener("resize", medir);
      clearTimeout(t);
    };
  }, [bottomGap, min, minWidth]);

  return { ref, height };
}
