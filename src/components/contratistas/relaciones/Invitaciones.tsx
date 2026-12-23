"use client";
// R-02 · Invitaciones por correo en la lista de Clientes / Contratistas: el botón
// flotante "Invitar …", el modal individual y las invitaciones que siguen pendientes
// (reenviar, copiar la liga, cancelar). La empresa pasa a la lista cuando acepta.
// Diseño: Inicio.dc.html (MENÚ KARINA). La carga masiva por Excel no entra (Paco, 12-23).
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Mail, Send } from "lucide-react";
import {
  AreaTexto, Boton, BotonCopiar, BotonIcono, Campo, ChipEstado, Entrada, Modal, ModalConfirmar, avisar,
} from "@/components/contratistas/ui";
import { Avatar } from "@/components/contratistas/ligar";
import { coincide } from "@/components/contratistas/filtros";
import { fmtFecha } from "@/components/contratistas/documento/formato";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import {
  cancelarInvitacion, invitarEmpresa, ligaInvitacion, listInvitaciones, reenviarInvitacion,
  type Invitacion, type InvitacionFila, type NuevaInvitacion,
} from "@/services/contratistas/conexiones";
import type { Direccion } from "@/types/contratistas";
import { EMAIL_RE, soloDigitos } from "./datosInvitado";

const VACIA: NuevaInvitacion = { razon_social: "", email: "", telefono: "", mensaje: "" };
const mensajeError = (e: unknown) => (e instanceof Error && e.message ? e.message : "Intenta de nuevo.");

const chipDe = (i: InvitacionFila) =>
  i.estado === "Aceptada" ? { texto: "Conectado", tono: "success" as const }
  : i.vencida ? { texto: "Invitación vencida", tono: "neutral" as const }
  : { texto: i.estado === "Solicitud pendiente" ? "Solicitud pendiente" : "Invitación pendiente", tono: "warning" as const };

/** Las conexiones de antes no guardaban a quién se invitó: "cliente → contratista". */
const nombreDe = (i: InvitacionFila) =>
  i.invitado || i.relacion.split(" → ")[i.rol === "Cliente" ? 1 : 0] || i.email_invitado || "---";

const detalleDe = (i: InvitacionFila) =>
  i.estado === "Aceptada" ? "Aparece en la lista cuando te asigne su primer contrato."
  : i.solicitud ? `Pidió su cuenta: ${i.solicitud.contacto}, ${i.solicitud.telefono}. Soporte la crea y se conecta con la misma liga.`
  : `${i.vencida ? "Venció" : "Vence"} el ${fmtFecha(i.token_vence.slice(0, 10))}`;

