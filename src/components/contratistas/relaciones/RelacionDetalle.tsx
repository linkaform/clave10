"use client";
// R-05 · Detalle de un cliente/contratista: lo de Mi empresa sin Ubicaciones y en
// solo lectura. Generales con solo el representante legal y, del lado contratista,
// panel lateral "Cumplimiento documental" con sus pendientes y "Enviar Notificación"
// (F0-15 + MX-03). En Clientes no hay acciones de cumplimiento.
// Ficha: lkf-claude, contratistas_r05_relaciones_detalle.md.
// Diseño: plataforma.dc.html, empModeCtrD (~2440), empIsGen (~2457), pendAny (~2546)
// y ctrDPend (~5696). Datos: R-01 (get_relacion), ME-01 (get_empresa),
// ME-15 (list_cumplimiento) y MX-03 (get_incumplimientos, notificar_incumplimientos).
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, ChevronLeft, ChevronRight, FolderCheck } from "lucide-react";
import { Boton, BotonIcono, CLASE_CHIP } from "@/components/contratistas/ui";
import { ModalNotificar, descripcionNotificar } from "@/components/contratistas/ligar";
import { fmtFechaHora } from "@/components/contratistas/documento/formato";
import { DocumentosEmpresa } from "@/components/contratistas/empresa/DocumentosEmpresa";
import { GeneralesEmpresa } from "@/components/contratistas/empresa/GeneralesEmpresa";
import { Cargando } from "@/components/contratistas/empresa/piezas";
import { useContratistasContexto } from "@/hooks/Contratistas/useContratistasContexto";
import { hrefPestana } from "@/lib/contratistas/contexto";
import { cn } from "@/lib/utils";
import { getEmpresa, getIncumplimientos, listCumplimiento, notificarIncumplimientos } from "@/services/contratistas";
import type { Empresa, Relacion } from "@/types/contratistas";
import { ConexionCuenta } from "./ConexionCuenta";
import { estadoPendiente, totalIncumplimientos, tramosCumplimiento, type TramoCumplimiento } from "./relacionDetalle";
import { semaforo } from "@/mappers/contratistas.mapper";

// Escala única de cumplimiento (≥ 90 verde, 51–89 ámbar, ≤ 50 rojo).
const COLOR_SEMAFORO = { verde: "text-green-700", ambar: "text-amber-700", rojo: "text-red-600" } as const;

/* ---------------------------------------------------------------- Generales */

