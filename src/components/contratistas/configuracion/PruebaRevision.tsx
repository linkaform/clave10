"use client";
// Probar con un documento: qué contesta y decide la IA con lo que hay en pantalla, sin guardar.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, CircleHelp, FileUp, Loader2, Minus, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Boton, avisar } from "@/components/contratistas/ui";
import { Dato, Datos, TarjetaPanel } from "@/components/contratistas/panel";
import { probarRevisionIa, type PruebaRevisionIa } from "@/services/contratistas";
import { subirArchivo, type ArchivoSubido } from "@/services/contratistas/analisis";
import type { Ambito } from "@/types/contratistas";

const MAX_MB = 10;

interface Props {
  nombre: string;
  ambito: Ambito | null;
  requerimientoId?: string;
  criterios: string[];
  prompt: string;
}

type Fase = { f: "nada" } | { f: "subiendo"; pct: number } | { f: "analizando" } | { f: "error"; msg: string } | { f: "listo"; res: PruebaRevisionIa; con: string };

export function PruebaRevision(p: Props) {
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const [archivo, setArchivo] = useState<ArchivoSubido | null>(null);
  const [nombreArchivo, setNombreArchivo] = useState("");
  const [fase, setFase] = useState<Fase>({ f: "nada" });
  useEffect(() => () => abort.current?.abort(), []);

  // Con qué configuración se probó: si cambia, el resultado ya no vale.
  const config = JSON.stringify([p.nombre, p.ambito, p.criterios, p.prompt.trim()]);
  const ocupado = fase.f === "subiendo" || fase.f === "analizando";

  const correr = async (obtener: (signal: AbortSignal) => Promise<ArchivoSubido>) => {
    abort.current?.abort();
    const { signal } = (abort.current = new AbortController());
    try {
      const subido = await obtener(signal);
      if (signal.aborted) return;
      setArchivo(subido);
      setFase({ f: "analizando" });
      const res = await probarRevisionIa({
        archivo: { name: subido.name, file_url: subido.file_url }, criterios: p.criterios, prompt_ia: p.prompt.trim(),
        requerimiento_id: p.requerimientoId, nombre: p.nombre, ambito: p.ambito,
      });
      if (!signal.aborted) setFase({ f: "listo", res, con: config });
    } catch (x) {
      if (!signal.aborted) setFase({ f: "error", msg: x instanceof Error ? x.message : "No se pudo analizar el documento" });
    }
  };

  const elegir = (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return avisar("Sube un archivo PDF, JPG o PNG", "error");
    if (file.size > MAX_MB * 1024 * 1024) return avisar(`El archivo pesa más de ${MAX_MB} MB`, "error");
    setArchivo(null);
    setNombreArchivo(file.name);
    setFase({ f: "subiendo", pct: 0 });
    correr((signal) => subirArchivo(file, (pct) => { if (!signal.aborted) setFase({ f: "subiendo", pct }); }, signal));
  };
  const repetir = archivo && !ocupado ? () => correr(async () => archivo) : undefined;

  return (
    <TarjetaPanel titulo="Probar con un documento">
      <div className="flex flex-col gap-4" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 flex-1 text-sm text-c10-meta [overflow-wrap:anywhere]">
            {nombreArchivo || "Sube un documento y mira qué contesta la IA con esta configuración. No se crea ningún documento."}
          </span>
          <Boton variante="contorno" tam="sm" icono={ocupado ? <Loader2 className="animate-spin" /> : <FileUp />} disabled={ocupado} onClick={() => input.current?.click()}>
            {fase.f === "subiendo" ? `Subiendo ${fase.pct} %` : fase.f === "analizando" ? "Analizando…" : nombreArchivo ? "Probar otro" : "Subir documento"}
          </Boton>
          <input
            ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" aria-label="Documento de prueba"
            onChange={(e) => { elegir(e.target.files?.[0]); e.target.value = ""; }}
          />
        </div>

        {fase.f === "error" && (
          <Aviso tono="bg-red-50 text-red-700" texto={fase.msg} onClick={repetir} />
        )}
        {fase.f === "listo" && fase.con !== config && (
          <Aviso tono="bg-amber-50 text-amber-800" texto="Cambiaste la configuración después de esta prueba." onClick={repetir} />
        )}
        {fase.f === "listo" && <Resultado prueba={fase.res} nombre={p.nombre} esperado={p.requerimientoId ?? "nuevo"} />}
      </div>
    </TarjetaPanel>
  );
}

function Aviso({ tono, texto, onClick }: { tono: string; texto: string; onClick?: () => void }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm", tono)}>
      <span className="min-w-0 flex-1">{texto}</span>
      {onClick && <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={onClick}>Probar de nuevo</Boton>}
    </div>
  );
}

/* ---------- Resultado ---------- */

type Veredicto = "si" | "no" | "duda" | "nada";
const VEREDICTO: Record<Veredicto, { icono: typeof Check; clase: string; texto: string }> = {
  si: { icono: Check, clase: "bg-green-100 text-green-700", texto: "Cumple" },
  no: { icono: X, clase: "bg-red-100 text-red-700", texto: "No cumple" },
  duda: { icono: CircleHelp, clase: "bg-amber-100 text-amber-700", texto: "Por revisar" },
  nada: { icono: Minus, clase: "bg-c10-sunken text-c10-meta", texto: "No se evalúa" },
};
const DECISION: Record<PruebaRevisionIa["decision"], { texto: string; clase: string }> = {
  Aprobado: { texto: "La IA lo aprobaría", clase: "bg-green-50 text-green-700" },
  Rechazado: { texto: "La IA lo rechazaría", clase: "bg-red-50 text-red-700" },
  Pendiente: { texto: "Quedaría por revisar", clase: "bg-amber-50 text-amber-800" },
};

