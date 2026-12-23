"use client";
// El contratista abre la liga de invitación con sesión en SU cuenta de Clave10 y
// acepta. Su back revisa la invitación con la cuenta del cliente, da de alta los
// usuarios de relación de los dos lados y deja la Conexión Aceptada. Si invitó un
// contratista, acepta su cliente y la cuenta del contratista termina la conexión sola.
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Link2 } from "lucide-react";
import { Boton, avisar } from "@/components/contratistas/ui";
import { Cargando } from "@/components/contratistas/empresa/piezas";
import { aceptarConexion, revisarInvitacion } from "@/services/contratistas/conexiones";
import { olvidarInvitacion, useTokenInvitacion } from "./tokenInvitacion";

/** Lo que espera a que la otra cuenta termine de conectarse. */
const INTENTOS = 20;
const PAUSA_MS = 3000;

const SIN_CUENTA = "Si tu empresa no tiene cuenta de Clave10, pide la tuya a soporte y vuelve a abrir esta liga.";

export function ConectarCuenta() {
  const sp = useSearchParams();
  const cuenta = sp.get("c") ?? "";
  const conexion = sp.get("x") ?? "";
  const token = useTokenInvitacion(conexion);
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
      const r = await aceptarConexion(cuenta, conexion, token!);
      if (r.en_proceso) {
        let lista = false;
        for (let i = 0; i < INTENTOS && !lista; i++) {
          await new Promise((ok) => setTimeout(ok, PAUSA_MS));
          // Una consulta que falle no significa que la conexión falló.
          lista = await revisarInvitacion(cuenta, conexion, token!).then((x) => x.ya_conectada, () => false);
        }
        if (!lista)
          throw new Error("La cuenta del contratista todavía no termina de conectarse. Espera un minuto y vuelve a aceptar.");
      }
      olvidarInvitacion(conexion);
      setListo(true);
    } catch (e) {
      avisar((e as Error).message || "No se pudo aceptar la invitación");
      q.refetch(); // quizá sí se conectó y solo se perdió la respuesta
    } finally {
      setAceptando(false);
    }
  };

  const inv = q.data;
  const deContratista = inv?.invita === "Contratista";
  const invita = deContratista ? inv?.contratista : inv?.cliente;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-10">
      <div className="flex flex-col gap-4 rounded-2xl bg-c10-surface p-6 shadow-[0_0_0_1px_var(--c10-line-card)]">
        <div className="flex items-center gap-2">
          <Link2 className="size-5 text-c10-acc" />
          <h1 className="m-0 text-lg font-semibold text-c10-title">Conectar con un {deContratista ? "contratista" : "cliente"}</h1>
        </div>
        {leyendo ? (
          <Cargando />
        ) : !completa ? (
          <p className="m-0 text-sm text-red-600">La liga está incompleta. Pide que te la manden otra vez.</p>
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
              <CheckCircle2 className="size-4" /> Tu cuenta quedó conectada con {invita}.
            </p>
            <p className="m-0 text-sm text-c10-meta">
              {deContratista
                ? "Ya aparece en Contratistas. Asígnale un contrato para empezar a revisar sus documentos."
                : "Sus contratos van llegando a Clientes en los próximos minutos; los nuevos aparecen como Pendientes de aceptar."}
            </p>
            <Link href={`/dashboard/contratistas/${deContratista ? "contratistas" : "clientes"}`} className="self-start">
              <Boton variante="primario">Ir a {deContratista ? "Contratistas" : "Clientes"}</Boton>
            </Link>
          </>
        ) : inv?.ya_conectada ? (
          <p className="m-0 text-sm text-c10-meta">Tu cuenta ya está conectada con {invita}.</p>
        ) : (
          <>
            <p className="m-0 text-sm text-c10-label">
              <b>{invita}</b> invita a <b>{deContratista ? inv?.cliente : inv?.contratista}</b> a conectar sus cuentas de Clave10
              {inv?.relacion_folio ? ` (relación ${inv.relacion_folio})` : ""}.
            </p>
            <p className="m-0 text-sm text-c10-meta">
              {deContratista
                ? "Al aceptar, queda dado de alta en Contratistas; los contratos que le asignes llegan a su cuenta y los documentos que suba los revisas aquí."
                : "Al aceptar, los contratos que te asigne llegan a tu cuenta y los documentos que subas aquí los revisa en la suya."}{" "}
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
