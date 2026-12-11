"use client";

import * as React from "react";
import {
  ExternalLink,
  Flag,
  Loader2,
  Pencil,
  RefreshCw,
  UserRound,
  UserRoundCog,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmModal } from "@/components/confirm-modal";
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
import { TareaComment, TareaDetail, TareaRow, TareaStatus } from "@/lib/tareas-sdk";
import {
  useAddTareaComment,
  useChangeTareaStatus,
  useTarea,
  useTareaOptions,
  useUpdateTarea,
} from "@/hooks/Operaciones/useTareas";
import { TAREA_STATUS_LABELS } from "@/hooks/Operaciones/useTareasFilters";
import {
  OPEN_TAREA_STATUSES,
  TareaOverdueBadge,
  TareaPriorityBadge,
  TareaStatusBadge,
  formatDay,
} from "./tareas-columns";
import { TareaMedia, fromImagen } from "./tarea-media";

const RECORD_URL = "https://app.linkaform.com/#/records/detail/";

const ORIGIN_LABELS: Record<string, string> = {
  manual: "Manual",
  ticket: "Ticket",
  orden_servicio: "Orden de servicio",
  accion_correctiva: "Acción correctiva",
};

// Respaldo si las opciones aún no llegan; la fuente es el backend (get_tarea_options).
const DEFAULT_TRANSITIONS: Record<string, string[]> = {
  pendiente: ["en_proceso", "cancelada"],
  en_proceso: ["completada", "cancelada", "pendiente"],
  completada: ["en_proceso"],
  cancelada: [],
};

// Texto del botón según el cambio (reabrir no es lo mismo que avanzar).
const transitionLabel = (from: string, to: string) => {
  if (from === "completada" && to === "en_proceso") return "Reabrir";
  if (to === "en_proceso") return "Iniciar";
  if (to === "completada") return "Completar";
  if (to === "cancelada") return "Cancelar tarea";
  if (to === "pendiente") return "Regresar a Pendiente";
  return TAREA_STATUS_LABELS[to] ?? to;
};

type Tab = "datos" | "historial";

// ---- Historial (misma línea de tiempo que el de Incidencias) ----

interface Evento {
  tipo: "alta" | "estatus" | "responsable";
  descripcion: string;
  antes?: string;
  despues?: string;
  usuario: string;
  fecha: string;
}

const EVENTO: Record<Evento["tipo"], { icono: typeof Flag; clase: string }> = {
  alta: { icono: Flag, clase: "bg-red-50 text-red-600" },
  estatus: { icono: RefreshCw, clase: "bg-blue-50 text-blue-600" },
  responsable: { icono: UserRoundCog, clase: "bg-amber-50 text-amber-600" },
};

// "2026-10-02 02:47:31" -> "2026-10-02 02:47"
// Aviso al cambiar de estatus ("Tarea en En proceso" se leía mal).
const STATUS_TOAST: Record<string, string> = {
  pendiente: "Tarea regresada a Pendiente",
  en_proceso: "Tarea en proceso",
  completada: "Tarea completada",
  cancelada: "Tarea cancelada",
};

const fechaCorta = (f?: string) =>
  (f || "").replace(/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}):\d{2}.*$/, "$1") || "-";

// Los comentarios automáticos son "Estatus: A → B" y "Responsable: A → B".
const eventoDeComentario = (c: TareaComment): Evento => {
  const m = c.text.match(/^(Estatus|Responsable):\s*(.*?)\s*→\s*(.*)$/);
  const tipo = m?.[1] === "Responsable" ? "responsable" : "estatus";
  return {
    tipo,
    descripcion: tipo === "responsable" ? "Cambio de responsable" : "Cambio de estatus",
    antes: m?.[2],
    despues: m?.[3],
    usuario: c.author,
    fecha: c.date,
  };
};

const historialDe = (t: TareaDetail): Evento[] => [
  // Lo más nuevo arriba; el alta (la fecha de creación del registro) al final.
  ...t.comments.filter((c) => c.system).map(eventoDeComentario).reverse(),
  {
    tipo: "alta",
    descripcion: "Se creó la tarea",
    usuario: t.created_by?.name ?? "",
    fecha: t.created_at ? formatDate(t.created_at) : "",
  },
];

