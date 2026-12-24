"use client";
// ME-04 · Pestaña Configuraciones del detalle del empleado: QR para caseta, preferencias,
// desactivar, vetar (modal con motivo) y restaurar contraseña.
// Diseño: plataforma.dc.html, edTCfg (~4182–4212) y emplVals (~8245–8365).
import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeCanvas } from "qrcode.react";
import { Ban, Briefcase, Camera, Download, Info, KeyRound, Mail, Power, Printer, Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AreaTexto, Boton, Campo, Interruptor, Modal, ModalConfirmar, avisar } from "@/components/contratistas/ui";
import { fmtFecha, iniciales } from "@/components/contratistas/documento/formato";
import { QR_PREFIJO_EMPLEADO, getQrEmpleado } from "@/services/contratistas";
import type { EmpleadoContratista, PreferenciasEmpleado } from "@/types/contratistas";
import { Copiar } from "./GeneralesEmpleado";
import { CONSECUENCIAS_VETO, preferencias, valorPreferencia } from "./panelEmpleado";

const ICONO_PREF: Record<keyof PreferenciasEmpleado, ReactNode> = {
  disponible_para_contratos: <Briefcase />,
  notificaciones_correo: <Mail />,
  acceso_app: <Smartphone />,
  checkin_foto: <Camera />,
};

export interface AccionesConfig {
  preferencia: (k: keyof PreferenciasEmpleado, v: boolean) => Promise<unknown>;
  desactivar: () => Promise<boolean>;
  activar: () => Promise<unknown>;
  vetar: (motivo: string) => Promise<boolean>;
  levantarVeto: () => Promise<boolean>;
  restaurar: () => Promise<boolean>;
}

type Confirmar = "desactivar" | "levantar" | "restaurar" | null;

