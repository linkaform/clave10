// ME-03 · Reglas del alta manual y la edición de empleados: documentos sugeridos del
// paso 1, validaciones del paso 2, usuario sugerido (nombre.apellido) y lo que se manda
// a create_empleado / update_empleado. Diseño: plataforma.dc.html, emfOpen (~4214–4309)
// y su lógica dentro de emplVals (~8375–8471).
import type { CuentaEmpleadoInput, EmpleadoContratista, EmpleadoInput, Id, Ref } from "@/types/contratistas";
import type { AnalisisDocumentosEmpleado } from "@/types/contratistas";

/* ---------- Paso 1 · Documentos ---------- */

export const MAX_MB_DOCUMENTO = 10;
export const ACEPTA_DOCUMENTOS = ".pdf,.jpg,.jpeg,.png";
/** El back analiza hasta 6 archivos por empleado. */
export const MAX_DOCUMENTOS = 6;

export type TipoDocumentoEmpleado = NonNullable<AnalisisDocumentosEmpleado["documentos"][number]["tipo"]>;
export type CampoIA = "nombre" | "curp" | "rfc" | "nss";

/** Documentos sugeridos, en el orden del diseño. */
export const DOCUMENTOS_SUGERIDOS: { tipo: TipoDocumentoEmpleado; etiqueta: string; ayuda: string }[] = [
  { tipo: "INE", etiqueta: "INE", ayuda: "Identificación oficial vigente" },
  { tipo: "CURP", etiqueta: "CURP", ayuda: "Constancia de la CURP" },
  { tipo: "Comprobante de domicilio", etiqueta: "Comprobante de domicilio", ayuda: "No mayor a 3 meses" },
  { tipo: "Constancia de situación fiscal", etiqueta: "Constancia de situación fiscal", ayuda: "Emitida por el SAT" },
  { tipo: "CV", etiqueta: "Currículum vitae", ayuda: "Experiencia laboral y formación" },
];

export const etiquetaTipo = (t?: TipoDocumentoEmpleado) =>
  DOCUMENTOS_SUGERIDOS.find((d) => d.tipo === t)?.etiqueta ?? (t && t !== "Otro" ? t : "Documento");

/** "la INE", "la constancia de situación fiscal", "el currículum vitae". */
export const conArticulo = (t?: TipoDocumentoEmpleado) => {
  const e = etiquetaTipo(t);
  if (t === "INE" || t === "CURP") return `la ${e}`;
  return `${t === "CV" || t === "Comprobante de domicilio" ? "el" : "la"} ${e.charAt(0).toLowerCase()}${e.slice(1)}`;
};

/** PDF, JPG o PNG de 10 MB como máximo. */
export function errorDocumento(f: File): string | null {
  if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) return "Solo se aceptan archivos PDF o JPG.";
  if (f.size > MAX_MB_DOCUMENTO * 1024 * 1024) return `El archivo pesa más de ${MAX_MB_DOCUMENTO} MB.`;
  return null;
}

export const normalizarTexto = (s?: string) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

/**
 * Lo que el documento contradice de lo que ya se leyó de los demás (nombre, CURP o RFC).
 * null = coincide. El diseño solo marca la inconsistencia; no decide cuál vale.
 */
export function inconsistencia(
  datos: Partial<Record<CampoIA, string>> | undefined,
  tipo: TipoDocumentoEmpleado | undefined,
  previos: { tipo?: TipoDocumentoEmpleado; datos?: Partial<Record<CampoIA, string>> }[],
): string | null {
  if (!datos) return null;
  const del = (t?: TipoDocumentoEmpleado) => conArticulo(t).replace(/^el /, "del ").replace(/^la /, "de la ");
  // Como el diseño: "El nombre del CV (Mariana Torres León) no coincide con el de la INE."
  const campos: [CampoIA, string, string][] = [["nombre", "El nombre", "el"], ["curp", "La CURP", "la"], ["rfc", "El RFC", "el"]];
  for (const [k, texto, art] of campos) {
    const v = normalizarTexto(datos[k]);
    if (!v) continue;
    const otro = previos.find((p) => p.datos?.[k] && normalizarTexto(p.datos[k]) !== v);
    if (otro) return `${texto} ${del(tipo)} (${datos[k]}) no coincide con ${art} ${del(otro.tipo)}.`;
  }
  return null;
}

