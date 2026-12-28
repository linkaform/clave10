# Reportes

Reglas para crear o modificar reportes en `src/app/dashboard/reportes/`.

## Estructura

```
reportes/
  page.tsx                  tarjetas de /reportes (aquí se da de alta un reporte nuevo)
  components/
    shared/                 piezas comunes a todos los reportes  ← usar primero
    asistencia/             vistas propias del reporte de asistencias
    concesionados/          vistas propias del reporte de concesionados (EcoPanel, DetallePanel)
    accesos/                vistas propias del reporte de accesos (Tablero, Calendario, Corregir, PaseEntrada, Inspecciones, Aviso)
  reporte_<nombre>/
    page.tsx                solo arma las piezas: estado, filtros, layout
    layout.tsx              BasicLayout + metadata
    lib/                    cálculos y llamada al back del reporte
```

- Un reporte nuevo vive en `reporte_<nombre>/`. Lo que sea visual y solo suyo va en
  `components/<nombre>/`.
- Antes de crear un componente, busca en `components/shared/`. Si ya existe algo
  parecido, úsalo; no hagas una copia con otro nombre.
- `shared/` no importa nada de un reporte concreto (`reporte_*` ni `components/asistencia`).
  Si algo depende de los datos de un reporte, no es compartido.

## Qué hay en `components/shared/`

