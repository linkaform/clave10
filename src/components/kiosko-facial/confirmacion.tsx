"use client";

// Resultado del kiosko a pantalla completa: con fila de gente, un letrero arriba no
// alcanza para saber si ya te marcó. Color + ícono + texto grande, y una barra (arriba) que se
// vacía mientras el resultado sigue en pantalla.
import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, LogIn, LogOut, UserX, type LucideIcon } from "lucide-react";

export type Resultado = "inicio" | "cierre" | "espera" | "aviso" | "error" | "desconocido";

const ESTILO: Record<Resultado, { bg: string; icon: LucideIcon; titulo: string }> = {
  inicio: { bg: "bg-green-600", icon: LogIn, titulo: "Turno iniciado" },
  cierre: { bg: "bg-blue-700", icon: LogOut, titulo: "Turno cerrado" },
  espera: { bg: "bg-slate-700", icon: Clock, titulo: "Ya quedó registrado" },
  aviso: { bg: "bg-amber-600", icon: AlertTriangle, titulo: "No se movió tu turno" },
  error: { bg: "bg-red-700", icon: AlertTriangle, titulo: "No se pudo registrar" },
  desconocido: { bg: "bg-red-700", icon: UserX, titulo: "No te reconocimos" },
};

type Props = {
  tipo: Resultado;
  nombre?: string;
  detalle?: string;
  hora?: string;
  duracionMs: number;
  full: boolean;
};

export function Confirmacion({ tipo, nombre, detalle, hora, duracionMs, full }: Props) {
  const { bg, icon: Icono, titulo } = ESTILO[tipo];
  const ok = tipo === "inicio" || tipo === "cierre";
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
      className={`absolute inset-0 z-10 flex flex-col items-center justify-center text-center text-white ${bg} animate-in fade-in zoom-in-95 duration-200 ${full ? "px-8 pb-16" : "px-4"}`}
    >
      <div className={`relative ${full ? "mb-6" : "mb-3"}`}>
        <Icono className={full ? "h-28 w-28 md:h-40 md:w-40" : "h-16 w-16"} strokeWidth={1.75} />
        {ok && (
          <CheckCircle2
            className={`absolute -right-2 -bottom-2 rounded-full bg-white text-green-600 ${full ? "h-12 w-12 md:h-16 md:w-16" : "h-7 w-7"}`}
          />
        )}
      </div>
      <div className={`font-bold uppercase tracking-wide leading-none ${full ? "text-5xl md:text-7xl" : "text-3xl"}`}>{titulo}</div>
      {nombre && <div className={`font-semibold ${full ? "mt-5 text-3xl md:text-5xl" : "mt-2 text-xl"}`}>{nombre}</div>}
      {hora && <div className={`tabular-nums opacity-90 ${full ? "mt-3 text-2xl md:text-4xl" : "mt-1 text-lg"}`}>{hora}</div>}
      {detalle && <div className={`max-w-3xl opacity-90 ${full ? "mt-6 text-xl md:text-2xl" : "mt-2 text-sm"}`}>{detalle}</div>}
      <div className="absolute inset-x-0 top-0 h-2 bg-black/20">
        <div
          className="h-full bg-white/80"
          style={{ width: lleno ? "100%" : "0%", transition: `width ${duracionMs}ms linear` }}
        />
      </div>
    </div>
  );
}