export function RelacionGenerales() {
  const { contraparte, relacion, etiquetas } = useContratistasContexto();
  const pathname = usePathname();
  const router = useRouter();
  const [railCerrado, setRailCerrado] = useState(false);

  const empresaQ = useQuery<Empresa>({
    queryKey: ["contratistas", "empresa", contraparte?.id],
    queryFn: () => getEmpresa(contraparte!.id),
    enabled: !!contraparte,
    staleTime: 5 * 60 * 1000,
  });

  // El panel de cumplimiento es solo del lado contratista (ctrDPend no revisa ctrKind; la tarea lo pide así).
  const conRail = !etiquetas.cli && !!relacion;
  const generales = (
    <div className="flex flex-col gap-4">
      {relacion && <ConexionCuenta relacion={relacion} deCliente={etiquetas.cli} />}
      <GeneralesEmpresa
        empresa={empresaQ.data}
        cargando={empresaQ.isLoading || !contraparte}
        soloRepresentante
        onVerEmpleados={() => router.push(hrefPestana(pathname, "empleados"), { scroll: false })}
      />
    </div>
  );

  if (empresaQ.error) {
    return (
      <div className="rounded-xl bg-red-50 p-6 text-sm text-red-700 ring-1 ring-red-200">
        No se pudieron cargar los datos del {etiquetas.kSgL}: {empresaQ.error.message}
      </div>
    );
  }
  if (!conRail) return generales;

  return (
    <div
      className={cn(
        "grid items-start gap-4",
        railCerrado ? "min-[1100px]:grid-cols-[minmax(0,1fr)_56px]" : "min-[1100px]:grid-cols-[minmax(0,1fr)_360px]",
      )}
    >
      {/* En < 1100 px el rail sube arriba, como en el detalle del contrato. */}
      <div className="order-2 min-w-0 min-[1100px]:order-1">{generales}</div>
      {railCerrado ? (
        <RailCerrado pct={relacion.cumplimiento_pct} onAbrir={() => setRailCerrado(false)} />
      ) : (
        <RailCumplimiento relacion={relacion} onCerrar={() => setRailCerrado(true)} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Documentos */

/** ME-06 con los documentos de la contraparte, en solo lectura. */
export function RelacionDocumentos() {
  const { contraparte } = useContratistasContexto();
  if (!contraparte) return null;
  return <DocumentosEmpresa dueno={contraparte} soloLectura />;
}

/* ---------------------------------------------------------------- Panel lateral */

const pct0 = (n: number | null | undefined) => Math.max(0, Math.min(100, Math.round(n ?? 0)));
/** null = sin requerimientos que apliquen: "—" en vez de un 100% que no dice nada. */
const txtPct = (n: number | null | undefined) => (n == null ? "—" : `${pct0(n)}%`);

export function Dona({ tramos }: { tramos: TramoCumplimiento[] }) {
  const R = 42;
  const C = 2 * Math.PI * R;
  const largo = tramos.length ? C / tramos.length : C;
  return (
    <svg viewBox="0 0 100 100" width={112} height={112} className="-rotate-90" aria-hidden>
      <circle cx={50} cy={50} r={R} fill="none" stroke="var(--c10-sunken)" strokeWidth={12} />
      {tramos.map((t, i) => {
        const lleno = Math.max(0, (largo - 2) * (t.total ? t.ok / t.total : 0));
        return (
          <circle
            key={t.k} cx={50} cy={50} r={R} fill="none" stroke={t.color} strokeWidth={12}
            strokeDasharray={`${lleno.toFixed(2)} ${(C - lleno).toFixed(2)}`} strokeDashoffset={(-largo * i).toFixed(2)}
          >
            <title>{t.titulo}</title>
          </circle>
        );
      })}
    </svg>
  );
}

function RailCumplimiento({ relacion, onCerrar }: { relacion: Relacion; onCerrar: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const [notificar, setNotificar] = useState(false);

  const filasQ = useQuery({
    queryKey: ["contratistas", "cumplimiento", "relacion", relacion.id],
    queryFn: () => listCumplimiento({ relacion_id: relacion.id }),
  });
  const incQ = useQuery({
    queryKey: ["contratistas", "incumplimientos", relacion.id],
    queryFn: () => getIncumplimientos([relacion.id]),
  });

  const tramos = tramosCumplimiento(filasQ.data ?? []);
  const pct = relacion.cumplimiento_pct;
  const destino = incQ.data?.items[0];
  const pendientes = destino?.incumplimientos ?? [];
  const total = totalIncumplimientos(pendientes);
  const activa = relacion.estatus === "Activo";
  const irACumplimiento = () => router.push(hrefPestana(pathname, "cumplimiento"), { scroll: false });

  const enviar = async (motivo: string) => {
    await notificarIncumplimientos([relacion.id], motivo);
    qc.invalidateQueries({ queryKey: ["contratistas", "relacion", relacion.id] });
    qc.invalidateQueries({ queryKey: ["contratistas", "incumplimientos", relacion.id] });
    qc.invalidateQueries({ queryKey: ["contratistas", "relaciones"] });
  };

  return (
    <aside
      className={cn(
        "order-1 flex min-w-0 flex-col overflow-hidden rounded-xl bg-c10-surface shadow-[0_0_0_1px_var(--c10-line-card)] min-[1100px]:order-2",
        "min-[1100px]:sticky min-[1100px]:top-[calc(var(--c10-header-h,65px)+112px)] min-[1100px]:max-h-[calc(100vh-var(--c10-header-h,65px)-136px)]",
      )}
    >
      <div
        role="button" tabIndex={0} title="Ver cumplimiento" onClick={irACumplimiento}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          irACumplimiento();
        }}
        className="flex cursor-pointer flex-col gap-4 border-b border-c10-sunken p-5 transition-colors hover:bg-c10-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="m-0 text-sm font-semibold text-c10-title">Cumplimiento documental</h3>
          <span onClick={(e) => e.stopPropagation()}>
            <BotonIcono titulo="Colapsar" icono={<ChevronRight className="max-[1099px]:rotate-[-90deg]" />} onClick={onCerrar} />
          </span>
        </div>
        <div className="flex items-center gap-5">
          <div className="relative flex shrink-0 items-center justify-center">
            <Dona tramos={tramos} />
            <span className="absolute flex flex-col items-center">
              <span className="text-[10px] font-semibold uppercase tracking-[.04em] text-c10-meta">Cumplimiento</span>
              <span className={cn("text-xl font-semibold tabular-nums", pct == null ? "text-c10-title" : COLOR_SEMAFORO[semaforo(pct)])}>{txtPct(pct)}</span>
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {filasQ.isLoading ? (
              <Cargando />
            ) : tramos.length ? (
              tramos.map((t) => (
                <div key={t.k} className="flex items-center gap-2 text-sm" title={t.titulo}>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                  <span className="flex-1 text-c10-label">{t.k}</span>
                  <span className="font-semibold tabular-nums text-c10-title">{t.pct}%</span>
                </div>
              ))
            ) : (
              <span className="text-sm text-c10-meta">Sin requerimientos asignados.</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5 max-[1099px]:max-h-[420px]">
        {incQ.isLoading ? (
          <Cargando />
        ) : incQ.error ? (
          <span className="text-sm text-red-600">No se pudieron cargar los pendientes.</span>
        ) : pendientes.length ? (
          <>
            <div className="flex items-center gap-2">
              <h3 className="m-0 text-sm font-semibold text-c10-title">Documentos pendientes</h3>
              <span className={cn(CLASE_CHIP, "bg-red-100 tabular-nums text-red-700")}>{pendientes.length}</span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {pendientes.map((p) => (
                <li key={p.requerimiento.id} className="flex flex-col gap-0.5 rounded-lg bg-c10-panel px-3 py-2">
                  <span className="text-sm font-medium text-c10-title">{p.requerimiento.nombre}</span>
                  <span className="text-xs text-red-600">{estadoPendiente(p)}</span>
                </li>
              ))}
            </ul>
            <Boton
              icono={<Bell />} onClick={() => setNotificar(true)} disabled={!activa}
              title={activa ? undefined : "La relación con este contratista está inactiva"}
            >
              Enviar Notificación
            </Boton>
            {relacion.ultima_notificacion && (
              <span className="text-xs tabular-nums text-c10-faint">
                Última alerta: {fmtFechaHora(relacion.ultima_notificacion.fecha)} · {relacion.ultima_notificacion.autor}
              </span>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-green-100 text-green-700 [&_svg]:size-5" aria-hidden>
              <FolderCheck />
            </span>
            <span className="text-sm font-semibold text-c10-title">Expediente completo</span>
            <span className="text-xs leading-normal text-c10-meta [text-wrap:pretty]">
              Si vence un documento o se asigna un empleado nuevo, los pendientes aparecerán aquí otra vez.
            </span>
          </div>
        )}
      </div>

      {destino && (
        <ModalNotificar
          abierto={notificar}
          onCerrar={() => setNotificar(false)}
          descripcion={descripcionNotificar({
            cuantos: 1,
            documento: pendientes.length === 1 ? pendientes[0].requerimiento.nombre : `${pendientes.length} documentos pendientes`,
          })}
          destinatarios={[
            {
              id: relacion.id,
              razonSocial: destino.contratista.razon_social,
              representante: destino.destinatario?.nombre ?? "Sin correo registrado",
              correo: destino.destinatario?.email ?? "solo aviso en el portal",
              incumplimientos: total,
            },
          ]}
          motivoInicial={destino.mensaje_sugerido}
          onEnviar={enviar}
        />
      )}
    </aside>
  );
}

/** Rail colapsado: tira de 56 px (horizontal en < 1100 px) con el % y la flecha para abrir. */
export function RailCerrado({ pct, onAbrir }: { pct: number | null; onAbrir: () => void }) {
  return (
    <button
      type="button" onClick={onAbrir} title="Ver cumplimiento documental" aria-label="Ver cumplimiento documental"
      className={cn(
        "order-1 flex items-center gap-3 rounded-xl bg-c10-surface px-4 py-3 text-c10-label shadow-[0_0_0_1px_var(--c10-line-card)] transition-colors hover:text-c10-acc min-[1100px]:order-2",
        "min-[1100px]:sticky min-[1100px]:top-[calc(var(--c10-header-h,65px)+112px)] min-[1100px]:flex-col min-[1100px]:px-0 min-[1100px]:py-3.5",
      )}
    >
      <span className="text-sm font-semibold tabular-nums text-c10-title">{txtPct(pct)}</span>
      <span className="text-xs font-medium min-[1100px]:[writing-mode:vertical-rl]">Cumplimiento</span>
      <span className="ml-auto flex [&_svg]:size-4 min-[1100px]:ml-0 min-[1100px]:mt-auto">
        <ChevronDown className="min-[1100px]:hidden" />
        <ChevronLeft className="max-[1099px]:hidden" />
      </span>
    </button>
  );
}
