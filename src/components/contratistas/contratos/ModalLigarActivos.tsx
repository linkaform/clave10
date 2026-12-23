"use client";
// Detalle del contrato, pestaña Activos: el contratista elige con cuáles de sus activos
// cubre un tipo que pide el contrato. Guarda la lista completa de ese tipo: desmarcar quita.
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { CLASE_CHIP, ChipFolio, Selector } from "@/components/contratistas/ui";
import { coincide } from "@/components/contratistas/filtros";
import { FilaSeleccion, ModalSeleccion, alternarUno, cuantos, useAlAbrir } from "@/components/contratistas/ligar";
import { compararNombre } from "@/lib/contratistas/matriz";
import type { Activo, Contrato, Id } from "@/types/contratistas";
import { FotoActivo } from "./FotoActivo";
import { ligadosDe, tiposDelContrato } from "./activosContrato";

export function ModalLigarActivos({ c, tipoId, onTipo, activos, cargando, onCerrar, onLigar }: {
  c: Contrato;
  /** Tipo de activo que se está cubriendo; null = cerrado. */
  tipoId: Id | null;
  onTipo: (id: Id) => void;
  /** Los activos de mi empresa. */
  activos: Activo[];
  cargando: boolean;
  onCerrar: () => void;
  onLigar: (tipoId: Id, ids: Id[]) => Promise<unknown>;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Id[]>([]);
  const [previos, setPrevios] = useState<Id[]>([]);
  const elegir = (id: Id | null) => {
    const ids = id ? ligadosDe(c, id).map((x) => x.activo.id) : [];
    setSel(ids);
    setPrevios(ids);
    setQ("");
  };
  useAlAbrir(!!tipoId, () => elegir(tipoId));

  const tipos = tiposDelContrato(c);
  const tipo = tipos.find((t) => t.id === tipoId);
  const filas = useMemo(() => {
    const deOtro = new Map((c.activos ?? []).filter((x) => x.equipo.id !== tipoId).map((x) => [x.activo.id, x.equipo.nombre]));
    return activos
      .filter((a) => previos.includes(a.id) || (a.clase === tipo?.clase && a.estado === "Activo"))
      .filter((a) => coincide(q, a.nombre, a.folio, a.marca ?? "", a.modelo ?? ""))
      .map((a) => ({ a, otro: deOtro.get(a.id) }))
      .sort((x, y) => Number(!!x.otro) - Number(!!y.otro) || Number(previos.includes(y.a.id)) - Number(previos.includes(x.a.id)) || compararNombre(x.a.nombre, y.a.nombre));
  }, [activos, c.activos, previos, q, tipo?.clase, tipoId]);
  const clase = (tipo?.clase ?? "Equipo").toLowerCase();

  return (
    <ModalSeleccion
      abierto={!!tipoId}
      onCerrar={onCerrar}
      titulo="Ligar activos"
      descripcion={<span className="flex flex-wrap items-center gap-2 text-[13px] text-c10-meta">{c.objeto}<ChipFolio folio={c.folio} /></span>}
      aviso={tipo && `El contrato pide ${tipo.cantidad} de ${tipo.nombre}. Elige activos de tipo ${tipo.clase}; cada uno lleva sus propios documentos y al quitarlo dejan de contar en este contrato.`}
      busqueda={q}
      onBusqueda={setQ}
      placeholder="Buscar por nombre, folio, marca o modelo"
      barra={tipos.length > 1 && (
        <Selector valor={tipoId} onCambio={(v) => { if (v && v !== tipoId) { onTipo(v); elegir(v); } }}
          opciones={tipos.map((t) => ({ valor: t.id, etiqueta: `${t.nombre} · ${ligadosDe(c, t.id).length} de ${t.cantidad}` }))} />
      )}
      vacio={!filas.length && (cargando ? "Cargando activos…" : q.trim() ? "No se encontraron activos" : `No tienes activos de tipo ${clase}. Regístralos en Mi empresa, pestaña Activos.`)}
      seleccionados={sel.length}
      permiteVacio={previos.length > 0}
      etiqueta={(n) => (n ? `Ligar ${cuantos(n, "activo")}` : previos.length ? "Quitar todos" : "Ligar activos")}
      exito={(n) => (n === 0 ? "Se quitaron los activos del contrato" : n === 1 ? "Quedó 1 activo ligado" : `Quedaron ${n} activos ligados`)}
      onLigar={() => onLigar(tipoId!, sel)}
    >
      {filas.map(({ a, otro }) => (
        <FilaSeleccion
          key={a.id} etiqueta={a.nombre} marcada={sel.includes(a.id)} bloqueada={!!otro}
          tituloBloqueada={otro && `Ya cubre ${otro} en este contrato`} onAlternar={() => setSel((s) => alternarUno(s, a.id))}
        >
          <FotoActivo url={a.foto?.file_url} clase={a.clase} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-sm font-semibold text-c10-title">{a.nombre}</span>
            <span className="truncate text-xs text-c10-meta">{[a.folio, a.marca, a.modelo].filter(Boolean).join(" · ")}</span>
          </span>
          {otro && <span className={cn(CLASE_CHIP, "bg-c10-sunken text-c10-meta")}>En {otro}</span>}
          {a.estado === "Inactivo" && <span className={cn(CLASE_CHIP, "bg-amber-100 text-amber-700")}>Inactivo</span>}
        </FilaSeleccion>
      ))}
    </ModalSeleccion>
  );
}
