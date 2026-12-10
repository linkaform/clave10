"use client";
// MX-04 · Mi empresa › Cumplimiento › Empleados: matriz empleado × requerimiento de ámbito
// Persona sobre el motor F0-12, por ejercicio, con selección y notificar por fila sin modal.
// Es la pestaña lateral "Empleados" de Cumplimiento (diseño de Claude Design; la copia de
// lkf-claude aún la abre con un botón desde Empleados). Las celdas salen del motor de
// cumplimiento de ME-15 (list_cumplimiento, sujeto Persona), como pide contratos-001.
// "Ver Empleado" abre su detalle (ME-04) en Documentos y "Ver Documento" el panel del
// documento (F0-13), los dos sobre la matriz. Lógica en cumplimientoEmpleados.ts.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, RotateCw } from "lucide-react";
import { CabeceraLista } from "@/components/contratistas/CabeceraLista";
import {
  Boton, Buscador, EstadoVacio, PiePaginacion, POR_PAGINA, SelectorVista, avisar, tipoVacio,
} from "@/components/contratistas/ui";
import { ConFiltros, FiltroInterruptor, FiltrosCabecera, normal, useFiltros } from "@/components/contratistas/filtros";
import {
  ESTADOS, Matriz, SelectorPeriodo, estadosDe, type ContenidoPopover, type MatrizCelda, type MatrizColumna, type MatrizFila,
} from "@/components/contratistas/matriz";
import { PanelDocumento } from "@/components/contratistas/documento";
import { fmtFechaCorta } from "@/components/contratistas/documento/formato";
import { ejercicios } from "@/components/contratistas/empresa/cumplimiento";
import { CLAVE_REQUERIMIENTOS, todasLasPaginas } from "@/components/contratistas/requerimientos/requerimientos";
import { hoyISO } from "@/components/contratistas/relaciones/matrizContratistas";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { getDocumento, listCumplimiento, listDocumentos, listEmpleados, listRequerimientos } from "@/services/contratistas";
import { PanelEmpleado } from "./PanelEmpleado";
import { CLAVE_EMPLEADOS_EMPRESA } from "./empleados";
import type { EmpleadoAbierto } from "./DetalleEmpleado";
import {
  ESTADOS_EMPLEADOS, PENDIENTES, celdaEmpleado, clientesDe, documentoDe, fechaCarga, indiceCumplimiento, limiteDe,
  motivoRechazo, subidoPor, textoNotificado, tituloColumna, vencido, vigenciaRequerimiento,
} from "./cumplimientoEmpleados";

/** La misma llave que la lista de ME-03: comparten caché. */
const CLAVE_EMPLEADOS = CLAVE_EMPLEADOS_EMPRESA;
/** Bajo "empleados": se refresca cuando el detalle del empleado sube o cambia un documento. */
const CLAVE_DOCUMENTOS = ["contratistas", "empleados", "cumplimiento", "documentos"];

const pendientesDe = (cs: (MatrizCelda | undefined)[]) => cs.filter((c) => estadosDe(c).some((e) => PENDIENTES.has(e))).length;

