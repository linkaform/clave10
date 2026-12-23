"use client";

import { FileText } from "lucide-react";
import { Imagen } from "@/components/upload-Image";
import { TareaEvidence } from "@/lib/tareas-sdk";

// Multimedia de tareas y comentarios. Mismo reparto que Incidencias
// (EvidenciaCaptura): las fotos van en un campo images y el video, el audio y
// los documentos en un campo files; aquí se distinguen por extensión.
const EXT_VIDEO = ["mp4", "mov", "webm", "m4v"];
const EXT_AUDIO = ["mp3", "m4a", "wav", "ogg", "aac", "weba"];
const EXT_IMAGE = ["jpg", "jpeg", "png", "gif", "webp", "heic"];
const ext = (t?: string) => {
  const limpio = (t || "").split("?")[0];
  return limpio.includes(".") ? limpio.split(".").pop()!.toLowerCase() : "";
};
export const kind = (f: TareaEvidence) => {
  const e = [ext(f.url), ext(f.name)];
  if (e.some((x) => EXT_VIDEO.includes(x))) return "video";
  if (e.some((x) => EXT_AUDIO.includes(x))) return "audio";
  if (e.some((x) => EXT_IMAGE.includes(x))) return "image";
  return "file";
};

/** {name,url} del backend <-> {file_name,file_url} de los componentes de subida. */
export const toImagen = (list: TareaEvidence[] = []): Imagen[] =>
  list.map((f) => ({ file_name: f.name, file_url: f.url }));
export const fromImagen = (list: Imagen[] = []): TareaEvidence[] =>
  list
    .filter((f) => f.file_url)
    .map((f) => ({ name: f.file_name ?? "", url: f.file_url as string }));

interface Props {
  photos?: TareaEvidence[];
  files?: TareaEvidence[];
  /** Tamaño de las miniaturas de foto. */
  compact?: boolean;
}

export function TareaMedia({ photos = [], files = [], compact }: Props) {
  if (!photos.length && !files.length) return null;
  const thumb = compact ? "w-16 h-16" : "w-24 h-24";
  // Una foto subida como archivo también se muestra como miniatura.
  const images = [...photos, ...files.filter((f) => kind(f) === "image")];
  const others = files.filter((f) => kind(f) !== "image");
  return (
    <div className="space-y-2">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((f, i) => (
            <a
              key={`${f.url}-${i}`}
              href={f.url}
              target="_blank"
              rel="noreferrer"
              className={`block ${thumb} rounded-lg overflow-hidden bg-slate-100 border border-slate-200`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.url}
                alt={f.name || "Foto"}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/sin_imagen.png";
                }}
              />
            </a>
          ))}
        </div>
      )}
      {others.map((f, i) => {
        const k = kind(f);
        return (
          <div key={`${f.url}-${i}`} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            {k === "audio" && <audio controls src={f.url} className="w-full" />}
            {k === "video" && <video controls src={f.url} className="w-full rounded-md max-h-64" />}
            <a
              href={f.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline break-all"
            >
              {k === "file" && <FileText size={14} className="shrink-0" />}
              {f.name || f.url}
            </a>
          </div>
        );
      })}
    </div>
  );
}
