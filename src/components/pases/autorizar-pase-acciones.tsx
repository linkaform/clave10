"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import useAuthStore from "@/store/useAuthStore";
import { esPersonaVisitada } from "@/lib/autorizar-pase";
import { useAutorizarPase } from "@/hooks/useAutorizarPase";

export interface PaseAutorizable {
  _id: string;
  folio?: string;
  nombre?: string;
  estatus?: string;
  status_pase?: string;
  visita_a?: unknown;
  motivo_visita?: string;
  tema_cita?: string;
  fecha_desde_visita?: string;
}

interface Props {
  pase: PaseAutorizable;
  /** iconos: columna de opciones de la tabla. botones: tarjeta o detalle. */
  variante?: "iconos" | "botones";
}

/**
 * Autorizar / Rechazar un pase en "por autorizar" (auto registro). Solo se
 * muestra a la persona visitada; el back vuelve a validarlo.
 */
export const AutorizarPaseAcciones: React.FC<Props> = ({ pase, variante = "iconos" }) => {
  const { userIdSoter } = useAuthStore();
  const [accion, setAccion] = useState<"autorizar" | "rechazar" | null>(null);
  const [motivo, setMotivo] = useState("");
  const { autorizarMutation, rechazarMutation } = useAutorizarPase();

  const estatus = (pase.estatus || pase.status_pase || "").toLowerCase();
  if (estatus !== "por_autorizar" || !esPersonaVisitada(pase.visita_a, userIdSoter)) return null;

  const enCurso = autorizarMutation.isPending || rechazarMutation.isPending;
  const cerrar = () => {
    if (enCurso) return;
    setAccion(null);
    setMotivo("");
  };
  const confirmar = () => {
    if (accion === "autorizar") {
      autorizarMutation.mutate(pase._id, { onSuccess: cerrar });
    } else if (accion === "rechazar" && motivo.trim()) {
      rechazarMutation.mutate({ paseId: pase._id, motivo: motivo.trim() }, { onSuccess: cerrar });
    }
  };
  const abrir = (a: "autorizar" | "rechazar") => (e: React.MouseEvent) => {
    e.stopPropagation();
    setAccion(a);
  };

  const motivoVisita = pase.motivo_visita || pase.tema_cita;

  return (
    <>
      {variante === "iconos" ? (
        <>
          <button type="button" onClick={abrir("autorizar")} title="Autorizar pase" aria-label="Autorizar pase">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          </button>
          <button type="button" onClick={abrir("rechazar")} title="Rechazar pase" aria-label="Rechazar pase">
            <XCircle className="w-4 h-4 text-red-500" />
          </button>
        </>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={abrir("rechazar")}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-colors">
            <XCircle className="w-4 h-4" /> Rechazar
          </button>
          <button
            type="button"
            onClick={abrir("autorizar")}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700 transition-colors">
            <CheckCircle2 className="w-4 h-4" /> Autorizar
          </button>
        </div>
      )}

      <Dialog open={accion !== null} onOpenChange={(open) => !open && cerrar()} modal>
        <DialogContent
          className="max-w-sm p-0 overflow-hidden rounded-2xl border border-gray-100 shadow-xl"
          onClick={(e) => e.stopPropagation()}>
          <DialogHeader className="sr-only">
            <DialogTitle>{accion === "autorizar" ? "Autorizar pase" : "Rechazar pase"}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col items-center gap-3 px-6 pt-8 pb-4 text-center">
            <div
              className={`flex items-center justify-center w-14 h-14 rounded-full border ${
                accion === "autorizar" ? "bg-green-50 border-green-100" : "bg-red-50 border-red-100"
              }`}>
              {accion === "autorizar" ? (
                <ShieldCheck className="w-7 h-7 text-green-600" />
              ) : (
                <XCircle className="w-7 h-7 text-red-500" />
              )}
            </div>
            <h3 className="text-lg font-bold text-gray-900">
              {accion === "autorizar" ? "¿Autorizar el pase?" : "¿Rechazar el pase?"}
            </h3>
            <div className="w-full text-sm text-gray-600 text-left bg-gray-50 rounded-lg px-4 py-3 space-y-1">
              <p>
                <span className="text-gray-400">Visitante:</span>{" "}
                <span className="font-semibold text-gray-800">{pase.nombre || "-"}</span>
              </p>
              {pase.folio && (
                <p>
                  <span className="text-gray-400">Folio:</span> {pase.folio}
                </p>
              )}
              {motivoVisita && (
                <p>
                  <span className="text-gray-400">Motivo:</span> {motivoVisita}
                </p>
              )}
              {pase.fecha_desde_visita && (
                <p>
                  <span className="text-gray-400">Fecha:</span> {pase.fecha_desde_visita}
                </p>
              )}
            </div>
            {accion === "autorizar" ? (
              <p className="text-sm text-gray-500 leading-snug">El pase quedará activo.</p>
            ) : (
              <div className="w-full text-left">
                <label className="text-xs font-semibold text-gray-500" htmlFor="motivo-rechazo">
                  Motivo del rechazo
                </label>
                <Textarea
                  id="motivo-rechazo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  rows={3}
                  placeholder="Escribe por qué rechazas el pase"
                  className="mt-1 resize-none"
                />
                <p className="text-xs text-gray-400 mt-1">El pase quedará cancelado.</p>
              </div>
            )}
          </div>

          <div className="flex gap-2 px-6 pb-6">
            <button
              type="button"
              onClick={cerrar}
              disabled={enCurso}
              className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors disabled:opacity-50">
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmar}
              disabled={enCurso || (accion === "rechazar" && !motivo.trim())}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50 shadow-sm ${
                accion === "autorizar" ? "bg-green-600 hover:bg-green-700" : "bg-red-500 hover:bg-red-600"
              }`}>
              {enCurso ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Guardando...
                </>
              ) : accion === "autorizar" ? (
                "Autorizar"
              ) : (
                "Rechazar"
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
