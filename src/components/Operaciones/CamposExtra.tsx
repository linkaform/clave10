"use client";

import * as React from "react";
import { format } from "date-fns";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import DateTimePicker from "@/components/dateTimerPicker";
import { DetailField } from "@/components/common/DetailPanel";
import { cn } from "@/lib/utils";
import {
  TareaExtra,
  TareaExtraKey,
  TareaOption,
  TareaTypeField,
} from "@/lib/tareas-sdk";
import { formatDay } from "./tareas-columns";

// Los datos propios de un tipo de solicitud (spec operaciones-013): el esquema de cada tipo lo
// manda get_tarea_options (`types[].fields`) y de aquí salen el formulario (CamposExtra, que usan
// el modal de Tareas y el de Solicitudes) y su lectura en el panel (DatosDeLaSolicitud). Todos los
// valores son texto: los estados, el nombre del estado; las fechas, "AAAA-MM-DD"; el motivo, su valor.

/** Lo que escribió o eligió quien captura, por llave; "" = vacío. */
export type ExtraValues = Record<string, string>;

/** Un "AAAA-MM-DD" como Date sin pasar por el huso: new Date("2026-12-20") lo correría un día. */
const parseDay = (value?: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : undefined;
};

const toDay = (date: Date) => format(date, "yyyy-MM-dd");

/** Las opciones de un campo: las de su radio o, si es un select de estado, los estados. */
const optionsOf = (field: TareaTypeField, states: TareaOption[]): TareaOption[] =>
  field.options ?? (field.source === "states" ? states : []);

// Select con búsqueda: 32 estados no se manejan bien con un select simple. La lista va dentro del
// mismo contenedor (no en un Popover con portal): dentro del modal de la tarea, un Popover queda
// fuera del diálogo y su trampa de foco devolvía el foco al botón, así que el buscador no recibía
// lo que se escribía.
function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  options: TareaOption[];
  placeholder: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  // Se cierra al hacer clic fuera.
  React.useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        // Escape cierra la lista y no el diálogo.
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <Button
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        aria-invalid={invalid}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cn("w-full justify-between font-normal", invalid && "border-red-500")}
      >
        <span className={cn("truncate", !selected && "text-muted-foreground")}>
          {selected?.label ?? (value || placeholder)}
        </span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </Button>
      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-md border bg-popover text-popover-foreground shadow-md">
          <Command>
            <CommandInput placeholder="Buscar..." autoFocus />
            <CommandList>
              <CommandEmpty>Sin resultados.</CommandEmpty>
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem
                    key={o.value}
                    value={o.label}
                    onSelect={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn("mr-2 h-4 w-4", o.value === value ? "opacity-100" : "opacity-0")}
                    />
                    {o.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}

// Fecha del viaje con el DateTimePicker de la casa, sin hora. Va en un componente aparte para
// que el Date no cambie en cada render del modal. Se permiten días pasados: una solicitud puede
// pedirse con el viaje ya en curso, y una ya guardada no debe quedar con la fecha bloqueada.
function Dia({
  value,
  onChange,
  minDate,
}: {
  value: string;
  onChange: (value: string) => void;
  minDate?: Date;
}) {
  const date = React.useMemo(() => parseDay(value), [value]);
  return (
    <DateTimePicker
      showTime={false}
      allowPast
      minDate={minDate}
      placeholder="Selecciona una fecha"
      date={date}
      setDate={(d) => onChange(d ? toDay(d) : "")}
    />
  );
}

interface CamposProps {
  /** Los campos del tipo (get_tarea_options > types[].fields). */
  fields: TareaTypeField[];
  /** Los 32 estados (get_tarea_options > states). */
  states: TareaOption[];
  values: ExtraValues;
  onChange: (key: TareaExtraKey, value: string) => void;
  /** Mensaje de error por llave (de lo que el modal valida antes de mandar). */
  errors?: Record<string, string>;
  disabled?: boolean;
}

