// Contenido de los paneles de resumen y de detalle: datos puros, los pinta Panel.tsx.
// R = referencia de otro detalle (qué se abre al hacer clic). V = filtros de "Ver Todos".
import type { Parte } from "../graficas/Dona";

export type Pildora = { bg?: string; fg?: string; dot?: string; t: string };
export type Icono = "vehiculo" | "equipo" | "persona" | "identificacion";

// ic: el valor va en una pastilla gris con ícono
export type Dato = { t: string; v: string; col?: string; ic?: Icono };
export type Renglon<R = string> = Dato & { s?: string; go?: R };
// sub: renglón gris bajo el título. alerta: renglón rojo. tags: pastillas con ícono. folio: pastilla
// azul a la derecha. barra: valor y barra (w de 0 a 100) a la derecha en lugar de la pastilla.
export type Item<R = string> = {
  a: string; pill?: Pildora; go?: R; lines: string[];
  sub?: string; alerta?: string; tags?: { t: string; ic: Icono }[]; folio?: string; barra?: { v: string; w: number };
};
export type Barra = { l: string; v: string; p: string; w: number };
export type Foto = { src: string; cap?: string };
export type Comentario = { ti?: string; t: string; who: string };

// tab: nombre en las pestañas internas si no es el título. tag: pastilla a la derecha del título.
// fija: no se pliega. tres: los datos de stats en tres columnas. aparte: el cuerpo lo pone quien
// usa el panel (prop `aparte` de PanelCuerpo).
export type Seccion<R = string, V = true> = {
  k: string; title?: string; cnt?: number; desc?: string; txt?: string; ver?: V;
  stats?: Dato[]; rows?: Renglon<R>[]; bars?: Barra[]; items?: Item<R>[]; fotos?: Foto[]; coms?: Comentario[];
  donut?: { ctr: string; ctrSub: string; partes: Parte[]; fmt?: (v: number) => string };
  tab?: string; tag?: Pildora; fija?: boolean; tres?: boolean; aparte?: string;
};
export type PanelSpec<R = string, V = true> = {
  id: string; tit: string; sub: string[]; desc?: string; avatar?: string; avatarCol?: string; chips: Pildora[]; secs: Seccion<R, V>[];
};
