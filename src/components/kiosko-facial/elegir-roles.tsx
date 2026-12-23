"use client";

// Pantalla del kiosco para elegir los perfiles (roles) con los que el empleado inicia
// su turno, como en Turnos. Si en un rato nadie toca nada, se cancela sola y no se
// inicia el turno.
import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";

const TIMEOUT_MS = 20000; // sin tocar nada
// Tope total aunque siga tocando: el back da 90 s para canjear la identificación.
const MAX_MS = 75000;

type Props = {
  nombre: string;
  roles: string[];
  onAceptar: (roles: string[]) => void;
  /** `motivo` es lo que se le dice a la persona. */
  onCancelar: (motivo: string) => void;
};

export function ElegirRoles({ nombre, roles, onAceptar, onCancelar }: Props) {
  // Con un solo rol ya viene marcado: basta con Aceptar.
  const [sel, setSel] = useState<string[]>(roles.length === 1 ? roles : []);
  const [toques, setToques] = useState(0); // cada toque reinicia la espera

  useEffect(() => {
    const id = setTimeout(
      () => onCancelar(`Pasaron ${TIMEOUT_MS / 1000} segundos sin que ${toques || roles.length === 1 ? "tocaras Aceptar" : "eligieras uno"}.`),
      TIMEOUT_MS,
    );
    return () => clearTimeout(id);
  }, [toques, onCancelar, roles.length]);
  useEffect(() => {
    const id = setTimeout(() => onCancelar("Se acabó el tiempo para elegir."), MAX_MS);
    return () => clearTimeout(id);
  }, [onCancelar]);

  const alternar = (rol: string) => {
    setToques((n) => n + 1);
    setSel((s) => (s.includes(rol) ? s.filter((r) => r !== rol) : [...s, rol]));
  };

  const boton = "flex-1 rounded-lg py-4 text-lg font-semibold sm:w-[230px] sm:flex-none md:text-[22px] md:leading-tight";
  return (
    <div className="flex min-h-0 flex-1 bg-c10-canvas p-4 animate-in fade-in duration-200 md:px-20 md:py-8">
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-5 rounded-[20px] border border-c10-line-card bg-c10-surface p-5 text-c10-title shadow-[0_6px_20px_rgba(15,23,42,.04)] md:p-8">
        <div className="flex w-full max-w-[944px] shrink-0 flex-col gap-2">
          <h1 className="text-2xl font-bold leading-tight md:text-[42px]">{nombre}, ¿con qué perfiles vas a entrar?</h1>
          <div className="text-base text-c10-meta md:text-xl">Puedes marcar varios.</div>
        </div>
        <div className="flex min-h-0 w-full max-w-[944px] flex-col gap-2.5 overflow-y-auto pr-1 md:pr-3">
          {roles.map((rol) => {
            const on = sel.includes(rol);
            return (
              <button
                key={rol}
                type="button"
                aria-pressed={on}
                onClick={() => alternar(rol)}
                className={`flex shrink-0 items-center gap-5 rounded-[14px] border-2 px-5 py-5 text-left transition-colors md:px-6 ${
                  on ? "border-button-primary bg-c10-blue-subtle" : "border-c10-line bg-c10-surface hover:bg-c10-panel"
                }`}
              >
                <span
                  className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[7px] ${
                    on ? "bg-button-primary text-white" : "border-2 border-c10-line-strong bg-c10-surface"
                  }`}
                >
                  {on && <Check className="h-5 w-5" strokeWidth={3.2} />}
                </span>
                <span className="text-xl font-bold md:text-2xl">{rol}</span>
              </button>
            );
          })}
        </div>
        <div className="flex w-full shrink-0 justify-center gap-4">
          <button type="button" onClick={() => onCancelar("Cancelaste el registro.")} className={`${boton} bg-c10-sunken text-c10-title hover:bg-c10-line`}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={sel.length === 0}
            onClick={() => onAceptar(sel)}
            className={`${boton} bg-button-primary text-white hover:bg-button-primary-hover disabled:opacity-45`}
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}