| Archivo | Exporta | Para qué |
|---|---|---|
| `ui.tsx` | `SegTabs`, `KpiChip`, `Empty`, `Avatar`, `Checkbox`, `matches`, `useOutside` | Tabs unidos, chip del encabezado, vacío, búsqueda sin acentos, cerrar al hacer clic fuera |
| `pagina.tsx` | `useAncha`, `useEncabezado`, `Vacio`, `ErrorCarga`, `AvisoDesactualizado`, `BarraSeleccion`, `PAGINAS` | Piezas de página de fallas y accesos: encabezado pegado, estados de error y vacío, barra azul de renglones elegidos |
| `filtros/MultiCombo.tsx` | `MultiCombo` | Selección múltiple con búsqueda, para el panel de filtros. `claro`: chips en azul claro y tachita roja al pasar el mouse (asistencias). `conteo`: registros de cada opción. `simple`: sin lupa |
| `filtros/QuickFilters.tsx` | `QuickFilters`, `QuickPill` | Botones de estatus con conteo (varios activos a la vez). `todos` muestra también los que están en 0. `pildora` los pinta grises (activo azul sólido), como van dentro del panel; con `claro`, el activo va en azul claro (asistencias) |
| `filtros/Seccion.tsx` | `Seccion` | Sección del panel de filtros: separador, título y contador opcional |
| `filtros/PanelAnim.tsx` | `PanelAnim` | Abre y cierra el panel de filtros con animación (ancho en línea, deslizado en pantalla angosta) |
| `periodo/PeriodNav.tsx` | `PeriodNav` | "Hoy · ‹ periodo ▾ ›" con calendario. `sinFuturo`: no pasa del periodo actual |
| `periodo/MiniCalendar.tsx` | `MiniCalendar` | Calendario de día, semana, quincena, mes o año. Mide 316px |
| `periodo/FechaPicker.tsx` | `FechaPicker` | Campo "Fecha" del panel: abre el `MiniCalendar` en un portal fijo (no lo recorta el scroll del panel) |
| `periodo/period.ts` | `PeriodView`, `periodRange`, `shiftPeriod`, `periodLabel`, `toISO`, `fromISO`, `MESES`, `DIAS`… | Fechas y periodos |
| `tabla/ReportTable.tsx` | `ReportTable` | Tabla a partir de un `TableSpec`: pestañas verticales si hay varias, primera columna fija, orden A–Z, filas de grupo plegables, paginación. Opcionales: `sel`/`onSel` (casillas), `sizes`, `flechas`, `natural` (ancho según el contenido), `vacio`, `onFila` (la primera columna abre el detalle) |
| `tabla/Pager.tsx` | `Pager`, `usePaged`, `T` | Paginación (25/50/100/250; `suelto`: sin línea arriba y con las páginas siempre visibles) y clases de tabla, para tablas hechas a mano |
| `tabla/ResizeHandle.tsx` | `ResizeHandle`, `usePcw`, `pcwVar`, `PCW` | Ancho arrastrable de la primera columna, guardado en el navegador |
| `tabla/ScrollBox.tsx` | `ScrollBox` | Scroll horizontal que difumina el borde si queda contenido a la derecha |
| `tabla/tipos.ts` | `Cell`, `TableSpec` | Datos de una tabla. `Cell.chip`: el texto va en píldora, con "+N" si hay más |
| `graficas/Charts.tsx` | `ChartCard`, `OnSelect` | Barras horizontales y verticales, línea y mapa de calor, mosaico (`tree`), matriz (`matrix`), dona con leyenda (`dona`) e histograma (`hist`), con tooltip, a partir de un `Card`. Con `onSelect`, las filas de barras horizontales que traen `sel` se pueden clicar (nombre, barra o tramo) |
| `graficas/useTooltip.tsx` | `useTooltip` | El tooltip de las gráficas, para otras vistas (tablero, calendario) |
| `graficas/imprimir.tsx` | `EstiloImpresion`, `AREA_IMPRESION`, `imprimirGrafica`, `imprimirTodas` | PDF de una gráfica (`onPdf` de `ChartCard`) o de todas, con la impresión del navegador |
| `graficas/Dona.tsx` | `Dona` | Dona con leyenda y total al centro |
| `drawer/tipos.ts` | `PanelSpec`, `Seccion`, `Item`, `Dato`… | Datos de un panel de resumen o de detalle. `unaLinea`: título y chips en un solo renglón (fallas) |
| `drawer/PanelResumen.tsx`, `drawer/PanelesDetalle.tsx` | `PanelResumen`, `PanelesDetalle` | Resumen a la derecha de las gráficas y paneles de detalle (hasta dos, uno al lado del otro) a partir de un `PanelSpec`. `aparte`: contenido propio del reporte dentro de una sección. `PanelResumen ocultar`: se cierra con flecha y todas sus secciones se pliegan, salvo las que traen `fija` (en fallas, todas) |
| `drawer/Avances.tsx` | `Avances` | Línea de tiempo del seguimiento de un registro. Se usa con `avances` en una `Seccion`, no directo |
| `drawer/piezas.tsx` | `Chip`, `Fotos`, `Adjuntos` | Piezas del panel. `Adjuntos`: fotos, notas de voz y documentos juntos (`archivos` en una `Seccion`) |
| `drawer/RailResumen.tsx` | `RailResumen` | Riel para volver a abrir un panel de resumen minimizado. `gris`: flecha en círculo gris (fallas) |
| `graficas/tipos.ts` | `Card`, `HCard`, `VCard`, `LCard`, `HeatCard`, `Tip`, `Serie`… | Datos de una gráfica |
| `drawer/drawerParts.tsx` | `DrawerShell`, `Field`, `Fields`, `Card`, `Warn`, `CloseButton`, `EvidencePhotos` | Panel lateral de detalle. `DrawerShell` acepta `lead` (opcional) para un avatar a la izquierda del título y `velo` para cambiar el fondo de atrás (asistencias usa `VELO_MODAL` de `components/asistencia/estilos.ts`) |
| `excel.ts` | `descargarExcel(tablas, nombre)` | Una hoja por `TableSpec`; los números se guardan como números |
| `formato.ts` | `n`, `money`, `pct`, `dur`, `plural`, `addDias`, `grupo`, `suma`, `uniq`… | Formato de números, dinero y tiempo (es-MX), y agrupados |
| `fotos.ts` | `thumbUrl` | URL de la miniatura que LinkaForm sube con cada foto |

### Gráficas y tablas: datos, no componentes

`ChartCard` y `ReportTable` solo pintan. El reporte calcula en `lib/` objetos `Card` y
`TableSpec` (datos puros) y se los pasa. Así una gráfica nueva casi nunca pide un
componente nuevo. `reporte_concesionados/lib/` es el ejemplo completo.

