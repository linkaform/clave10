"use client";

// Recuadro sobre la cara mientras el kiosko la analiza. La caja llega relativa a
// la imagen (0–1); `mapCoverBox` la pasa a coordenadas del contenedor, tomando en
// cuenta que el video se recorta para llenarlo (object-cover) y se ve en espejo.
import React from "react";
import type { BoxRel } from "@/lib/face-checkin";
import { Esquinas } from "./piezas";

export type FaceBoxTone = "analizando" | "acercate" | "ok" | "error";

const TONES: Record<FaceBoxTone, string> = {
  analizando: "border-button-primary",
  acercate: "border-amber-600",
  ok: "border-green-600",
  error: "border-red-600",
};

/** Caja relativa a la imagen -> relativa al contenedor (object-cover + espejo). */
export function mapCoverBox(box: BoxRel, vw: number, vh: number, cw: number, ch: number): BoxRel | null {
  if (!vw || !vh || !cw || !ch) return null;
  const scale = Math.max(cw / vw, ch / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (cw - dw) / 2;
  const oy = (ch - dh) / 2;
  const [x, y, w, h] = box;
  const left = cw - (ox + (x + w) * dw); // espejo
  const top = oy + y * dh;
  return [left / cw, top / ch, (w * dw) / cw, (h * dh) / ch];
}

/** `box` ya en coordenadas del contenedor (ver mapCoverBox). */
export function FaceBox({ box, tone }: { box: BoxRel; tone: FaceBoxTone }) {
  const [x, y, w, h] = box;
  // un poco de margen alrededor de la cara
  const pad = 0.15;
  const left = x - w * pad;
  const top = y - h * pad * 1.4;
  const width = w * (1 + pad * 2);
  const height = h * (1 + pad * 2.2);
  return (
    <div
      className="pointer-events-none absolute transition-all duration-300 ease-out"
      style={{ left: `${left * 100}%`, top: `${top * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` }}
    >
      <style>{`@keyframes c10-face-scan { 0% { top: 4% } 50% { top: 92% } 100% { top: 4% } }`}</style>
      <Esquinas color={TONES[tone]} />
      {/* línea que recorre la cara mientras se analiza */}
      {tone === "analizando" && (
        <span
          className="absolute left-[6%] right-[6%] h-0.5 bg-button-primary"
          style={{ animation: "c10-face-scan 1.6s ease-in-out infinite" }}
        />
      )}
    </div>
  );
}
