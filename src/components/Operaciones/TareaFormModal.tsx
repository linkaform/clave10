"use client";

import * as React from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { format } from "date-fns";
import { CirclePlus, Loader2, X } from "lucide-react";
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
import DateTimePicker from "@/components/dateTimerPicker";
import { Imagen } from "@/components/upload-Image";
import { EvidenciaCaptura } from "@/components/incidencias/evidencia-captura";
import { TareaFormValues, TareaOption } from "@/lib/tareas-sdk";
import {
  useCreateTarea,
  useTarea,
  useTareaOptions,
  useUpdateTarea,
} from "@/hooks/Operaciones/useTareas";
import { fromImagen, toImagen } from "./tarea-media";
import {
  TAREA_PRIORITY_LABELS,
  TAREA_TYPE_LABELS,
} from "@/hooks/Operaciones/useTareasFilters";
import { useSelectedLocationsStore } from "@/store/useSelectedLocationsStore";

// Botón seleccionado de cada prioridad (mismos colores que su badge).
const PRIORITY_ACTIVE: Record<string, string> = {
  baja: "bg-slate-600 border-slate-600 text-white",
  media: "bg-yellow-500 border-yellow-500 text-white",
  alta: "bg-orange-500 border-orange-500 text-white",
  critica: "bg-red-600 border-red-600 text-white",
};

// Ayuda debajo del selector de Tipo.
const TIPO_AYUDA: Record<string, string> = {
  tarea: "Algo que hay que hacer.",
  correctiva: "Elimina la causa de un problema.",
  preventiva: "Evita que algo similar vuelva a ocurrir.",
};

// "Sin valor" de los selects opcionales: Radix no admite un SelectItem con value "".
const NONE = "__none__";

const NO_ITEMS: string[] = [];

const schema = z.object({
  type: z.enum(["tarea", "correctiva", "preventiva"]),
  title: z.string().trim().min(1, "Título obligatorio"),
  description: z.string(),
  root_cause: z.string(),
  responsible: z.string().min(1, "Responsable obligatorio"),
  location: z.string().min(1, "Ubicación obligatoria"),
  area: z.string(),
  specialty: z.string(),
  // "AAAA-MM-DD HH:MM"; vacío = sin fecha.
  due_date: z.string(),
  priority: z.string().min(1, "Prioridad obligatoria"),
});

type Values = z.infer<typeof schema>;

const EMPTY: Values = {
  type: "tarea",
  title: "",
  description: "",
  root_cause: "",
  responsible: "",
  location: "",
  area: "",
  specialty: "",
  due_date: "",
  priority: "",
};

// La tarea trae la fecha como "AAAA-MM-DD HH:MM:SS"; el picker trabaja con Date y el
// back recibe "AAAA-MM-DD HH:MM". Se arma el Date con sus partes: new Date(string)
// de un formato que no es ISO depende del navegador.
const parseDue = (value: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return undefined;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
};

const formatDue = (date: Date) => format(date, "yyyy-MM-dd HH:mm");

