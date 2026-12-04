import type { Id } from "@/types/contratistas";
import { CONTRATISTAS_SCRIPTS, callContratistas } from "./client";

const SCRIPT = CONTRATISTAS_SCRIPTS.conexiones;

export type EstadoConexion = "Invitada" | "Aceptada" | "Suspendida";

/** Conexión con la cuenta de Clave10 de la contraparte (sync entre cuentas). */
export interface Conexion {
  id: Id;
  relacion_id: Id;
  relacion: string;
  cuenta_remota: string;
  rol: "Cliente" | "Contratista";
  estado: EstadoConexion;
  email_invitado: string;
  token_vence: string;
}

export interface Invitacion {
  conexion: Conexion;
  /** Cuenta que invita: va en la liga. */
  cuenta: string;
  /** Solo se ve al invitar; el back guarda su hash. */
  token: string;
}

export interface DatosInvitacion {
  cuenta: string;
  relacion_id: Id;
  relacion_folio: string;
  cliente: string;
  contratista: string;
  ya_conectada: boolean;
}

export const listConexiones = (relacion_id?: Id) =>
  callContratistas<Conexion[]>("list_conexiones", relacion_id ? { relacion_id } : {}, SCRIPT);

/** Cliente: crea la Conexión Invitada (o una liga nueva si ya estaba invitada). */
export const invitarConexion = (relacion_id: Id, email?: string) =>
  callContratistas<Invitacion>("invitar_conexion", { relacion_id, email }, SCRIPT);

/** Contratista: quién lo invita, consultado desde su propia cuenta. */
export const revisarInvitacion = (cuenta: string, conexion_id: Id, token: string) =>
  callContratistas<DatosInvitacion>("revisar_invitacion", { cuenta, conexion_id, token }, SCRIPT);

/** Contratista: acepta y deja las dos cuentas conectadas. */
export const aceptarConexion = (cuenta: string, conexion_id: Id, token: string) =>
  callContratistas<{ conexion: Conexion }>("aceptar_conexion", { cuenta, conexion_id, token }, SCRIPT);

export const estadoConexion = (conexion_id: Id, estado: "Aceptada" | "Suspendida") =>
  callContratistas<{ conexion: Conexion; aviso: string | null }>("estado_conexion", { conexion_id, estado }, SCRIPT);

/** Liga que el cliente copia y manda al contratista. */
// El token va en el fragmento (#t=): el navegador no lo manda al servidor ni en el Referer.
export const ligaInvitacion = (origen: string, inv: Invitacion) =>
  `${origen}/dashboard/contratistas/conectar?c=${encodeURIComponent(inv.cuenta)}` +
  `&x=${encodeURIComponent(inv.conexion.id)}#t=${encodeURIComponent(inv.token)}`;
