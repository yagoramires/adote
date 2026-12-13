/** Reduz para caber em `max` no lado maior, sem ampliar. */
export function dimensoes(w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Recorte central da origem que preenche o alvo sem distorcer (object-fit: cover). */
export function recorteCapa(w: number, h: number, alvoW: number, alvoH: number) {
  const escala = Math.max(alvoW / w, alvoH / h);
  const sw = alvoW / escala;
  const sh = alvoH / escala;
  return { sx: (w - sw) / 2, sy: (h - sh) / 2, sw, sh };
}

/** "Bolinha de Neve!" → "bolinha-de-neve" */
export function slugify(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Só dígitos; aceita "(11) 91234-5678" ou "+55 11 ...". Vazio se não parecer um celular BR. */
export function normalizarWhatsapp(texto: string) {
  let d = texto.replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : "";
}

/** "11912345678" → "(11) 91234-5678" */
export function formatarWhatsapp(d: string) {
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}
