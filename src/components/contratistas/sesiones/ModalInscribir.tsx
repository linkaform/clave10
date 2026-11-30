"use client";
// CF-04 · Inscribir empleados a una sesión (Programada o En curso). Usa el marco de
// selección de F0-15. Diseño: plataforma.dc.html, ssnInsOpen (~2290–2302).
// Entran los empleados propios y los de los contratistas activos (filtro "Empresa").
import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ChipTipo, avisar } from "@/components/contratistas/ui";
import { Avatar, BarraTodos, FilaSeleccion, ModalSeleccion, alternarVarios, cuantos, estadoDe, useAlAbrir } from "@/components/contratistas/ligar";
import { FiltroLista, coincide, useFiltros } from "@/components/contratistas/filtros";
import { listEmpleados, listRelaciones } from "@/services/contratistas";
import type { EmpleadoContratista, Id, Sesion } from "@/types/contratistas";

const PROPIA = "propia";
const MI_EMPRESA = "Mi empresa";
const empresaDe = (e: EmpleadoContratista) => e.empresa?.id ?? PROPIA;

export function ModalInscribir({
  abierto, onCerrar, sesion, inscritos, restantes, onInscribir,
}: {
  abierto: boolean;
  onCerrar: () => void;
  sesion: Sesion;
  inscritos: Id[];
  /** Lugares libres; null = sin cupo. */
  restantes: number | null;
  onInscribir: (ids: Id[]) => Promise<unknown>;
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Id[]>([]);
  const f = useFiltros({ empresa: [] as string[] }, { url: false });
  useAlAbrir(abierto, () => { setQ(""); setSel([]); f.limpiar(); });

  const empleadosQ = useQuery({
    queryKey: ["contratistas", "empleados", "activos"],
    queryFn: () => listEmpleados({ estatus: "Activo", limit: 1000 }),
    enabled: abierto,
  });
  const contratistasQ = useQuery({
    queryKey: ["contratistas", "relaciones", "contratistas", "activos"],
    queryFn: () => listRelaciones("contratistas", { estatus: "Activo", limit: 1000 }),
    enabled: abierto,
  });
  const contratistas = useMemo(() => (contratistasQ.data?.items ?? []).map((r) => r.contraparte), [contratistasQ.data]);
  const ajenos = useQueries({
    queries: contratistas.map((c) => ({
      queryKey: ["contratistas", "empleados", "activos", c.id],
      queryFn: () => listEmpleados({ empresa_id: c.id, estatus: "Activo", limit: 1000 }),
      enabled: abierto,
    })),
    combine: (rs) => ({
      // La empresa sale de la relación: no depende de que el back la mande en cada empleado
      items: rs.flatMap((r, i) =>
        (r.data?.items ?? []).map((e) => ({ ...e, empresa: { id: contratistas[i].id, razon_social: contratistas[i].razon_social } })),
      ),
      cargando: rs.some((r) => r.isLoading),
    }),
  });
  const cargando = empleadosQ.isLoading || contratistasQ.isLoading || ajenos.cargando;

  const empleados = useMemo(
    () => [...(empleadosQ.data?.items ?? []).map((e) => ({ ...e, empresa: null })), ...ajenos.items].filter((e) => !e.vetado),
    [empleadosQ.data, ajenos.items],
  );

  const filas = useMemo(
    () =>
      empleados
        .filter(
          (e) =>
            coincide(q, e.nombre, e.puesto, e.centro_trabajo?.nombre, e.empresa?.razon_social) &&
            (!f.valores.empresa.length || f.valores.empresa.includes(empresaDe(e))),
        )
        .sort((a, b) => Number(inscritos.includes(a.id)) - Number(inscritos.includes(b.id))),
    [empleados, q, inscritos, f.valores.empresa],
  );
  const disponibles = filas.filter((e) => !inscritos.includes(e.id)).map((e) => e.id);
  const todosInscritos = !!empleados.length && empleados.every((e) => inscritos.includes(e.id));

  const libres = empleados.filter((e) => !inscritos.includes(e.id));
  const controles = (
    <FiltroLista
      titulo="Empresa"
      opciones={[{ id: PROPIA, razon_social: MI_EMPRESA }, ...contratistas].map((c) => ({
        valor: c.id, etiqueta: c.razon_social, cuenta: libres.filter((e) => empresaDe(e) === c.id).length,
      }))}
      valor={f.valores.empresa}
      onCambio={(v) => f.poner("empresa", v)}
    />
  );

  /** No deja pasar del cupo. */
  const alternar = (ids: Id[]) => {
    const nuevo = alternarVarios(sel, ids);
    if (restantes != null && nuevo.length > restantes) {
      avisar(restantes ? `Solo quedan ${cuantos(restantes, "lugar", "lugares")} en la sesión` : "Se alcanzó el cupo de la sesión", "error");
      setSel(nuevo.slice(0, restantes));
      return;
    }
    setSel(nuevo);
  };

  return (
    <ModalSeleccion
      abierto={abierto} onCerrar={onCerrar}
      titulo="Inscribir empleados"
      descripcion={<span className="text-[13px] text-c10-meta">{sesion.nombre}</span>}
      aviso={restantes != null ? `Quedan ${cuantos(restantes, "lugar disponible", "lugares disponibles")}.` : "Solo se inscriben empleados activos y sin veto."}
      busqueda={q} onBusqueda={setQ} placeholder="Buscar por nombre, puesto, centro o empresa"
      filtros={contratistas.length ? { cuenta: f.cuenta, onLimpiar: f.limpiar, controles } : undefined}
      barra={
        <BarraTodos
          estado={estadoDe(disponibles, sel)} onAlternar={() => alternar(disponibles)}
          texto={`${cuantos(disponibles.length, "empleado")} ${disponibles.length === 1 ? "disponible" : "disponibles"}`}
          seleccionados={sel.length} deshabilitada={!disponibles.length}
        />
      }
      vacio={
        cargando ? "Cargando empleados…"
          : todosInscritos ? "Todos los empleados ya están inscritos"
            : !filas.length && "No se encontraron empleados activos"
      }
      seleccionados={sel.length}
      etiqueta={(n) => (n ? `Inscribir ${cuantos(n, "empleado")}` : "Inscribir empleados")}
      exito={(n) => (n === 1 ? "Se inscribió 1 empleado" : `Se inscribieron ${n} empleados`)}
      onLigar={() => onInscribir(sel)}
    >
      {filas.map((e) => {
        const ya = inscritos.includes(e.id);
        return (
          <FilaSeleccion
            key={e.id} etiqueta={e.nombre} marcada={sel.includes(e.id)} bloqueada={ya} tituloBloqueada="Ya está inscrito"
            onAlternar={() => alternar([e.id])}
          >
            <Avatar nombre={e.nombre} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold text-c10-title">{e.nombre}</span>
              <span className="truncate text-xs text-c10-meta">{[e.empresa?.razon_social ?? MI_EMPRESA, e.puesto, e.centro_trabajo?.nombre].filter(Boolean).join(" · ")}</span>
            </span>
            {ya && <ChipTipo>Inscrito</ChipTipo>}
          </FilaSeleccion>
        );
      })}
    </ModalSeleccion>
  );
}
