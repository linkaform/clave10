"use client";
// Configuraciones → Revisión con IA: qué revisa la IA en cada requerimiento de tipo Documento.
// Back: list_requerimientos, save_revision_ia y probar_revision_ia (configuracion_sdk.py).
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Loader2, Pencil, RotateCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Boton, BotonIcono, Buscador, ChipEstado, ChipKpi, EstadoVacio, ModalConfirmar, Paginacion, Tabla, avisar, tipoVacio, useTabla, type Tono,
} from "@/components/contratistas/ui";
import { PANEL_OJO, PanelDetalle } from "@/components/contratistas/panel";
import { coincide } from "@/components/contratistas/filtros";
import { ChipAmbito } from "@/components/contratistas/ligar";
import { CLAVE_LISTA, CLAVE_REQUERIMIENTOS, criterio, todasLasPaginas, type CriterioEd } from "@/components/contratistas/requerimientos/requerimientos";
import { listRequerimientos, saveRevisionIa } from "@/services/contratistas";
import type { Requerimiento } from "@/types/contratistas";
import { BloqueRevisionIa } from "./BloqueRevisionIa";
import { compararNombre } from "@/lib/contratistas/matriz";
import { origenDe, type Origen } from "./revisionIa";

const TONO_ORIGEN: Record<Origen, Tono> = { Sugerido: "neutral", Personalizado: "success", "Solo lo básico": "warning" };

const origenReq = (r: Requerimiento) => origenDe(r.nombre, r.criterios, r.prompt_ia);

export function RevisionDocumentos() {
  const reqsQ = useQuery({
    queryKey: CLAVE_LISTA,
    queryFn: () => todasLasPaginas((offset, limit) => listRequerimientos({ estatus: "Activo", offset, limit })),
  });
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null);
  const [sucio, setSucio] = useState(false);
  /** A dónde iba con cambios sin guardar (id: null = cerrar). */
  const [salida, setSalida] = useState<{ id: string | null } | null>(null);

  const ir = (id: string | null) => {
    if (id === abierto) return;
    if (sucio) return setSalida({ id });
    setAbierto(id);
  };

  const docs = useMemo(() => (reqsQ.data ?? []).filter((r) => r.tipo === "Documento" && r.estatus !== "Inactivo"), [reqsQ.data]);
  const datos = useMemo(() => docs.filter((r) => coincide(q, r.nombre, r.criterios.join(" "), r.prompt_ia)).sort((a, b) => compararNombre(a.nombre, b.nombre)), [docs, q]);

  const columnas = useMemo<ColumnDef<Requerimiento, unknown>[]>(
    () => [
      {
        id: "nombre", header: "Documento", accessorFn: (r) => r.nombre, meta: { principal: true },
        cell: ({ row: { original: r } }) => <span className="font-semibold leading-snug text-c10-title [text-wrap:pretty]">{r.nombre}</span>,
      },
      { id: "ambito", header: "Ámbito", enableSorting: false, meta: { minimo: 128 }, cell: ({ row }) => <ChipAmbito ambito={row.original.ambito} /> },
      {
        id: "criterios", header: "Qué pide tu empresa", enableSorting: false, meta: { minimo: 380 },
        cell: ({ row: { original: r } }) => {
          const texto = [...r.criterios, r.prompt_ia && "Con prompt"].filter(Boolean).join(" · ");
          return (
            <span className={cn("line-clamp-2 text-[13px] leading-[1.45]", texto ? "text-c10-secondary" : "text-c10-faint")} title={r.criterios.join("\n")}>
              {texto || "Nada adicional"}
            </span>
          );
        },
      },
      {
        id: "origen", header: "Criterios", enableSorting: false, meta: { minimo: 150 },
        cell: ({ row }) => <ChipEstado texto={origenReq(row.original)} tono={TONO_ORIGEN[origenReq(row.original)]} />,
      },
    ],
    [],
  );
  const tabla = useTabla({ datos, columnas, getId: (r) => r.id });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-c10-title">
            Qué revisa la IA en cada documento <ChipKpi n={datos.length} singular="documento" />
          </h2>
          <p className="text-sm text-c10-meta">Además de lo básico, dile a la IA qué necesita tu empresa de cada documento.</p>
        </div>
        <Buscador value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar documento o criterio" className="w-[280px]" />
      </div>

      <Tabla
        tabla={tabla} fijarPrincipal claveAncho="config-revision-ia" cargando={reqsQ.isLoading} nombreFila={(r) => r.nombre} filaActiva={abierto}
        vacio={(
          <EstadoVacio
            tipo={tipoVacio({ error: reqsQ.error, filtrando: !!q.trim() })}
            accion={reqsQ.error ? <Boton variante="contorno" tam="sm" icono={<RotateCw />} onClick={() => reqsQ.refetch()}>Reintentar</Boton> : undefined}
          />
        )}
        acciones={(r) => (
          <BotonIcono titulo="Configurar revisión" icono={<Pencil />} enTabla onClick={() => ir(abierto === r.id ? null : r.id)} {...PANEL_OJO} />
        )}
      />
      <Paginacion tabla={tabla} />

      <PanelRevision key={abierto ?? "cerrado"} r={docs.find((r) => r.id === abierto)} onCerrar={() => ir(null)} onSucio={setSucio} />

      <ModalConfirmar
        abierto={!!salida} onCancelar={() => setSalida(null)} titulo="¿Salir sin guardar?" etiqueta="Salir sin guardar" peligro icono={<TriangleAlert />}
        descripcion="Los cambios en los criterios y el prompt de este documento se van a perder."
        onConfirmar={() => {
          setSucio(false);
          setAbierto(salida?.id ?? null);
          setSalida(null);
        }}
      />
    </section>
  );
}