/* ---------- Paso 2 · Datos generales ---------- */

export interface FormEmpleado {
  nombre: string;
  /** Interruptor de cuenta: apagado = Sin cuenta. */
  conCuenta: boolean;
  username: string;
  /** Usuario existente elegido de la lista (para ligar); null = se crea uno nuevo. */
  usuarioId: number | null;
  email: string;
  telefono: string;
  perfiles: Id[];
  centro: Id | null;
  rfc: string;
  curp: string;
  nss: string;
  /** Campo → documento del que lo sacó la IA (marca "IA"). */
  ia: Partial<Record<CampoIA, string>>;
}

export const FORM_VACIO: FormEmpleado = {
  nombre: "", conCuenta: false, username: "", usuarioId: null, email: "", telefono: "", perfiles: [], centro: null,
  rfc: "", curp: "", nss: "", ia: {},
};

/** Para editar: el formulario con lo que ya tiene el empleado. */
export const formDe = (e: EmpleadoContratista): FormEmpleado => ({
  ...FORM_VACIO,
  nombre: e.nombre,
  conCuenta: !!e.usuario,
  username: e.usuario?.username ?? "",
  usuarioId: e.usuario?.id ?? null,
  perfiles: e.perfiles.map((p) => p.id),
  centro: e.centro_trabajo?.id ?? null,
  rfc: e.rfc ?? "",
  curp: e.curp,
  nss: e.nss ?? "",
});

export const LARGO_CURP = 18;
export const LARGO_RFC = 13;
export const LARGO_NSS = 11;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Usuarios de la cuenta: minúsculas, números, punto, guion y guion bajo. */
export const USERNAME = /^[a-z0-9][a-z0-9._-]{2,}$/;

export interface UsuarioCuenta {
  id: number;
  username: string;
  nombre: string;
}

export type CampoForm = "nombre" | "username" | "email" | "telefono" | "centro" | "rfc" | "curp" | "nss";

/**
 * Errores del paso 2. `ocupados` = usernames ya ligados a otro empleado; `curps` = CURP
 * de los demás empleados (la CURP es única).
 */
export function erroresForm(
  f: FormEmpleado,
  { usuarios, ocupados, curps }: { usuarios: UsuarioCuenta[]; ocupados: Set<string>; curps: Set<string> },
): Partial<Record<CampoForm, string>> {
  const e: Partial<Record<CampoForm, string>> = {};
  if (!f.nombre.trim()) e.nombre = "Escribe el nombre completo";
  if (!f.centro) e.centro = "Selecciona el centro de trabajo";
  if (f.rfc.length !== LARGO_RFC) e.rfc = `El RFC lleva ${LARGO_RFC} caracteres`;
  if (f.curp.length !== LARGO_CURP) e.curp = `La CURP lleva ${LARGO_CURP} caracteres`;
  else if (curps.has(f.curp)) e.curp = "La CURP ya está registrada en otro empleado";
  if (f.nss && f.nss.length !== LARGO_NSS) e.nss = `El NSS lleva ${LARGO_NSS} dígitos`;
  if (f.conCuenta) {
    const u = f.username.trim();
    if (!u) e.username = "Escribe o elige un usuario";
    else if (ocupados.has(u)) e.username = "Ese usuario ya está asignado a otro empleado";
    else if (f.usuarioId == null) {
      if (!USERNAME.test(u)) e.username = "Usa minúsculas, números y puntos (mínimo 3 caracteres)";
      else if (usuarios.some((x) => x.username === u)) e.username = "Ese usuario ya existe: elígelo de la lista";
      if (!CORREO.test(f.email.trim())) e.email = "Escribe un correo válido";
      if (f.telefono.length !== 10) e.telefono = "Escribe 10 dígitos";
    }
  }
  return e;
}

