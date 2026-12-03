// ME-05 · Sanciones del empleado (sin React): textos de la tabla, tipos de evidencia y
// límites de archivo. Ficha: lkf-claude, contratistas_me05_empleado_contratos.md. Diseño:
// plataforma.dc.html, edTSan (~4101), sanRows (~8236) y snVals (~7830–7866).
import { fmtFechaCorta, fmtFechaHoraCorta } from "@/components/contratistas/documento/formato";
import type { Archivo, EstatusSancion, MotivoSancion, Sancion } from "@/types/contratistas";

export const ESTATUS_SANCION: EstatusSancion[] = ["Vigente", "Cumplida"];

export const MOTIVOS_SANCION: MotivoSancion[] = [
  "Retardos", "Falta injustificada", "No portar EPP", "Abandono de puesto", "Incumplimiento de procedimiento", "Conducta inapropiada", "Otro",
];

export const TONO_SANCION: Record<EstatusSancion, "warning" | "neutral"> = { Vigente: "warning", Cumplida: "neutral" };

/** "Otro" muestra lo que se escribió; los demás, el motivo del catálogo. */
export const tituloSancion = (s: Pick<Sancion, "motivo" | "motivo_otro">) => (s.motivo === "Otro" && s.motivo_otro ? s.motivo_otro : s.motivo);

/** Segunda línea de la fila: el primer comentario (diseño: x.motivo bajo x.motivoT). */
export const detalleSancion = (s: Sancion) => s.comentarios.find((c) => c.texto.trim())?.texto ?? "";

export const textoDias = (n: number) => (n ? `${n} ${n === 1 ? "día" : "días"}` : "---");
export const tipoSancion = (s: Pick<Sancion, "sin_acceso" | "dias_sin_acceso">) => (s.sin_acceso && s.dias_sin_acceso ? "Sin días de acceso" : "Amonestación");
export const folioSancion = (s: Pick<Sancion, "folio">) => s.folio.replace(/^#/, "");
export const fechaSancion = (s: Pick<Sancion, "fecha">) => fmtFechaCorta(s.fecha) || "---";

/* ---------------- Evidencias ---------------- */

export type TipoEvidencia = "foto" | "video" | "voz" | "doc";

const EXT: Record<Exclude<TipoEvidencia, "doc">, RegExp> = {
  foto: /\.(jpe?g|png|gif|webp|heic|heif|bmp|svg)$/i,
  video: /\.(mp4|mov|m4v|avi|mkv|3gp)$/i,
  voz: /\.(mp3|m4a|aac|ogg|oga|opus|wav|weba)$/i,
};

/** Prefijo de las notas de voz que se graban aquí (el .webm puede ser video o audio). */
export const PREFIJO_VOZ = "Nota de voz";

export function tipoEvidencia(a: Pick<Archivo, "name">, mime?: string): TipoEvidencia {
  const n = a.name ?? "";
  if (n.startsWith(PREFIJO_VOZ) || mime?.startsWith("audio/")) return "voz";
  if (mime?.startsWith("image/")) return "foto";
  if (mime?.startsWith("video/")) return /\.weba$/i.test(n) ? "voz" : "video";
  if (EXT.foto.test(n)) return "foto";
  if (EXT.voz.test(n)) return "voz";
  if (EXT.video.test(n) || /\.webm$/i.test(n)) return "video";
  return "doc";
}

export const ETIQUETA_EVIDENCIA: Record<TipoEvidencia, string> = { foto: "Fotografía", video: "Video", voz: "Audio", doc: "Documento" };

const MB = 1024 * 1024;
/** Videos hasta 500 MB; los demás archivos hasta 50 MB (diseño: snOnFiles). */
export const limiteDe = (f: File) => (f.type.startsWith("video/") ? 500 * MB : 50 * MB);

export const fmtMb = (bytes?: number) => (bytes == null ? "" : `${bytes / MB < 0.1 ? "0.1" : (bytes / MB).toFixed(1)} MB`);

/** "Fotografía · 2.4 MB"; las notas de voz, "Nota de voz · 0:12". */
export function metaEvidencia(a: Archivo) {
  const t = tipoEvidencia(a);
  const dur = duracionDeNombre(a.name);
  if (t === "voz" && dur) return `Nota de voz · ${dur}`;
  return [ETIQUETA_EVIDENCIA[t], fmtMb(a.size)].filter(Boolean).join(" · ");
}

export const mmss = (seg: number) => `${Math.floor(seg / 60)}:${String(Math.floor(seg % 60)).padStart(2, "0")}`;

/** Las notas grabadas aquí llevan su duración en el nombre: "Nota de voz (0:12).webm". */
export const nombreNotaVoz = (seg: number, ext: string) => `${PREFIJO_VOZ} (${mmss(Math.max(1, seg))}).${ext}`;
export const duracionDeNombre = (nombre: string) => nombre.match(/\((\d+:\d{2})\)/)?.[1] ?? null;

export const agruparEvidencias = (xs: Archivo[]) => ({
  media: xs.filter((x) => ["foto", "video"].includes(tipoEvidencia(x))),
  audios: xs.filter((x) => tipoEvidencia(x) === "voz"),
  docs: xs.filter((x) => tipoEvidencia(x) === "doc"),
});

/** "26-10-30 · 12:00" del comentario; vacío si no hay fecha. */
export const fechaComentario = (f: string) => fmtFechaHoraCorta(f);
