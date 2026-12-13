"use server";

import { updateTag } from "next/cache";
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
  return db.runTransaction(async (tx) => {
    const todos = await tx.get(db.collection("admins"));
    if (todos.size <= 1) return { erro: "Não é possível remover o último admin" };
    tx.delete(db.doc(`admins/${email.toLowerCase()}`));
    return {};
  });
}

/** Depois de editar animais ou lares no painel: o site público passa a mostrar a mudança na hora. */
export async function atualizarSite(idToken: string) {
  await exigirAdmin(idToken);
  updateTag(TAG_PUBLICO);
}
