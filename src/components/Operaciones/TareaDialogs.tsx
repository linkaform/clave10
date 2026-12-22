"use client";

import * as React from "react";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import DateTimePicker from "@/components/dateTimerPicker";
import { Imagen } from "@/components/upload-Image";
import { EvidenciaCaptura } from "@/components/incidencias/evidencia-captura";
import {
  TareaDiscardReason,
  TareaRow,
  TareaWaitReason,
} from "@/lib/tareas-sdk";
import {
  useCompleteTarea,
  useDiscardTarea,
  usePauseTarea,
  useReassignTarea,
  useTareaOptions,
} from "@/hooks/Operaciones/useTareas";
import { fromImagen } from "./tarea-media";

// Diálogos de las acciones del panel que piden datos: Reasignar, Pausar, Completar y
// Descartar. Iniciar y Reanudar no piden nada y corren directo desde el panel. Ninguno
// usa <form>: los selects guardan su valor en estado local (ver el guardia `choose` del
// modal de la tarea para el caso contrario).

interface DialogProps {
  tarea: TareaRow;
  /** Versión de la tarea que se leyó; sin ella (el detalle no ha llegado) no se puede guardar. */
  updatedAt?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const BTN_CANCEL = "w-full bg-gray-100 hover:bg-gray-200 text-gray-700";
const BTN_OK =
  "w-full bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center gap-2";
const BTN_DANGER =
  "w-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2";

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

// ---- Reasignar ----

export function ReasignarDialog({ tarea, updatedAt, open, onOpenChange }: DialogProps) {
  const { data: options } = useTareaOptions();
  const reassign = useReassignTarea();
  const [value, setValue] = React.useState("");
  const [comment, setComment] = React.useState("");
  const current = tarea.responsible?.user_id ? String(tarea.responsible.user_id) : "";

  React.useEffect(() => {
    if (open) {
      setValue("");
      setComment("");
    }
  }, [open]);

  const users = (options?.users ?? []).filter((u) => String(u.user_id) !== current);

  const onSave = () => {
    if (!value || !updatedAt) return;
    reassign.mutate(
      { id: tarea.id, updatedAt, responsible: Number(value), comment: comment.trim() },
      {
        onSuccess: () => {
          toast.success("Tarea reasignada");
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo reasignar la tarea"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !reassign.isPending && onOpenChange(v)}>
      <DialogContent className="w-full max-w-md">
        <DialogHeader>
          <DialogTitle>Reasignar tarea</DialogTitle>
          <DialogDescription>
            Responsable actual: {tarea.responsible?.name || "—"}.{" "}
            {tarea.status === "en_progreso" && "La tarea regresa a Asignada. "}
            El cambio queda en el historial.
          </DialogDescription>
        </DialogHeader>
        <Campo label="* Nuevo responsable">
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
        </Campo>
        <Campo label="Comentario (opcional)">
          <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Campo>
        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            className={BTN_CANCEL}
            disabled={reassign.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!value || !updatedAt || reassign.isPending}
            onClick={onSave}
            className={BTN_OK}
          >
            {reassign.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Reasignar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---- Pausar ----

export function PausarDialog({ tarea, updatedAt, open, onOpenChange }: DialogProps) {
  const { data: options } = useTareaOptions();
  const pause = usePauseTarea();
  const [reason, setReason] = React.useState("");
  const [review, setReview] = React.useState<Date | undefined>(undefined);
  const [comment, setComment] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setReason("");
      setReview(undefined);
      setComment("");
    }
  }, [open]);

  const ready = !!reason && !!review && !!updatedAt;

  const onSave = () => {
    if (!ready || !review || !updatedAt) return;
    pause.mutate(
      {
        id: tarea.id,
        updatedAt,
        waitReason: reason as TareaWaitReason,
        nextReview: format(review, "yyyy-MM-dd"),
        comment: comment.trim(),
      },
      {
        onSuccess: () => {
          toast.success("Tarea en espera");
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo pausar la tarea"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !pause.isPending && onOpenChange(v)}>
      <DialogContent className="w-full max-w-md">
        <DialogHeader>
          <DialogTitle>Pausar tarea</DialogTitle>
          <DialogDescription>
            La tarea queda En espera hasta que alguien la reanude. El motivo y la próxima
            revisión quedan en el historial.
          </DialogDescription>
        </DialogHeader>
        <Campo label="* Motivo de espera">
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona el motivo" />
            </SelectTrigger>
            <SelectContent>
              {(options?.wait_reasons ?? []).map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo label="* Próxima revisión">
          <DateTimePicker
            showTime={false}
            allowPast={false}
            placeholder="Selecciona una fecha"
            date={review}
            setDate={setReview}
          />
        </Campo>
        <Campo label="Comentario (opcional)">
          <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Campo>
        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            className={BTN_CANCEL}
            disabled={pause.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!ready || pause.isPending}
            onClick={onSave}
            className={BTN_OK}
          >
            {pause.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Pausar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---- Completar ----

// EvidenciaCaptura pide la lista de documentos aunque con `soloFotos` no se use: el cierre
// solo guarda fotos (Fotos de cierre).
const NO_DOCS: Imagen[] = [];
const noop = () => {};

export function CompletarDialog({ tarea, updatedAt, open, onOpenChange }: DialogProps) {
  const { data: options } = useTareaOptions();
  // Una solicitud (spec 013) se cierra con su informe: al menos un archivo.
  const isRequest = !!options?.types.find((x) => x.value === tarea.type)?.request;
  const complete = useCompleteTarea();
  const [comment, setComment] = React.useState("");
  const [photos, setPhotos] = React.useState<Imagen[]>([]);
  const [report, setReport] = React.useState<Imagen[]>([]);

  React.useEffect(() => {
    if (open) {
      setComment("");
      setPhotos([]);
      setReport([]);
    }
  }, [open]);

  // Una foto o un archivo cuenta cuando ya terminó de subirse (tiene liga).
  const hasPhotos = photos.some((p) => !!p.file_url);
  const hasReport = report.some((p) => !!p.file_url);

  const onComplete = (withPhotos: boolean) => {
    if (!updatedAt) return;
    complete.mutate(
      {
        id: tarea.id,
        updatedAt,
        comment: comment.trim(),
        closingPhotos: withPhotos ? fromImagen(photos) : [],
        ...(isRequest ? { closingFiles: fromImagen(report) } : {}),
      },
      {
        onSuccess: () => {
          toast.success(isRequest ? "Solicitud completada" : "Tarea completada");
          onOpenChange(false);
        },
        onError: (e) =>
          toast.error(
            (e as Error).message ||
              (isRequest ? "No se pudo completar la solicitud" : "No se pudo completar la tarea"),
          ),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !complete.isPending && onOpenChange(v)}>
      <DialogContent className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isRequest ? "Completar solicitud" : "Completar tarea"}</DialogTitle>
          <DialogDescription>
            {isRequest
              ? "Entrega el informe de la solicitud: sube al menos un archivo en Documento. Las fotos son opcionales. Una solicitud completada ya no se puede reabrir."
              : "Sube fotos de evidencia del cierre o completa sin ellas. Una tarea completada ya no se puede reabrir."}
          </DialogDescription>
        </DialogHeader>
        <Campo label="Comentario de cierre (opcional)">
          <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Campo>
        {isRequest ? (
          <Campo label="* Informe de cierre y fotos">
            <EvidenciaCaptura
              id="tarea-cierre-informe"
              evidencia={photos}
              setEvidencia={setPhotos}
              documento={report}
              setDocumento={setReport}
            />
            <p className="text-xs text-slate-500">
              El informe va en Documento; las fotos de evidencia, en Foto.
            </p>
          </Campo>
        ) : (
          <Campo label="Fotos de evidencia">
            <EvidenciaCaptura
              id="tarea-cierre"
              soloFotos
              evidencia={photos}
              setEvidencia={setPhotos}
              documento={NO_DOCS}
              setDocumento={noop}
            />
          </Campo>
        )}
        {isRequest ? (
          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              className={BTN_CANCEL}
              disabled={complete.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!hasReport || !updatedAt || complete.isPending}
              title={hasReport ? undefined : "Sube el informe para completar"}
              onClick={() => onComplete(true)}
              className={BTN_OK}
            >
              {complete.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Entregar informe y completar
            </Button>
          </div>
        ) : (
          <div className="space-y-2 pt-2">
            <Button
              type="button"
              disabled={!hasPhotos || !updatedAt || complete.isPending}
              onClick={() => onComplete(true)}
              className={BTN_OK}
            >
              {complete.isPending && hasPhotos && <Loader2 className="h-4 w-4 animate-spin" />}
              Subir foto de evidencia y completar
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                className={BTN_CANCEL}
                disabled={complete.isPending}
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              {/* Con fotos subidas, completar "sin foto" las dejaría fuera sin avisar: se quitan primero. */}
              <Button
                type="button"
                variant="outline"
                className="w-full flex items-center justify-center gap-2"
                disabled={hasPhotos || !updatedAt || complete.isPending}
                title={hasPhotos ? "Quita las fotos para completar sin ellas" : undefined}
                onClick={() => onComplete(false)}
              >
                {complete.isPending && !hasPhotos && <Loader2 className="h-4 w-4 animate-spin" />}
                Completar sin foto
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---- Descartar ----

export function DescartarDialog({ tarea, updatedAt, open, onOpenChange }: DialogProps) {
  const { data: options } = useTareaOptions();
  const discard = useDiscardTarea();
  const [reason, setReason] = React.useState("");
  const [justification, setJustification] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setReason("");
      setJustification("");
    }
  }, [open]);

  const ready = !!reason && !!justification.trim() && !!updatedAt;

  const onSave = () => {
    if (!ready || !updatedAt) return;
    discard.mutate(
      {
        id: tarea.id,
        updatedAt,
        discardReason: reason as TareaDiscardReason,
        justification: justification.trim(),
      },
      {
        onSuccess: () => {
          toast.success("Tarea descartada");
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo descartar la tarea"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !discard.isPending && onOpenChange(v)}>
      <DialogContent className="w-full max-w-md">
        <DialogHeader>
          <DialogTitle>Descartar tarea</DialogTitle>
          <DialogDescription>
            La tarea queda cerrada y ya no se puede reabrir. El motivo y la justificación
            quedan en el historial.
          </DialogDescription>
        </DialogHeader>
        <Campo label="* Motivo de descarte">
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona el motivo" />
            </SelectTrigger>
            <SelectContent>
              {(options?.discard_reasons ?? []).map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
        <Campo label="* Justificación">
          <Textarea
            rows={4}
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
          />
        </Campo>
        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            className={BTN_CANCEL}
            disabled={discard.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!ready || discard.isPending}
            onClick={onSave}
            className={BTN_DANGER}
          >
            {discard.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Descartar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
