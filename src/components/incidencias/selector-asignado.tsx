"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Content as PopoverContent } from "@radix-ui/react-popover";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { getUsuariosAsignables } from "@/lib/incidencias";
import { cn } from "@/lib/utils";

// "Asignado a" de la incidencia (2612-1774): usuario del catálogo Usuarios.
// value es el id del usuario; null = sin asignar.
export function SelectorAsignado({
  enabled,
  value,
  nombreActual,
  onChange,
  disabled,
}: {
  enabled: boolean;
  value: number | null;
  /** Nombre guardado, por si el usuario ya no está en el catálogo. */
  nombreActual?: string;
  onChange: (id: number | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const { data: usuarios = [], isLoading } = useQuery({
    queryKey: ["usuariosAsignablesIncidencia"],
    queryFn: getUsuariosAsignables,
    enabled,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const seleccionado = usuarios.find((u) => u.id === value);
  const texto = seleccionado?.nombre ?? (value ? nombreActual : "") ?? "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="mt-1.5 h-11 w-full justify-between font-normal">
          <span className={cn("truncate", !texto && "text-muted-foreground")}>
            {texto || (isLoading ? "Cargando usuarios..." : "Sin asignar")}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      {/* Sin portal: fuera del modal, su trampa de foco no deja escribir en el buscador (2612-1907). */}
      <PopoverContent
        className="z-50 w-[--radix-popover-trigger-width] rounded-md border bg-popover shadow-md outline-none"
        align="start"
        sideOffset={4}>
        <Command>
          <CommandInput placeholder="Buscar usuario..." />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="Sin asignar"
                onSelect={() => {
                  onChange(null);
                  setOpen(false);
                }}>
                <Check className={cn("mr-2 h-4 w-4", value == null ? "opacity-100" : "opacity-0")} />
                Sin asignar
              </CommandItem>
              {usuarios.map((u) => (
                <CommandItem
                  key={u.id}
                  value={`${u.nombre} ${u.id}`}
                  onSelect={() => {
                    onChange(u.id);
                    setOpen(false);
                  }}>
                  <Check className={cn("mr-2 h-4 w-4", u.id === value ? "opacity-100" : "opacity-0")} />
                  {u.nombre}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