function Historial({ tarea }: { tarea: TareaDetail }) {
  const eventos = historialDe(tarea);
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <div className="mb-4 flex items-baseline gap-2">
        <h3 className="text-sm font-semibold text-slate-700">Historial de cambios</h3>
        <span className="text-xs text-slate-500">Estatus y responsable de la tarea.</span>
      </div>
      <ol>
        {eventos.map((e, i) => {
          const { icono: Icono, clase } = EVENTO[e.tipo];
          const ultimo = i === eventos.length - 1;
          return (
            <li key={i} className="relative pl-11">
              {!ultimo && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-slate-200" />}
              <span className={`absolute left-0 top-2 flex h-8 w-8 items-center justify-center rounded-full ${clase}`}>
                <Icono className="h-4 w-4" />
              </span>
              <div className="pb-5 pt-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-slate-900">{e.descripcion}</span>
                  <span className="text-xs text-slate-500">{fechaCorta(e.fecha)}</span>
                </div>
                {e.usuario && <p className="text-xs text-slate-500">{e.usuario}</p>}
                {(e.antes || e.despues) && (
                  <p className="mt-1 break-words text-sm">
                    <span className="text-slate-400 line-through">{e.antes || "vacío"}</span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="text-slate-900">{e.despues || "vacío"}</span>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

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

// ---- Cambiar responsable ----

function CambiarResponsableDialog({
  tarea,
  open,
  onOpenChange,
}: {
  tarea: TareaRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: options } = useTareaOptions();
  const update = useUpdateTarea();
  const [value, setValue] = React.useState("");
  const current = tarea.responsible?.user_id ? String(tarea.responsible.user_id) : "";

  React.useEffect(() => {
    if (open) setValue("");
  }, [open]);

  const users = (options?.users ?? []).filter((u) => String(u.user_id) !== current);

  const onSave = () => {
    if (!value) return;
    update.mutate(
      { id: tarea.id, values: { responsible: Number(value) } },
      {
        onSuccess: () => {
          toast.success("Responsable actualizado");
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo cambiar el responsable"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !update.isPending && onOpenChange(v)}>
      <DialogContent className="w-full max-w-md" aria-describedby="">
        <DialogHeader>
          <DialogTitle>Cambiar responsable</DialogTitle>
          <DialogDescription>
            Responsable actual: {tarea.responsible?.name || "—"}. El cambio queda en el historial.
          </DialogDescription>
        </DialogHeader>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger>
            <SelectValue placeholder="Selecciona el nuevo responsable" />
          </SelectTrigger>
          <SelectContent>
            {users.map((u) => (
              <SelectItem key={u.user_id} value={String(u.user_id)}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700"
            disabled={update.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!value || update.isPending}
            onClick={onSave}
            className="w-full bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center gap-2"
          >
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Cambiar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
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
  const changeStatus = useChangeTareaStatus();
  const addComment = useAddTareaComment();
  const [tab, setTab] = React.useState<Tab>("datos");
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [reassignOpen, setReassignOpen] = React.useState(false);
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
  }, [row?.id]);

  // El detalle trae el registro fresco; mientras llega se usa la fila de la lista.
  const tarea = detail.data ?? null;
  const base = tarea ?? row;
  const transitions =
    (options?.transitions && Object.keys(options.transitions).length
      ? options.transitions
      : DEFAULT_TRANSITIONS)[base?.status ?? ""] ?? [];
  const userComments = (tarea?.comments ?? []).filter((c) => !c.system);
  const canComment =
    !!comment.trim() || commentPhotos.some((f) => f.file_url) || commentFiles.some((f) => f.file_url);

  const doChange = (status: TareaStatus) => {
    if (!base) return;
    changeStatus.mutate(
      { id: base.id, status },
      {
        onSuccess: () => {
          setConfirmCancel(false);
          toast.success(STATUS_TOAST[status] ?? `Estatus: ${TAREA_STATUS_LABELS[status] ?? status}`);
        },
        onError: (e) => {
          setConfirmCancel(false);
          toast.error((e as Error).message || "No se pudo cambiar el estatus");
        },
      },
    );
  };

  const onAddComment = () => {
    if (!base || !canComment) return;
    addComment.mutate(
      {
        id: base.id,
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

  const showOrigin = !!tarea && (tarea.origin_type !== "manual" || !!tarea.origin_id);

  return (
    <ResizableLogSheet
      open={!!row}
      onOpenChange={onOpenChange}
      title="Detalle de la tarea"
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
                <Button size="sm" variant="outline" data-tarea-eye onClick={() => onEdit(base.id)}>
                  <Pencil size={14} className="mr-1" /> Editar
                </Button>
                {OPEN_TAREA_STATUSES.includes(base.status) && (
                  <Button size="sm" variant="outline" onClick={() => setReassignOpen(true)}>
                    <UserRound size={14} className="mr-1" /> Cambiar responsable
                  </Button>
                )}
                {transitions.map((to) => (
                  <Button
                    key={to}
                    size="sm"
                    variant={to === "cancelada" ? "destructive" : "outline"}
                    disabled={changeStatus.isPending}
                    onClick={() => (to === "cancelada" ? setConfirmCancel(true) : doChange(to as TareaStatus))}
                  >
                    {changeStatus.isPending && changeStatus.variables?.status === to && (
                      <Loader2 size={14} className="mr-1 animate-spin" />
                    )}
                    {transitionLabel(base.status, to)}
                  </Button>
                ))}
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
                <DetailSection title="Datos de la tarea">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <DetailField label="Responsable" value={base.responsible?.name} />
                    <DetailField label="Creador" value={base.created_by?.name} />
                    <DetailField label="Fecha compromiso" value={formatDay(base.due_date)} />
                    <DetailField label="Fecha cierre" value={formatDay(tarea?.closed_at)} />
                    <DetailField
                      label="Descripción"
                      className="sm:col-span-2 whitespace-pre-wrap"
                      value={tarea?.description}
                    />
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

                <DetailSection title={`Comentarios${tarea ? ` (${userComments.length})` : ""}`}>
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
                        disabled={!canComment || addComment.isPending}
                        onClick={onAddComment}
                      >
                        {addComment.isPending && <Loader2 size={14} className="mr-1 animate-spin" />}
                        Agregar comentario
                      </Button>
                    </div>
                  </div>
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

          <ConfirmModal
            open={confirmCancel}
            onClose={() => setConfirmCancel(false)}
            onConfirm={() => doChange("cancelada")}
            isLoading={changeStatus.isPending}
            title="Cancelar tarea"
            description="Una tarea cancelada no se puede reabrir. Si se necesita después, hay que crear otra."
            confirmText="Cancelar tarea"
            cancelText="Volver"
          />
          <CambiarResponsableDialog tarea={base} open={reassignOpen} onOpenChange={setReassignOpen} />
        </div>
      )}
    </ResizableLogSheet>
  );
}
