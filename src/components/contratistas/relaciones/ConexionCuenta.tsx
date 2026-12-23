"use client";
// Conexión con la cuenta de Clave10 del contratista (sync entre cuentas, paso 2).
// El cliente invita: el back crea la Conexión Invitada y regresa un token que solo
// se ve aquí; la liga va por correo o se copia y se manda por fuera (WhatsApp). El
// contratista la abre (/auth/invitacion) y acepta con sesión en SU cuenta.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { Boton, BotonCopiar, Campo, Entrada, Modal, avisar } from "@/components/contratistas/ui";
import {
  estadoConexion, invitarConexion, ligaInvitacion, listConexiones, type Conexion,
} from "@/services/contratistas/conexiones";
import type { Relacion } from "@/types/contratistas";

const TONO: Record<Conexion["estado"], string> = {
  Invitada: "bg-amber-50 text-amber-700 ring-amber-200",
  Aceptada: "bg-green-50 text-green-700 ring-green-200",
  Suspendida: "bg-slate-100 text-slate-600 ring-slate-200",
  "Solicitud pendiente": "bg-amber-50 text-amber-700 ring-amber-200",
  Cancelada: "bg-slate-100 text-slate-600 ring-slate-200",
};
const TEXTO: Record<Conexion["estado"], string> = {
  Invitada: "Invitada", Aceptada: "Conectada", Suspendida: "Suspendida", "Solicitud pendiente": "Solicitud pendiente", Cancelada: "Cancelada",
};

/** `deCliente`: la ve el contratista en el detalle de su cliente (sin invitar). */
export function ConexionCuenta({ relacion, deCliente = false }: { relacion: Relacion; deCliente?: boolean }) {
  const qc = useQueryClient();
  const clave = ["contratistas", "conexiones", relacion.id];
  const q = useQuery({ queryKey: clave, queryFn: () => listConexiones(relacion.id) });
  const [invitando, setInvitando] = useState(false);
  const [email, setEmail] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [liga, setLiga] = useState<string | null>(null);

  const con = q.data?.[0];

  const invitar = async () => {
    setGuardando(true);
    try {
      const inv = await invitarConexion(relacion.id, email.trim() || undefined);
      setLiga(ligaInvitacion(window.location.origin, inv));
      if (inv.correo_enviado) avisar(`Se envió la invitación a ${inv.conexion.email_invitado}`);
      else if (inv.error_correo) avisar("No se pudo enviar el correo. Copia la liga y mándala tú.", "error");
      qc.invalidateQueries({ queryKey: clave });
    } catch (e) {
      avisar((e as Error).message || "No se pudo generar la invitación");
    } finally {
      setGuardando(false);
    }
  };

  const cambiar = async (estado: "Aceptada" | "Suspendida") => {
    try {
      const r = await estadoConexion(con!.id, estado);
      avisar(r.aviso ?? (estado === "Suspendida" ? "Se suspendió la conexión" : "Se reanudó la conexión"));
      qc.invalidateQueries({ queryKey: clave });
    } catch (e) {
      avisar((e as Error).message || "No se pudo cambiar la conexión");
    }
  };

  const cerrar = () => {
    setInvitando(false);
    setLiga(null);
    setEmail("");
  };

  if (q.isLoading) return null;

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <Link2 className="size-5 shrink-0 text-c10-meta" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <h3 className="m-0 text-sm font-semibold text-c10-title">Cuenta de Clave10 del {deCliente ? "cliente" : "contratista"}</h3>
          {con && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${TONO[con.estado]}`}>{TEXTO[con.estado]}</span>
          )}
        </div>
        <p className="m-0 text-sm text-c10-meta">
          {!con && (deCliente
            ? "Sin conectar. El cliente te manda una liga para conectar las cuentas."
            : "Sin conectar. Al conectarse, sus contratos y documentos se sincronizan entre las dos cuentas.")}
          {con?.estado === "Invitada" &&
            `Esperando a que acepte${con.email_invitado ? ` (${con.email_invitado})` : ""}. La liga vence el ${con.token_vence.slice(0, 10)}.`}
          {con?.estado === "Solicitud pendiente" && "Pidió su cuenta de Clave10. Cuando soporte la cree, se conecta con la misma liga."}
          {con?.estado === "Aceptada" && `Conectada con la cuenta ${con.cuenta_remota}: contratos y documentos se sincronizan.`}
          {con?.estado === "Suspendida" && `La sincronización con la cuenta ${con.cuenta_remota} está en pausa.`}
        </p>
      </div>
      {!deCliente && (!con || con.estado === "Invitada" || con.estado === "Solicitud pendiente") && (
        <Boton variante={con ? "contorno" : "primario"} tam="sm" onClick={() => setInvitando(true)}>
          {con ? "Generar Liga Nueva" : "Invitar a Conectar"}
        </Boton>
      )}
      {con?.estado === "Aceptada" && (
        <Boton variante="contorno" tam="sm" onClick={() => cambiar("Suspendida")}>Suspender</Boton>
      )}
      {con?.estado === "Suspendida" && (
        <Boton variante="contorno" tam="sm" onClick={() => cambiar("Aceptada")}>Reanudar</Boton>
      )}

      <Modal
        abierto={invitando}
        onCerrar={cerrar}
        titulo="Invitar a Conectar"
        descripcion="El contratista abre la liga con su cuenta de Clave10 y acepta. La liga sirve una vez y vence en 7 días."
        onGuardar={liga ? undefined : invitar}
        etiquetaGuardar="Generar Liga"
        guardando={guardando}
        pie={liga ? (
          <Boton variante="primario" onClick={cerrar}>Listo</Boton>
        ) : undefined}
      >
        {liga ? (
          <Campo etiqueta="Liga de invitación" ayuda="Cópiala ahora: por seguridad no se vuelve a mostrar.">
            <div className="flex items-center gap-2">
              <Entrada readOnly value={liga} onFocus={(e) => e.currentTarget.select()} />
              <BotonCopiar valor={liga} etiqueta="liga" />
            </div>
          </Campo>
        ) : (
          <Campo etiqueta="Correo del contratista" ayuda="Opcional: si lo pones, le mandamos la liga por correo.">
            <Entrada type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contacto@empresa.com" />
          </Campo>
        )}
      </Modal>
    </section>
  );
}
