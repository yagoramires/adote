import "server-only";
import nodemailer from "nodemailer";

const usuario = process.env.GMAIL_USER;
const senha = process.env.GMAIL_APP_PASSWORD;

const transporte = usuario && senha ? nodemailer.createTransport({ service: "gmail", auth: { user: usuario, pass: senha } }) : null;

/** Envia e-mail pelo Gmail do projeto. Sem credenciais, só registra no log: o dado já foi salvo no painel. */
export async function enviarEmail(para: string | string[], assunto: string, texto: string) {
  const destino = [para].flat().filter(Boolean);
  if (destino.length === 0) return;
  if (!transporte) {
    console.warn(`[email] GMAIL_USER/GMAIL_APP_PASSWORD ausentes; não enviado: "${assunto}" para ${destino.length} destinatário(s)`);
    return;
  }
  await transporte.sendMail({ from: `Adote <${usuario}>`, to: destino, subject: assunto, text: texto });
}

export const urlSite = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