export function ConfigEmpleado({ e, editable, acciones }: { e: EmpleadoContratista; editable: boolean; acciones: AccionesConfig }) {
  const inactivo = e.estatus === "Inactivo";
  const vetado = !!e.vetado;
  const [confirmar, setConfirmar] = useState<Confirmar>(null);
  const [veto, setVeto] = useState<{ motivo: string; intento: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const correr = async (fn: () => Promise<unknown>, cerrar: () => void) => {
    setOcupado(true);
    const ok = await fn();
    setOcupado(false);
    if (ok !== false) cerrar();
  };

  const confirmarDatos = {
    desactivar: {
      titulo: "¿Desactivar empleado?",
      descripcion: "No podrá registrar asistencia ni asignarse a contratos ni centros de trabajo. Su QR quedará inactivo. Podrás activarlo de nuevo cuando lo necesites.",
      etiqueta: "Desactivar", peligro: true, icono: <Power />, elemento: e.nombre, fn: acciones.desactivar,
    },
    levantar: {
      titulo: "¿Levantar veto?",
      descripcion: "El empleado podrá asignarse de nuevo a contratos y centros de trabajo.",
      etiqueta: "Levantar Veto", peligro: false, icono: undefined, elemento: e.nombre, fn: acciones.levantarVeto,
    },
    restaurar: {
      titulo: "¿Restaurar contraseña?",
      descripcion: "Se generará una contraseña temporal y se enviará al correo del usuario. Deberá cambiarla en su próximo inicio de sesión.",
      etiqueta: "Restaurar", peligro: false, icono: <KeyRound />, elemento: `${e.nombre} · ${e.usuario?.username ?? ""}`, fn: acciones.restaurar,
    },
  };
  const c = confirmar ? confirmarDatos[confirmar] : null;

  const vetar = () => {
    if (!veto) return;
    const motivo = veto.motivo.trim();
    if (!motivo) return setVeto({ ...veto, intento: true });
    correr(() => acciones.vetar(motivo), () => setVeto(null));
  };

  return (
    <div className="flex flex-col gap-4">
      {e.vetado && (
        <div role="alert" className="flex gap-3 rounded-xl bg-red-50 px-4 py-3.5 shadow-[inset_0_0_0_1px_theme(colors.red.200)]">
          <Ban className="mt-0.5 size-[18px] shrink-0 text-red-600" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold text-red-700">Empleado vetado desde {fmtFecha(e.vetado.fecha)}</span>
            <span className="text-[13px] leading-snug text-red-700/90 [overflow-wrap:anywhere]">{e.vetado.motivo}</span>
          </div>
        </div>
      )}

      <CodigoQr e={e} />

      <Seccion titulo="Preferencias">
        {preferencias(e).map((p, i) => (
          <Fila
            key={p.k}
            primero={i === 0}
            icono={ICONO_PREF[p.k]}
            titulo={p.etiqueta}
            texto={p.descripcion}
            atenuada={p.deshabilitada}
            control={
              <Interruptor
                etiqueta={p.etiqueta}
                valor={!p.deshabilitada && valorPreferencia(e, p.k)}
                deshabilitado={!editable || p.deshabilitada}
                onCambio={(v) => acciones.preferencia(p.k, v)}
              />
            }
          />
        ))}
      </Seccion>

      <Seccion titulo="Estado de la cuenta">
        <Fila
          primero
          icono={<Power />}
          tonoIcono={inactivo ? "gris" : "verde"}
          titulo="Desactivar empleado"
          texto={inactivo ? "El empleado está inactivo. Apágalo para que pueda registrar asistencia y asignarse de nuevo." : "No podrá registrar asistencia ni asignarse a contratos. Su información se conserva."}
          control={
            <Interruptor
              etiqueta="Desactivar empleado"
              valor={inactivo}
              deshabilitado={!editable}
              className={inactivo ? "bg-red-600" : undefined}
              onCambio={() => (inactivo ? acciones.activar() : setConfirmar("desactivar"))}
            />
          }
        />
        <Fila
          icono={<Ban />}
          tonoIcono="rojo"
          titulo="Vetar empleado"
          texto={vetado ? "El empleado está vetado. Apágalo para levantar el veto." : "No podrá asignarse a contratos ni centros de trabajo nuevos."}
          control={
            <Interruptor
              etiqueta="Vetar empleado"
              valor={vetado}
              deshabilitado={!editable}
              className={vetado ? "bg-red-600" : undefined}
              onCambio={() => (vetado ? setConfirmar("levantar") : setVeto({ motivo: "", intento: false }))}
            />
          }
        />
      </Seccion>

      {e.usuario && (
        <Seccion titulo="Acceso a la plataforma">
          <Fila
            primero
            icono={<KeyRound />}
            titulo="Restaurar contraseña"
            texto={`Usuario ${e.usuario.username}. Se enviará una contraseña temporal a su correo.`}
            control={
              editable && (
                <Boton variante="contorno" tam="sm" onClick={() => setConfirmar("restaurar")}>
                  Restaurar Contraseña
                </Boton>
              )
            }
          />
        </Seccion>
      )}

      <ModalConfirmar
        abierto={!!c}
        onCancelar={() => !ocupado && setConfirmar(null)}
        onConfirmar={() => c && correr(c.fn, () => setConfirmar(null))}
        titulo={c?.titulo ?? ""}
        descripcion={c?.descripcion ?? ""}
        etiqueta={c?.etiqueta}
        peligro={c?.peligro}
        icono={c?.icono}
        elemento={c?.elemento}
        cargando={ocupado}
      />

      <Modal
        abierto={!!veto}
        onCerrar={() => !ocupado && setVeto(null)}
        ancho={480}
        titulo="¿Vetar empleado?"
        descripcion={e.nombre}
        pie={
          <>
            <Boton variante="cancelar" flex onClick={() => setVeto(null)} disabled={ocupado}>Cancelar</Boton>
            <Boton variante="peligro" flex icono={<Ban />} onClick={vetar} disabled={ocupado}>Vetar Empleado</Boton>
          </>
        }
      >
        <div className="flex flex-col gap-4 pb-1">
          <div className="flex flex-col gap-2">
            {CONSECUENCIAS_VETO.map((t) => (
              <div key={t.texto} className="flex items-start gap-2.5 text-[13px] leading-snug text-c10-label">
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
                    t.tipo === "no" ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700",
                  )}
                >
                  {t.tipo === "no" ? <X /> : <Info />}
                </span>
                <span className="pt-[3px]">{t.texto}</span>
              </div>
            ))}
          </div>
          <Campo etiqueta="Motivo del veto" obligatorio error={veto?.intento && !veto.motivo.trim() ? "Escribe el motivo del veto." : undefined}>
            <AreaTexto
              value={veto?.motivo ?? ""}
              onChange={(ev) => veto && setVeto({ ...veto, motivo: ev.target.value })}
              placeholder="Describe el motivo"
              autoFocus
            />
          </Campo>
        </div>
      </Modal>
    </div>
  );
}

