"use client";
// Qué revisa la IA en un documento: criterios, prompt y prueba. Lo usan Configuraciones →
// Revisión con IA y el paso 3 del asistente de requerimientos. Back: configuracion_sdk.py.
import { FileText, RotateCcw, ShieldCheck } from "lucide-react";
import { AreaTexto, Boton } from "@/components/contratistas/ui";
import { TarjetaPanel } from "@/components/contratistas/panel";
import { Criterios } from "@/components/contratistas/requerimientos/Criterios";
import { criterio, type CriterioEd } from "@/components/contratistas/requerimientos/requerimientos";
import type { Ambito } from "@/types/contratistas";
import { PruebaRevision } from "./PruebaRevision";
import { MAX_PROMPT_IA, SIEMPRE, sugeridosDe } from "./revisionIa";

export function BloqueRevisionIa({ nombre, ambito, requerimientoId, criterios, prompt, onCriterios, onPrompt }: {
  nombre: string;
  ambito: Ambito | null;
  /** Sin id: el requerimiento todavía no se guarda. */
  requerimientoId?: string;
  criterios: CriterioEd[];
  /** undefined = no puede verlo (no es de la empresa de la cuenta): solo criterios. */
  prompt?: string;
  onCriterios: (c: CriterioEd[]) => void;
  onPrompt: (p: string) => void;
}) {
  const textos = criterios.map((c) => c.texto);
  const sugeridos = sugeridosDe(nombre);
  return (
    <div className="flex flex-col gap-4">
      <TarjetaPanel titulo="Siempre se revisa">
        <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-c10-panel px-3 py-2.5 text-sm text-c10-secondary">
          <FileText className="size-4 shrink-0 text-c10-acc" aria-hidden />
          <span>La IA espera recibir: <strong className="font-semibold text-c10-title">{nombre}</strong></span>
        </div>
        <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
          {SIEMPRE.map((t) => (
            <li key={t} className="flex items-start gap-2 text-sm text-c10-secondary">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden />{t}
            </li>
          ))}
        </ul>
      </TarjetaPanel>

      <TarjetaPanel titulo="Criterios de evaluación">
        <div className="flex flex-col gap-3">
          <p className="m-0 text-sm text-c10-meta">
            Pide cosas que se vean en el documento. Si una no se cumple, el documento se rechaza y ese es el motivo que ve el contratista.
          </p>
          <Criterios criterios={criterios} onCambio={onCriterios} sinTitulo />
          {!!sugeridos.length && textos.join("|") !== sugeridos.join("|") && (
            <Boton variante="contorno" tam="sm" icono={<RotateCcw />} className="self-start" onClick={() => onCriterios(sugeridos.map(criterio))}>
              Usar los sugeridos
            </Boton>
          )}
        </div>
      </TarjetaPanel>

      {prompt !== undefined && (
        <>
          <TarjetaPanel titulo="Prompt para la IA (opcional)">
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm text-c10-meta">
                Explica con más detalle cómo revisar este documento. Si algo de aquí no se cumple o la IA no lo puede confirmar, el documento queda por revisar; no se rechaza solo.
              </p>
              <AreaTexto
                rows={6} maxLength={MAX_PROMPT_IA} value={prompt} aria-label="Prompt para la IA"
                placeholder="Ej. La vigencia viene en la parte inferior derecha. Acepta también la constancia provisional si trae sello y no tiene más de 60 días."
                onChange={(e) => onPrompt(e.target.value)}
              />
              <span className="self-end text-xs tabular-nums text-c10-meta">{prompt.length} / {MAX_PROMPT_IA}</span>
            </div>
          </TarjetaPanel>
          <PruebaRevision nombre={nombre} ambito={ambito} requerimientoId={requerimientoId} criterios={textos} prompt={prompt} />
        </>
      )}
    </div>
  );
}