// Fecha compromiso con el DateTimePicker de la casa (Rondines, Concesionados...). Va
// en un componente aparte para que el Date no cambie en cada render del modal.
function FechaCompromiso({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const date = React.useMemo(() => parseDue(value), [value]);
  return (
    <DateTimePicker
      showTime
      allowPast={false}
      placeholder="Selecciona fecha y hora"
      date={date}
      setDate={(d) => onChange(d ? formatDue(d) : "")}
    />
  );
}

// Una tarea vieja puede traer un valor que ya no está entre las opciones (un área que
// no se marcó para Tareas, una especialidad inactiva): se agrega para que el select lo
// muestre en vez de verse vacío.
const withCurrent = (items: string[], current: string) =>
  current && !items.includes(current) ? [current, ...items] : items;

const withCurrentOption = (items: TareaOption[], current: string) =>
  current && !items.some((o) => o.value === current)
    ? [{ value: current, label: current }, ...items]
    : items;

// Dentro de un <form>, el Select de Radix avisa un cambio con valor "" cuando el valor se
// asigna por programa (el reset al abrir la edición, la ubicación por defecto) antes de
// que existan las <option> ocultas que usa para el autocompletado, y eso vaciaba el campo.
// Ningún renglón tiene valor "" (el "sin valor" es NONE), así que ese aviso nunca es una
// elección de la persona: se ignora.
const choose = (onChange: (value: string) => void) => (value: string) => {
  if (value) onChange(value);
};

interface Props {
  open: boolean;
  /** null = alta; con id = edición de esa tarea. */
  tareaId: string | null;
  onOpenChange: (open: boolean) => void;
}

// Alta y edición de una tarea con el mismo formulario. En edición el responsable
// no se cambia aquí: es Reasignar, en el detalle de la tarea.
export function TareaFormModal({ open, tareaId, onOpenChange }: Props) {
  const isEdit = !!tareaId;
  const { data: options } = useTareaOptions();
  const detail = useTarea(open && tareaId ? tareaId : null);
  const tarea = detail.data ?? null;
  const create = useCreateTarea();
  const update = useUpdateTarea();
  const isPending = create.isPending || update.isPending;
  const { selectedLocations } = useSelectedLocationsStore();
  // Multimedia con la misma barra de Incidencias (EvidenciaCaptura): fotos por
  // un lado; video, nota de voz y documentos por otro.
  const [photos, setPhotos] = React.useState<Imagen[]>([]);
  const [docs, setDocs] = React.useState<Imagen[]>([]);
  // "Agregar qué la causó" abre el campo; con causa guardada ya nace abierto.
  const [showCause, setShowCause] = React.useState(false);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });

  const locations = options?.locations ?? NO_ITEMS;
  // El alta arranca en la primera ubicación del header que el usuario puede usar; si el
  // header no trae ninguna y solo tiene una, esa. Con varias, que la elija.
  const defaultLocation =
    selectedLocations.find((l) => locations.includes(l)) ??
    (locations.length === 1 ? locations[0] : "");

  React.useEffect(() => {
    if (!open) return;
    if (!isEdit) {
      form.reset({ ...EMPTY, location: defaultLocation });
      setPhotos([]);
      setDocs([]);
      setShowCause(false);
    } else if (tarea) {
      form.reset({
        type: tarea.type || "tarea",
        title: tarea.title,
        description: tarea.description,
        root_cause: tarea.root_cause ?? "",
        responsible: tarea.responsible?.user_id ? String(tarea.responsible.user_id) : "",
        location: tarea.location ?? "",
        area: tarea.area ?? "",
        specialty: tarea.specialty ?? "",
        // La tarea la trae con segundos: el picker y el back usan "AAAA-MM-DD HH:MM".
        due_date: (tarea.due_date ?? "").slice(0, 16),
        priority: tarea.priority || "",
      });
      setPhotos(toImagen(tarea.photos));
      setDocs(toImagen(tarea.evidences));
      setShowCause(!!tarea.root_cause);
    }
    // defaultLocation no entra: lo llena el efecto de abajo sin borrar lo que ya se escribió.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, tarea, form]);

  // Las opciones pueden llegar después de abrir el modal: solo se llena si todavía no hay ubicación.
  React.useEffect(() => {
    if (open && !isEdit && defaultLocation && !form.getValues("location")) {
      form.setValue("location", defaultLocation);
    }
  }, [open, isEdit, defaultLocation, form]);

  const location = form.watch("location");
  const area = form.watch("area");
  const specialty = form.watch("specialty");
  const locationItems = withCurrent(locations, location);
  // Solo las áreas de la ubicación elegida: el back ya trae las marcadas con
  // "Utilizar Area en: Tareas" (o todas, si la ubicación no tiene marcadas).
  const areaItems = withCurrent((options?.areas ?? {})[location] ?? NO_ITEMS, area);
  const specialtyItems = withCurrentOption(options?.specialties ?? [], specialty);
  // Solo el alta elige responsable; en edición se muestra y se cambia con Reasignar.
  const users = options?.users ?? [];

  const onSubmit = (v: Values) => {
    const base = {
      title: v.title,
      description: v.description,
      priority: v.priority,
      type: v.type,
      root_cause: v.root_cause,
      location: v.location,
      area: v.area,
      specialty: v.specialty,
      photos: fromImagen(photos),
      evidences: fromImagen(docs),
    };
    if (!isEdit) {
      const values: TareaFormValues = {
        ...base,
        due_date: v.due_date,
        responsible: Number(v.responsible),
      };
      create.mutate(values, {
        onSuccess: (res) => {
          toast.success(`Tarea ${res.folio || ""} creada`.replace("  ", " "));
          onOpenChange(false);
        },
        onError: (e) => toast.error((e as Error).message || "No se pudo crear la tarea"),
      });
      return;
    }
    if (!tarea) return;
    // El responsable no viaja (se cambia con Reasignar) y la fecha solo si se tocó: la
    // tarea guarda segundos y una sin hora vence a las 23:59:59, y el picker trabaja en
    // minutos; mandarla igual la movería a las 23:59:00 y quedaría como editada.
    const dueChanged = v.due_date !== (tarea.due_date ?? "").slice(0, 16);
    update.mutate(
      {
        id: tareaId as string,
        updatedAt: tarea.updated_at,
        values: dueChanged ? { ...base, due_date: v.due_date } : base,
      },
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
              : "La tarea nace en estatus Asignada."}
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
              {/* Tipo: mismo selector de 3 botones que el modal de acciones de Incidencias. */}
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>* Tipo</FormLabel>
                    <div className="grid h-11 grid-cols-3 overflow-hidden rounded-lg border border-gray-200">
                      {Object.entries(TAREA_TYPE_LABELS).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={field.value === value}
                          onClick={() => field.onChange(value)}
                          className={`border-r border-gray-200 text-sm last:border-r-0 transition-colors ${
                            field.value === value
                              ? "bg-blue-500 font-semibold text-white"
                              : "text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-gray-500">{TIPO_AYUDA[field.value]}</p>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
              {showCause ? (
                <FormField
                  control={form.control}
                  name="root_cause"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>¿Qué la causó?</FormLabel>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCause(false);
                            form.setValue("root_cause", "");
                          }}
                          className="text-gray-400 hover:text-gray-600"
                          aria-label="Quitar causa"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <FormControl>
                        <Textarea
                          rows={3}
                          placeholder="Ej. El equipo llevaba semanas dañado y no se reportó."
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCause(true)}
                  className="flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800"
                >
                  <CirclePlus className="h-4 w-4" />
                  Agregar qué la causó
                  <span className="font-normal text-gray-500">· Opcional</span>
                </button>
              )}
              <FormField
                control={form.control}
                name="responsible"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>* Responsable</FormLabel>
                    {isEdit ? (
                      <>
                        <Input value={tarea?.responsible?.name ?? ""} disabled readOnly />
                        <p className="text-xs text-slate-500">
                          Para cambiar al responsable usa Reasignar, en el detalle de la tarea.
                        </p>
                      </>
                    ) : (
                      <Select value={field.value} onValueChange={choose(field.onChange)}>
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
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>* Ubicación</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={choose((v) => {
                          field.onChange(v);
                          // El área es de una ubicación: al cambiarla ya no corresponde.
                          form.setValue("area", "");
                        })}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecciona una ubicación" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {locationItems.map((l) => (
                            <SelectItem key={l} value={l}>
                              {l}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="area"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Área</FormLabel>
                      <Select
                        value={field.value || NONE}
                        onValueChange={choose((v) => field.onChange(v === NONE ? "" : v))}
                        disabled={!location}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NONE}>Sin área</SelectItem>
                          {areaItems.map((a) => (
                            <SelectItem key={a} value={a}>
                              {a}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="specialty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Especialidad</FormLabel>
                      <Select
                        value={field.value || NONE}
                        onValueChange={choose((v) => field.onChange(v === NONE ? "" : v))}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NONE}>Sin especialidad</SelectItem>
                          {specialtyItems.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="due_date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Fecha compromiso</FormLabel>
                      <FormControl>
                        <FechaCompromiso value={field.value} onChange={field.onChange} />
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
