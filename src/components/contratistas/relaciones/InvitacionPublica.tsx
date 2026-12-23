"use client";
// R-02 · Página pública de la liga de invitación. Quien ya tiene cuenta de Clave10
// entra y acepta (ConectarCuenta); quien no, llena un registro corto y soporte crea la
// cuenta. La misma liga sirve después para conectarla.
import { useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Boton, Campo, Entrada, avisar } from "@/components/contratistas/ui";
import { Cargando } from "@/components/contratistas/empresa/piezas";
import { LOGO_CLAVE10 } from "@/components/contratistas/registro/WizardRegistro";
import {
  solicitarCuenta, verInvitacion, type DatosInvitacion, type SolicitudCuenta,
} from "@/services/contratistas/conexiones";
import { EMAIL_RE, RFC_RE, soloDigitos } from "./datosInvitado";
import { irAAceptar, useTokenInvitacion } from "./tokenInvitacion";

export function InvitacionPublica() {
  const router = useRouter();
  const sp = useSearchParams();
  const cuenta = sp.get("c") ?? "";
  const conexion = sp.get("x") ?? "";
  const token = useTokenInvitacion(conexion);
  const completa = !!(/^\d+$/.test(cuenta) && conexion && token);
  const q = useQuery({
    queryKey: ["contratistas", "invitacion-publica", cuenta, conexion, token],
    queryFn: () => verInvitacion(cuenta, conexion, token!),
    enabled: completa,
    retry: false,
  });
  const [sinCuenta, setSinCuenta] = useState(false);
  const [pedida, setPedida] = useState(false);
  const inv = q.data;
  const como = inv?.invita === "Contratista" ? "cliente" : "contratista";
  const invita = inv?.invita === "Contratista" ? inv.contratista : inv?.cliente;
  const aceptar = () => router.push(irAAceptar(cuenta, conexion));

  return (
    <div className="flex min-h-screen justify-center bg-c10-canvas px-4 py-10 sm:items-center">
      <div className="flex w-full max-w-[520px] flex-col gap-5">
        <Image className="mx-auto dark:brightness-0 dark:invert" src={LOGO_CLAVE10} alt="Clave 10" width={148} height={49} priority />
        <section className="flex flex-col gap-4 rounded-2xl bg-c10-surface p-6 shadow-[0_0_0_1px_var(--c10-line),0_12px_28px_rgba(15,23,42,.08)] sm:p-8">
          {token === null || q.isLoading ? (
            <Cargando />
          ) : !completa || q.error || !inv ? (
            <>
              <h1 className="m-0 text-xl font-bold text-c10-title">No se pudo abrir la invitación</h1>
              <p className="m-0 text-sm text-c10-meta">
                {completa ? (q.error as Error | null)?.message : "La liga está incompleta. Ábrela directo desde el correo o pide que te la manden otra vez."}
              </p>
            </>
          ) : inv.aceptada ? (
            <>
              <h1 className="m-0 text-xl font-bold text-c10-title">Esta invitación ya se aceptó</h1>
              <p className="m-0 text-sm text-c10-meta">Si la aceptó tu empresa y algo no aparece, entra y revísalo con tu usuario.</p>
              <Boton variante="contorno" className="self-start" onClick={aceptar}>Entrar</Boton>
            </>
          ) : pedida || (inv.solicitud && !sinCuenta) ? (
            <>
              <h1 className="m-0 flex items-center gap-2 text-xl font-bold text-c10-title">
                <CheckCircle2 className="size-5 text-green-700" /> Recibimos tu solicitud
              </h1>
              <p className="m-0 text-sm text-c10-meta">
                Soporte de Clave 10 crea tu cuenta y te contacta con tus datos de acceso. Cuando la tengas, abre otra vez la liga del correo para
                conectarte con {invita}.
              </p>
              <Boton variante="contorno" className="self-start" onClick={aceptar}>Ya tengo mi cuenta</Boton>
            </>
          ) : sinCuenta ? (
            <FormSolicitud inv={inv} enviar={(s) => solicitarCuenta(cuenta, conexion, token, s)} onListo={() => setPedida(true)} onAtras={() => setSinCuenta(false)} />
          ) : (
            <>
              <h1 className="m-0 text-xl font-bold text-c10-title">Invitación para {como}</h1>
              <p className="m-0 text-sm text-c10-label"><b>{invita}</b> te invita a conectarte como {como} en Clave 10.</p>
              <p className="m-0 text-sm text-c10-meta">Entra con el usuario de tu empresa para aceptar. Si tu empresa no tiene cuenta, pídela aquí.</p>
              <div className="flex flex-wrap gap-2">
                <Boton variante="primario" onClick={aceptar}>Aceptar Invitación</Boton>
                <Boton variante="contorno" onClick={() => setSinCuenta(true)}>No tengo cuenta</Boton>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function FormSolicitud({ inv, enviar, onListo, onAtras }: {
  inv: DatosInvitacion; enviar: (s: SolicitudCuenta) => Promise<unknown>; onListo: () => void; onAtras: () => void;
}) {
  const [d, setD] = useState<SolicitudCuenta>({
    razon_social: inv.invitado.razon_social, rfc: "", contacto: "", email: inv.invitado.email, telefono: "",
  });
  const [tocado, setTocado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const poner = (p: Partial<SolicitudCuenta>) => setD((x) => ({ ...x, ...p }));
  const errores = {
    razon_social: !d.razon_social.trim() && "Escribe la razón social",
    rfc: !RFC_RE.test(d.rfc) && "Escribe un RFC válido",
    contacto: !d.contacto.trim() && "Escribe el nombre de contacto",
    email: !EMAIL_RE.test(d.email.trim()) && "Escribe un correo válido",
    telefono: d.telefono.length !== 10 && "Son 10 dígitos",
  };

  const mandar = async () => {
    setTocado(true);
    if (Object.values(errores).some(Boolean)) return;
    setEnviando(true);
    try {
      await enviar(d);
      onListo();
    } catch (e) {
      avisar((e as Error).message || "No se pudo enviar la solicitud", "error");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        mandar();
      }}
    >
      <h1 className="m-0 text-xl font-bold text-c10-title">Pide tu cuenta</h1>
      <Campo etiqueta="Razón social" obligatorio error={tocado && errores.razon_social}>
        <Entrada value={d.razon_social} maxLength={200} onChange={(e) => poner({ razon_social: e.target.value })} />
      </Campo>
      <Campo etiqueta="RFC" obligatorio error={tocado && errores.rfc}>
        <Entrada value={d.rfc} maxLength={13} onChange={(e) => poner({ rfc: e.target.value.replace(/\s/g, "").toUpperCase() })} />
      </Campo>
      <Campo etiqueta="Nombre de contacto" obligatorio error={tocado && errores.contacto}>
        <Entrada value={d.contacto} maxLength={150} autoComplete="name" onChange={(e) => poner({ contacto: e.target.value })} />
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Correo" obligatorio error={tocado && errores.email}>
          <Entrada type="email" value={d.email} autoComplete="email" onChange={(e) => poner({ email: e.target.value })} />
        </Campo>
        <Campo etiqueta="Teléfono" obligatorio error={tocado && errores.telefono}>
          <Entrada inputMode="numeric" value={d.telefono} onChange={(e) => poner({ telefono: soloDigitos(e.target.value) })} placeholder="10 dígitos" />
        </Campo>
      </div>
      <div className="flex justify-between gap-2">
        <Boton type="button" variante="contorno" onClick={onAtras}>Regresar</Boton>
        <Boton type="submit" variante="primario" disabled={enviando}>{enviando ? "Enviando…" : "Pedir Cuenta"}</Boton>
      </div>
    </form>
  );
}
