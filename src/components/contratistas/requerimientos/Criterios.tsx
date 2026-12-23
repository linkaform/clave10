"use client";
import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Boton, BotonIcono, Entrada } from "@/components/contratistas/ui";
import { criterio, type CriterioEd } from "./requerimientos";

/** Criterios de revisión: alta, edición y borrado en línea. */
export function Criterios({ criterios, onCambio, sinTitulo }: {
  criterios: CriterioEd[];
  onCambio: (c: CriterioEd[]) => void;
  /** La tarjeta que lo contiene ya trae título. */
  sinTitulo?: boolean;
}) {
  const [nuevo, setNuevo] = useState("");
  const [editando, setEditando] = useState<{ key: string; texto: string } | null>(null);
  const agregar = () => {
    if (!nuevo.trim()) return;
    onCambio([...criterios, criterio(nuevo.trim())]);
    setNuevo("");
  };
  const confirmar = () => {
    if (!editando) return;
    const t = editando.texto.trim();
    onCambio(t ? criterios.map((c) => (c.key === editando.key ? { ...c, texto: t } : c)) : criterios);
    setEditando(null);
  };
  return (
    <section className="flex flex-col gap-3">
      {!sinTitulo && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-c10-title">Criterios de revisión</span>
          <span className="text-xs tabular-nums text-c10-meta">{criterios.length} {criterios.length === 1 ? "criterio" : "criterios"}</span>
        </div>
      )}
      {!!criterios.length && (
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          {criterios.map((c, i) => {
            const ed = editando?.key === c.key;
            return (
              <li key={c.key} className={cn("flex min-h-10 items-center gap-2 rounded-lg px-2", ed ? "bg-c10-surface ring-1 ring-c10-acc" : "hover:bg-c10-sunken")}>
                <span className="w-5 shrink-0 text-center text-xs font-semibold tabular-nums text-c10-meta">{i + 1}</span>
                {ed ? (
                  <>
                    <Entrada
                      autoFocus className="h-8 flex-1" value={editando.texto} aria-label={`Criterio ${i + 1}`}
                      onChange={(x) => setEditando({ key: c.key, texto: x.target.value })}
                      // Al salir del campo se confirma: así no se pierde al dar Guardar.
                      onBlur={confirmar}
                      onKeyDown={(x) => {
                        if (x.key === "Enter") { x.preventDefault(); confirmar(); }
                        if (x.key === "Escape") { x.preventDefault(); x.stopPropagation(); setEditando(null); }
                      }}
                    />
                    <BotonIcono titulo="Guardar criterio" icono={<Check />} sinFondo onClick={confirmar} />
                    <BotonIcono titulo="Cancelar" icono={<X />} sinFondo onMouseDown={(x) => x.preventDefault()} onClick={() => setEditando(null)} />
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 text-sm text-c10-title">{c.texto}</span>
                    <BotonIcono titulo="Editar criterio" icono={<Pencil />} sinFondo onClick={() => setEditando({ key: c.key, texto: c.texto })} />
                    <BotonIcono titulo="Eliminar criterio" icono={<Trash2 />} sinFondo peligro onClick={() => onCambio(criterios.filter((x) => x.key !== c.key))} />
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex items-center gap-2">
        <Entrada
          value={nuevo} placeholder="Agrega un criterio de revisión" aria-label="Nuevo criterio"
          onChange={(x) => setNuevo(x.target.value)} onBlur={agregar}
          onKeyDown={(x) => { if (x.key === "Enter") { x.preventDefault(); agregar(); } }}
        />
        <Boton variante="contorno" icono={<Plus />} disabled={!nuevo.trim()} onClick={agregar}>Agregar</Boton>
      </div>
    </section>
  );
}
