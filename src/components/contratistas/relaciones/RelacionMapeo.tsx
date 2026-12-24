"use client";
// Detalle del cliente › Mapeo (lado contratista): cada cliente pide con su propio catálogo.
// Aquí el contratista dice, una vez por cliente, cuál de sus requerimientos cubre cada uno,
// y con eso un mismo documento le llega a todos los clientes que lo piden.
// Back: get_equivalencias / save_equivalencias (contratistas_equivalencias.py). No es el
// mapeo del contrato (PanelMapeo, ME-13), que es del cliente contra su catálogo.
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, RotateCw, Save, Sparkles, X } from "lucide-react";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import { Boton, BotonIcono, CLASE_CHIP, EstadoVacio, Selector, avisar, tipoVacio } from "@/components/contratistas/ui";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { cn } from "@/lib/utils";
import { getEquivalencias, saveEquivalencias } from "@/services/contratistas";
import type { Equivalencias, RequerimientoEquivalente } from "@/types/contratistas";

const NIVELES = ["Empresa", "Persona", "Equipo"] as const;

/** Mismo nivel y, si el cliente lo pide por periodo, el mismo periodo (regla del back). */
const sirve = (pedido: RequerimientoEquivalente, mio: RequerimientoEquivalente) =>
  pedido.id !== mio.id && pedido.nivel === mio.nivel && (pedido.periodicidad === "Única" || pedido.periodicidad === mio.periodicidad);

const guardado = (d: Equivalencias) => Object.fromEntries(d.items.flatMap((x) => (x.mio ? [[x.requerimiento.id, x.mio.id]] : [])));

export function RelacionMapeo() {
  const { relacion } = useContratistasContexto();
  if (!relacion) return null;
  return <Mapeo key={relacion.id} relacionId={relacion.id} />;
}