function PanelRevision({ r, onCerrar, onSucio }: { r?: Requerimiento; onCerrar: () => void; onSucio: (s: boolean) => void }) {
  const qc = useQueryClient();
  const [lista, setLista] = useState<CriterioEd[]>(() => (r?.criterios ?? []).map(criterio));
  const [prompt, setPrompt] = useState(r?.prompt_ia);
  const [guardado, setGuardado] = useState(() => ({ criterios: r?.criterios ?? [], prompt: r?.prompt_ia ?? "" }));

  const cambio = (l: CriterioEd[], p: string | undefined, base = guardado) =>
    JSON.stringify(l.map((c) => c.texto)) !== JSON.stringify(base.criterios) || (p ?? "").trim() !== base.prompt;
  const sucio = cambio(lista, prompt);
  const origen = r && origenDe(r.nombre, lista.map((c) => c.texto), prompt);

  const guardar = useMutation({
    mutationFn: () => saveRevisionIa(r!.id, lista.map((c) => c.texto), (prompt ?? "").trim()),
    onSuccess: (nuevo) => {
      const base = { criterios: nuevo.criterios, prompt: nuevo.prompt_ia ?? "" };
      setGuardado(base);
      onSucio(cambio(lista, prompt, base));
      qc.setQueryData<Requerimiento[]>(CLAVE_LISTA, (xs) => xs?.map((x) => (x.id === nuevo.id ? nuevo : x)));
      qc.invalidateQueries({ queryKey: CLAVE_REQUERIMIENTOS });
      avisar("Se guardó la revisión con IA");
    },
    onError: (e: Error) => avisar(e.message || "No se pudo guardar", "error"),
  });

  return (
    <PanelDetalle
      abierto={!!r} onCerrar={onCerrar} enTabla etiqueta="Revisión con IA del documento" titulo={r?.nombre ?? ""}
      chips={r && origen && <><ChipAmbito ambito={r.ambito} /><ChipEstado texto={origen} tono={TONO_ORIGEN[origen]} /></>}
      accionPrincipal={r?.prompt_ia !== undefined && (
        <Boton disabled={!sucio || guardar.isPending} icono={guardar.isPending ? <Loader2 className="animate-spin" /> : undefined} onClick={() => guardar.mutate()}>
          Guardar
        </Boton>
      )}
    >
      {r && (
        <BloqueRevisionIa
          nombre={r.nombre} ambito={r.ambito} requerimientoId={r.id} criterios={lista} prompt={prompt}
          onCriterios={(l) => { setLista(l); onSucio(cambio(l, prompt)); }}
          onPrompt={(p) => { setPrompt(p); onSucio(cambio(lista, p)); }}
        />
      )}
    </PanelDetalle>
  );
}
