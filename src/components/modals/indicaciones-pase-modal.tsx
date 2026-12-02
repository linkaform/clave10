"use client";

import { LogIn, MessageSquareWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  comentarios: string[];
  onCancel: () => void;
  onContinue: () => void;
}

// Indicaciones capturadas al crear el pase. Se muestran antes de registrar el
// ingreso para que el guardia las lea; cerrar sin continuar no registra nada.
export const IndicacionesPaseModal = ({ open, comentarios, onCancel, onContinue }: Props) => (
  <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
    <DialogContent
      className="max-w-md"
      onPointerDownOutside={(e) => e.preventDefault()}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <MessageSquareWarning className="h-5 w-5 text-amber-500" />
          Indicaciones del pase
        </DialogTitle>
        <DialogDescription className="text-slate-600">
          Lee las indicaciones antes de registrar el ingreso.
        </DialogDescription>
      </DialogHeader>

      <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
        {comentarios.map((c, i) => (
          <li
            key={i}
            className="whitespace-pre-wrap rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-c10-title"
          >
            {c}
          </li>
        ))}
      </ul>

      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button className="gap-2 bg-green-600 hover:bg-green-700" onClick={onContinue}>
          <LogIn size={16} />
          Leído, continuar
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
