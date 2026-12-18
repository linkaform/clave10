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
import {
  TareaFormValues,
  TareaOption,
  TareaRequestValues,
  TareaTypeOption,
} from "@/lib/tareas-sdk";
import {
  useCreateTarea,
  useTarea,
  useTareaOptions,
  useUpdateTarea,
} from "@/hooks/Operaciones/useTareas";
import { fromImagen, toImagen } from "./tarea-media";
import {
  CamposExtra,
  ExtraValues,
  extraErrors,
  extraPayload,
  extraValuesOf,
} from "./CamposExtra";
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
  // Solicitudes de apoyo (spec 013).
  investigacion: "Apoyo para investigar un siniestro.",
  otro: "Cualquier otro apoyo que necesites.",
  analisis_zona: "Análisis de la zona de un viaje.",
  analisis_carretero: "Análisis de la ruta de un viaje por carretera.",
};

// Los tipos de toda cuenta, mientras llegan las opciones.
const BASE_TYPES: TareaTypeOption[] = ["tarea", "correctiva", "preventiva"].map((value) => ({
  value,
  label: TAREA_TYPE_LABELS[value],
  request: false,
  fields: [],
}));

// "Sin valor" de los selects opcionales: Radix no admite un SelectItem con value "".
const NONE = "__none__";

const NO_ITEMS: string[] = [];

