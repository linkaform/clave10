"use client";
// ME-13 · Panel "Mapeo y Homologación de Requerimientos del Contrato", a la derecha de la
// pestaña Requerimientos (ME-11): colapsado a una tira de 44 px, abierto a 400 px.
// Ficha: lkf-claude, contratistas_me13_mapeo.md. Diseño: nuevo-contrato.dc.html,
// mapAbierto (~1007), mapColapsado (~1081) y la lógica map… (~5450).
// Back: get_mapeo_contrato, sugerir_mapeo, save_mapeo_contrato, crear_en_catalogo.
// Las filas se editan en local; "Guardar Configuración" manda la lista completa y los
// homologados pasan a exigirse en el contrato (motor, ME-15).
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, CircleHelp, GitMerge, Link2Off, Loader2, Plus, RotateCcw, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { Boton, BotonIcono, CLASE_CHIP, Entrada, ModalConfirmar, avisar } from "@/components/contratistas/ui";
import { cn } from "@/lib/utils";
import { getMapeoContrato, saveMapeoContrato, sugerirMapeo } from "@/services/contratistas";
import type { Contrato, FilaMapeo, RequerimientoCatalogo, SugerenciaMapeo } from "@/types/contratistas";
import { ModalAltaCatalogo } from "./ModalAltaCatalogo";
import { aInput, deSugerencia, distinto, nivel, porNivel } from "./mapeo";

const ANCHO = 400;

export function PanelMapeo({ c, abierto, onAbrir, onCerrar }: { c: Contrato; abierto: boolean; onAbrir: () => void; onCerrar: () => void }) {
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        title="Mapeo y homologación"
        aria-label="Mapeo y homologación"
        className="sticky top-24 flex w-11 flex-col items-center gap-2 self-start rounded-xl bg-c10-surface py-4 text-sm font-semibold text-c10-secondary shadow-[0_0_0_1px_var(--c10-line-card)] transition-colors hover:text-c10-acc"
      >
        <GitMerge className="size-4" aria-hidden />
        <span className="[writing-mode:vertical-rl]">Mapeo</span>
      </button>
    );
  }
  return <Abierto c={c} onCerrar={onCerrar} />;
}