export function Invitaciones({ direccion, busqueda }: { direccion: Direccion; busqueda: string }) {
  const { invitar, etiquetas: { kSg, kSgL } } = useContratistasContexto();
  const qc = useQueryClient();
  const clave = ["contratistas", "invitaciones", direccion];
  const q = useQuery({ queryKey: clave, queryFn: () => listInvitaciones(direccion) });

  const [abierto, setAbierto] = useState(false);
  /** Liga a la mano: si el correo falló o para mandarla por otro medio. */
  const [enviada, setEnviada] = useState<Invitacion | null>(null);
  const [cancelar, setCancelar] = useState<InvitacionFila | null>(null);

  const alEnviar = (inv: Invitacion) => {
    qc.invalidateQueries({ queryKey: clave });
    setAbierto(false);
    setEnviada(inv);
    if (inv.correo_enviado) avisar(`Se envió la invitación a ${inv.conexion.email_invitado}`);
    else avisar("La invitación quedó creada, pero no se pudo enviar el correo. Copia la liga y mándala tú.", "error");
  };
  const reenviar = useMutation({
    mutationFn: (i: InvitacionFila) => reenviarInvitacion(i.id),
    onSuccess: alEnviar,
    onError: (e) => avisar(`No se pudo reenviar: ${mensajeError(e)}`, "error"),
  });
  const cancelarM = useMutation({
    mutationFn: (i: InvitacionFila) => cancelarInvitacion(i.id),
    onSuccess: () => {
      avisar("Se canceló la invitación");
      qc.invalidateQueries({ queryKey: clave });
      setCancelar(null);
    },
    onError: (e) => avisar(`No se pudo cancelar: ${mensajeError(e)}`, "error"),
  });

  // Las que se mandaron desde el detalle de una relación ya tienen su renglón en la lista.
  const filas = (q.data ?? []).filter((i) => !i.con_relacion && coincide(busqueda, i.invitado, i.email_invitado));

  return (
    <>
      {filas.length > 0 && (
        <section aria-label="Invitaciones" className="flex flex-col rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
          <h2 className="m-0 px-5 pb-1 pt-4 text-sm font-semibold text-c10-title">Invitaciones ({filas.length})</h2>
          <ul className="m-0 flex list-none flex-col p-0">
            {filas.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-c10-sunken px-5 py-3 first:border-t-0">
                <Avatar nombre={nombreDe(i)} />
                <span className="flex min-w-0 flex-1 basis-56 flex-col gap-px">
                  <span className="truncate text-sm font-semibold text-c10-title" title={nombreDe(i)}>{nombreDe(i)}</span>
                  <span className="truncate text-xs text-c10-faint" title={i.email_invitado}>{i.email_invitado}</span>
                </span>
                <span className="min-w-0 flex-1 basis-64 text-xs text-c10-meta">{detalleDe(i)}</span>
                <ChipEstado {...chipDe(i)} />
                {i.estado !== "Aceptada" && (
                  <span className="flex items-center gap-1">
                    <BotonIcono
                      titulo="Reenviar (anula la liga anterior)" icono={<Send />} enTabla
                      disabled={reenviar.isPending} onClick={() => reenviar.mutate(i)}
                    />
                    <BotonIcono titulo="Cancelar invitación" icono={<Ban />} enTabla peligro onClick={() => setCancelar(i)} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {invitar && (
        <Boton
          variante="primario" icono={<Mail />} onClick={() => setAbierto(true)}
          className="fixed bottom-6 right-6 z-30 shadow-[0_12px_28px_rgba(15,23,42,.25)]"
        >
          Invitar {kSg}
        </Boton>
      )}
      {abierto && <ModalInvitar direccion={direccion} onCerrar={() => setAbierto(false)} onEnviada={alEnviar} />}

      <Modal
        abierto={!!enviada}
        onCerrar={() => setEnviada(null)}
        titulo={enviada?.correo_enviado ? "Invitación enviada" : "Manda la liga"}
        descripcion={enviada?.correo_enviado
          ? `La mandamos a ${enviada.conexion.email_invitado}. También puedes copiar la liga y mandarla por otro medio.`
          : `No se pudo enviar el correo a ${enviada?.conexion.email_invitado}. Copia la liga y mándasela tú.`}
        pie={
          <Boton variante="primario" onClick={() => setEnviada(null)}>Listo</Boton>
        }
      >
        {enviada && (
          <Campo etiqueta="Liga de invitación" ayuda="Sirve una vez y vence. Por seguridad no se vuelve a mostrar.">
            <div className="flex items-center gap-2">
              <Entrada readOnly value={ligaInvitacion(window.location.origin, enviada)} onFocus={(e) => e.currentTarget.select()} />
              <BotonCopiar valor={ligaInvitacion(window.location.origin, enviada)} etiqueta="liga" />
            </div>
          </Campo>
        )}
      </Modal>

      <ModalConfirmar
        abierto={!!cancelar}
        onCancelar={() => !cancelarM.isPending && setCancelar(null)}
        onConfirmar={() => cancelar && cancelarM.mutate(cancelar)}
        titulo="¿Cancelar la invitación?"
        descripcion={`La liga que recibió deja de servir. Puedes volver a invitar al ${kSgL} cuando quieras.`}
        etiqueta="Cancelar invitación"
        icono={<Ban />}
        peligro
        elemento={cancelar ? `${cancelar.invitado} · ${cancelar.email_invitado}` : undefined}
        cargando={cancelarM.isPending}
      />
    </>
  );
}

function ModalInvitar({ direccion, onCerrar, onEnviada }: {
  direccion: Direccion; onCerrar: () => void; onEnviada: (i: Invitacion) => void;
}) {
  const { empresa, etiquetas: { kSgL } } = useContratistasContexto();
  const [d, setD] = useState(VACIA);
  const [tocado, setTocado] = useState(false);
  const poner = (p: Partial<NuevaInvitacion>) => setD((x) => ({ ...x, ...p }));
  const errores = {
    razon_social: !d.razon_social.trim() && "Escribe la razón social",
    email: !EMAIL_RE.test(d.email.trim()) && "Escribe un correo válido",
    telefono: !!d.telefono && d.telefono.length !== 10 && "Son 10 dígitos",
  };
  const m = useMutation({
    mutationFn: () => invitarEmpresa(direccion, { ...d, email: d.email.trim().toLowerCase() }),
    onSuccess: onEnviada,
    onError: (e) => avisar(mensajeError(e), "error"),
  });
  const enviar = () => {
    setTocado(true);
    if (!Object.values(errores).some(Boolean)) m.mutate();
  };

  return (
    <Modal
      abierto
      onCerrar={() => !m.isPending && onCerrar()}
      titulo={`Invitar ${kSgL}`}
      descripcion={`Datos de contacto del ${kSgL}`}
      onGuardar={enviar}
      etiquetaGuardar="Enviar Invitación"
      guardando={m.isPending}
    >
      <div className="flex flex-col gap-4">
        <p className="m-0 rounded-lg bg-c10-acc-l px-3 py-2.5 text-sm text-c10-label">
          Recibirá un correo con una liga. Si ya tiene cuenta de Clave10, acepta y se conecta; si no, llena un registro corto y soporte crea su cuenta.
        </p>
        <Campo etiqueta="Razón social" obligatorio error={tocado && errores.razon_social}>
          <Entrada value={d.razon_social} maxLength={200} onChange={(e) => poner({ razon_social: e.target.value })} placeholder="Empresa, S.A. de C.V." />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Correo" obligatorio error={tocado && errores.email}>
            <Entrada type="email" value={d.email} onChange={(e) => poner({ email: e.target.value })} placeholder="contacto@empresa.com" />
          </Campo>
          <Campo etiqueta="Teléfono" error={tocado && errores.telefono}>
            <Entrada inputMode="numeric" value={d.telefono} onChange={(e) => poner({ telefono: soloDigitos(e.target.value) })} placeholder="10 dígitos" />
          </Campo>
        </div>
        <Campo etiqueta="Mensaje">
          <AreaTexto value={d.mensaje} maxLength={500} onChange={(e) => poner({ mensaje: e.target.value })} placeholder="Mensaje opcional que acompañará la invitación" />
        </Campo>
        <div className="flex flex-col gap-1.5 rounded-xl bg-c10-canvas p-4 text-sm text-c10-label">
          <span className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-meta">Vista previa del correo</span>
          <b className="text-c10-title">Invitación para {kSgL}</b>
          <span><b>{empresa?.razon_social ?? "Tu empresa"}</b> te invita a conectarte como {kSgL} en Clave 10.</span>
          {d.mensaje.trim() && <span className="break-words">{d.mensaje.trim()}</span>}
          <span className="text-xs text-c10-faint">Lleva la liga para aceptar, que vence en 7 días. Si no esperabas este correo, puedes ignorarlo.</span>
        </div>
      </div>
    </Modal>
  );
}
