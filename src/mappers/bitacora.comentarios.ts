/** Comentarios de la entrada en un solo texto; aquí queda el motivo de "Autorizar con motivo". */
export const comentariosDe = (raw: any): string =>
  (Array.isArray(raw?.comentarios) ? raw.comentarios : [])
    .map((c: { comentario?: string }) => c?.comentario?.trim())
    .filter(Boolean)
    .join(" · ");
