"use server";

import { createHash } from "node:crypto";
import { checkBotId } from "botid/server";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { enviarEmail, urlSite } from "@/lib/email";
import { adminDb } from "@/lib/firebase/admin";
import { usandoFixture } from "@/lib/publico";
import { formatarWhatsapp } from "@/lib/medidas";
import type { Animal, Config } from "@/lib/tipos";
import { eRobo, validarInteresse, validarVoluntario } from "@/lib/validacao";

export type RespostaForm = { ok?: boolean; erro?: string };

const MAX_ENVIOS_POR_DIA = 3;
const SEIS_MESES_MS = 182 * 24 * 60 * 60 * 1000;
const expiraEm = (ms: number) => Timestamp.fromMillis(Date.now() + ms);

/** Robô (BotID ou campo escondido) e limite diário por telefone. Devolve a mensagem de erro, se barrar. */
async function barrar(form: FormData, whatsapp: string): Promise<string | undefined> {
  if (eRobo(form) || (await checkBotId()).isBot) return "Não deu para enviar agora. Tente de novo em instantes.";
  const db = adminDb();
  const hoje = new Date().toISOString().slice(0, 10);
  // Guarda só o hash do telefone, não o número
  const ref = db.doc(`limites/${createHash("sha256").update(whatsapp).digest("hex").slice(0, 32)}_${hoje}`);
  const passou = await db.runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).data()?.n as number | undefined) ?? 0;
    if (n >= MAX_ENVIOS_POR_DIA) return true;
    tx.set(ref, { n: n + 1, expiraEm: expiraEm(2 * 24 * 60 * 60 * 1000) });
    return false;
  });
  if (passou) return "Você já enviou vários formulários hoje. Tente de novo amanhã ou chame no WhatsApp.";
}

async function config() {
  return ((await adminDb().doc("config/site").get()).data() ?? {}) as Partial<Config>;
}

export async function enviarInteresse(_: RespostaForm, form: FormData): Promise<RespostaForm> {
  const v = validarInteresse(form);
  if (!v.dados) return { erro: v.erro };
  const d = v.dados;
  if (usandoFixture()) return { ok: true }; // dev sem chave: só confirma, nada é gravado
  const barrado = await barrar(form, d.whatsapp);
  if (barrado) return { erro: barrado };

  const db = adminDb();
  const snap = await db.collection("animais").where("slug", "==", d.slug).limit(1).get();
  const doc = snap.docs[0];
  const animal = doc?.data() as Animal | undefined;
  if (!doc || !animal || !["disponivel", "em_conversa"].includes(animal.status))
    return { erro: "Esse bichinho não está mais disponível para adoção." };

  await db.collection("interessados").add({
    animalId: doc.id,
    nome: d.nome,
    cidade: d.cidade,
    bairro: d.bairro,
    whatsapp: d.whatsapp,
    email: d.email,
    mensagem: d.mensagem,
    status: "novo",
    anotacoes: "",
    criadoEm: FieldValue.serverTimestamp(),
    expiraEm: expiraEm(SEIS_MESES_MS),
  });

  // Avisa só o responsável; se ele saiu da lista de admins, vai para o e-mail central
  const responsavelExiste = (await db.doc(`admins/${animal.responsavelEmail}`).get()).exists;
  const para = responsavelExiste ? animal.responsavelEmail : ((await config()).emailCentral ?? "");
  await enviarEmail(
    para,
    `Novo interessado em adotar ${animal.nome}`,
    [
      `${d.nome} quer adotar ${animal.nome}.`,
      "",
      `WhatsApp: ${formatarWhatsapp(d.whatsapp)}`,
      d.email ? `E-mail: ${d.email}` : null,
      `Mora em: ${d.bairro}, ${d.cidade}`,
      d.mensagem ? `\nMensagem:\n${d.mensagem}` : null,
      "",
      `Ver no painel: ${urlSite()}/admin/interessados`,
    ]
      .filter((l) => l !== null)
      .join("\n"),
  ).catch((e) => console.error("[email] interesse", e));

  return { ok: true };
}

export async function enviarVoluntario(_: RespostaForm, form: FormData): Promise<RespostaForm> {
  const v = validarVoluntario(form);
  if (!v.dados) return { erro: v.erro };
  const d = v.dados;
  if (usandoFixture()) return { ok: true }; // dev sem chave: só confirma, nada é gravado
  const barrado = await barrar(form, d.whatsapp);
  if (barrado) return { erro: barrado };

  await adminDb()
    .collection("voluntarios")
    .add({ ...d, criadoEm: FieldValue.serverTimestamp(), expiraEm: expiraEm(SEIS_MESES_MS) });

  const c = await config();
  await enviarEmail(
    c.emailCentral ?? "",
    `${d.nome} quer ser lar temporário`,
    `${d.nome} (${d.bairro}, ${d.cidade}) se inscreveu para ser lar temporário.\n\nWhatsApp: ${formatarWhatsapp(d.whatsapp)}\n\nVer no painel: ${urlSite()}/admin/voluntarios`,
  ).catch((e) => console.error("[email] voluntário", e));

  return { ok: true };
}