function Abierto({ c, onCerrar }: { c: Contrato; onCerrar: () => void }) {
  const qc = useQueryClient();
  const mapeoQ = useQuery({ queryKey: ["contratistas", "mapeo", c.id], queryFn: () => getMapeoContrato(c.id) });
  const datos = mapeoQ.data;
  const editable = !!datos?.editable;

  const [filas, setFilas] = useState<FilaMapeo[]>([]);
  const [catalogo, setCatalogo] = useState<RequerimientoCatalogo[]>([]);
  const [ocupado, setOcupado] = useState<"auto" | "guardar" | null>(null);
  const [borrar, setBorrar] = useState<number | null>(null);
  const [crear, setCrear] = useState<number | null>(null);

  // Lo guardado manda mientras no haya cambios locales
  const guardadas = useMemo(() => datos?.filas ?? [], [datos]);
  const sucio = distinto(filas, guardadas);
  const sincronizado = useRef(false);
  useEffect(() => {
    if (!datos) return;
    setCatalogo(datos.catalogo);
    if (!sincronizado.current) {
      setFilas(datos.filas);
      sincronizado.current = true;
    }
  }, [datos]);

  const homologados = filas.filter((f) => f.requerimiento).length;
  const grupos = useMemo(() => porNivel(catalogo), [catalogo]);
  const cambiar = (i: number, p: Partial<FilaMapeo>) => setFilas((a) => a.map((f, j) => (j === i ? { ...f, ...p } : f)));

  const autoMapear = async () => {
    if (!filas.length) return;
    setOcupado("auto");
    try {
      const r = await sugerirMapeo(aInput(filas), true);
      setFilas(r.filas.map(deSugerencia));
      avisar(`${r.homologados} de ${r.total} homologados`, "info");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo auto-mapear", "error");
    } finally {
      setOcupado(null);
    }
  };

  const guardar = async () => {
    setOcupado("guardar");
    try {
      const r = await saveMapeoContrato(c.id, aInput(filas));
      qc.setQueryData(["contratistas", "mapeo", c.id], r);
      setFilas(r.filas);
      setCatalogo(r.catalogo);
      // Los homologados se exigen en el contrato: cambian requerimientos, estatus y %.
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] }),
        qc.invalidateQueries({ queryKey: ["contratistas", "contrato", c.id] }),
      ]);
      avisar("Se guardó la configuración del mapeo");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo guardar el mapeo", "error");
    } finally {
      setOcupado(null);
    }
  };

  const restablecer = () => {
    setFilas(guardadas);
    if (datos) setCatalogo(datos.catalogo);
  };

  return (
    <aside
      aria-label="Mapeo y homologación"
      style={{ width: ANCHO }}
      className="sticky top-24 flex max-h-[calc(100vh-var(--c10-header-h,65px)-120px)] max-w-full shrink-0 flex-col self-start overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)] animate-in fade-in slide-in-from-right-2 duration-200"
    >
      <div className="flex items-start gap-3 border-b border-c10-sunken px-4 pb-3 pt-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="m-0 text-base font-semibold leading-snug text-c10-title">Mapeo y Homologación de Requerimientos del Contrato</h3>
          <p className="m-0 text-[13px] text-c10-meta">Vincula los requerimientos con el catálogo maestro de la base de datos.</p>
        </div>
        <BotonIcono titulo="Colapsar" icono={<ChevronRight />} onClick={onCerrar} />
      </div>

      {mapeoQ.isLoading ? (
        <div className="flex flex-col gap-2 p-4">
          {[0, 1, 2].map((i) => <span key={i} className="h-16 rounded-lg c10-sk" />)}
        </div>
      ) : mapeoQ.error ? (
        <div className="flex flex-col items-start gap-2 p-4 text-sm text-red-700">
          No se pudo cargar el mapeo.
          <Boton variante="contorno" tam="sm" onClick={() => mapeoQ.refetch()}>Reintentar</Boton>
        </div>
      ) : (
        <>
          {editable && (
            <div className="flex flex-col gap-3 border-b border-c10-sunken px-4 py-3">
              <div className="flex flex-wrap gap-2">
                <Boton variante="contorno" tam="sm" icono={ocupado === "auto" ? <Loader2 className="animate-spin" /> : <Wand2 />} disabled={!!ocupado || !filas.length} onClick={autoMapear}>
                  Auto-Mapear por Similitud
                </Boton>
                <Boton tam="sm" icono={ocupado === "guardar" ? <Loader2 className="animate-spin" /> : <Save />} disabled={!!ocupado || !sucio} onClick={guardar}>
                  Guardar Configuración
                </Boton>
                <Boton variante="texto" icono={<RotateCcw />} disabled={!!ocupado || !sucio} onClick={restablecer}>
                  Restablecer
                </Boton>
              </div>
              {sucio && <span className="text-xs font-medium text-amber-700">Hay cambios sin guardar</span>}
              <Agregar onAgregar={(f) => setFilas((a) => [...a, f])} />
            </div>
          )}

          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">Homologación</span>
            <span className={cn(CLASE_CHIP, "bg-c10-acc-l tabular-nums text-c10-acc-h")}>
              {homologados} de {filas.length} homologados
            </span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4">
            {!filas.length && (
              <p className="m-0 rounded-lg bg-c10-panel px-3 py-4 text-center text-[13px] text-c10-meta">
                {editable ? "Agrega los requerimientos como los escribió el cliente para homologarlos." : "El cliente todavía no homologa requerimientos en este contrato."}
              </p>
            )}
            {filas.map((f, i) => (
              <FilaHomologacion
                key={`${f.origen}-${i}`} f={f} grupos={grupos} editable={editable}
                onElegir={(r) => cambiar(i, { requerimiento: r, similitud: null, ...(r?.nivel ? { nivel: r.nivel } : {}) })}
                onDesvincular={() => cambiar(i, { requerimiento: null, similitud: null })}
                onEliminar={() => setBorrar(i)}
                onCrear={() => setCrear(i)}
              />
            ))}
          </div>
        </>
      )}

      <ModalConfirmar
        abierto={borrar !== null}
        onCancelar={() => setBorrar(null)}
        onConfirmar={() => {
          setFilas((a) => a.filter((_, j) => j !== borrar));
          setBorrar(null);
        }}
        titulo="¿Eliminar fila?"
        descripcion="Se quita del mapeo del contrato al guardar la configuración."
        elemento={borrar !== null ? filas[borrar]?.origen : undefined}
        etiqueta="Eliminar Fila"
        peligro
        icono={<Trash2 />}
      />
      <ModalAltaCatalogo
        abierto={crear !== null}
        origen={crear !== null ? filas[crear]?.origen ?? "" : ""}
        nivel={crear !== null ? filas[crear]?.nivel ?? "Persona" : "Persona"}
        onCerrar={() => setCrear(null)}
        onCreado={(r) => {
          const nuevo: RequerimientoCatalogo = { id: r.id, nombre: r.nombre, codigo: r.codigo ?? null, nivel: r.ambito };
          setCatalogo((a) => [...a, nuevo].sort((x, y) => x.nombre.localeCompare(y.nombre, "es")));
          if (crear !== null) cambiar(crear, { requerimiento: nuevo, similitud: null, nivel: r.ambito });
        }}
      />
    </aside>
  );
}

