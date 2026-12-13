import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { adminDb } from "@/lib/firebase/admin";
import { bancoDeExemplo } from "@/lib/fixtures";
import { CONFIG_VAZIA, type Animal, type Config, type Lar, type Status } from "@/lib/tipos";

/** O que pode sair do servidor: nada de e-mail de admin, id de lar ou WhatsApp não autorizado. */
export type AnimalPublico = Omit<Animal, "responsavelEmail" | "larId" | "contato"> & {
  whatsappLink: string | null;
};

export const TAG_PUBLICO = "publico";

/** Usa a fixture (src/lib/fixtures.ts): forçada com ADOTE_FIXTURE=1 (ex.: deploy de teste) ou em dev sem chave de serviço. */
export const usandoFixture = () =>
  process.env.ADOTE_FIXTURE === "1" ||
  (process.env.NODE_ENV === "development" && !process.env.FIREBASE_SERVICE_ACCOUNT_BASE64);

type Contexto = { lares: Map<string, Lar>; admins: Map<string, { whatsapp?: string }>; config: Config };

/** Animais com os status pedidos + o que é preciso para montar o contato. */
async function carregar(status: Status[], slug?: string): Promise<{ animais: Animal[]; ctx: Contexto }> {
  if (usandoFixture()) {
    const b = bancoDeExemplo();
    return { animais: b.animais.filter((a) => status.includes(a.status) && (!slug || a.slug === slug)), ctx: b };
  }
  const db = adminDb();
  const consulta = slug
    ? db.collection("animais").where("slug", "==", slug).limit(1)
    : db.collection("animais").where("status", "in", status);
  const [snap, lares, admins, config] = await Promise.all([
    consulta.get(),
    db.collection("lares").get(),
    db.collection("admins").get(),
    db.doc("config/site").get(),
  ]);
  return {
    animais: snap.docs.map((d) => d.data() as Animal).filter((a) => status.includes(a.status)),
    ctx: {
      lares: new Map(lares.docs.map((d) => [d.id, d.data() as Lar])),
      admins: new Map(admins.docs.map((d) => [d.id, d.data() as { whatsapp?: string }])),
      config: { ...CONFIG_VAZIA, ...config.data() } as Config,
    },
  };
}

function paraPublico(a: Animal, ctx: Contexto): AnimalPublico {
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
    ctx.config.whatsappCentral;
  const texto = `Oi! Vi ${a.nome} no Adote e tenho interesse em adotar.`;
  return {
    ...(resto as Omit<Animal, "responsavelEmail" | "larId" | "contato">),
    cidade: lar?.cidade ?? a.cidade,
    bairro: lar?.bairro ?? a.bairro,
    whatsappLink: numero ? `https://wa.me/55${numero}?text=${encodeURIComponent(texto)}` : null,
  };
}

const ordenados = ({ animais, ctx }: { animais: Animal[]; ctx: Contexto }) =>
  animais.map((a) => paraPublico(a, ctx)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

/** Disponíveis e em conversa, para a lista e o mapa. */
export async function animaisPublicos(): Promise<AnimalPublico[]> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  return ordenados(await carregar(["disponivel", "em_conversa"]));
}

/** Qualquer animal fora de "pausado" (adotados também têm página: viram final feliz). */
export async function animalPorSlug(slug: string): Promise<AnimalPublico | null> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  return ordenados(await carregar(["disponivel", "em_conversa", "adotado"], slug))[0] ?? null;
}

/** Adotados, para Finais felizes. */
export async function animaisAdotados(): Promise<AnimalPublico[]> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  return ordenados(await carregar(["adotado"]));
}

/** Só o que as páginas públicas usam (Pix e textos). */
export async function configPublica(): Promise<Pick<Config, "pixChave" | "pixNome" | "pixCidade" | "textoDoar" | "textoLar">> {
  "use cache";
  cacheTag(TAG_PUBLICO);
  cacheLife("hours");
  const c = usandoFixture()
    ? bancoDeExemplo().config
    : ({ ...CONFIG_VAZIA, ...(await adminDb().doc("config/site").get()).data() } as Config);
  return { pixChave: c.pixChave, pixNome: c.pixNome, pixCidade: c.pixCidade, textoDoar: c.textoDoar, textoLar: c.textoLar };
}
