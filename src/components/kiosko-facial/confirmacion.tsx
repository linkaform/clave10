"use client";

// Resultado del kiosco a pantalla completa: con fila de gente, un letrero arriba no
// alcanza para saber si ya te marcó. Color + ícono + texto grande, y una barra que se
// vacía mientras el resultado sigue en pantalla.
import React, { useEffect, useState } from "react";
import { AlertTriangle, Clock, LogIn, LogOut, ScanFace, WifiOff, type LucideIcon } from "lucide-react";

export type Resultado =
  | "inicio"
  | "cierre"
  | "espera"
  | "otra_caseta"
  | "sin_caseta"
  | "sin_perfil"
  | "error"
  | "desconocido"
  | "sin_conexion";

const ROJO = { fondo: "bg-red-100", franja: "bg-red-600", chip: "bg-c10-sunken text-[var(--c10-navy)]" };
const ESTILO: Record<Resultado, { fondo: string; franja: string; chip: string; icon: LucideIcon; titulo: string }> = {
  inicio: { fondo: "bg-green-100", franja: "bg-green-700", chip: "bg-green-100 text-green-700", icon: LogIn, titulo: "Se registró tu entrada" },
  cierre: { fondo: "bg-c10-sunken", franja: "bg-[var(--c10-navy-fill)]", chip: "bg-c10-sunken text-[var(--c10-navy)]", icon: LogOut, titulo: "Se registró tu salida" },
  espera: { fondo: "bg-c10-sunken", franja: "bg-slate-700", chip: "bg-c10-sunken text-[var(--c10-navy)]", icon: Clock, titulo: "Ya quedó registrado" },
  otra_caseta: { ...ROJO, icon: AlertTriangle, titulo: "Turno abierto en otra caseta" },
  sin_caseta: { ...ROJO, icon: AlertTriangle, titulo: "No se registró tu entrada" },
  sin_perfil: { ...ROJO, icon: AlertTriangle, titulo: "No elegiste un perfil" },
  error: { ...ROJO, icon: AlertTriangle, titulo: "No se pudo registrar" },
  desconocido: { ...ROJO, icon: ScanFace, titulo: "No te reconocimos" },
  sin_conexion: { ...ROJO, icon: WifiOff, titulo: "Falló la conexión" },
};

export type DatosResultado = {
  tipo: Resultado;
  /** Quién es, o un subtítulo si no se sabe. */
  nombre?: string;
  /** Etiqueta junto al nombre (p. ej. "Empleado"). */
  etiqueta?: string;
  detalle?: string;
  /** Qué tiene que hacer la persona (recuadro de abajo). */
  accion?: string;
};

type Props = DatosResultado & { hora?: string; duracionMs: number };

export function Confirmacion({ tipo, nombre, etiqueta, detalle, accion, hora, duracionMs }: Props) {
  const { fondo, franja, chip, icon: Icono, titulo } = ESTILO[tipo];
  // La barra arranca llena y se vacía en `duracionMs`
  const [lleno, setLleno] = useState(true);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLleno(false));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      role="status"
      aria-live="assertive"
      className={`flex min-h-0 flex-1 p-4 md:px-14 md:py-7 ${fondo} animate-in fade-in duration-200`}
    >
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-c10-surface text-c10-title shadow-[0_6px_20px_rgba(15,23,42,.08)]">
        <div className={`relative flex shrink-0 items-center justify-center gap-4 px-6 py-7 text-center text-white md:gap-6 md:px-8 md:py-9 ${franja}`}>
          <Icono className="h-10 w-10 shrink-0 md:h-16 md:w-16" strokeWidth={2} />
          <h1 className="text-3xl font-bold leading-[1.1] md:text-[58px]">{titulo}</h1>
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/20">
            <div
              className="h-full bg-[rgb(255,255,255)] opacity-80"
              style={{ width: lleno ? "100%" : "0%", transition: `width ${duracionMs}ms linear` }}
            />
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[18px] overflow-y-auto px-6 py-4 text-center md:px-12">
          {nombre && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <span className="text-2xl font-bold md:text-4xl">{nombre}</span>
              {etiqueta && <span className={`rounded-full px-[18px] py-1.5 text-base font-bold md:text-[19px] ${chip}`}>{etiqueta}</span>}
            </div>
          )}
          {hora && (
            <div className="flex min-w-[220px] flex-col gap-1.5 rounded-xl border border-c10-line-card bg-c10-panel px-8 py-3.5">
              <span className="text-base text-c10-secondary md:text-[19px]">{tipo === "inicio" ? "Hora de entrada" : "Hora de salida"}</span>
              <span className="text-2xl font-bold tabular-nums md:text-[34px] md:leading-tight">{hora}</span>
            </div>
          )}
          {detalle && <div className="max-w-[880px] text-lg leading-[1.4] text-c10-secondary md:text-[26px]">{detalle}</div>}
          {accion && (
            <div className="rounded-xl bg-c10-sunken px-6 py-4 text-lg font-bold text-[var(--c10-navy)] md:px-9 md:text-[26px] md:leading-tight">
              {accion}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
