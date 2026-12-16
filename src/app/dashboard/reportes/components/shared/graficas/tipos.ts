// Especificación de gráficas: datos puros; ChartCard solo los pinta
export type TipLine = { t: string; col?: string };
// ic: ícono del tooltip (barras si no viene)
export type Tip = { h: string; s?: string; tt?: string; l: TipLine[]; ic?: "barras" | "calendario" | "reloj" | "unidad" | "persona" };

export type Serie = { k: string; t: string; col: string };

// sel: si viene, la fila se puede seleccionar (ChartCard llama a onSelect con este valor)
export type HRow = { l: string; sub?: string; vals: number[]; cols?: string[]; mk?: number; tip?: Tip; sel?: string; tc?: string }; // tc: color del total
export type HCard = {
  kind: "h"; title: string; cap: string; series: Serie[]; rows: HRow[];
  fmt?: (v: number) => string; lw?: number; nota?: string; empty: boolean; emptyT?: string;
  amplia?: boolean; // renglones más altos y con el nombre sin negritas
};

export type VBar = { k: string; v: number; col: string };
// sub: renglón opcional arriba de x en el eje (día arriba y número abajo, como en asistencias)
export type VCol = { x: string; sub?: string; bars: VBar[][]; tip?: Tip };
export type VCard = { kind: "v"; title: string; cap: string; cols: VCol[]; empty: boolean; emptyT?: string };

export type HeatCell = { v: number; bg: string; fg: string; dot: boolean; tip: Tip };
// legendT: texto antes de la simbología. punto: color del punto (rojo si no viene).
export type HeatCard = {
  kind: "heat"; title: string; cap: string; legend: { t: string; col: string; round?: boolean }[];
  legendT?: string; punto?: string;
  hrs: string[]; rows: { l: string; cells: HeatCell[] }[]; empty: boolean; emptyT?: string;
};

// series (opcional): una línea por serie, con sus valores en pts[].vs. Sin ella es la línea roja de
// siempre con pts[].v. wk: renglón arriba de x (p. ej. la letra del día). fut (con series): aún no
// llega, la línea se corta ahí. col (con series): color de las etiquetas de ese punto.
export type LCard = {
  kind: "l"; title: string; cap: string; fmt: (v: number) => string; series?: Serie[];
  max?: number; // tope del eje; si no viene se calcula
  pts: { v: number; vs?: number[]; x: string; sub?: string; wk?: string; tip?: Tip; fut?: boolean; col?: string }[]; empty: boolean; emptyT?: string;
};

// Mapa de áreas: un rectángulo por elemento, proporcional a v
export type TreeCard = {
  kind: "tree"; title: string; cap: string; items: { l: string; v: number; col: string; tip?: Tip; sel?: string }[]; empty: boolean; emptyT?: string;
};

// Matriz renglón × columna con tonos. compacta: celdas angostas (p. ej. una por día) y simbología
// arriba de la matriz; sin ella, columnas anchas con título y simbología en el encabezado.
// v: número dentro de la celda (vacía si no viene). fg: su color.
export type MatrixCard = {
  kind: "matrix"; title: string; cap: string; cols: string[]; compacta?: boolean;
  legend: { t: string; col: string }[]; legendT?: string;
  rows: { l: string; cells: { bg: string; v?: number; fg?: string; tip?: Tip; sel?: string }[] }[]; empty: boolean; emptyT?: string;
};

// Dona como tarjeta. unidad: singular y plural de lo que se cuenta, bajo el total
export type DonaCard = {
  kind: "dona"; title: string; cap: string; unidad: [string, string]; partes: { l: string; v: number; col: string; sel?: string }[]; empty: boolean; emptyT?: string;
};

// Histograma. promedio y franja (de, a): posiciones de 0 a 100 sobre el eje
export type HistCard = {
  kind: "hist"; max?: number; title: string; cap: string; stats: { t: string; v: string }[]; bins: { x: string; bars: VBar[]; tip?: Tip }[];
  promedio: number; franja: [number, number]; empty: boolean; emptyT?: string;
};

export type Card = HCard | VCard | HeatCard | LCard | TreeCard | MatrixCard | DonaCard | HistCard;
