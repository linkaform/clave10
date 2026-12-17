"use client";

// Sonidos del kiosko con Web Audio (sin archivos): un bip al reconocer y un tono
// distinto por resultado, para que se sepa qué pasó aunque no se vea la pantalla.
// Después del tono, una frase corta en voz (speechSynthesis del navegador).
// El navegador solo deja sonar después de un toque: `activarSonido` se llama en el
// botón "Iniciar kiosko" y, si arrancó solo (?kiosko=1), en el primer toque.

export type Sonido = "detectado" | "inicio" | "cierre" | "aviso" | "error" | "captura" | "completo";

// [frecuencia Hz, inicio s, duración s] de cada nota
const NOTAS: Record<Sonido, [number, number, number][]> = {
  detectado: [[1320, 0, 0.08]],
  inicio: [[880, 0, 0.14], [1320, 0.16, 0.24]], // sube: entraste
  cierre: [[1320, 0, 0.14], [880, 0.16, 0.24]], // baja: saliste
  aviso: [[660, 0, 0.16], [660, 0.22, 0.16]],
  error: [[220, 0, 0.22], [220, 0.28, 0.32]],
  captura: [[1046, 0, 0.1]], // registro: una foto lista, ya se puede mover
  completo: [[784, 0, 0.12], [1046, 0.14, 0.12], [1568, 0.28, 0.26]], // registro terminado
};

let ctx: AudioContext | null = null;

function contexto(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

/** Llamar dentro de un toque/click: desbloquea el audio del navegador. */
export async function activarSonido(): Promise<boolean> {
  const c = contexto();
  if (!c) return false;
  await c.resume().catch(() => {});
  // La voz también pide un toque la primera vez: una frase vacía la desbloquea.
  if (typeof speechSynthesis !== "undefined") speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  return c.state === "running";
}

function vozEspanol(): SpeechSynthesisVoice | undefined {
  const voces = speechSynthesis.getVoices();
  return voces.find((v) => v.lang === "es-MX") ?? voces.find((v) => v.lang.startsWith("es"));
}

/** Dice `texto` en español al terminar el tono (los tonos duran menos de 0.6 s). */
export function decir(texto: string) {
  if (typeof speechSynthesis === "undefined" || !sonidoActivo()) return;
  speechSynthesis.cancel(); // si quedó otra frase a medias, se corta
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "es-MX";
  const voz = vozEspanol();
  if (voz) u.voice = voz;
  u.rate = 1.05;
  setTimeout(() => speechSynthesis.speak(u), 550);
}

export function sonidoActivo(): boolean {
  return contexto()?.state === "running";
}

export function sonar(s: Sonido) {
  const c = contexto();
  if (!c || c.state !== "running") return;
  const t0 = c.currentTime + 0.01;
  for (const [hz, at, dur] of NOTAS[s]) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = s === "error" ? "square" : "sine";
    osc.frequency.value = hz;
    const vol = s === "error" ? 0.12 : 0.35;
    // Entrada y salida cortas para que no truene
    gain.gain.setValueAtTime(0, t0 + at);
    gain.gain.linearRampToValueAtTime(vol, t0 + at + 0.01);
    gain.gain.setValueAtTime(vol, t0 + at + dur - 0.03);
    gain.gain.linearRampToValueAtTime(0, t0 + at + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + dur + 0.02);
  }
}
