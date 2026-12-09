"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ExternalLink, Loader2, Route } from "lucide-react";
import { toast } from "sonner";
import { useBitacoraRondinRecord } from "@/hooks/Rondines/useBitacoraRondinRecord";

// Import dinamico: RondinPanel ya importa el detalle de incidencia (ciclo de imports).
const RondinPanel = dynamic(
  () => import("@/components/Bitacoras/Rondines/panel/RondinPanel").then((m) => m.RondinPanel),
  { ssr: false },
);

/** _id del registro al final de una liga "…/#/records/detail/<id>". */
const recordIdDeUrl = (url?: string) => (url || "").match(/records\/detail\/([0-9a-f]{24})/i)?.[1] ?? "";

const esRondin = (origen?: string) =>
  (origen || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().startsWith("rondin");

interface Props {
  /** Texto del campo Origen, p. ej. "Rondín: Local Local | 261129-8973". */
  origen?: string;
  /** URL del registro padre (el que genero la incidencia). */
  url?: string;
  /** false cuando la incidencia ya se abrio desde su rondin: solo texto, sin abrir otro panel. */
  vinculable?: boolean;
}

/**
 * Origen de la incidencia (traceback). Si viene de un rondin abre su panel encima;
 * de cualquier otro origen con liga, abre el registro padre en otra pestaña.
 */
export function OrigenIncidencia({ origen, url, vinculable = true }: Props) {
  const [abierto, setAbierto] = useState(false);
  const rondinId = esRondin(origen) ? recordIdDeUrl(url) : "";
  const { data: rondin, isFetching, error } = useBitacoraRondinRecord(abierto ? rondinId : "");

  useEffect(() => {
    if (abierto && error) {
      toast.warning((error as Error).message || "No se pudo abrir el rondín");
      setAbierto(false);
    }
  }, [abierto, error]);

  if (!origen && !url) return null;
  const texto = origen || "Registro padre";
  if (!vinculable || !url) return <>{texto}</>;

  if (rondinId) {
    return (
      <>
        <button
          type="button"
          data-panel-keep=""
          onClick={() => setAbierto(true)}
          className="inline-flex items-start gap-1 text-left text-blue-600 hover:underline">
          {isFetching ? <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" /> : <Route className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          <span>{texto}</span>
        </button>
        <RondinPanel record={rondin ?? null} open={abierto && !!rondin} onOpenChange={setAbierto} mapData={rondin?.rawData?.map_data} />
      </>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 text-blue-600 hover:underline">
      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{texto}</span>
    </a>
  );
}
