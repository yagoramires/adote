// Cria o primeiro admin (ou adiciona outro) direto pelo Admin SDK.
// Uso: npm run seed-admin -- email@exemplo.com
import { cert, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Uso: npm run seed-admin -- email@exemplo.com");
  process.exit(1);
}

const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
if (!b64) {
  console.error("FIREBASE_SERVICE_ACCOUNT_BASE64 não está no .env.local");
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(Buffer.from(b64, "base64").toString("utf8"))) });
await getFirestore()
  .doc(`admins/${email}`)
  .set({ adicionadoPor: "setup", criadoEm: FieldValue.serverTimestamp() }, { merge: true });
console.log(`✓ ${email} agora é admin`);
