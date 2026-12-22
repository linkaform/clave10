"use client";

import * as React from "react";
import { ExternalLink, Loader2, Pencil, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ResizableLogSheet } from "@/components/ScriptLogs/ResizableLogSheet";
import { CopyableId } from "@/components/ScriptLogs/CopyableId";
import {
  DetailField,
  DetailPanelHeader,
  DetailSection,
  DetailTabs,
} from "@/components/common/DetailPanel";
import { formatDate } from "@/components/ScriptLogs/ScriptLogsTable";
import { Imagen } from "@/components/upload-Image";
import { EvidenciaCaptura } from "@/components/incidencias/evidencia-captura";
import { TareaComment, TareaRow } from "@/lib/tareas-sdk";
import {
  TareaWrite,
  useAddTareaComment,
  useResumeTarea,
  useStartTarea,
  useTarea,
  useTareaOptions,
} from "@/hooks/Operaciones/useTareas";
import {
  TareaOverdueBadge,
  TareaPriorityBadge,
  TareaStatusBadge,
  TareaTypeBadge,
  formatDateTime,
  formatDay,
  formatDueDate,
  formatPausa,
} from "./tareas-columns";
import { TareaMedia, fromImagen } from "./tarea-media";
import { DatosDeLaSolicitud } from "./CamposExtra";
import { Historial, fechaCorta, labelOf } from "./TareaHistorial";
import {
  CompletarDialog,
  DescartarDialog,
  PausarDialog,
  ReasignarDialog,
} from "./TareaDialogs";

const RECORD_URL = "https://app.linkaform.com/#/records/detail/";

const ORIGIN_LABELS: Record<string, string> = {
  manual: "Manual",
  ticket: "Ticket",
  orden_servicio: "Orden de servicio",
  accion_correctiva: "Acción correctiva",
};

type Tab = "datos" | "historial";

/** Acciones que abren un diálogo porque piden datos. */
type DialogKey = "reassign" | "pause" | "complete" | "discard";

// Lo común de las mutaciones de estatus que no piden datos (useStartTarea y useResumeTarea):
// se les manda la tarea y la versión que se leyó.
type TareaMutation = {
  isPending: boolean;
  mutate: (
    vars: TareaWrite,
    options: { onSuccess: () => void; onError: (e: Error) => void },
  ) => void;
};

// ---- Comentarios de usuario ----

function CommentItem({ comment }: { comment: TareaComment }) {
  return (
    <li className="rounded-md border border-slate-200 bg-white px-3 py-2 space-y-2">
      {comment.text && (
        <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">{comment.text}</p>
      )}
      <TareaMedia photos={comment.photos} files={comment.files} compact />
      <p className="text-[11px] text-slate-400">
        {[comment.author, fechaCorta(comment.date)].filter(Boolean).join(" · ")}
      </p>
    </li>
  );
}

// ---- Panel ----

interface Props {
  row: TareaRow | null;
  onOpenChange: (open: boolean) => void;
  /** Abre el formulario de edición de la tarea. */
  onEdit: (id: string) => void;
}