export function CumplimientoEmpleados() {
  const qc = useQueryClient();
  const { editable: editableCtx } = useContratistasContexto();
  const hoy = hoyISO();
  const anioHoy = Number(hoy.slice(0, 4));
  const [anio, setAnio] = useState(anioHoy);

  const empleadosQ = useQuery({ queryKey: CLAVE_EMPLEADOS, queryFn: () => listEmpleados({ limit: 1000 }) });
  const cumQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", { sujeto_tipo: "Persona", anio }],
    queryFn: () => listCumplimiento({ sujeto_tipo: "Persona", anio }),
  });
  // Tipo, vigencia y descripción para encabezados y popover.
  const reqsQ = useQuery({
    queryKey: [...CLAVE_REQUERIMIENTOS, "persona"],
    queryFn: () => todasLasPaginas((offset, limit) => listRequerimientos({ ambito: "Persona", estatus: "Activo", offset, limit })),
  });
  // Folio, vigencia, carga y motivo del documento de cada celda.
  const docsQ = useQuery({
    queryKey: CLAVE_DOCUMENTOS,
    queryFn: () => todasLasPaginas((offset, limit) => listDocumentos({ dueno_tipo: "Persona", offset, limit })),
  });

  const [q, setQ] = useState("");
  const f = useFiltros({ usuario: false });
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState<number>(POR_PAGINA[0]);
  useEffect(() => setPagina(1), [q, f.valores.usuario, anio]);

  const [abierto, setAbierto] = useState<EmpleadoAbierto | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const docQ = useQuery({ queryKey: ["contratistas", "documento", docId], queryFn: () => getDocumento(docId!), enabled: !!docId });
  /** "Alerta enviada" en esta sesión. */
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set());

  const editable = editableCtx && empleadosQ.data?.editable !== false;
  const activos = useMemo(() => (empleadosQ.data?.items ?? []).filter((e) => e.estatus === "Activo"), [empleadosQ.data]);
  const porId = useMemo(() => new Map(activos.map((e) => [e.id, e])), [activos]);
  const indice = useMemo(() => indiceCumplimiento(cumQ.data ?? [], new Set(porId.keys())), [cumQ.data, porId]);
  const reqPorId = useMemo(() => new Map((reqsQ.data ?? []).map((r) => [r.id, r])), [reqsQ.data]);
  const docPorId = useMemo(() => new Map((docsQ.data ?? []).map((d) => [d.id, d])), [docsQ.data]);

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

  // Solo los requerimientos que el motor generó para mis empleados en el ejercicio.
  const columnas = useMemo<MatrizColumna[]>(
    () =>
      [...indice.requerimientos].map(([id, nombre]) => {
        const r = reqPorId.get(id);
        return { id, etiqueta: r?.nombre ?? nombre, titulo: r ? tituloColumna(r) : nombre };
      }),
    [indice, reqPorId],
  );

  const celda = useCallback(
    (fila: MatrizFila, c: MatrizColumna): MatrizCelda => celdaEmpleado(indice.filas(fila.id, c.id), c.etiqueta, hoy),
    [indice, hoy],
  );

  const verEmpleado = useCallback((id: string) => {
    const e = porId.get(id);
    if (e) setAbierto({ e, enTabla: true });
  }, [porId]);

  const popover = useCallback((fila: MatrizFila, c: MatrizColumna, m: MatrizCelda, cerrar: () => void): ContenidoPopover | null => {
    const r = reqPorId.get(c.id);
    const lista = indice.filas(fila.id, c.id);
    const verE = { etiqueta: "Ver Empleado", onClick: () => { cerrar(); verEmpleado(fila.id); } };
    const base = [
      ...(r ? [{ etiqueta: "Tipo", valor: r.tipo }, { etiqueta: "Vigencia", valor: vigenciaRequerimiento(r) }] : []),
      ...(clientesDe(lista) > 1 ? [{ etiqueta: "Lo exigen", valor: `${clientesDe(lista)} clientes` }] : []),
    ];
    if (!lista.length) {
      return { titulo: c.etiqueta, subtitulo: fila.nombre, campos: base, nota: "No le aplica por sus perfiles ni por sus contratos.", acciones: [verE] };
    }
    const id = documentoDe(lista);
    if (!id) {
      const limite = limiteDe(lista);
      return {
        titulo: c.etiqueta,
        subtitulo: fila.nombre,
        campos: [
          ...base,
          ...(limite ? [{ etiqueta: "Fecha límite", valor: fmtFechaCorta(limite), color: m.estado === "falta" ? ESTADOS.rech.texto : undefined }] : []),
        ],
        nota: "El empleado aún no tiene este documento en su expediente.",
        acciones: [verE],
      };
    }
    const d = docPorId.get(id);
    const verD = { etiqueta: "Ver Documento", primaria: true, onClick: () => { cerrar(); setDocId(id); } };
    if (!d) return { titulo: c.etiqueta, subtitulo: fila.nombre, campos: base, acciones: [verE, verD] };
    const motivo = estadosDe(m).includes("rech") ? motivoRechazo(d) : undefined;
    const pasada = vencido(d, hoy);
    return {
      titulo: c.etiqueta,
      subtitulo: fila.nombre,
      campos: [
        { etiqueta: "Documento", valor: `#${d.folio} · ${d.nombre}` },
        ...base,
        {
          etiqueta: "Vencimiento",
          valor: d.vigencia_fin ? `${pasada ? "Venció" : "Vence"} ${fmtFechaCorta(d.vigencia_fin)}` : "Sin vencimiento",
          color: pasada ? ESTADOS.rech.texto : undefined,
        },
        { etiqueta: "Fecha de carga", valor: fechaCarga(d) ? fmtFechaCorta(fechaCarga(d)) : "---" },
        { etiqueta: "Subido por", valor: subidoPor(d) ?? "---", color: subidoPor(d) ? undefined : "var(--c10-faint)" },
        ...(motivo ? [{ etiqueta: "Motivo de rechazo", valor: motivo, color: ESTADOS.rech.texto }] : []),
      ],
      acciones: [verE, verD],
    };
  }, [reqPorId, docPorId, indice, hoy, verEmpleado]);

  // Sin modal (MX-03 es el de correo y portal): marca "Alerta enviada" y avisa, por fila o
  // a los seleccionados.
  // TODO(MX-04): el back todavía no envía el aviso al empleado; la ficha deja fuera su contenido.
  const notificar = useCallback((ids: string[]) => {
    const avisados = ids.flatMap((id) => {
      const e = porId.get(id);
      if (!e) return [];
      const n = pendientesDe(columnas.map((c) => celdaEmpleado(indice.filas(id, c.id), c.etiqueta, hoy)));
      return n ? [{ e, n }] : [];
    });
    if (!avisados.length) return;
    setEnviadas((s) => new Set([...s, ...avisados.map((x) => x.e.id)]));
    avisar(
      avisados.length === 1 ? textoNotificado(avisados[0].e.nombre, avisados[0].n) : `Se notificó a ${avisados.length} empleados`,
      "exito",
    );
  }, [porId, columnas, indice, hoy]);

  const recargar = () => { empleadosQ.refetch(); cumQ.refetch(); reqsQ.refetch(); docsQ.refetch(); };
  const refrescarDocs = () => {
    qc.invalidateQueries({ queryKey: ["contratistas", "empleados"] });
    qc.invalidateQueries({ queryKey: ["contratistas", "cumplimiento"] });
  };

  const controles = (
    <FiltroInterruptor titulo="Usuario" descripcion="Solo con usuario de Clave 10" valor={f.valores.usuario} onCambio={(x) => f.poner("usuario", x)} />
  );

  const cargando = empleadosQ.isLoading || cumQ.isLoading;
  const error = empleadosQ.error ?? cumQ.error;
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

  // Como en ME-07 (Claude Design): el ejercicio va dentro de la tarjeta, a la izquierda de los chips.
  const periodo = (
    <SelectorPeriodo
      anio={anio} anioActual={anioHoy} onAnio={setAnio}
      anios={ejercicios(anioHoy).filter((a) => a <= anioHoy)}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <CabeceraLista
        titulo="Cumplimiento de empleados"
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
              titulo="Sin requerimientos para tus empleados"
              texto={`En ${anio === anioHoy ? "este año" : `el ejercicio ${anio}`} ningún cliente les exige requerimientos de personas, ni por perfil ni por contrato.`}
            />
          </div>
        ) : (
          <Matriz
            filas={error ? [] : filas} columnas={columnas} celda={celda} popover={popover} vacio={vacio} barra={periodo}
            etiquetaFila="Empleado" etiquetaPie="Cumplimiento por requerimiento" unidadPie="empleados"
            estadosChips={ESTADOS_EMPLEADOS} nombreCsv="cumplimiento_empleados"
            onVer={(fila) => verEmpleado(fila.id)} tituloVer="Ver empleado"
            onFilaClick={(fila) => verEmpleado(fila.id)}
            onNotificar={notificar}
            notificable={(cs) => pendientesDe(cs) > 0}
            textosCampana={{ activa: "Notificar documentos pendientes", inactiva: "Sin pendientes" }}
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

      <PanelEmpleado abierto={abierto} onCerrar={() => setAbierto(null)} editable={editable} tabInicial="documentos" />
      <PanelDocumento
        abierto={!!docId} documento={docQ.data ?? null} cargando={docQ.isLoading} soloLectura={!editable}
        onCerrar={() => setDocId(null)}
        onCambio={(d) => { qc.setQueryData(["contratistas", "documento", d.id], d); refrescarDocs(); }}
      />
    </div>
  );
}