/** Formulario de los datos propios de un tipo de solicitud. */
export function CamposExtra({ fields, states, values, onChange, errors, disabled }: CamposProps) {
  if (!fields.length) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {fields.map((field) => {
        const value = values[field.key] ?? "";
        const error = errors?.[field.key];
        return (
          <div
            key={field.key}
            // El radio (tres botones) y el texto largo ocupan el renglón completo.
            className={cn("space-y-2", field.type === "radio" && "sm:col-span-2")}
          >
            <Label>
              {field.required ? "* " : ""}
              {field.label}
            </Label>
            {field.type === "select" && (
              <SearchableSelect
                value={value}
                onChange={(v) => onChange(field.key, v)}
                options={optionsOf(field, states)}
                placeholder={`Selecciona ${field.label.toLowerCase()}`}
                disabled={disabled}
                invalid={!!error}
              />
            )}
            {field.type === "text" && (
              <Input
                value={value}
                disabled={disabled}
                aria-invalid={!!error}
                className={cn(error && "border-red-500")}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            )}
            {field.type === "date" && (
              <Dia
                value={value}
                onChange={(v) => onChange(field.key, v)}
                // Que el término no sea anterior al inicio: el backend lo exige igual.
                minDate={field.key === "trip_end" ? parseDay(values.trip_start) : undefined}
              />
            )}
            {field.type === "radio" && (
              <div
                className="grid gap-2"
                style={{ gridTemplateColumns: `repeat(${Math.max(1, optionsOf(field, states).length)}, minmax(0, 1fr))` }}
              >
                {optionsOf(field, states).map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    disabled={disabled}
                    aria-pressed={value === o.value}
                    onClick={() => onChange(field.key, o.value)}
                    className={cn(
                      "rounded-md border px-2 py-2 text-sm font-medium transition-colors",
                      value === o.value
                        ? "border-blue-500 bg-blue-500 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                      error && value !== o.value && "border-red-300",
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            {error && <p className="text-sm font-medium text-red-500">{error}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** Los datos de una solicitud que faltan o no cuadran: {llave: mensaje}; vacío si está bien. */
export function extraErrors(fields: TareaTypeField[], values: ExtraValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (field.required && !(values[field.key] ?? "").trim()) {
      errors[field.key] = `${field.label} obligatorio`;
    }
  }
  const { trip_start: start, trip_end: end } = values;
  if (start && end && end < start && !errors.trip_end) {
    errors.trip_end = "La fecha de término no puede ser anterior a la de inicio";
  }
  return errors;
}

/** Valor listo para el formulario: lo que la tarea trae, con "" en lo que no tiene. */
export const extraValuesOf = (fields: TareaTypeField[], extra?: TareaExtra): ExtraValues =>
  Object.fromEntries(fields.map((f) => [f.key, extra?.[f.key] ?? ""]));

/** Lo que se manda en `extra`: todos los campos del tipo (los vacíos viajan como "" y el backend los toma por ausentes). */
export const extraPayload = (fields: TareaTypeField[], values: ExtraValues): TareaExtra =>
  Object.fromEntries(fields.map((f) => [f.key, (values[f.key] ?? "").trim()])) as TareaExtra;

/** Cómo se lee un dato de la solicitud: fechas con formato de día, el radio con su etiqueta. */
const shown = (field: TareaTypeField, value: string, states: TareaOption[]) => {
  if (!value) return "";
  if (field.type === "date") return formatDay(value);
  return optionsOf(field, states).find((o) => o.value === value)?.label ?? value;
};

/** Los datos propios de una solicitud para el panel, como `DetailField`s (dentro de un <dl>). */
export function DatosDeLaSolicitud({
  fields,
  states,
  extra,
}: {
  fields: TareaTypeField[];
  states: TareaOption[];
  extra?: TareaExtra;
}) {
  return (
    <>
      {fields.map((field) => (
        <DetailField
          key={field.key}
          label={field.label}
          value={shown(field, extra?.[field.key] ?? "", states)}
        />
      ))}
    </>
  );
}
