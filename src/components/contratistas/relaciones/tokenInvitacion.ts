// Token de la liga de invitación: llega en #t= (no viaja al servidor ni en el Referer),
// se guarda en la pestaña y se quita de la barra. Lo comparten la página pública
// (/auth/invitacion), el login y la de aceptar (/dashboard/contratistas/conectar).
import { useEffect, useState } from "react";

const ACEPTAR = "/dashboard/contratistas/conectar";
const DESTINO = "c10-invitacion-destino";
const llave = (conexion: string) => `c10-invitacion-${conexion}`;

/** null = todavía leyendo; "" = la liga no trae token. */
export function useTokenInvitacion(conexion: string) {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    if (t) {
      sessionStorage.setItem(llave(conexion), t);
      // Diferido: el router de Next reescribe la URL después de los efectos del hijo.
      setTimeout(() => window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search), 0);
    }
    setToken(t ?? sessionStorage.getItem(llave(conexion)) ?? "");
  }, [conexion]);
  return token;
}

export function olvidarInvitacion(conexion: string) {
  sessionStorage.removeItem(llave(conexion));
  sessionStorage.removeItem(DESTINO);
}

/** Ruta para aceptar con sesión; el login regresa a ella si hace falta entrar. */
export function irAAceptar(cuenta: string, conexion: string) {
  const ruta = `${ACEPTAR}?c=${encodeURIComponent(cuenta)}&x=${encodeURIComponent(conexion)}`;
  sessionStorage.setItem(DESTINO, ruta);
  return ruta;
}

/** Destino pendiente después de entrar (una sola vez), o null. */
export function tomarDestinoInvitacion() {
  const ruta = sessionStorage.getItem(DESTINO);
  sessionStorage.removeItem(DESTINO);
  return ruta?.startsWith(`${ACEPTAR}?`) ? ruta : null;
}