function CodigoQr({ e }: { e: EmpleadoContratista }) {
  const qrQ = useQuery({ queryKey: ["contratistas", "empleados", "qr", e.id, e.estatus, !!e.vetado], queryFn: () => getQrEmpleado(e.id),
    // Cada QR lleva la hora en que se generó y el cliente puede pedir uno reciente (2612-1868).
    staleTime: 0, refetchInterval: 10 * 60_000 });
  const lienzo = useRef<HTMLCanvasElement>(null);
  const contenido = qrQ.data?.contenido ?? `${QR_PREFIJO_EMPLEADO}${e.id}`;
  const activo = qrQ.data?.activo ?? e.qr_activo ?? (e.estatus === "Activo" && !e.vetado);

  const descargar = () => {
    const url = lienzo.current?.toDataURL("image/png");
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `QR ${e.nombre}.png`;
    a.click();
    avisar("Se descargó el código QR");
  };

  return (
    <section className="grid gap-5 rounded-xl bg-c10-surface p-5 shadow-[0_0_0_1px_var(--c10-line-card)] sm:grid-cols-[200px_minmax(0,1fr)]">
      <div className={cn("relative mx-auto flex size-[200px] items-center justify-center rounded-xl bg-white p-3 shadow-[0_0_0_1px_var(--c10-line)]", !activo && "opacity-40")}>
        <QRCodeCanvas ref={lienzo} value={String(contenido)} size={352} level="H" marginSize={0} className="!size-full" aria-label={`Código QR de ${e.nombre}`} />
        <span className="absolute left-1/2 top-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-c10-acc text-xs font-bold text-white ring-4 ring-white">
          {iniciales(e.nombre)}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-base font-semibold text-c10-title">Código QR del empleado</span>
          <span className="text-[13px] leading-snug text-c10-meta">
            Úsalo para registrar su entrada en caseta y validar su identidad en los accesos de sus centros de trabajo.
          </span>
          {qrQ.data?.generado && (
            <span className="text-[13px] leading-snug text-c10-meta">
              Generado el {new Date(qrQ.data.generado).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}.
              Algunos clientes solo aceptan un código reciente: descarga uno nuevo antes de cada visita.
            </span>
          )}
        </div>
        <span className="inline-flex h-8 w-fit max-w-full items-center gap-1.5 rounded-lg bg-c10-sunken pl-3 pr-1.5 text-[13px] font-medium tabular-nums text-c10-label">
          <span className="truncate">{e.id}</span>
          <Copiar valor={e.id} texto="el ID del empleado" etiqueta="ID del empleado" />
        </span>
        <div className="flex flex-wrap gap-2">
          <Boton tam="sm" icono={<Download />} onClick={descargar} disabled={!activo || !qrQ.data}>Descargar QR</Boton>
          <Boton variante="contorno" tam="sm" icono={<Printer />} onClick={() => avisar("Generando gafete para imprimir", "info")} disabled={!activo}>
            Imprimir Gafete
          </Boton>
        </div>
        {!activo && (
          <span className="text-xs text-c10-meta">
            {qrQ.data?.motivo_inactivo ? `El QR está inactivo: ${qrQ.data.motivo_inactivo}.` : "El QR está inactivo mientras el empleado esté desactivado o vetado."}
          </span>
        )}
        {qrQ.isError && <span className="text-xs text-red-600">No se pudo generar el código QR. Vuelve a abrir la pantalla.</span>}
      </div>
    </section>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col rounded-xl bg-c10-surface px-5 pb-1 pt-4 shadow-[0_0_0_1px_var(--c10-line-card)]">
      <h3 className="m-0 pb-1 text-base font-semibold text-c10-title">{titulo}</h3>
      {children}
    </section>
  );
}

const TONO_ICONO = {
  azul: "bg-c10-acc-l text-c10-acc",
  verde: "bg-green-100 text-green-600",
  gris: "bg-c10-sunken text-c10-secondary",
  rojo: "bg-red-100 text-red-600",
};

function Fila({
  icono, titulo, texto, control, primero, atenuada, tonoIcono = "azul",
}: {
  icono: ReactNode;
  titulo: string;
  texto: string;
  control: ReactNode;
  primero?: boolean;
  atenuada?: boolean;
  tonoIcono?: keyof typeof TONO_ICONO;
}) {
  return (
    <div className={cn("flex items-center gap-3 py-3.5", !primero && "border-t border-c10-sunken", atenuada && "opacity-50")}>
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px] [&_svg]:size-[18px]", TONO_ICONO[tonoIcono])}>{icono}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold text-c10-title">{titulo}</span>
        <span className="text-[13px] leading-snug text-c10-meta [text-wrap:pretty]">{texto}</span>
      </div>
      {control}
    </div>
  );
}

