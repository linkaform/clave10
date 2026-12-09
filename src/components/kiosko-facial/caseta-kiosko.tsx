"use client";

// Caseta en la que trabaja el kiosko. Se guarda aparte de la caseta del turno
// (useBoothStore) para que el kiosko no mueva la del resto de la app ni al revés.
import React, { useEffect, useState } from "react";
import { useBoothStore } from "@/store/useBoothStore";
import { useHandleBooth } from "@/hooks/useHandleBooth";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const KEY = "kiosko-facial-caseta";
const SEP = "\u0000";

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

  const setCaseta = (c: CasetaKiosko) => {
    setCasetaState(c);
    localStorage.setItem(KEY, JSON.stringify(c));
  };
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
  // Si la caseta guardada ya no está en la lista, se muestra igual para no dejar el campo vacío.
  const enLista = lista.some((b) => b.location === location && b.area === area);

  return (
    <Select
      value={value}
      disabled={disabled || isLoading}
      onValueChange={(v) => {
        const [loc, ar] = v.split(SEP);
        onChange({ location: loc, area: ar });
      }}
    >
      <SelectTrigger className="h-10 w-full sm:w-[340px]">
        <SelectValue placeholder={isLoading ? "Cargando casetas…" : "Elige la caseta"} />
      </SelectTrigger>
      <SelectContent className="z-[110] max-h-80">
        {value && !enLista && (
          <SelectItem value={value}>
            {area} · {location}
          </SelectItem>
        )}
        {lista.map((b) => (
          <SelectItem key={`${b.location}${SEP}${b.area}`} value={`${b.location}${SEP}${b.area}`}>
            {b.area} · <span className="text-muted-foreground">{b.location}</span>
          </SelectItem>
        ))}
        {!isLoading && lista.length === 0 && (
          <div className="px-3 py-2 text-sm text-muted-foreground">Este usuario no tiene casetas asignadas.</div>
        )}
      </SelectContent>
    </Select>
  );
}