export function TareaPanel({ row, onOpenChange, onEdit }: Props) {
  const detail = useTarea(row?.id ?? null);
  const { data: options } = useTareaOptions();
  const start = useStartTarea();
  const resume = useResumeTarea();
  const addComment = useAddTareaComment();
  const [tab, setTab] = React.useState<Tab>("datos");
  const [dialog, setDialog] = React.useState<DialogKey | null>(null);
  const [comment, setComment] = React.useState("");
  const [commentPhotos, setCommentPhotos] = React.useState<Imagen[]>([]);
  const [commentFiles, setCommentFiles] = React.useState<Imagen[]>([]);

  const resetComment = () => {
    setComment("");
    setCommentPhotos([]);
    setCommentFiles([]);
  };

  React.useEffect(() => {
    resetComment();
    setTab("datos");
    setDialog(null);
  }, [row?.id]);

  // El detalle trae el registro fresco; mientras llega se usa la fila de la lista.
  const tarea = detail.data ?? null;
  const base = tarea ?? row;
  const userComments = (tarea?.comments ?? []).filter((c) => !c.system);
  const hasCommentContent =
    !!comment.trim() || commentPhotos.some((f) => f.file_url) || commentFiles.some((f) => f.file_url);

  // Los botones salen de lo que permite `can` (lo calcula el backend). Iniciar y Reanudar no piden
  // datos y corren directo; Pausar, Completar, Descartar y Reasignar abren su diálogo.
  const simpleActions = [
    { can: tarea?.can.start, label: "Iniciar", ok: "Tarea iniciada", fail: "No se pudo iniciar la tarea", mutation: start },
    { can: tarea?.can.resume, label: "Reanudar", ok: "Tarea reanudada", fail: "No se pudo reanudar la tarea", mutation: resume },
  ];
  const busy = simpleActions.some((a) => a.mutation.isPending);

  // Toda escritura manda la versión (`updated_at`) que se leyó: si alguien más cambió la
  // tarea el backend responde 409 y el panel se refresca solo.
  const runAction = (a: (typeof simpleActions)[number]) => {
    if (!tarea) return;
    (a.mutation as TareaMutation).mutate(
      { id: tarea.id, updatedAt: tarea.updated_at },
      {
        onSuccess: () => toast.success(a.ok),
        onError: (e) => toast.error(e.message || a.fail),
      },
    );
  };

  const onAddComment = () => {
    if (!tarea || !hasCommentContent) return;
    addComment.mutate(
      {
        id: tarea.id,
        updatedAt: tarea.updated_at,
        text: comment.trim(),
        photos: fromImagen(commentPhotos),
        files: fromImagen(commentFiles),
      },
      {
        onSuccess: resetComment,
        onError: (e) => toast.error((e as Error).message || "No se pudo agregar el comentario"),
      },
    );
  };

  // Una solicitud (spec 013) se lee con sus datos propios y su informe de cierre; los nombres cambian
  // un poco para quien la pidió: Solicitante y Oficina.
  const typeOption = options?.types.find((x) => x.value === base?.type);
  const isRequest = !!typeOption?.request;
  const showOrigin = !!tarea && (tarea.origin_type !== "manual" || !!tarea.origin_id);
  // Motivo y próxima revisión de la pausa: la actual si está En espera, si no la última.
  const pausa = tarea?.wait_reason
    ? [
        labelOf(options?.wait_reasons, tarea.wait_reason),
        tarea.next_review && `próxima revisión ${formatDay(tarea.next_review)}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  // Lo común de los cuatro diálogos de acción.
  const dialogProps = (key: DialogKey) => ({
    tarea: base as TareaRow,
    updatedAt: tarea?.updated_at,
    open: dialog === key,
    onOpenChange: (open: boolean) => setDialog(open ? key : null),
  });

  return (
    <ResizableLogSheet
      open={!!row}
      onOpenChange={onOpenChange}
      title={isRequest ? "Detalle de la solicitud" : "Detalle de la tarea"}
      keepOpenSelector="[data-tarea-eye]"
    >
      {base && (
        <div className="flex flex-col h-full">
          <DetailPanelHeader
            title={base.title || base.folio}
            subtitle={[base.folio && `Folio ${base.folio}`, base.created_at && formatDate(base.created_at)]
              .filter(Boolean)
              .join(" · ")}
            ids={<CopyableId id={base.id} />}
            badges={
              <>
                <TareaStatusBadge status={base.status} />
                <TareaPriorityBadge priority={base.priority} />
                {base.overdue && <TareaOverdueBadge />}
              </>
            }
            actions={
              <>
                {(!tarea || tarea.can.edit) && (
                  <Button size="sm" variant="outline" data-tarea-eye onClick={() => onEdit(base.id)}>
                    <Pencil size={14} className="mr-1" /> Editar
                  </Button>
                )}
                {tarea?.can.reassign && (
                  <Button size="sm" variant="outline" onClick={() => setDialog("reassign")}>
                    <UserRound size={14} className="mr-1" /> Reasignar
                  </Button>
                )}
                {simpleActions
                  .filter((a) => a.can)
                  .map((a) => (
                    <Button
                      key={a.label}
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => runAction(a)}
                    >
                      {a.mutation.isPending && <Loader2 size={14} className="mr-1 animate-spin" />}
                      {a.label}
                    </Button>
                  ))}
                {tarea?.can.pause && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setDialog("pause")}>
                    Pausar
                  </Button>
                )}
                {tarea?.can.complete && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setDialog("complete")}>
                    Completar
                  </Button>
                )}
                {tarea?.can.discard && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                    disabled={busy}
                    onClick={() => setDialog("discard")}
                  >
                    Descartar
                  </Button>
                )}
                <Button size="sm" variant="outline" asChild>
                  <a href={`${RECORD_URL}${base.id}`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={14} className="mr-1" /> Ver registro
                  </a>
                </Button>
              </>
            }
            tabs={
              <DetailTabs<Tab>
                tabs={[
                  { key: "datos", label: "Datos" },
                  { key: "historial", label: "Historial" },
                ]}
                value={tab}
                onChange={setTab}
              />
            }
          />

          <div className="flex-1 overflow-auto p-4 space-y-4 bg-slate-100">
            {detail.error && <p className="text-sm text-red-500">{(detail.error as Error).message}</p>}

            {tab === "historial" ? (
              tarea ? (
                <Historial tarea={tarea} />
              ) : (
                <p className="text-sm text-slate-500">Cargando historial...</p>
              )
            ) : (
              <>
                <DetailSection title={isRequest ? "Datos de la solicitud" : "Datos de la tarea"}>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <DetailField label="Responsable" value={base.responsible?.name} />
                    <DetailField label={isRequest ? "Solicitante" : "Creador"} value={base.created_by?.name} />
                    <DetailField label="Tipo" value={<TareaTypeBadge type={base.type} />} />
                    {!isRequest && <DetailField label="Especialidad" value={base.specialty} />}
                    <DetailField label={isRequest ? "Oficina" : "Ubicación"} value={base.location} />
                    <DetailField label="Área" value={base.area} />
                    {isRequest && (
                      <DatosDeLaSolicitud
                        fields={typeOption?.fields ?? []}
                        states={options?.states ?? []}
                        extra={base.extra}
                      />
                    )}
                    <DetailField
                      label="Descripción"
                      className="sm:col-span-2 whitespace-pre-wrap"
                      value={tarea?.description}
                    />
                    {!isRequest && (
                      <DetailField
                        label="Causa raíz"
                        className="sm:col-span-2 whitespace-pre-wrap"
                        value={tarea?.root_cause}
                      />
                    )}
                    {showOrigin && (
                      <DetailField
                        label="Origen"
                        className="sm:col-span-2"
                        value={[ORIGIN_LABELS[tarea!.origin_type] ?? tarea!.origin_type, tarea!.origin_id]
                          .filter(Boolean)
                          .join(" · ")}
                      />
                    )}
                  </dl>
                </DetailSection>

                <DetailSection title="Tiempos">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <DetailField label="Fecha compromiso" value={formatDueDate(base.due_date)} />
                    <DetailField label="Tomada en" value={formatDateTime(tarea?.taken_at)} />
                    {tarea?.paused_since && (
                      <DetailField label="En espera desde" value={formatDateTime(tarea.paused_since)} />
                    )}
                    <DetailField
                      label="Tiempo pausado"
                      value={tarea ? (tarea.paused_seconds ? formatPausa(tarea.paused_seconds) : "Sin pausas") : ""}
                    />
                    {pausa && (
                      <DetailField
                        label={tarea?.status === "en_espera" ? "Motivo de espera" : "Última pausa"}
                        className="sm:col-span-2"
                        value={pausa}
                      />
                    )}
                    <DetailField label="Fecha cierre" value={formatDateTime(tarea?.closed_at)} />
                  </dl>
                </DetailSection>

                {tarea?.discard_reason && (
                  <DetailSection title="Descarte">
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <DetailField
                        label="Motivo"
                        className="sm:col-span-2"
                        value={labelOf(options?.discard_reasons, tarea.discard_reason)}
                      />
                      <DetailField
                        label="Justificación"
                        className="sm:col-span-2 whitespace-pre-wrap"
                        value={tarea.discard_justification}
                      />
                    </dl>
                  </DetailSection>
                )}

                <DetailSection
                  title={`Evidencias${tarea ? ` (${tarea.photos.length + tarea.evidences.length})` : ""}`}
                >
                  {!tarea ? (
                    <p className="text-sm text-slate-500">Cargando...</p>
                  ) : tarea.photos.length + tarea.evidences.length === 0 ? (
                    <p className="text-sm text-slate-500">Sin evidencias.</p>
                  ) : (
                    <TareaMedia photos={tarea.photos} files={tarea.evidences} />
                  )}
                </DetailSection>

                {!!tarea?.closing_files.length && (
                  <DetailSection title={`Informe de cierre (${tarea.closing_files.length})`}>
                    <TareaMedia files={tarea.closing_files} />
                  </DetailSection>
                )}

                {!!tarea?.closing_photos.length && (
                  <DetailSection title={`Fotos de cierre (${tarea.closing_photos.length})`}>
                    <TareaMedia photos={tarea.closing_photos} />
                  </DetailSection>
                )}

                <DetailSection title={`Comentarios${tarea ? ` (${userComments.length})` : ""}`}>
                  {tarea && !tarea.can.comment ? (
                    <p className="mb-3 text-xs text-slate-500">
                      Solo lectura: tu permiso en la ubicación de esta tarea no permite comentarla ni cambiarla.
                    </p>
                  ) : (
                    <div className="space-y-2 mb-3">
                      <Textarea
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Escribe un comentario..."
                        rows={3}
                      />
                      <EvidenciaCaptura
                        id="tarea-comentario"
                        evidencia={commentPhotos}
                        setEvidencia={setCommentPhotos}
                        documento={commentFiles}
                        setDocumento={setCommentFiles}
                      />
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          className="bg-blue-500 hover:bg-blue-600 text-white"
                          disabled={!tarea || !hasCommentContent || addComment.isPending}
                          onClick={onAddComment}
                        >
                          {addComment.isPending && <Loader2 size={14} className="mr-1 animate-spin" />}
                          Agregar comentario
                        </Button>
                      </div>
                    </div>
                  )}
                  {!tarea ? (
                    <p className="text-sm text-slate-500">Cargando...</p>
                  ) : userComments.length === 0 ? (
                    <p className="text-sm text-slate-500">Sin comentarios.</p>
                  ) : (
                    <ul className="space-y-2">
                      {[...userComments].reverse().map((c, i) => (
                        <CommentItem key={`${c.date}-${i}`} comment={c} />
                      ))}
                    </ul>
                  )}
                </DetailSection>
              </>
            )}
          </div>

          <ReasignarDialog {...dialogProps("reassign")} />
          <PausarDialog {...dialogProps("pause")} />
          <CompletarDialog {...dialogProps("complete")} />
          <DescartarDialog {...dialogProps("discard")} />
        </div>
      )}
    </ResizableLogSheet>
  );
}
