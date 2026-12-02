"use client";

import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface FiltroResumen {
  label: string;
  value: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  total: number;
  ubicaciones: string[];
  filtros: FiltroResumen[];
  descargando: boolean;
  onConfirm: () => void;
}

// Confirma qué se va a descargar: todas o solo las de los filtros activos.
export const ConfirmarExcelIncidenciasModal = ({
  open, onOpenChange, total, ubicaciones, filtros, descargando, onConfirm,
}: Props) => {
  const sinFiltros = filtros.length === 0;
  const plural = total === 1 ? "incidencia" : "incidencias";

  return (
    <Dialog open={open} onOpenChange={(o) => !descargando && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Descargar Excel</DialogTitle>
          <DialogDescription className="text-slate-600">
            {sinFiltros ? (
              <>Se descargarán <b>todas las incidencias</b> ({total.toLocaleString("es-MX")}) de las ubicaciones seleccionadas, no solo la página actual.</>
            ) : (
              <>Se descargarán <b>{total.toLocaleString("es-MX")} {plural}</b> que cumplen los filtros activos, no solo la página actual.</>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              {ubicaciones.length === 1 ? "Ubicación" : `Ubicaciones (${ubicaciones.length})`}
            </p>
            <p className="text-slate-700">{ubicaciones.join(", ")}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">Filtros</p>
            {sinFiltros ? (
              <p className="text-slate-500">Sin filtros</p>
            ) : (
              <ul className="space-y-0.5">
                {filtros.map((f, i) => (
                  <li key={i} className="text-slate-700">
                    <span className="text-slate-500">{f.label}:</span> {f.value}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={descargando} onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button className="gap-2 bg-blue-600 hover:bg-blue-700 text-white" disabled={descargando} onClick={onConfirm}>
            {descargando ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            Descargar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