const NOMBRE_DATO: Record<string, string> = {
  vigencia_inicio: "Inicio de vigencia", vigencia_fin: "Fin de vigencia", registro: "Registro", rfc: "RFC", razon_social: "Razón social",
  registro_patronal: "Registro patronal", periodo: "Periodo", en_ceros: "En ceros", folio: "Folio", num_trabajadores: "Trabajadores",
  curp: "CURP", nombre: "Nombre", regimen_fiscal: "Régimen fiscal", codigo_postal: "Código postal", estatus_padron: "Estatus en el padrón",
  fecha_registro: "Fecha de registro", fecha_vencimiento: "Fecha de vencimiento", numero_contrato: "Número de contrato",
};
const nombreDato = (k: string) => NOMBRE_DATO[k] ?? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ");

function textoDato(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (Array.isArray(v)) return v.map(textoDato).filter(Boolean).join(", ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => (textoDato(x) ? `${nombreDato(k)}: ${textoDato(x)}` : "")).filter(Boolean).join(" · ");
  return String(v);
}

const deCumple = (c: boolean | null): Veredicto => (c === true ? "si" : c === false ? "no" : "duda");

function filasDe({ analisis: a, umbral }: PruebaRevisionIa, nombre: string, esperado: string) {
  if (!a.legible) return [{ t: "Se puede leer completo", v: "no" as Veredicto, detalle: "Sube un archivo más nítido y completo." }];
  const hoy = new Date().toLocaleDateString("en-CA");
  const fin = a.campos.vigencia_fin;
  const esEl = a.mapeo.id === esperado;
  const filas: { t: string; v: Veredicto; detalle: string }[] = [
    { t: "Se puede leer completo", v: a.confianza >= umbral ? "si" : "duda", detalle: `Confianza de la lectura: ${a.confianza} % (mínimo ${umbral} %)` },
    {
      t: "Es el documento que se pidió", v: esEl ? "si" : a.mapeo.id && a.mapeo.confianza >= umbral ? "no" : "duda",
      detalle: esEl ? `${nombre} · confianza ${a.mapeo.confianza} %` : a.tipo ? `Parece ser: ${a.tipo}` : "No se reconoció qué documento es.",
    },
    { t: "Pertenece al contratista o empleado correcto", v: "nada", detalle: "No se evalúa en la prueba: no hay un contratista elegido." },
    { t: "Está vigente", v: !fin ? "nada" : fin < hoy ? "no" : "si", detalle: fin ? `Vence el ${fin}` : "No trae fecha de vencimiento." },
    ...(a.criterios ?? []).map((c) => ({ t: c.texto, v: deCumple(c.cumple), detalle: c.motivo || (c.cumple === null ? "La IA no lo pudo confirmar." : "") })),
  ];
  const i = a.indicaciones;
  // El prompt no rechaza: si no se cumple o no se pudo confirmar, queda por revisar.
  if (i) {
    const sinRespuesta = i.exige ? "La IA no lo pudo confirmar." : "Se usó para leer el documento; no pide algo que se cumpla o no.";
    filas.push({
      t: "Prompt para la IA", v: i.cumple ? "si" : i.cumple === null && !i.exige ? "nada" : "duda",
      detalle: i.motivo || (i.cumple === null ? sinRespuesta : ""),
    });
  }
  return filas;
}

function Resultado({ prueba, nombre, esperado }: { prueba: PruebaRevisionIa; nombre: string; esperado: string }) {
  const d = DECISION[prueba.decision];
  const a = prueba.analisis;
  const datos = Object.entries({ ...a.campos, ...a.extraccion }).map(([k, v]) => [k, textoDato(v)] as const).filter(([, v]) => v);
  return (
    <>
      <div className={cn("flex flex-col gap-1 rounded-lg px-3 py-2.5 text-sm", d.clase)}>
        <span className="font-semibold">{d.texto}</span>
        {prueba.motivo && <span className="[overflow-wrap:anywhere]">{prueba.motivo}</span>}
      </div>
      {!prueba.umbral_guardado && (
        <p className="m-0 text-xs text-c10-meta">
          La aprobación automática está apagada: se probó con {prueba.umbral} % de confianza. Mientras siga apagada, los documentos quedan por revisar.
        </p>
      )}

      <div className="flex flex-col gap-2.5">
        <h4 className="m-0 text-sm font-semibold text-c10-title">Qué revisó</h4>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {filasDe(prueba, nombre, esperado).map(({ t, v, detalle }, i) => {
            const { icono: Icono, clase, texto } = VEREDICTO[v];
            return (
              <li key={i} className="flex items-start gap-2.5 text-sm text-c10-title">
                <span className={cn("mt-px flex size-5 shrink-0 items-center justify-center rounded-full", clase)}><Icono className="size-3" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  {t}
                  {detalle && <span className="block text-[13px] text-c10-meta">{detalle}</span>}
                </span>
                <span className="shrink-0 text-xs text-c10-meta">{texto}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {!!datos.length && (
        <div className="flex flex-col gap-2.5">
          <h4 className="m-0 text-sm font-semibold text-c10-title">Datos que leyó</h4>
          <Datos>
            {datos.map(([k, v]) => <Dato key={k} nombre={nombreDato(k)}>{v}</Dato>)}
          </Datos>
        </div>
      )}

      <details className="group rounded-lg ring-1 ring-c10-line">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium text-c10-secondary">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          Ver respuesta completa (JSON)
        </summary>
        <pre className="m-0 max-h-80 overflow-auto border-t border-c10-line bg-c10-panel p-3 text-xs leading-relaxed text-c10-secondary">
          {JSON.stringify(prueba, null, 2)}
        </pre>
      </details>
    </>
  );
}
