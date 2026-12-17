import { getListIncidencias } from "@/lib/incidencias";
import { FacetListParams } from "@/lib/facet-search";

const POR_PAGINA = 500;

export interface FiltrosExcelIncidencias {
  locations: string[];
  area: string;
  dateFrom: string;
  dateTo: string;
  filterDate: string;
  estatus: string;
  paging: FacetListParams;
}

const texto = (v: unknown): string => {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(texto).filter(Boolean).join(", ");
  return String(v);
};

const numero = (v: unknown): number | string => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return isFinite(n) ? n : "";
};

// Pide todas las páginas con los mismos filtros del listado.
const traerTodas = async (f: FiltrosExcelIncidencias): Promise<any[]> => {
  const todas: any[] = [];
  for (let skip = 0; ; skip += POR_PAGINA) {
    const res = await getListIncidencias(
      f.locations, f.area, [], f.dateFrom, f.dateTo, f.filterDate, f.estatus,
      { ...f.paging, limit: POR_PAGINA, skip },
    );
    const data = res?.response?.data;
    if (!res?.success || !data || (data.status_code ?? 0) >= 400) {
      throw new Error("No se pudieron obtener las incidencias.");
    }
    const records: any[] = data.records ?? [];
    todas.push(...records);
    if (records.length < POR_PAGINA || todas.length >= (data.total_records ?? 0)) break;
  }
  return todas;
};

const fila = (r: any) => {
  const personas: any[] = r.personas_involucradas_incidencia ?? [];
  const afectaciones: any[] = r.afectacion_patrimonial_incidencia ?? [];
  const acciones: any[] = r.acciones_tomadas_incidencia ?? [];
  const seguimientos: any[] = r.seguimientos_incidencia ?? [];
  const monto = afectaciones.reduce((s, a) => s + (Number(a.monto_estimado) || 0), 0);
  return {
    "Folio": texto(r.folio),
    "Fecha": texto(r.fecha_hora_incidencia),
    "Estatus": texto(r.estatus),
    "Prioridad": texto(r.prioridad_incidencia),
    "Ubicación": texto(r.ubicacion_incidencia),
    "Lugar del incidente": texto(r.area_incidencia),
    "Categoría": texto(r.categoria),
    "Subcategoría": texto(r.sub_categoria),
    "Incidencia": texto(r.incidencia),
    "Descripción": texto(r.comentario_incidencia),
    "Reporta": texto(r.reporta_incidencia),
    "Tags": texto(r.tags),
    "Tipo de daño": texto(r.tipo_dano_incidencia),
    "Daño": texto(r.dano_incidencia),
    "Personas involucradas": personas.map(p => p.nombre_completo).filter(Boolean).join(", "),
    "Núm. personas involucradas": personas.length,
    "Acciones tomadas": acciones.map(a => a.acciones_tomadas).filter(Boolean).join(" | "),
    "Se llamó a la policía": acciones.some(a => String(a.llamo_a_policia).toLowerCase() === "sí" || String(a.llamo_a_policia).toLowerCase() === "si") ? "Sí" : "",
    "Monto estimado afectación": afectaciones.length ? monto : "",
    "Total depósito": numero(r.total_deposito_incidencia),
    "Núm. seguimientos": seguimientos.length,
    "Tiempo transcurrido al cierre": texto(r.tiempo_transcurrido_cierre),
  };
};

const filasPersonas = (records: any[]) =>
  records.flatMap(r => (r.personas_involucradas_incidencia ?? []).map((p: any) => ({
    "Folio": texto(r.folio),
    "Fecha": texto(r.fecha_hora_incidencia),
    "Ubicación": texto(r.ubicacion_incidencia),
    "Incidencia": texto(r.incidencia),
    "Nombre completo": texto(p.nombre_completo),
    "Tipo de persona": texto(p.tipo_persona),
    "Empresa": texto(p.empresa),
    "Puesto": texto(p.puesto),
    "Rol": texto(p.rol),
    "Sexo": texto(p.sexo),
    "Grupo etario": texto(p.grupo_etario),
    "Atención médica": texto(p.atencion_medica),
    "Retenido": texto(p.retenido),
    "Comentarios": texto(p.comentarios),
  })));

const anchos = (filas: Record<string, unknown>[]) => {
  const cols = Object.keys(filas[0] ?? {});
  return cols.map(c => ({
    wch: Math.min(50, Math.max(10, c.length + 2, ...filas.map(f => String(f[c] ?? "").length + 2))),
  }));
};

/** Descarga en Excel todas las incidencias que cumplen los filtros actuales. Regresa cuántas salieron. */
export const descargarExcelIncidencias = async (f: FiltrosExcelIncidencias): Promise<number> => {
  const records = await traerTodas(f);
  if (!records.length) return 0;

  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  const principal = records.map(fila);
  const ws = XLSX.utils.json_to_sheet(principal);
  ws["!cols"] = anchos(principal);
  XLSX.utils.book_append_sheet(wb, ws, "Incidencias");

  const personas = filasPersonas(records);
  if (personas.length) {
    const wsP = XLSX.utils.json_to_sheet(personas);
    wsP["!cols"] = anchos(personas);
    XLSX.utils.book_append_sheet(wb, wsP, "Personas involucradas");
  }

  const hoy = new Date();
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  XLSX.writeFile(wb, `Incidencias ${fecha}.xlsx`);
  return records.length;
};
