// Validaciones del invitado (R-02). El back valida lo mismo al guardar.
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Persona moral (12) o física (13). */
export const RFC_RE = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
export const soloDigitos = (v: string) => v.replace(/\D/g, "").slice(0, 10);