function Mapeo({ relacionId }: { relacionId: string }) {
  const qc = useQueryClient();
  const clave = ["contratistas", "equivalencias", relacionId];
  const consulta = useQuery({ queryKey: clave, queryFn: () => getEquivalencias(relacionId) });
  const datos = consulta.data;
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { if (datos) setElegidos(guardado(datos)); }, [datos]);

  const previos = useMemo(() => (datos ? guardado(datos) : {}), [datos]);
  const items = datos?.items ?? [];
  const cambios = items.some((x) => (elegidos[x.requerimiento.id] ?? "") !== (previos[x.requerimiento.id] ?? ""));
  const usados = new Set(Object.values(elegidos));
  const porSugerir = items.filter((x) => !x.directo && x.sugerido && !elegidos[x.requerimiento.id] && !usados.has(x.sugerido.id));
  const listos = items.filter((x) => x.directo || elegidos[x.requerimiento.id]).length;

  const elegir = (id: string, mio: string) => setElegidos((e) => {
    const n = { ...e };
    if (mio) n[id] = mio;
    else delete n[id];
    return n;
  });

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = await saveEquivalencias(relacionId, Object.entries(elegidos).map(([requerimiento_id, mio_id]) => ({ requerimiento_id, mio_id })));
      qc.setQueryData(clave, r);
      ["documentos", "documento", "equivalencias", "cumplimiento"].forEach((k) => qc.invalidateQueries({ queryKey: ["contratistas", k] }));
      avisar("Mapeo guardado. Los documentos que cubren a este cliente se le comparten en unos minutos.", "exito");
    } catch (e) {
      avisar(`No se pudo guardar el mapeo: ${(e as Error).message}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista titulo="Mapeo" kpi={items.length} cargando={consulta.isLoading} onRecargar={() => consulta.refetch()}>
        {/* Se deshabilita en vez de quitarse: que "Guardar" no se mueva bajo el cursor. */}
        {items.some((x) => x.sugerido && !x.directo) && (
          <Boton
            variante="contorno" tam="sm" icono={<Sparkles />} disabled={!porSugerir.length}
            onClick={() => setElegidos((e) => ({ ...e, ...Object.fromEntries(porSugerir.map((x) => [x.requerimiento.id, x.sugerido!.id])) }))}
          >
            Usar sugerencias ({porSugerir.length})
          </Boton>
        )}
        <Boton tam="sm" icono={<Save />} onClick={guardar} disabled={!cambios || guardando}>{guardando ? "Guardando…" : "Guardar"}</Boton>
      </CabeceraLista>

      <p className="m-0 text-[13px] leading-snug text-c10-meta">
        Elige con cuál de tus requerimientos cubres cada uno que te pide {datos?.cliente || "este cliente"}. Así subes el documento una sola vez y le llega a todos los
        clientes que lo piden; cada uno lo aprueba por su cuenta.
        {items.length > 0 && <b className="font-semibold text-c10-title"> {listos} de {items.length} listos.</b>}
      </p>

      {!items.length ? (
        <section className="flex min-h-[240px] items-center justify-center rounded-xl bg-c10-surface ring-1 ring-c10-line-card">
          {consulta.isLoading ? (
            <span className="text-sm text-c10-meta">Cargando…</span>
          ) : consulta.error ? (
            <EstadoVacio tipo={tipoVacio({ error: consulta.error })} accion={<Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => consulta.refetch()}>Reintentar</Boton>} />
          ) : (
            <EstadoVacio tipo="sin-registros" titulo="Este cliente todavía no pide documentos" texto="Sus requerimientos aparecen aquí cuando recibes un contrato." />
          )}
        </section>
      ) : (
        NIVELES.map((nivel) => {
          const delNivel = items.filter((x) => x.requerimiento.nivel === nivel);
          if (!delNivel.length) return null;
          return (
            <section key={nivel} className="overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)]">
              <h2 className="m-0 border-b border-c10-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[.05em] text-c10-label">
                {nivel === "Empresa" ? "De la empresa" : nivel === "Persona" ? "De cada empleado" : "De cada activo"}
              </h2>
              {delNivel.map(({ requerimiento: r, sugerido, directo }) => {
                const valor = elegidos[r.id] ?? "";
                const opciones = datos!.opciones
                  .filter((o) => sirve(r, o) && (o.id === valor || !usados.has(o.id)))
                  .map((o) => ({ valor: o.id, etiqueta: o.nombre, detalle: o.origen }));
                return (
                  <div key={r.id} className="grid items-center gap-x-6 gap-y-2 border-b border-c10-line px-4 py-3 last:border-b-0 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <span className="flex min-w-0 flex-col gap-px">
                      <span className="text-sm font-semibold text-c10-title [overflow-wrap:anywhere]">{r.nombre}</span>
                      <span className="text-xs text-c10-meta">{r.periodicidad === "Única" ? "Por vigencia" : r.periodicidad}</span>
                    </span>
                    {directo ? (
                      <span className={cn(CLASE_CHIP, "w-fit bg-green-100 text-green-700")}><Check className="size-3" aria-hidden />Es de tu catálogo</span>
                    ) : (
                      <span className="flex min-w-0 flex-col gap-1.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Selector
                            opciones={opciones} valor={valor || null} onCambio={(v) => elegir(r.id, v)} className="min-w-0 flex-1"
                            placeholder={opciones.length ? "Sin mapear" : "No tienes uno del mismo nivel y periodo"} deshabilitado={!opciones.length}
                            etiqueta={`Mi requerimiento para ${r.nombre}`}
                          />
                          <BotonIcono titulo="Quitar" icono={<X />} enTabla disabled={!valor} onClick={() => elegir(r.id, "")} />
                        </span>
                        {!valor && sugerido && !usados.has(sugerido.id) && (
                          <button
                            type="button" onClick={() => elegir(r.id, sugerido.id)}
                            className="flex w-fit items-center gap-1.5 text-left text-xs text-c10-meta hover:text-c10-acc"
                          >
                            <Sparkles className="size-3.5 shrink-0 text-c10-acc" aria-hidden />
                            <span>Se parece a <b className="font-semibold text-c10-title">{sugerido.nombre}</b> ({sugerido.similitud} %). Usar</span>
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })
      )}
    </div>
  );
}
