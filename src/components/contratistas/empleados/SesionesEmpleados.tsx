"use client";
// MX-04 · Mi empresa › Cumplimiento › Sesiones: matriz empleado × sesión del ejercicio con
// la asistencia de cada uno (diseño de Claude Design). Columnas = sesiones de la cuenta del
// año (sin las canceladas); celda = Asistencia, Falta, Programado o No aplica (no inscrito).
// El encabezado de cada sesión abre su ficha (tipo, modalidad, fecha, responsable, a cuántos
// se pidió y qué perfiles la exigen) con "Ver Sesión" (detalle de CF-03 en modo consulta).
// Datos: list_sesiones (CF-03/CF-04) + empleados (ME-03) + perfiles. Lógica en sesionesEmpleados.ts.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Eye, Presentation, RotateCw } from "lucide-react";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import {
  Boton, Buscador, EstadoVacio, PiePaginacion, POR_PAGINA, SelectorVista, avisar, tipoVacio,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroInterruptor, FiltrosCabecera, normal, useFiltros } from "@/components/contratistas/filtros";
import {
  ESTADOS, Matriz, PopoverCelda, SelectorPeriodo, posicionPopover,
  type ContenidoPopover, type MatrizCelda, type MatrizColumna, type MatrizFila, type PosPopover,
} from "@/components/contratistas/matriz";
import { ejercicios } from "@/components/contratistas/empresa/cumplimiento";
import { todasLasPaginas } from "@/components/contratistas/requerimientos/requerimientos";
import { CLAVE_RECURSOS } from "@/components/contratistas/recursos/recursos";
import { hoyISO } from "@/components/contratistas/relaciones/matrizContratistas";
import { DetalleSesion } from "@/components/contratistas/sesiones/DetalleSesion";
import { CLAVE_SESIONES } from "@/components/contratistas/sesiones/sesiones";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { listEmpleados, listRecursos, listSesiones } from "@/services/contratistas";
import { PanelEmpleado } from "./PanelEmpleado";
import { CLAVE_EMPLEADOS_EMPRESA } from "./empleados";
import type { EmpleadoAbierto } from "./DetalleEmpleado";
import {
  ESTADOS_SESIONES, celdaSesion, faltasDe, fechaHoraSesion, marcasDe, requeridoPor, sesionesDelAnio, textoNotificadoSesiones,
  tituloSesion,
} from "./sesionesEmpleados";

const faltas = (cs: (MatrizCelda | undefined)[]) => cs.filter((c) => c?.estado === "aus").length;

