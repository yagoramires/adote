"use server";

import { updateTag } from "next/cache";
import { enviarEmail, urlSite } from "@/lib/email";
import { adminDb, exigirAdmin } from "@/lib/firebase/admin";
import { TAG_PUBLICO } from "@/lib/publico";

/** Remover admin passa pelo servidor para garantir que nunca se remove o último. */
export async function removerAdmin(idToken: string, email: string): Promise<{ erro?: string }> {
  try {
    await exigirAdmin(idToken);
  } catch {
    return { erro: "Não autorizado" };
  }
  const db = adminDb();
  // Next esconde a mensagem de erros lançados em produção, então devolvemos o erro como valor
  const r = await db.runTransaction<{ erro?: string }>(async (tx) => {
    const todos = await tx.get(db.collection("admins"));
    if (todos.size <= 1) return { erro: "Não é possível remover o último admin" };
    tx.delete(db.doc(`admins/${email.toLowerCase()}`));
    return {};
  });
  // O WhatsApp de quem saiu não pode seguir no site como contato dos animais dele
  if (!r.erro) updateTag(TAG_PUBLICO);
  return r;
}

/** Depois de editar animais ou lares no painel: o site público passa a mostrar a mudança na hora. */
export async function atualizarSite(idToken: string) {
  await exigirAdmin(idToken);
  updateTag(TAG_PUBLICO);
}

/** Animal adotado: avisa por e-mail os outros interessados que deixaram e-mail. Devolve quantos foram avisados. */
export async function avisarInteressados(idToken: string, animalId: string, adotanteId: string | null) {
  await exigirAdmin(idToken);
  const db = adminDb();
  const [animal, snap] = await Promise.all([
    db.doc(`animais/${animalId}`).get(),
    db.collection("interessados").where("animalId", "==", animalId).get(),
  ]);
  const nome = (animal.data()?.nome as string | undefined) ?? "o bichinho";
  const destinos = snap.docs.filter((d) => d.id !== adotanteId && d.data().email).map((d) => d.data().email as string);
  // Um e-mail por pessoa, para ninguém ver o endereço dos outros
  await Promise.all(
    destinos.map((para) =>
      enviarEmail(
        para,
        `${nome} encontrou um lar 💛`,
        `Oi! Obrigado pelo interesse em adotar ${nome}. Essa adoção já aconteceu, mas tem outros bichinhos esperando por uma família:\n\n${urlSite()}\n\nCom carinho,\nAdote`,
      ),
    ),
  );
  return destinos.length;
}
