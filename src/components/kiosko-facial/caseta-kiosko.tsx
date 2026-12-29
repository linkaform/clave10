"use client";

// Caseta en la que trabaja el kiosko. Se guarda aparte de la caseta del turno
// (useBoothStore) para que el kiosko no mueva la del resto de la app ni al revés.
import React, { useCallback, useEffect, useState } from "react";
import { useBoothStore } from "@/store/useBoothStore";
import { useHandleBooth } from "@/hooks/useHandleBooth";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const KEY = "kiosko-facial-caseta";
const SEP = "\u0000";

// Búsqueda por texto seguido (no letras sueltas, como hace cmdk por default), sin acentos.
const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const filtrar = (value: string, search: string) => (norm(value).includes(norm(search.trim())) ? 1 : 0);

export type CasetaKiosko = { location?: string; area?: string };

export function useCasetaKiosko() {
  const booth = useBoothStore();
  const [caseta, setCasetaState] = useState<CasetaKiosko>({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      if (saved?.location && saved?.area) return setCasetaState(saved);
    } catch {
      /* sin guardado */
    }
    setCasetaState({ location: booth.location, area: booth.area });
  }, [booth.location, booth.area]);

  const setCaseta = useCallback((c: CasetaKiosko) => {
    setCasetaState(c);
    if (c.location && c.area) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
  }, []);
  return { ...caseta, setCaseta };
}

export function CasetaSelect({
  location,
  area,
  onChange,
  disabled,
}: CasetaKiosko & { onChange: (c: CasetaKiosko) => void; disabled?: boolean }) {
  const { booths, isLoading } = useHandleBooth(true);
  const value = location && area ? `${location}${SEP}${area}` : undefined;
  const lista: { location: string; area: string }[] = (booths ?? []).filter((b) => b?.location && b?.area);
  // Solo las casetas del usuario (como en Turnos): si la guardada en este dispositivo
  // ya no es suya, se limpia para que elija otra.
  const enLista = lista.some((b) => b.location === location && b.area === area);
  useEffect(() => {
    if (!isLoading && booths && value && !enLista) onChange({});
  }, [isLoading, booths, value, enLista, onChange]);

  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls="kiosko-caseta-lista"
          aria-labelledby="kiosko-caseta-label"
          disabled={disabled || isLoading}
          className="group flex h-10 w-full items-center justify-between rounded-lg border border-c10-line bg-c10-surface px-3 text-left text-sm text-c10-title outline-none transition focus-visible:border-button-primary data-[state=open]:border-button-primary data-[state=open]:shadow-[0_0_0_3px_rgba(59,130,246,.15)] disabled:opacity-60"
        >
          {enLista ? (
            <span className="truncate">
              {area} · <span className="text-c10-meta">{location}</span>
            </span>
          ) : (
            <span className="truncate text-c10-faint">{isLoading ? "Cargando casetas…" : "Selecciona una caseta"}</span>
          )}
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-c10-faint transition-transform group-data-[state=open]:rotate-180" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="z-[110] w-[--radix-popover-trigger-width] rounded-xl border-c10-line p-1" align="start">
        <Command filter={filtrar}>
          <CommandInput placeholder="Buscar caseta o ubicación…" />
          <CommandList id="kiosko-caseta-lista" className="max-h-80">
            <CommandEmpty className="px-3 py-7 text-center text-sm leading-normal text-c10-meta">
              {lista.length === 0 ? (
                <>
                  Este usuario no tiene casetas asignadas.
                  <br />
                  Pide a tu administrador que te asigne una.
                </>
              ) : (
                "No encontramos casetas con ese nombre."
              )}
            </CommandEmpty>
            <CommandGroup>
              {lista.map((b) => {
                const v = `${b.location}${SEP}${b.area}`;
                return (
                  <CommandItem
                    key={v}
                    value={`${b.area} ${b.location}`}
                    onSelect={() => {
                      onChange({ location: b.location, area: b.area });
                      setOpen(false);
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", v === value ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">
                      {b.area} · <span className="text-c10-meta">{b.location}</span>
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
