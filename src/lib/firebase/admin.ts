import "server-only";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function app() {
  if (getApps().length) return getApp();
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!b64) throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 não configurada");
  // base64 evita problemas com as quebras de linha da private_key em variáveis de ambiente
  return initializeApp({ credential: cert(JSON.parse(Buffer.from(b64, "base64").toString("utf8"))) });
}

export const adminDb = () => getFirestore(app());
export const adminAuth = () => getAuth(app());

/** Confere o ID token do cliente e se o e-mail está na coleção `admins`. Retorna o e-mail. */
export async function exigirAdmin(idToken: string): Promise<string> {
  const token = await adminAuth().verifyIdToken(idToken);
  const email = token.email?.toLowerCase();
  if (!email || !token.email_verified) throw new Error("Não autorizado");
  const doc = await adminDb().doc(`admins/${email}`).get();
  if (!doc.exists) throw new Error("Não autorizado");
  return email;
}
