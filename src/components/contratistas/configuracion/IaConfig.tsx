"use client";

// 2612-1867: umbral con que la IA aprueba sola los documentos de contratistas.
// Global de la cuenta (empresa propia). null = apagado: todo queda por revisar.
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Boton, Interruptor } from "@/components/contratistas/ui";
import { getUmbralIa, setUmbralIa } from "@/services/contratistas/configuracion";
import { CabeceraConfig } from "./CabeceraConfig";
import { ContadoresIa } from "./ContadoresIa";
import { RevisionDocumentos } from "./RevisionDocumentos";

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
      <CabeceraConfig titulo="Revisión con IA">{pestanas}</CabeceraConfig>
      <section className="flex flex-col gap-5 rounded-xl bg-c10-surface p-5 ring-1 ring-c10-line-card">
        {q.isLoading ? (
          <span className="text-sm text-c10-meta">Cargando…</span>
        ) : q.isError || !q.data ? (
          <p className="text-sm text-red-600">No se pudo cargar la configuración de la IA. Recarga la página.</p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-c10-title">Que la IA decida sola</h2>
                <p className="text-sm text-c10-meta">
                  Aprueba o rechaza con su motivo los documentos de tus contratistas cuando está segura. Si duda, lo revisa una persona.
                </p>
              </div>
              <Interruptor valor={activo} onCambio={setActivo} etiqueta="Que la IA decida sola" className="mt-1" />
            </div>

            {activo && (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="umbral-ia" className="text-sm font-medium text-c10-title">Seguridad mínima para decidir</label>
                  <span className="text-xl font-semibold tabular-nums text-c10-title">{umbral} %</span>
                </div>
                <input
                  id="umbral-ia" type="range" min={MIN} max={MAX} step={PASO} value={umbral}
                  onChange={(e) => setUmbral(Number(e.target.value))} className="w-full accent-[var(--c10-acc)]"
                />
                <div className="flex justify-between text-xs text-c10-meta">
                  <span>{MIN} % · decide más documentos</span>
                  <span className="text-right">{MAX} % · solo los más claros</span>
                </div>
                <p className="text-[13px] text-c10-secondary">
                  Con {umbral} % o más, la IA decide. Con menos, el documento queda <b className="font-semibold text-c10-title">por revisar</b>.
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <Boton tam="sm" onClick={() => guardar.mutate()} disabled={guardar.isPending || sinCambios}>
                {guardar.isPending ? "Guardando…" : "Guardar"}
              </Boton>
            </div>
          </>
        )}
      </section>
      <ContadoresIa />
      <RevisionDocumentos />
    </>
  );
}