// Título, responsable y prioridad solo se piden donde se muestran y la descripción solo en una solicitud:
// dependen del tipo y de quién abre el modal, así que se validan a mano en `validate`.
const schema = z.object({
  type: z.string().min(1, "Tipo obligatorio"),
  title: z.string(),
  description: z.string(),
  root_cause: z.string(),
  responsible: z.string(),
  location: z.string().min(1, "Ubicación obligatoria"),
  area: z.string(),
  specialty: z.string(),
  // "AAAA-MM-DD HH:MM"; vacío = sin fecha.
  due_date: z.string(),
  priority: z.string(),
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
  /**
   * "solicitudes": la pantalla Operaciones > Solicitudes (SolicitudFormModal). Ofrece solo los tipos de
   * solicitud y nunca muestra prioridad, responsable ni fecha compromiso: los pone la cuenta.
   */
  mode?: "tareas" | "solicitudes";
}

// Alta y edición de una tarea con el mismo formulario. En edición el responsable
// no se cambia aquí: es Reasignar, en el detalle de la tarea.
//
// Una solicitud (spec 013: Investigación, Otro, Análisis de zona y Análisis carretero) usa el mismo
// formulario con otros campos: sin título (lo arma el sistema), Oficina en lugar de Ubicación, los
// datos propios de su tipo (CamposExtra) y la descripción obligatoria. Responsable, prioridad y fecha
// compromiso solo los ve quien los puede definir (un supervisor al crear; quien la atiende al
// editar): el solicitante, que solo la creó, edita Oficina, datos, descripción y adjuntos.
export function TareaFormModal({ open, tareaId, onOpenChange, mode = "tareas" }: Props) {
  const isEdit = !!tareaId;
  const requestsMode = mode === "solicitudes";
  const { data: options, isLoading: loadingOptions } = useTareaOptions();
  const detail = useTarea(open && tareaId ? tareaId : null);
  const tarea = detail.data ?? null;
  const create = useCreateTarea();
  const update = useUpdateTarea();
  const isPending = create.isPending || update.isPending;
  const [uploadingMedia, setUploadingMedia] = React.useState(false);
  const { selectedLocations } = useSelectedLocationsStore();
  // Multimedia con la misma barra de Incidencias (EvidenciaCaptura): fotos por
  // un lado; video, nota de voz y documentos por otro.
  const [photos, setPhotos] = React.useState<Imagen[]>([]);
  const [docs, setDocs] = React.useState<Imagen[]>([]);
  // "Agregar qué la causó" abre el campo; con causa guardada ya nace abierto.
  const [showCause, setShowCause] = React.useState(false);
  // Datos propios de la solicitud, por llave, y lo que falta o no cuadra de ellos.
  const [extra, setExtra] = React.useState<ExtraValues>({});
  const [extraErr, setExtraErr] = React.useState<Record<string, string>>({});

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

  // Los tipos que ofrece la cuenta a quien abre el modal (según su llave de menú); en la pantalla
  // Solicitudes, solo los de solicitud. Hasta que llegan las opciones, los tres base (en Tareas).
  const allTypes = options?.types?.length ? options.types : requestsMode ? [] : BASE_TYPES;
  const types = requestsMode ? allTypes.filter((x) => x.request) : allTypes;
  const defaultType = types.some((x) => x.value === "tarea") ? "tarea" : (types[0]?.value ?? "tarea");

  React.useEffect(() => {
    if (!open) return;
    if (!isEdit) {
      form.reset({ ...EMPTY, type: defaultType, location: defaultLocation });
      setPhotos([]);
      setDocs([]);
      setShowCause(false);
      setExtra({});
      setExtraErr({});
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
      setExtra(tarea.extra ?? {});
      setExtraErr({});
    }
    // defaultLocation y defaultType no entran: los llenan los efectos de abajo sin borrar lo que ya se escribió.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, tarea, form]);

  // Las opciones pueden llegar después de abrir el modal: solo se llena si todavía no hay ubicación.
  React.useEffect(() => {
    if (open && !isEdit && defaultLocation && !form.getValues("location")) {
      form.setValue("location", defaultLocation);
    }
  }, [open, isEdit, defaultLocation, form]);

  // Lo mismo con el tipo: si la cuenta no ofrece el que arrancó (Tarea), se pasa al primero que sí.
  React.useEffect(() => {
    // Sin tipos todavía (Solicitudes antes de que lleguen las opciones) no hay a dónde pasar, y
    // asignar el mismo valor re-renderiza por el watch: con `types` nuevo en cada render eso
    // era un ciclo infinito ("Maximum update depth exceeded").
    if (!open || isEdit || !types.length) return;
    const current = form.getValues("type");
    if (!types.some((x) => x.value === current) && current !== defaultType) {
      form.setValue("type", defaultType);
    }
  }, [open, isEdit, types, defaultType, form]);

  const type = form.watch("type");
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

  // ---- solicitudes (spec 013) ----
  // En edición el tipo es el de la tarea; en el alta, el que se eligió.
  const typeOption = types.find((x) => x.value === (isEdit ? (tarea?.type ?? type) : type));
  const isRequest = !!typeOption?.request;
  const fields = typeOption?.fields ?? [];
  // Quien solo creó la solicitud (ni la atiende ni la supervisa) no puede reasignarla: es el
  // solicitante, y no define prioridad, fecha compromiso ni responsable.
  const requesterOnly = isEdit && isRequest && !!tarea && !tarea.can.reassign;
  // Quien puede definir responsable, prioridad y fecha de una solicitud: un supervisor al crearla;
  // quien la atiende al editarla. La pantalla Solicitudes nunca los muestra.
  const manages =
    !requestsMode && (!isRequest || (isEdit ? !requesterOnly : !!options?.is_supervisor));
  const typeChoices = isEdit ? types.filter((x) => !x.request) : types;

  // Al cambiar la ubicación, el responsable y la prioridad por defecto son los del renglón de esa
  // ubicación en Tipos habilitados (si lo hay); si no, los genéricos.
  const locationDefaults = typeOption?.defaults_by_location?.[location];
  React.useEffect(() => {
    if (!open || isEdit || !locationDefaults) return;
    form.setValue("priority", locationDefaults.priority);
    form.setValue(
      "responsible",
      locationDefaults.responsible.user_id ? String(locationDefaults.responsible.user_id) : "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isEdit, location, typeOption?.value]);

  const onTypeChange = (value: string) => {
    const next = types.find((x) => x.value === value);
    form.setValue("type", value);
    if (isEdit) return;
    // Los datos son de un tipo: al cambiar de tipo se parte de cero.
    setExtra(extraValuesOf(next?.fields ?? [], {}));
    setExtraErr({});
    if (next?.defaults) {
      // Seguridad dando de alta desde Tareas: responsable y prioridad ya llenos (y cambiables).
      form.setValue("priority", next.defaults.priority);
      form.setValue(
        "responsible",
        next.defaults.responsible.user_id ? String(next.defaults.responsible.user_id) : "",
      );
    } else if (typeOption?.defaults) {
      // Salió de una solicitud: lo prellenado ya no aplica.
      form.setValue("priority", "");
      form.setValue("responsible", "");
    }
  };

  // Lo que falta o no cuadra, según el tipo y quién abre el modal. Regresa si todo está bien.
  const validate = (v: Values) => {
    let ok = true;
    const fail = (name: "title" | "description" | "responsible" | "priority", message: string) => {
      form.setError(name, { message });
      ok = false;
    };
    if (isRequest) {
      if (!v.description.trim()) fail("description", "Descripción obligatoria");
      const errors = extraErrors(fields, extra);
      setExtraErr(errors);
      if (Object.keys(errors).length) ok = false;
    } else if (!v.title.trim()) {
      fail("title", "Título obligatorio");
    }
    if (manages && !isEdit && !v.responsible) fail("responsible", "Responsable obligatorio");
    if (manages && !v.priority) fail("priority", "Prioridad obligatoria");
    return ok;
  };

  const onSubmit = (v: Values) => {
    if (!validate(v)) return;
    const media = { photos: fromImagen(photos), evidences: fromImagen(docs) };
    if (!isEdit) {
      if (isRequest) {
        const values: TareaRequestValues = {
          type: v.type,
          description: v.description.trim(),
          location: v.location,
          area: v.area,
          extra: extraPayload(fields, extra),
          ...media,
          // Solo un supervisor los define; para cualquier otra persona los pone la cuenta.
          ...(manages
            ? {
                priority: v.priority,
                responsible: Number(v.responsible),
                due_date: v.due_date,
              }
            : {}),
        };
        create.mutate(values, {
          onSuccess: (res) => {
            toast.success(`Solicitud ${res.folio || ""} creada`.replace("  ", " "));
            onOpenChange(false);
          },
          onError: (e) => toast.error((e as Error).message || "No se pudo crear la solicitud"),
        });
        return;
      }
      const values: TareaFormValues = {
        title: v.title,
        description: v.description,
        priority: v.priority,
        type: v.type,
        root_cause: v.root_cause,
        location: v.location,
        area: v.area,
        specialty: v.specialty,
        ...media,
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
    // Una solicitud no manda título (lo recalcula el backend), tipo, causa raíz ni especialidad; el
    // solicitante tampoco prioridad ni fecha: no son suyas y el backend las rechazaría.
    const values: Partial<TareaFormValues> = isRequest
      ? {
          description: v.description.trim(),
          location: v.location,
          area: v.area,
          extra: extraPayload(fields, extra),
          ...media,
          ...(manages ? { priority: v.priority } : {}),
          ...(manages && dueChanged ? { due_date: v.due_date } : {}),
        }
      : {
          title: v.title,
          description: v.description,
          priority: v.priority,
          type: v.type,
          root_cause: v.root_cause,
          location: v.location,
          area: v.area,
          specialty: v.specialty,
          ...media,
          ...(dueChanged ? { due_date: v.due_date } : {}),
        };
    update.mutate(
      { id: tareaId as string, updatedAt: tarea.updated_at, values },
      {
        onSuccess: () => {
          toast.success(isRequest ? "Solicitud actualizada" : "Tarea actualizada");
          onOpenChange(false);
        },
        onError: (e) =>
          toast.error(
            (e as Error).message ||
              (isRequest ? "No se pudo actualizar la solicitud" : "No se pudo actualizar la tarea"),
          ),
      },
    );
  };

  const kind = isRequest ? "solicitud" : "tarea";

  // ---- campos que comparten la tarea y la solicitud ----

  const descriptionField = (
    <FormField
      control={form.control}
      name="description"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{isRequest ? "* Descripción" : "Descripción"}</FormLabel>
          <FormControl>
            <Textarea rows={3} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const locationField = (
    <FormField
      control={form.control}
      name="location"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{isRequest ? "* Oficina" : "* Ubicación"}</FormLabel>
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
                <SelectValue placeholder={isRequest ? "Selecciona una oficina" : "Selecciona una ubicación"} />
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
  );

  const areaField = (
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
  );

  const responsibleField = (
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
  );

  const dueField = (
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
  );

  const priorityField = (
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
  );

  const evidenceField = (
    <div className="space-y-2">
      <p className="text-sm font-medium">{isRequest ? "Archivos adjuntos" : "Evidencias"}</p>
      <EvidenciaCaptura
        id="tarea-evidencia"
        evidencia={photos}
        setEvidencia={setPhotos}
        documento={docs}
        setDocumento={setDocs}
        onUploadingChange={setUploadingMedia}
      />
    </div>
  );

  // Los tipos como botones: con los tres de siempre, el selector segmentado de Incidencias; con
  // más (la cuenta habilitó solicitudes), botones que pasan al siguiente renglón.
  const typeSelector = isEdit && isRequest ? (
    <FormItem>
      <FormLabel>* Tipo</FormLabel>
      <Input value={typeOption?.label ?? type} disabled readOnly />
      <p className="text-xs text-slate-500">
        El tipo de una solicitud no se edita: si se eligió mal, se descarta y se captura otra.
      </p>
    </FormItem>
  ) : (
    <FormField
      control={form.control}
      name="type"
      render={({ field }) => (
        <FormItem>
          <FormLabel>* Tipo</FormLabel>
          {!typeChoices.length ? (
            loadingOptions ? (
              <p className="text-sm text-slate-500">Cargando los tipos...</p>
            ) : (
              <p className="text-sm text-amber-600">
                {requestsMode
                  ? "Esta cuenta no tiene tipos de solicitud habilitados. Pide a un administrador que los habilite en Configuración de Tareas > Tipos habilitados."
                  : "No hay tipos disponibles para tu usuario."}
              </p>
            )
          ) : typeChoices.length <= 3 ? (
            <div
              className="grid h-11 overflow-hidden rounded-lg border border-gray-200"
              style={{ gridTemplateColumns: `repeat(${Math.max(1, typeChoices.length)}, minmax(0, 1fr))` }}
            >
              {typeChoices.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={field.value === o.value}
                  onClick={() => onTypeChange(o.value)}
                  className={`border-r border-gray-200 text-sm last:border-r-0 transition-colors ${
                    field.value === o.value
                      ? "bg-blue-500 font-semibold text-white"
                      : "text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {typeChoices.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={field.value === o.value}
                  onClick={() => onTypeChange(o.value)}
                  className={`rounded-lg border px-3 py-2 text-sm transition-colors ${
                    field.value === o.value
                      ? "border-blue-500 bg-blue-500 font-semibold text-white"
                      : "border-gray-200 text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-gray-500">{TIPO_AYUDA[field.value]}</p>
          <FormMessage />
        </FormItem>
      )}
    />
  );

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
            {isEdit ? `Editar ${kind} ${tarea?.folio ?? ""}` : `Nueva ${kind}`}
          </DialogTitle>
          <DialogDescription className="text-center">
            {isEdit
              ? "El folio y el creador no cambian."
              : `La ${kind} nace en estatus Asignada.`}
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
              {typeSelector}
              {isRequest ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {locationField}
                    {areaField}
                  </div>
                  <CamposExtra
                    fields={fields}
                    states={options?.states ?? []}
                    values={extra}
                    errors={extraErr}
                    onChange={(key, value) => {
                      setExtra((prev) => ({ ...prev, [key]: value }));
                      setExtraErr((prev) => {
                        if (!prev[key]) return prev;
                        const rest = { ...prev };
                        delete rest[key];
                        return rest;
                      });
                    }}
                  />
                  {descriptionField}
                  <p className="text-xs text-slate-500">
                    El título de la solicitud se arma con sus datos.
                  </p>
                  {manages && (
                    <>
                      {responsibleField}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{dueField}</div>
                      {priorityField}
                    </>
                  )}
                  {evidenceField}
                </>
              ) : (
                <>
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
                  {descriptionField}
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
                  {responsibleField}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {locationField}
                    {areaField}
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
                    {dueField}
                  </div>
                  {priorityField}
                  {evidenceField}
                </>
              )}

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
                  disabled={isPending || uploadingMedia}
                  className="w-full bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center gap-2"
                >
                  {(isPending || uploadingMedia) && <Loader2 className="h-4 w-4 animate-spin" />}
                  {uploadingMedia ? "Subiendo archivo..." : isEdit ? "Guardar cambios" : `Crear ${kind}`}
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
