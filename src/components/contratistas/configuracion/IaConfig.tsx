"use client";

// 2612-1867: umbral con que la IA aprueba sola los documentos de contratistas.
// Global de la cuenta (empresa propia). null = apagado: todo queda por revisar.
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getUmbralIa, setUmbralIa } from "@/services/contratistas/configuracion";
import { CabeceraConfig } from "./CabeceraConfig";

const MIN = 70;
const MAX = 95;
const PASO = 5;
const DEFAULT = 85;

export function IaConfig({ pestanas }: { pestanas: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["contratistas", "umbral-ia"], queryFn: getUmbralIa });
  const [activo, setActivo] = useState(false);
  const [umbral, setUmbral] = useState(DEFAULT);

  useEffect(() => {
    if (!q.data) return;
    setActivo(q.data.umbral != null);
    setUmbral(q.data.umbral ?? DEFAULT);
  }, [q.data]);

  const guardar = useMutation({
    mutationFn: () => setUmbralIa(activo ? umbral : null),
    onSuccess: (data) => {
      qc.setQueryData(["contratistas", "umbral-ia"], data);
      toast.success(data.umbral != null ? `Aprobación automática al ${data.umbral} %` : "Aprobación automática apagada");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo guardar"),
  });

  const sinCambios = q.data != null && (activo ? q.data.umbral === umbral : q.data.umbral == null);

  return (
    <>
      <CabeceraConfig titulo="IA">{pestanas}</CabeceraConfig>
      <section className="flex max-w-3xl flex-col gap-5 rounded-xl bg-c10-surface p-6 ring-1 ring-c10-line-card">
        {q.isLoading ? (
          <Loader2 className="animate-spin text-c10-meta" />
        ) : q.isError || !q.data ? (
          <p className="text-sm text-red-600">No se pudo cargar la configuración de la IA. Recarga la página.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-c10-title">
                  Aprobación automática de documentos de contratistas
                </h2>
                <p className="text-sm text-c10-meta">La IA aprueba sola los documentos que suban tus contratistas.</p>
              </div>
              <Switch
                checked={activo}
                onCheckedChange={setActivo}
                aria-label="Aprobación automática de documentos de contratistas"
              />
            </div>

            <div className={activo ? "" : "pointer-events-none opacity-50"}>
              <label htmlFor="umbral-ia" className="text-sm text-c10-meta">
                Confianza mínima de la IA para aprobar documentos de contratistas
              </label>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-xs text-c10-meta">{MIN} %</span>
                <input
                  id="umbral-ia"
                  type="range"
                  min={MIN}
                  max={MAX}
                  step={PASO}
                  value={umbral}
                  disabled={!activo}
                  onChange={(e) => setUmbral(Number(e.target.value))}
                  className="flex-1 accent-green-600"
                />
                <span className="text-xs text-c10-meta">{MAX} %</span>
                <span className="min-w-[3rem] text-right font-semibold text-c10-title">{umbral} %</span>
              </div>
            </div>

            <p className="text-xs text-c10-meta">
              Los documentos que suban tus contratistas se aprueban solos si la IA los lee con esta confianza o más y
              no detecta errores (vencido, RFC o registro patronal distinto). Abajo del umbral quedan por revisar.
            </p>

            <div className="flex justify-end">
              <Button
                className="bg-green-700 hover:bg-green-800"
                onClick={() => guardar.mutate()}
                disabled={guardar.isPending || sinCambios}
              >
                {guardar.isPending ? <Loader2 className="animate-spin" /> : null}
                Guardar
              </Button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