Lo mismo con el panel de detalle que se abre al hacer clic en una gráfica: en concesionados,
`lib/paneles.ts` arma un `PanelSpec` y `components/concesionados/DetallePanel.tsx` lo pinta
dentro del `DrawerShell`. Un panel nuevo se arma con los tres tipos de sección que ya existen
(`stats` tarjeta de datos, `items` lista de préstamos, `bars` lista con barras), sin componente nuevo.

## Cómo cambiar algo de `shared/`

Asistencias y concesionados ya lo usan, y la app de producción depende de asistencias.

- No cambies cómo se ve ni cómo funciona por defecto. Si un reporte necesita otra cosa,
  agrega una prop opcional cuyo valor por defecto sea el comportamiento actual.
- Después de tocar `shared/`, revisa las páginas de los dos reportes, no solo la tuya.
- Los archivos viejos `components/asistencia/ui.tsx`, `components/drawerParts.tsx`,
  `reporte_asistencias/lib/period.ts` y `thumbUrl` en `reporte_asistencias/lib/employees.ts`
  solo reexportan desde `shared/` para no cambiar los imports de asistencias. En código nuevo
  importa directo de `shared/`, y si cambias una pieza compartida, cámbiala en `shared/`: en
  los archivos viejos ya no hay código.

## Reporte de accesos: qué no tiene dato

El diseño trae cosas que la plataforma todavía no guarda. Salen vacías o no salen; no se inventan:
accesos rechazados (el back regresa la lista vacía), personas esperadas, suplentes, faltas y tarifas
de contratistas, documentos vencidos, el cierre de quincena y el motivo por el que no aplicó una
inspección de transportistas. El tiempo permitido solo existe si el
pase trae hora de salida. "Corregir" solo se enseña si el back dice `puede_corregir`.

## Reporte de fallas: qué no tiene dato

La forma no guarda categoría, costo, empresa, fecha límite ni quién registró cada avance: no se
muestran (los avances dicen "Avance" y sus involucrados). Si el back de la cuenta todavía no manda
`seguimientos`, la sección Seguimiento no sale.

## Patrones del diseño

- **Panel de filtros:** aside fijo de 280px a la izquierda, pegado arriba (`sticky`), con
  encabezado "Filtros · contador · Limpiar". No uses el `FloatingFiltersDrawer` de
  bitácoras. Hoy cada página lo arma a mano (ver asistencias y concesionados); está
  pendiente extraerlo a `shared/`.
- **Vistas de gráficas y galería:** sin tarjeta blanca envolvente; cada gráfica o tarjeta va
  directo sobre el fondo. Periodo (píldoras), Fecha (`FechaPicker`) y Estatus
  (`QuickFilters pildora`) van dentro del panel de filtros, cada uno en su `Seccion`, arriba
  de los demás filtros. Las vistas de tabla y calendario conservan su barra arriba.
- **Popovers dentro del panel:** el panel tiene scroll y recorta lo que se sale por los
  lados. Algo más ancho que el panel, como el `MiniCalendar`, se pinta en un portal con
  `position: fixed` (ver `FechaPicker` en `reporte_concesionados/page.tsx`).
- **Colores:** usa los tokens `c10` de Tailwind (`bg-c10-surface`, `text-c10-title`,
  `border-c10-line`, `bg-button-primary`…), no colores sueltos. Así funciona el modo oscuro.
- **Textos de la interfaz:** en español.

## Unificación

- **Combo de filtros y botones de estatus:** ya están unificados. Los dos reportes usan
  `MultiCombo` y `QuickFilters`; no crees otros.
- **Panel de filtros:** sigue armado a mano en cada página (pendiente un `FilterPanel` común).

## Datos y alta

- **Datos:** el back es un script de LinkaForm que se llama por `API_ENDPOINTS.runScript`
  con `script_name`, envuelto en un hook de react-query dentro de `lib/`. Un script nuevo
  va como `*_sdk.py` en lkf-sanic-apps. No se toca `addons` sin permiso explícito.
- **Alta:** agrega la tarjeta en `reportes/page.tsx`, en el arreglo `REPORTS`. El menú y
  los permisos van aparte.

## Entorno local

- Si cambias `tailwind.config.ts` o las dependencias, hay que reconstruir el contenedor:
  `docker compose build clave10` y luego `docker compose up -d clave10`. Si no, las
  clases nuevas no se generan.