const parteUsuario = (s: string) =>
  s.toLowerCase().replace(/ñ/g, "n").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

/**
 * Usuarios sugeridos con el formato nombre.apellido a partir del nombre completo,
 * sin los que ya existen. El primero es el que se propone.
 */
export function sugerenciasUsuario(nombre: string, existentes: Set<string>): string[] {
  const p = nombre.split(/\s+/).map(parteUsuario).filter(Boolean);
  if (p.length < 2) return [];
  // "Ana Karol Gómez López": nombre(s) al inicio, apellidos al final.
  const ap1 = p.length >= 3 ? p[p.length - 2] : p[1];
  const ap2 = p.length >= 3 ? p[p.length - 1] : "";
  const base = [`${p[0]}.${ap1}`, ap2 && `${p[0]}.${ap2}`, `${p[0][0]}.${ap1}`, ap2 && `${p[0]}.${ap1}.${ap2[0]}`].filter(Boolean) as string[];
  const libres = [...new Set(base)].filter((u) => !existentes.has(u));
  for (let n = 2; libres.length < 3 && n < 10; n++) if (!existentes.has(`${p[0]}.${ap1}${n}`)) libres.push(`${p[0]}.${ap1}${n}`);
  return libres;
}

/** Cuenta para el back: sin cuenta, ligar uno existente o crear uno nuevo. */
export function cuentaDe(f: FormEmpleado): CuentaEmpleadoInput {
  if (!f.conCuenta) return { modo: "sin_cuenta" };
  if (f.usuarioId != null) return { modo: "ligar", usuario_id: f.usuarioId };
  return { modo: "crear", username: f.username.trim(), email: f.email.trim(), telefono: f.telefono };
}

/** Alta: todo el formulario. */
export const empleadoInput = (f: FormEmpleado, centros: Ref[]): EmpleadoInput => ({
  nombre: f.nombre.trim(),
  curp: f.curp,
  rfc: f.rfc || undefined,
  nss: f.nss || undefined,
  perfiles: f.perfiles,
  centro_trabajo: centros.find((c) => c.id === f.centro) ?? null,
  cuenta: cuentaDe(f),
});

/** Edición: solo lo que cambió (`cuenta` ausente = no tocar la cuenta). */
export function cambiosEmpleado(antes: EmpleadoContratista, f: FormEmpleado, centros: Ref[]): Partial<EmpleadoInput> {
  const c: Partial<EmpleadoInput> = {};
  if (f.nombre.trim() !== antes.nombre) c.nombre = f.nombre.trim();
  if (f.curp !== antes.curp) c.curp = f.curp;
  if (f.rfc !== (antes.rfc ?? "")) c.rfc = f.rfc;
  if (f.nss !== (antes.nss ?? "")) c.nss = f.nss;
  const ids = (xs: Id[]) => [...xs].sort().join("|");
  if (ids(f.perfiles) !== ids(antes.perfiles.map((p) => p.id))) c.perfiles = f.perfiles;
  if (f.centro !== (antes.centro_trabajo?.id ?? null)) c.centro_trabajo = centros.find((x) => x.id === f.centro) ?? null;
  const cuentaAntes = antes.usuario ? `ligar:${antes.usuario.id}` : "sin_cuenta";
  const cuentaAhora = !f.conCuenta ? "sin_cuenta" : f.usuarioId != null ? `ligar:${f.usuarioId}` : `crear:${f.username}`;
  if (cuentaAhora !== cuentaAntes) c.cuenta = cuentaDe(f);
  return c;
}
