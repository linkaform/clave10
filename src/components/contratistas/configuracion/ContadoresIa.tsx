"use client";
// Configuraciones → Revisión con IA: cuántos documentos se decidieron cada mes, con y sin IA.
// Back: get_contadores_ia (cada versión cuenta una vez, en el mes de su primera decisión).
import { useQuery } from "@tanstack/react-query";
import { getContadoresIa } from "@/services/contratistas/configuracion";

const nombreMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(a, m - 1, 1).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return t[0].toUpperCase() + t.slice(1);
};

export function ContadoresIa() {
  const q = useQuery({ queryKey: ["contratistas", "contadores-ia"], queryFn: getContadoresIa });
  const meses = q.data?.meses ?? [];
  // Hasta el mes más viejo con algo: sin una cola de ceros.
  const ultimo = meses.reduce((n, m, i) => (m.total ? i : n), 0);
  const visibles = meses.slice(0, ultimo + 1);
  const maximo = Math.max(1, ...visibles.map((m) => m.total));

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-c10-surface p-5 ring-1 ring-c10-line-card">
      <div>
        <h2 className="text-base font-semibold text-c10-title">Documentos decididos por mes</h2>
        <p className="text-sm text-c10-meta">Aprobados o rechazados, según quién decidió primero. Cada versión de un documento cuenta una vez.</p>
      </div>
      {q.isLoading ? (
        <span className="text-sm text-c10-meta">Cargando…</span>
      ) : q.isError ? (
        <span className="text-sm text-red-600">No se pudieron cargar los contadores. Recarga la página.</span>
      ) : (
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[.04em] text-c10-label [&>th]:pb-2 [&>th]:font-semibold">
              <th>Mes</th>
              <th className="hidden w-[36%] min-[700px]:table-cell"><span className="sr-only">Proporción</span></th>
              <th className="text-right"><span className="mr-1.5 inline-block size-2 rounded-full bg-c10-acc" aria-hidden />Con IA</th>
              <th className="text-right"><span className="mr-1.5 inline-block size-2 rounded-full bg-c10-line-strong" aria-hidden />Sin IA</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((m) => (
              <tr key={m.mes} className="border-t border-c10-line [&>td]:py-2.5">
                <td className="text-c10-title">{nombreMes(m.mes)}</td>
                <td className="hidden pr-4 min-[700px]:table-cell" aria-hidden>
                  <span className="flex h-2 overflow-hidden rounded-full" style={{ width: `${(m.total / maximo) * 100}%` }}>
                    <span className="bg-c10-acc" style={{ flexGrow: m.con_ia }} />
                    <span className="bg-c10-line-strong" style={{ flexGrow: m.sin_ia }} />
                  </span>
                </td>
                <td className="text-right text-c10-title">{m.con_ia}</td>
                <td className="text-right text-c10-title">{m.sin_ia}</td>
                <td className="text-right font-semibold text-c10-title">{m.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