export function SesionesEmpleados() {
  const { editable: editableCtx } = useContratistasContexto();
  const anioHoy = Number(hoyISO().slice(0, 4));
  const [anio, setAnio] = useState(anioHoy);

  const empleadosQ = useQuery({ queryKey: CLAVE_EMPLEADOS_EMPRESA, queryFn: () => listEmpleados({ limit: 1000 }) });
  const sesionesQ = useQuery({
    queryKey: [...CLAVE_SESIONES, "cumplimiento", anio],
    queryFn: () => listSesiones({ desde: `${anio}-01-01`, hasta: `${anio}-12-31`, limit: 500 }),
  });
  // Para "Requerido por": los perfiles que exigen lo que la sesión otorga o evalúa.
  const perfilesQ = useQuery({
    queryKey: [...CLAVE_RECURSOS, "perfiles", "todos"],
    queryFn: () => todasLasPaginas((offset, limit) => listRecursos("Perfil", { offset, limit })),
  });

  const [q, setQ] = useState("");
  const f = useFiltros({ usuario: false });
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState<number>(POR_PAGINA[0]);
  useEffect(() => setPagina(1), [q, f.valores.usuario, anio]);

  const [abierto, setAbierto] = useState<EmpleadoAbierto | null>(null);
  const [sesionId, setSesionId] = useState<string | null>(null);
  /** Popover del encabezado de una sesión. */
  const [colPop, setColPop] = useState<(PosPopover & { id: string }) | null>(null);
  /** "Alerta enviada" en esta sesión. */
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set());

  const editable = editableCtx && empleadosQ.data?.editable !== false;
  const activos = useMemo(() => (empleadosQ.data?.items ?? []).filter((e) => e.estatus === "Activo"), [empleadosQ.data]);
  const porId = useMemo(() => new Map(activos.map((e) => [e.id, e])), [activos]);
  const sesiones = useMemo(() => sesionesDelAnio(sesionesQ.data?.items ?? [], anio), [sesionesQ.data, anio]);
  const sesionPorId = useMemo(() => new Map(sesiones.map((s) => [s.id, s])), [sesiones]);

  const visibles = useMemo(() => {
    const t = normal(q.trim());
    return activos.filter(
      (e) => (!t || normal(e.nombre).includes(t) || normal(e.curp ?? "").includes(t)) && (!f.valores.usuario || !!e.usuario),
    );
  }, [activos, q, f.valores.usuario]);

  const filas = useMemo<MatrizFila[]>(
    () =>
      visibles.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        subtitulo: e.perfiles.length ? undefined : "Sin perfil asignado",
        punto: { color: ESTADOS.ok.punto, titulo: e.estatus },
        marca: (
          <>
            {e.perfiles.map((p) => (
              <span key={p.id} className="inline-flex h-[18px] items-center rounded-full bg-c10-sunken px-2 text-[11px] font-semibold text-c10-label">
                {p.nombre}
              </span>
            ))}
            {enviadas.has(e.id) && (
              <span className="inline-flex h-[18px] items-center gap-1 rounded-full bg-amber-100 px-2 text-[11px] font-semibold text-amber-800">
                <Bell className="size-3" aria-hidden />Alerta enviada
              </span>
            )}
          </>
        ),
      })),
    [visibles, enviadas],
  );

  const columnas = useMemo<MatrizColumna[]>(
    () =>
      sesiones.map((s) => ({
        id: s.id,
        etiqueta: s.nombre,
        titulo: tituloSesion(s),
        activa: colPop?.id === s.id,
        onClick: (ev) => {
          const pos = posicionPopover(ev.currentTarget.getBoundingClientRect(), window.innerWidth, window.innerHeight);
          setColPop((x) => (x?.id === s.id ? null : { id: s.id, ...pos }));
        },
      })),
    [sesiones, colPop?.id],
  );

  const celda = useCallback((fila: MatrizFila, c: MatrizColumna): MatrizCelda | undefined => {
    const s = sesionPorId.get(c.id);
    return s ? celdaSesion(s, fila.id) : undefined;
  }, [sesionPorId]);

  const verEmpleado = useCallback((id: string) => {
    const e = porId.get(id);
    if (e) setAbierto({ e, enTabla: true });
  }, [porId]);

  const popover = useCallback((fila: MatrizFila, c: MatrizColumna, m: MatrizCelda, cerrar: () => void): ContenidoPopover | null => {
    const s = sesionPorId.get(c.id);
    if (!s) return null;
    const marcas = marcasDe(s, fila.id);
    const asistio = marcas.filter(([, x]) => x === "Asistió").length;
    return {
      titulo: s.nombre,
      subtitulo: fila.nombre,
      icono: <Presentation />,
      periodo: fechaHoraSesion(s),
      campos: [
        { etiqueta: "Tipo", valor: s.tipo },
        { etiqueta: "Modalidad", valor: s.modalidad },
        ...(s.instructor ? [{ etiqueta: "Responsable", valor: s.instructor }] : []),
        ...(marcas.length
          ? [{ etiqueta: "Asistencia", valor: `Asistió ${asistio} de ${marcas.length} ${marcas.length === 1 ? "día" : "días"}`, color: m.estado === "aus" ? ESTADOS.aus.texto : undefined }]
          : []),
      ],
      nota: m.estado === "na" ? "No está inscrito en esta sesión."
        : m.estado === "prog" ? "Aún no se registra su asistencia."
          : m.estado === "aus" && !marcas.length ? "La sesión terminó sin asistencia registrada." : undefined,
      acciones: [
        { etiqueta: "Ver Empleado", onClick: () => { cerrar(); verEmpleado(fila.id); } },
        { etiqueta: "Ver Sesión", primaria: true, onClick: () => { cerrar(); setSesionId(s.id); } },
      ],
    };
  }, [sesionPorId, verEmpleado]);

  // Ficha de la sesión desde su encabezado.
  const sesionPop = colPop ? sesionPorId.get(colPop.id) : undefined;
  const contenidoSesion: ContenidoPopover | null = sesionPop ? {
    titulo: sesionPop.nombre,
    icono: <Presentation />,
    descripcion: sesionPop.descripcion,
    campos: [
      { etiqueta: "Tipo", valor: sesionPop.tipo },
      { etiqueta: "Modalidad", valor: sesionPop.modalidad },
      { etiqueta: "Fecha y hora", valor: fechaHoraSesion(sesionPop) },
      { etiqueta: "Responsable", valor: sesionPop.instructor || "---", color: sesionPop.instructor ? undefined : "var(--c10-faint)" },
      {
        etiqueta: "Solicitado a",
        valor: `${sesionPop.participantes.filter((p) => porId.has(p.empleado.id)).length} de ${activos.length} empleados`,
      },
      (() => {
        const r = requeridoPor(sesionPop, perfilesQ.data ?? [], activos);
        return { etiqueta: "Requerido por", valor: r ?? "Ningún perfil", color: r ? undefined : "var(--c10-faint)" };
      })(),
    ],
    acciones: [{ etiqueta: "Ver Sesión", icono: <Eye />, onClick: () => { setColPop(null); setSesionId(sesionPop.id); } }],
  } : null;

  // Sin modal, como Empleados: marca "Alerta enviada" y avisa de las sesiones con falta.
  // TODO(MX-04): el back todavía no envía el aviso al empleado.
  const notificar = useCallback((ids: string[]) => {
    const avisados = ids.flatMap((id) => {
      const e = porId.get(id);
      const n = e ? faltasDe(sesiones, id) : 0;
      return e && n ? [{ e, n }] : [];
    });
    if (!avisados.length) return;
    setEnviadas((s) => new Set([...s, ...avisados.map((x) => x.e.id)]));
    avisar(
      avisados.length === 1 ? textoNotificadoSesiones(avisados[0].e.nombre, avisados[0].n) : `Se notificó a ${avisados.length} empleados`,
      "exito",
    );
  }, [porId, sesiones]);

  const recargar = () => { empleadosQ.refetch(); sesionesQ.refetch(); perfilesQ.refetch(); };

  const controles = (
    <FiltroInterruptor titulo="Usuario" descripcion="Solo con usuario de Clave 10" valor={f.valores.usuario} onCambio={(x) => f.poner("usuario", x)} />
  );

  const cargando = empleadosQ.isLoading || sesionesQ.isLoading;
  const error = empleadosQ.error ?? sesionesQ.error;
  const vacio = (
    <div className="flex min-h-[240px] items-center justify-center border-t border-c10-line">
      <EstadoVacio
        tipo={tipoVacio({ error, filtrando: !!q.trim() || f.activos })}
        titulo={error || q.trim() || f.activos ? undefined : "Sin empleados activos"}
        texto={error || q.trim() || f.activos ? undefined : "Da de alta a tus empleados en Mi empresa › Empleados."}
        accion={error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={recargar}>Reintentar</Boton> : undefined}
      />
    </div>
  );

  const periodo = (
    <SelectorPeriodo
      anio={anio} anioActual={anioHoy} onAnio={(a) => { setColPop(null); setAnio(a); }}
      anios={ejercicios(anioHoy)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista
        titulo="Cumplimiento de sesiones"
        kpi={visibles.length}
        onRecargar={recargar}
        vista={<SelectorVista vista={null} deshabilitado />}
      >
        <FiltrosCabecera angosto vista="tabla" cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} />
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar empleado o CURP" className="w-[260px]" />
      </CabeceraLista>

      <ConFiltros conCabecera cuenta={f.cuenta} onLimpiar={f.limpiar} filtros={controles} vista="tabla" tope="96px">
        {cargando ? (
          <div className="flex min-h-[240px] items-center justify-center rounded-xl bg-c10-surface text-sm text-c10-meta ring-1 ring-c10-line">Cargando…</div>
        ) : !columnas.length && !error ? (
          <div className="rounded-xl bg-c10-surface ring-1 ring-c10-line">
            <div className="border-b border-c10-line px-4 py-3">{periodo}</div>
            <EstadoVacio
              tipo="sin-registros"
              titulo="Sin sesiones en el ejercicio"
              texto={`No hay sesiones programadas ${anio === anioHoy ? "este año" : `en el ejercicio ${anio}`}. Se programan en Configuración › Sesiones.`}
            />
          </div>
        ) : (
          <Matriz
            filas={error ? [] : filas} columnas={columnas} celda={celda} popover={popover} vacio={vacio} barra={periodo}
            etiquetaFila="Empleado" etiquetaPie="Asistencia por sesión" unidadPie="empleados"
            estadosChips={ESTADOS_SESIONES} nombreCsv={`cumplimiento_sesiones_${anio}`}
            onVer={(fila) => verEmpleado(fila.id)} tituloVer="Ver empleado"
            onFilaClick={(fila) => verEmpleado(fila.id)}
            onNotificar={notificar}
            notificable={(cs) => faltas(cs) > 0}
            textosCampana={{ activa: "Notificar sesiones con falta", inactiva: "Sin faltas" }}
            pagina={pagina} porPagina={porPagina}
            paginacion={(total, actual) => (
              <PiePaginacion
                total={total} pagina={actual} porPagina={porPagina} onPagina={setPagina}
                onPorPagina={(n) => { setPorPagina(n); setPagina(1); }}
              />
            )}
          />
        )}
      </ConFiltros>

      {colPop && contenidoSesion && <PopoverCelda pos={colPop} contenido={contenidoSesion} onCerrar={() => setColPop(null)} />}

      <PanelEmpleado abierto={abierto} onCerrar={() => setAbierto(null)} editable={editable} />
      <DetalleSesion id={sesionId} enTabla onCerrar={() => setSesionId(null)} />
    </div>
  );
}
