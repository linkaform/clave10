"use client";

// 2612-1868: cuántas horas acepta la caseta el QR de un empleado de contratista.
// Global de la cuenta (empresa propia). null = apagado: sirve cualquier QR, también el impreso.
import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getVigenciaQr, setVigenciaQr } from "@/services/contratistas/configuracion";
import { CabeceraConfig } from "./CabeceraConfig";

const MAX = 720;
const DEFAULT = 24;
const CLAVE = ["contratistas", "vigencia-qr"];

export function CasetaConfig({ pestanas }: { pestanas: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: CLAVE, queryFn: getVigenciaQr });
  const [activo, setActivo] = useState(false);
  const [horas, setHoras] = useState(String(DEFAULT));

  useEffect(() => {
    if (!q.data) return;
    setActivo(q.data.horas != null);
    setHoras(String(q.data.horas ?? DEFAULT));
  }, [q.data]);

  const n = Number(horas);
  const valido = !activo || (Number.isInteger(n) && n >= 1 && n <= MAX);

  const guardar = useMutation({
    mutationFn: () => setVigenciaQr(activo ? n : null),
    onSuccess: (data) => {
      qc.setQueryData(CLAVE, data);
      toast.success(data.horas != null ? `La caseta acepta códigos de hasta ${data.horas} h` : "La caseta acepta cualquier código");
    },
    onError: (e: Error) => toast.error(e.message || "No se pudo guardar"),
  });

  const sinCambios = q.data != null && (activo ? q.data.horas === n : q.data.horas == null);

  return (
    <>
      <CabeceraConfig titulo="Acceso en caseta">{pestanas}</CabeceraConfig>
      <section className="flex flex-col gap-4 rounded-xl bg-c10-surface p-6 ring-1 ring-c10-line-card">
        {q.isLoading ? (
          <Loader2 className="animate-spin text-c10-meta" />
        ) : q.isError || !q.data ? (
          <p className="text-sm text-red-600">No se pudo cargar la configuración de la caseta. Recarga la página.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-c10-title">Código QR con vencimiento</h2>
                <p className="text-sm text-c10-meta">
                  La caseta rechaza el código de un empleado de contratista si se generó hace más tiempo del permitido,
                  para que no se lo pase a otra persona. Los códigos impresos dejan de servir: avisa antes a tus contratistas.
                </p>
              </div>
              <Switch checked={activo} onCheckedChange={setActivo} aria-label="Código QR con vencimiento" />
            </div>

            <div className={activo ? "" : "pointer-events-none opacity-50"}>
              <label htmlFor="vigencia-qr" className="text-sm text-c10-meta">Horas que dura cada código</label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id="vigencia-qr"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX}
                  value={horas}
                  disabled={!activo}
                  aria-invalid={!valido}
                  aria-describedby="vigencia-qr-ayuda"
                  onChange={(e) => setHoras(e.target.value)}
                  className="h-10 w-28 rounded-lg bg-c10-surface px-3 text-sm text-c10-title ring-1 ring-c10-line focus:outline-none focus:ring-2 focus:ring-c10-acc"
                />
                <span className="text-sm text-c10-label">horas</span>
              </div>
              <p id="vigencia-qr-ayuda" className={`mt-1 text-xs ${valido ? "text-c10-meta" : "text-red-600"}`}>
                De 1 a {MAX}. La salida se registra aunque el código haya vencido.
              </p>
            </div>

            <div className="flex justify-end">
              <Button
                className="bg-green-700 hover:bg-green-800"
                onClick={() => guardar.mutate()}
                disabled={guardar.isPending || sinCambios || !valido}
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
