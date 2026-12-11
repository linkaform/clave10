"use client";

import * as React from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Imagen } from "@/components/upload-Image";
import { EvidenciaCaptura } from "@/components/incidencias/evidencia-captura";
import { TareaFormValues } from "@/lib/tareas-sdk";
import {
  useCreateTarea,
  useTarea,
  useTareaOptions,
  useUpdateTarea,
} from "@/hooks/Operaciones/useTareas";
import { OPEN_TAREA_STATUSES } from "./tareas-columns";
import { fromImagen, toImagen } from "./tarea-media";
import { TAREA_PRIORITY_LABELS } from "@/hooks/Operaciones/useTareasFilters";

// Botón seleccionado de cada prioridad (mismos colores que su badge).
const PRIORITY_ACTIVE: Record<string, string> = {
  baja: "bg-slate-600 border-slate-600 text-white",
  media: "bg-yellow-500 border-yellow-500 text-white",
  alta: "bg-orange-500 border-orange-500 text-white",
  critica: "bg-red-600 border-red-600 text-white",
};

const schema = z.object({
  title: z.string().trim().min(1, "Título obligatorio"),
  description: z.string(),
  responsible: z.string().min(1, "Responsable obligatorio"),
  due_date: z.string(),
  priority: z.string().min(1, "Prioridad obligatoria"),
});

type Values = z.infer<typeof schema>;

const EMPTY: Values = {
  title: "",
  description: "",
  responsible: "",
  due_date: "",
  priority: "",
};

interface Props {
  open: boolean;
  /** null = alta; con id = edición de esa tarea. */
  tareaId: string | null;
  onOpenChange: (open: boolean) => void;
}

// Alta y edición de una tarea con el mismo formulario. En edición, el
// responsable solo se puede cambiar con la tarea Pendiente o En proceso.
export function TareaFormModal({ open, tareaId, onOpenChange }: Props) {
  const isEdit = !!tareaId;
  const { data: options } = useTareaOptions();
  const detail = useTarea(open && tareaId ? tareaId : null);
  const tarea = detail.data ?? null;
  const create = useCreateTarea();
  const update = useUpdateTarea();
  const isPending = create.isPending || update.isPending;
  // Multimedia con la misma barra de Incidencias (EvidenciaCaptura): fotos por
  // un lado; video, nota de voz y documentos por otro.
  const [photos, setPhotos] = React.useState<Imagen[]>([]);
  const [docs, setDocs] = React.useState<Imagen[]>([]);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });

  React.useEffect(() => {
    if (!open) return;
    if (!isEdit) {
      form.reset(EMPTY);
      setPhotos([]);
      setDocs([]);
    } else if (tarea) {
      form.reset({
        title: tarea.title,
        description: tarea.description,
        responsible: tarea.responsible?.user_id ? String(tarea.responsible.user_id) : "",
        due_date: tarea.due_date ?? "",
        priority: tarea.priority || "",
      });
      setPhotos(toImagen(tarea.photos));
      setDocs(toImagen(tarea.evidences));
    }
  }, [open, isEdit, tarea, form]);

  const responsibleLocked =
    isEdit && !!tarea && !OPEN_TAREA_STATUSES.includes(tarea.status);

  // El responsable actual puede no estar en el catálogo (p. ej. perdió su
  // usuario): se agrega a la lista para no mostrar el select vacío.
  const users = React.useMemo(() => {
    const list = options?.users ?? [];
    const current = tarea?.responsible;
    if (isEdit && current?.user_id && !list.some((u) => u.user_id === current.user_id))
      return [{ user_id: current.user_id, name: current.name, email: "" }, ...list];
    return list;
  }, [options, tarea, isEdit]);

  const onSubmit = (v: Values) => {
    const values: TareaFormValues = {
      title: v.title,
      description: v.description,
      responsible: Number(v.responsible),
      due_date: v.due_date,
      priority: v.priority,
      photos: fromImagen(photos),
      evidences: fromImagen(docs),
    };
    if (!isEdit) {
      create.mutate(values, {
        onSuccess: (res) => {
          toast.success(`Tarea ${res.folio || ""} creada`.replace("  ", " "));
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo crear la tarea"),
      });
      return;
    }
    // En Completada o Cancelada el responsable no viaja: el backend lo rechaza.
    const { responsible, ...rest } = values;
    update.mutate(
      { id: tareaId as string, values: responsibleLocked ? rest : { ...rest, responsible } },
      {
        onSuccess: () => {
          toast.success("Tarea actualizada");
          onOpenChange(false);
        },
        onError: (e) =>
          toast.error((e as Error).message || "No se pudo actualizar la tarea"),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !isPending && onOpenChange(v)} modal>
      <DialogContent
        // max-w-2xl: la barra de EvidenciaCaptura (Foto, Video, Documento, texto y
        // micrófono) necesita ese ancho para quedar en un solo renglón.
        className="w-full max-w-2xl px-6 py-6 overflow-y-auto max-h-[90vh]"
        aria-describedby=""
      >
        <DialogHeader>
          <DialogTitle className="text-xl text-center font-bold">
            {isEdit ? `Editar tarea ${tarea?.folio ?? ""}` : "Nueva tarea"}
          </DialogTitle>
          <DialogDescription className="text-center">
            {isEdit
              ? "El folio y el creador no cambian."
              : "La tarea nace en estatus Pendiente."}
          </DialogDescription>
        </DialogHeader>

        {isEdit && !tarea ? (
          <div className="flex justify-center py-10">
            {detail.error ? (
              <p className="text-sm text-red-500">{(detail.error as Error).message}</p>
            ) : (
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            )}
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>* Título</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="responsible"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>* Responsable</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={responsibleLocked}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecciona un responsable" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {users.map((u) => (
                          <SelectItem key={u.user_id} value={String(u.user_id)}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {responsibleLocked && (
                      <p className="text-xs text-slate-500">
                        Solo se puede reasignar una tarea Pendiente o En proceso.
                      </p>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción</FormLabel>
                    <FormControl>
                      <Textarea rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="due_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fecha compromiso</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>* Prioridad</FormLabel>
                    <div className="grid grid-cols-4 gap-2">
                      {Object.entries(TAREA_PRIORITY_LABELS).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={field.value === value}
                          onClick={() => field.onChange(value)}
                          className={`rounded-md border px-2 py-2 text-sm font-medium transition-colors ${
                            field.value === value
                              ? PRIORITY_ACTIVE[value]
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="space-y-2">
                <p className="text-sm font-medium">Evidencias</p>
                <EvidenciaCaptura
                  id="tarea-evidencia"
                  evidencia={photos}
                  setEvidencia={setPhotos}
                  documento={docs}
                  setDocumento={setDocs}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700"
                  disabled={isPending}
                  onClick={() => onOpenChange(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="w-full bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center gap-2"
                >
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isEdit ? "Guardar cambios" : "Crear tarea"}
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
