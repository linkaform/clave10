"use client";

// Pantalla del kiosko para elegir los roles con los que el empleado inicia su turno
// (como en Turnos). Botones grandes que se prenden y se apagan + Aceptar. Si en un
// rato nadie toca nada, se cancela sola y no se inicia el turno.
import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";

const TIMEOUT_MS = 20000; // sin tocar nada
// Tope total aunque siga tocando: el back da 90 s para canjear la identificación.
const MAX_MS = 75000;

type Props = {
  nombre: string;
  roles: string[];
  full: boolean;
  onAceptar: (roles: string[]) => void;
  onCancelar: () => void;
};

export function ElegirRoles({ nombre, roles, full, onAceptar, onCancelar }: Props) {
  // Con un solo rol ya viene marcado: basta con Aceptar.
  const [sel, setSel] = useState<string[]>(roles.length === 1 ? roles : []);
  const [toques, setToques] = useState(0); // cada toque reinicia la espera

  useEffect(() => {
    const id = setTimeout(onCancelar, TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [toques, onCancelar]);
  useEffect(() => {
    const id = setTimeout(onCancelar, MAX_MS);
    return () => clearTimeout(id);
  }, [onCancelar]);

  const alternar = (rol: string) => {
    setToques((n) => n + 1);
    setSel((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  };

  return (
    <div
      className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-sky-800 text-white animate-in fade-in duration-200 ${full ? "px-6 pb-16 md:px-10" : "px-4 py-4"}`}
    >
      <div className={`text-center font-semibold ${full ? "text-3xl md:text-5xl" : "text-xl"}`}>Hola, {nombre}</div>
      <div className={`mt-2 text-center opacity-90 ${full ? "text-xl md:text-3xl" : "text-base"}`}>
        ¿Con qué roles inicias tu turno?
      </div>
      <div className={`mt-6 grid w-full max-w-4xl gap-3 overflow-y-auto ${full ? "grid-cols-1 sm:grid-cols-2 max-h-[50vh]" : "grid-cols-2 max-h-[40%]"}`}>
        {roles.map((rol) => {
          const on = sel.includes(rol);
          return (
            <button
              key={rol}
              type="button"
              aria-pressed={on}
              onClick={() => alternar(rol)}
              className={`flex items-center gap-3 rounded-xl border-2 text-left font-medium transition-colors ${full ? "px-5 py-4 text-xl md:text-2xl" : "px-3 py-2 text-sm"} ${on ? "border-white bg-white text-sky-900" : "border-white/50 bg-white/10 hover:bg-white/20"}`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-md border-2 ${full ? "h-8 w-8" : "h-5 w-5"} ${on ? "border-sky-900 bg-sky-900 text-white" : "border-white/70"}`}
              >
                {on && <Check className={full ? "h-6 w-6" : "h-4 w-4"} />}
              </span>
              {rol}
            </button>
          );
        })}
      </div>
      <div className={`mt-6 flex gap-4 ${full ? "text-xl md:text-2xl" : "text-base"}`}>
        <button
          type="button"
          onClick={onCancelar}
          className={`rounded-xl border-2 border-white/60 font-semibold hover:bg-white/10 ${full ? "px-8 py-4" : "px-4 py-2"}`}
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={sel.length === 0}
          onClick={() => onAceptar(sel)}
          className={`rounded-xl bg-green-500 font-bold text-white hover:bg-green-600 disabled:opacity-40 ${full ? "px-12 py-4" : "px-6 py-2"}`}
        >
          Aceptar
        </button>
      </div>
      {sel.length === 0 && (
        <div className={`mt-3 opacity-80 ${full ? "text-lg" : "text-xs"}`}>Elige al menos un rol.</div>
      )}
    </div>
  );
}
