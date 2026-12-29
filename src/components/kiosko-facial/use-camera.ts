import { useCallback, useEffect, useRef, useState } from "react";

const FRAME_WIDTH = 480; // px: mantiene el base64 en ~30–50 KB (va por argv al contenedor)
const JPEG_QUALITY = 0.75;
const MAX_B64 = 90_000;

/** Abre la cámara frontal (mientras `enabled`) y regresa una función que toma un cuadro en base64. */
export function useCamera(enabled = true) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    setError("");
    if (!enabled) return;
    const video = videoRef.current;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video) {
          video.srcObject = s;
          video.onloadeddata = () => setReady(true);
        }
      })
      .catch((e) => !cancelled && setError(`No se pudo abrir la cámara: ${e?.message ?? e}`));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (video) video.srcObject = null;
    };
  }, [enabled]);

  const grab = useCallback((): string | null => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const c = canvasRef.current ?? (canvasRef.current = document.createElement("canvas"));
    c.width = FRAME_WIDTH;
    c.height = Math.round((v.videoHeight / v.videoWidth) * FRAME_WIDTH);
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    // El mini-back pasa el body como argumento de `docker exec` (tope ~128 KB por
    // argumento): si el cuadro sale pesado, se baja la calidad hasta que quepa.
    let q = JPEG_QUALITY;
    let url = c.toDataURL("image/jpeg", q);
    while (url.length > MAX_B64 && q > 0.3) {
      q -= 0.15;
      url = c.toDataURL("image/jpeg", q);
    }
    return url;
  }, []);

  return { videoRef, grab, error, ready };
}
