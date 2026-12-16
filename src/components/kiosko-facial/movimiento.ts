// Detección de movimiento local (sin red) para el kiosko: mientras no hay nadie,
// el kiosko solo le pregunta al back si hay una cara cuando algo se movió frente a
// la cámara. Compara una miniatura en grises de 32x24 contra la anterior y cuenta
// los pixeles que cambiaron: así también se nota a alguien que entra por una orilla.

const W = 32;
const H = 24;
// Un pixel "cambió" si su gris (0-255) se movió más que esto (el ruido de la
// cámara con la escena quieta anda en 1-5).
const UMBRAL_PIXEL = 22;
// Hay movimiento si cambió más de esta fracción de la miniatura (2.5% ≈ 19 pixeles).
const FRACCION = 0.025;

export function crearDetectorMovimiento(umbralPixel = UMBRAL_PIXEL, fraccion = FRACCION) {
  let prev: Uint8ClampedArray | null = null;
  let canvas: HTMLCanvasElement | null = null;

  /** true si el cuadro actual cambió contra el anterior (o si no se puede saber). */
  return (video: HTMLVideoElement | null): boolean => {
    if (!video || !video.videoWidth) return true;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
    }
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return true;
    ctx.drawImage(video, 0, 0, W, H);
    const rgba = ctx.getImageData(0, 0, W, H).data;
    const gris = new Uint8ClampedArray(W * H);
    for (let i = 0; i < gris.length; i++) {
      gris[i] = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 8;
    }
    const anterior = prev;
    prev = gris;
    if (!anterior) return true;
    let cambiaron = 0;
    for (let i = 0; i < gris.length; i++) if (Math.abs(gris[i] - anterior[i]) > umbralPixel) cambiaron++;
    return cambiaron > gris.length * fraccion;
  };
}
