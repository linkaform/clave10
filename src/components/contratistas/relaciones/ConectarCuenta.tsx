"use client";
// El contratista abre la liga de invitación con sesión en SU cuenta de Clave10 y
// acepta. Su back revisa la invitación con la cuenta del cliente, da de alta los
// usuarios de relación de los dos lados y deja la Conexión Aceptada.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Link2 } from "lucide-react";
import { Boton, avisar } from "@/components/contratistas/ui";
import { Cargando } from "@/components/contratistas/empresa/piezas";
import { aceptarConexion, revisarInvitacion } from "@/services/contratistas/conexiones";

const SIN_CUENTA = "Si tu empresa no tiene cuenta de Clave10, pide la tuya a soporte y vuelve a abrir esta liga.";

export function ConectarCuenta() {
  const sp = useSearchParams();
  const cuenta = sp.get("c") ?? "";
  const conexion = sp.get("x") ?? "";
  // El token llega en #t=; se guarda en sessionStorage y se quita de la barra.
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const llave = `c10-invitacion-${conexion}`;
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    if (t) {
      sessionStorage.setItem(llave, t);
      // Diferido: el router de Next reescribe la URL después de los efectos del hijo.
      setTimeout(() => window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search), 0);
    }
    setToken(t ?? sessionStorage.getItem(llave) ?? "");
  }, [conexion]);
  const completa = !!(cuenta && conexion && token);
  const leyendo = token === null;

  const q = useQuery({
    queryKey: ["contratistas", "invitacion", cuenta, conexion, token],
    queryFn: () => revisarInvitacion(cuenta, conexion, token!),
    enabled: completa,
    retry: false,
  });
  const [aceptando, setAceptando] = useState(false);
  const [listo, setListo] = useState(false);

  const aceptar = async () => {
    setAceptando(true);
    try {
      await aceptarConexion(cuenta, conexion, token!);
      sessionStorage.removeItem(`c10-invitacion-${conexion}`);
      setListo(true);
    } catch (e) {
      avisar((e as Error).message || "No se pudo aceptar la invitación");
    } finally {
      setAceptando(false);
    }
  };

  const inv = q.data;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-10">
      <div className="flex flex-col gap-4 rounded-2xl bg-c10-surface p-6 shadow-[0_0_0_1px_var(--c10-line-card)]">
        <div className="flex items-center gap-2">
          <Link2 className="size-5 text-c10-acc" />
          <h1 className="m-0 text-lg font-semibold text-c10-title">Conectar con un cliente</h1>
        </div>
        {leyendo ? (
          <Cargando />
        ) : !completa ? (
          <p className="m-0 text-sm text-red-600">La liga está incompleta. Pide al cliente que te la mande otra vez.</p>
        ) : q.isLoading ? (
          <Cargando />
        ) : q.error ? (
          <>
            <p className="m-0 text-sm text-red-600">{(q.error as Error).message}</p>
            <p className="m-0 text-sm text-c10-meta">{SIN_CUENTA}</p>
          </>
        ) : listo ? (
          <>
            <p className="m-0 flex items-center gap-2 text-sm font-semibold text-green-700">
              <CheckCircle2 className="size-4" /> Tu cuenta quedó conectada con {inv?.cliente}.
            </p>
            <p className="m-0 text-sm text-c10-meta">
              Sus contratos van llegando a Clientes en los próximos minutos; los nuevos aparecen como Pendientes de aceptar.
            </p>
            <Link href="/dashboard/contratistas/clientes" className="self-start">
              <Boton variante="primario">Ir a Clientes</Boton>
            </Link>
          </>
        ) : inv?.ya_conectada ? (
          <p className="m-0 text-sm text-c10-meta">Tu cuenta ya está conectada con {inv.cliente}.</p>
        ) : (
          <>
            <p className="m-0 text-sm text-c10-label">
              <b>{inv?.cliente}</b> invita a <b>{inv?.contratista}</b> a conectar sus cuentas de Clave10
              {inv?.relacion_folio ? ` (relación ${inv.relacion_folio})` : ""}.
            </p>
            <p className="m-0 text-sm text-c10-meta">
              Al aceptar, los contratos que te asigne llegan a tu cuenta y los documentos que subas aquí los revisa en la suya.
              Se crea un usuario de conexión en cada cuenta (usa una licencia de cada lado).
            </p>
            <p className="m-0 text-sm text-c10-meta">{SIN_CUENTA}</p>
            <Boton variante="primario" className="self-start" onClick={aceptar} disabled={aceptando}>
              {aceptando ? "Conectando…" : "Aceptar Conexión"}
            </Boton>
          </>
        )}
      </div>
    </div>
  );
}
