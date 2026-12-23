// Número con separador de miles (es-MX)
export const n = (v: number) => Number(v || 0).toLocaleString("es-MX");

// ───── dinero, porcentajes y duraciones ─────
export const money = (v: number) => "$" + Math.round(v || 0).toLocaleString("es-MX");
export const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pct = (v: number | null | undefined) => (v == null ? "—" : f1(v) + "%");
export const dur = (h: number) => (h >= 48 ? f1(h / 24) + " días" : f1(h) + " h"); // h = horas
// Tiempo entre dos momentos, en ms: "10 min", "8 h 17 min", "2 d 3 h"
export const lapso = (ms: number) => {
  const m = Math.round(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const [a, b] = d ? [`${n(d)} d`, h % 24 && `${h % 24} h`] : h ? [`${h} h`, m % 60 && `${m % 60} min`] : [`${m} min`, 0];
  return b ? `${a} ${b}` : a;
};
export const hh = (h: number) => String(h).padStart(2, "0") + ":00";
export const plural = (k: number, uno: string, varios: string) => `${n(k)} ${k === 1 ? uno : varios}`;

// ───── fechas en milisegundos ─────
export const HORA = 36e5;
export const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MESL = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const sod = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDias = (t: number, k: number) => { const d = new Date(t); d.setDate(d.getDate() + k); return d.getTime(); };
export const lunes = (t: number) => { const d = new Date(sod(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };

// ───── listas ─────
// Agrupa y ordena de más a menos
export const grupo = <T,>(l: T[], f: (x: T) => string) => {
  const m = new Map<string, T[]>();
  l.forEach(r => { const k = f(r); const v = m.get(k) ?? []; v.push(r); m.set(k, v); });
  return [...m].map(([k, v]) => ({ k, v })).sort((a, b) => b.v.length - a.v.length || a.k.localeCompare(b.k));
};
export const suma = <T,>(l: T[], f: (x: T) => number) => l.reduce((a, r) => a + f(r), 0);
export const uniq = <T,>(l: T[]) => [...new Set(l)];
