import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { adminDb } from "@/lib/firebase/admin";
import { CONFIG_VAZIA, type Animal, type Config, type Lar } from "@/lib/tipos";

/** O que pode sair do servidor: nada de e-mail de admin, id de lar ou WhatsApp não autorizado. */
export type AnimalPublico = Omit<Animal, "responsavelEmail" | "larId" | "contato"> & {
  whatsappLink: string | null;
};

export const TAG_PUBLICO = "publico";

async function contexto() {
  const db = adminDb();
  const [lares, admins, config] = await Promise.all([
    db.collection("lares").get(),
    db.collection("admins").get(),
    db.doc("config/site").get(),
  ]);
  return {
    lares: new Map(lares.docs.map((d) => [d.id, d.data() as Lar])),
    admins: new Map(admins.docs.map((d) => [d.id, d.data() as { whatsapp?: string }])),
    whatsappCentral: (config.data()?.whatsappCentral as string | undefined) ?? "",
  };
}

function paraPublico(a: Animal, ctx: Awaited<ReturnType<typeof contexto>>): AnimalPublico {
  const { responsavelEmail, larId, contato } = a;
  // Tira campos privados e o Timestamp de criadoEm (não serializa para o navegador)
  const resto: Partial<Animal> & { criadoEm?: unknown } = { ...a };
  delete resto.responsavelEmail;
  delete resto.larId;
  delete resto.contato;
  delete resto.criadoEm;
  const lar = larId ? ctx.lares.get(larId) : undefined;
  // Lar só atende se ele aceitou mostrar o número e o admin escolheu o lar; senão o responsável, senão o central
  const numero =
    (contato === "lar" && lar?.whatsappPublico && lar.whatsapp) ||
    ctx.admins.get(responsavelEmail)?.whatsapp ||
    ctx.whatsappCentral;
  const texto = `Oi! Vi ${a.nome} no Adote e tenho interesse em adotar.`;
  return {
    ...(resto as Omit<Animal, "responsavelEmail" | "larId" | "contato">),
    cidade: lar?.cidade ?? a.cidade,
    bairro: lar?.bairro ?? a.bairro,
    whatsappLink: numero ? `https://wa.me/55${numero}?text=${encodeURIComponent(texto)}` : null,
  };
}

/** Disponíveis e em conversa, para a lista e o mapa. */
export async function animaisPublicos(): Promise<AnimalPublico[]> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  const [snap, ctx] = await Promise.all([
    adminDb().collection("animais").where("status", "in", ["disponivel", "em_conversa"]).get(),
    contexto(),
  ]);
  return snap.docs
    .map((d) => paraPublico(d.data() as Animal, ctx))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Qualquer animal fora de "pausado" (adotados também têm página: viram final feliz). */
export async function animalPorSlug(slug: string): Promise<AnimalPublico | null> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  const [snap, ctx] = await Promise.all([
    adminDb().collection("animais").where("slug", "==", slug).limit(1).get(),
    contexto(),
  ]);
  const a = snap.docs[0]?.data() as Animal | undefined;
  return a && a.status !== "pausado" ? paraPublico(a, ctx) : null;
}

/** Adotados, para Finais felizes. */
export async function animaisAdotados(): Promise<AnimalPublico[]> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  const [snap, ctx] = await Promise.all([
    adminDb().collection("animais").where("status", "==", "adotado").get(),
    contexto(),
  ]);
  return snap.docs
    .map((d) => paraPublico(d.data() as Animal, ctx))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Só o que as páginas públicas usam (Pix e textos). */
export async function configPublica(): Promise<Pick<Config, "pixChave" | "pixNome" | "pixCidade" | "textoDoar" | "textoLar">> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  const c = { ...CONFIG_VAZIA, ...(await adminDb().doc("config/site").get()).data() } as Config;
  return { pixChave: c.pixChave, pixNome: c.pixNome, pixCidade: c.pixCidade, textoDoar: c.textoDoar, textoLar: c.textoLar };
}
