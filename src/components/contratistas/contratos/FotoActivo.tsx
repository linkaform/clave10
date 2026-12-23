"use client";
import { useState } from "react";
import { iconoClase } from "@/components/contratistas/recursos/piezas";

/** Miniatura del activo; sin foto (o si no carga), el ícono de su tipo. */
export function FotoActivo({ url, clase }: { url?: string | null; clase: string }) {
  const [falla, setFalla] = useState<string | null>(null);
  const Icono = iconoClase(clase);
  return (
    <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-c10-sunken text-c10-meta [&_svg]:size-4" aria-hidden>
      {url && falla !== url
        ? <img src={url} alt="" className="size-full object-cover" onError={() => setFalla(url)} /> // eslint-disable-line @next/next/no-img-element
        : <Icono />}
    </span>
  );
}