/** Input libre con sugerencia del back mientras se escribe (≥ 40 % sugiere, ≥ 60 % homologa). */
function Agregar({ onAgregar }: { onAgregar: (f: FilaMapeo) => void }) {
  const [texto, setTexto] = useState("");
  const [sug, setSug] = useState<SugerenciaMapeo | null>(null);
  const turno = useRef(0);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 3) return setSug(null);
    const yo = ++turno.current;
    const id = setTimeout(() => {
      sugerirMapeo([{ origen: t }])
        .then((r) => yo === turno.current && setSug(r.filas[0] ?? null))
        .catch(() => yo === turno.current && setSug(null));
    }, 300);
    return () => clearTimeout(id);
  }, [texto]);

  const agregar = () => {
    const t = texto.trim();
    if (!t) return;
    const vigente = sug && sug.origen === t ? sug : null;
    // Entra homologada si pasa de 60 %; el nivel lo toma del catálogo si pasó de 40 %.
    onAgregar({
      origen: t,
      nivel: vigente?.sugerido ? vigente.nivel : "Persona",
      requerimiento: vigente?.homologa ? vigente.requerimiento : null,
      similitud: vigente?.homologa ? vigente.similitud : null,
    });
    setTexto("");
    setSug(null);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="mapeo-agregar" className="text-[11px] font-semibold uppercase tracking-[.04em] text-c10-label">
        Agregar requerimiento del contratista
      </label>
      <div className="flex gap-2">
        <Entrada
          id="mapeo-agregar"
          value={texto}
          placeholder="Ej. Examen Trabajo en Alturas"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar();
            }
          }}
        />
        <BotonIcono titulo="Agregar" icono={<Plus />} enTabla className="size-10" disabled={!texto.trim()} onClick={agregar} />
      </div>
      {sug?.sugerido && sug.requerimiento && sug.origen === texto.trim() && (
        <span className="flex items-center gap-1.5 text-xs text-c10-meta">
          <Sparkles className="size-3.5 shrink-0 text-c10-acc" aria-hidden />
          <span>
            Sugerencia: se parece a <b className="font-semibold text-c10-title">{sug.requerimiento.nombre}</b> ({sug.similitud} % coincidencia)
          </span>
        </span>
      )}
    </div>
  );
}

function FilaHomologacion({
  f, grupos, editable, onElegir, onDesvincular, onEliminar, onCrear,
}: {
  f: FilaMapeo;
  grupos: ReturnType<typeof porNivel>;
  editable: boolean;
  onElegir: (r: RequerimientoCatalogo | null) => void;
  onDesvincular: () => void;
  onEliminar: () => void;
  onCrear: () => void;
}) {
  const n = nivel(f.nivel);
  const r = f.requerimiento;
  const todos = grupos.flatMap((g) => g.items);
  return (
    <div className={cn("flex flex-col gap-2 rounded-lg p-3 shadow-[0_0_0_1px_var(--c10-line-card)]", r ? "bg-c10-surface" : "bg-amber-50")}>
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-sm font-medium text-c10-title [overflow-wrap:anywhere]">{f.origen}</span>
        <span className={cn(CLASE_CHIP, n.clase)}>{n.etiqueta}</span>
      </div>
      <span
        className={cn(CLASE_CHIP, "h-auto min-h-[22px] whitespace-normal py-0.5", r ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700")}
        title={r?.inactivo ? "Ya no está activo en el catálogo" : undefined}
      >
        {r ? <Check className="size-3 shrink-0" aria-hidden /> : <CircleHelp className="size-3 shrink-0" aria-hidden />}
        {r ? `→ ${r.nombre || r.id}${f.similitud != null ? ` · ${f.similitud} % coincidencia` : ""}${r.inactivo ? " (inactivo)" : ""}` : "→ Sin mapear"}
      </span>
      {editable && (
        <div className="flex items-center gap-1.5">
          <select
            aria-label={`Homologar «${f.origen}»`}
            value={r && todos.some((x) => x.id === r.id) ? r.id : ""}
            onChange={(e) => onElegir(todos.find((x) => x.id === e.target.value) ?? null)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-c10-line bg-c10-surface px-2 text-[13px] text-c10-title outline-none focus:border-c10-acc focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--c10-acc)_20%,transparent)]"
          >
            <option value="">Sin homologar…</option>
            {grupos.map((g) => (
              <optgroup key={g.k} label={`Nivel ${g.etiqueta}`}>
                {g.items.map((x) => <option key={x.id} value={x.id}>{x.nombre}{x.codigo ? ` · ${x.codigo}` : ""}</option>)}
              </optgroup>
            ))}
          </select>
          <BotonIcono titulo="Desvincular match" icono={<Link2Off />} enTabla disabled={!r} onClick={onDesvincular} />
          <BotonIcono titulo="Eliminar fila" icono={<Trash2 />} enTabla peligro onClick={onEliminar} />
          <Boton variante="texto" title="Crear en catálogo maestro" aria-label="Crear en catálogo maestro" onClick={onCrear} className="whitespace-nowrap px-1">
            Crear +
          </Boton>
        </div>
      )}
    </div>
  );
}
