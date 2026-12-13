import { normalizarWhatsapp } from "./medidas.ts";
import type { Aceita, Porte, Tempo } from "./tipos.ts";

type Resultado<T> = { dados: T; erro?: undefined } | { dados?: undefined; erro: string };

const texto = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const emailValido = (e: string) => e === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Campo invisível que só robô preenche. */
export const HONEYPOT = "site";
export const eRobo = (f: FormData) => texto(f, HONEYPOT) !== "";

export function validarInteresse(f: FormData): Resultado<{
  slug: string;
  nome: string;
  cidade: string;
  bairro: string;
  whatsapp: string;
  email: string;
  mensagem: string;
}> {
  const d = {
    slug: texto(f, "slug"),
    nome: texto(f, "nome"),
    cidade: texto(f, "cidade"),
    bairro: texto(f, "bairro"),
    whatsapp: normalizarWhatsapp(texto(f, "whatsapp")),
    email: texto(f, "email").toLowerCase(),
    mensagem: texto(f, "mensagem", 1000),
  };
  if (!d.nome || !d.cidade || !d.bairro) return { erro: "Preencha seu nome, cidade e bairro." };
  if (!d.whatsapp) return { erro: "Coloque seu WhatsApp com DDD, por exemplo 11 91234-5678." };
  if (!emailValido(d.email)) return { erro: "Esse e-mail não parece válido." };
  if (f.get("aceite") !== "on") return { erro: "Para enviar, aceite o uso dos seus dados para o contato." };
  return { dados: d };
}

const ACEITAS = ["cao", "gato", "ambos"];
const TEMPOS = ["semanas", "meses", "indefinido"];
const PORTES = ["P", "M", "G"];

export function validarVoluntario(f: FormData): Resultado<{
  nome: string;
  whatsapp: string;
  email: string;
  cidade: string;
  bairro: string;
  aceita: Aceita;
  portes: Porte[];
  temOutrosAnimais: boolean;
  tempo: Tempo;
  mensagem: string;
  whatsappPublico: boolean;
}> {
  const aceita = texto(f, "aceita");
  const tempo = texto(f, "tempo");
  const d = {
    nome: texto(f, "nome"),
    whatsapp: normalizarWhatsapp(texto(f, "whatsapp")),
    email: texto(f, "email").toLowerCase(),
    cidade: texto(f, "cidade"),
    bairro: texto(f, "bairro"),
    aceita: aceita as Aceita,
    portes: f.getAll("portes").map(String).filter((p) => PORTES.includes(p)) as Porte[],
    temOutrosAnimais: f.get("temOutrosAnimais") === "sim",
    tempo: tempo as Tempo,
    mensagem: texto(f, "mensagem", 1000),
    whatsappPublico: f.get("whatsappPublico") === "on",
  };
  if (!d.nome || !d.cidade || !d.bairro) return { erro: "Preencha seu nome, cidade e bairro." };
  if (!d.whatsapp) return { erro: "Coloque seu WhatsApp com DDD, por exemplo 11 91234-5678." };
  if (!emailValido(d.email)) return { erro: "Esse e-mail não parece válido." };
  if (!ACEITAS.includes(aceita)) return { erro: "Diga se pode receber cães, gatos ou os dois." };
  if (d.portes.length === 0) return { erro: "Marque pelo menos um porte." };
  if (!TEMPOS.includes(tempo)) return { erro: "Diga por quanto tempo pode ficar com o bichinho." };
  if (f.get("aceite") !== "on") return { erro: "Para enviar, aceite o uso dos seus dados para o contato." };
  return { dados: d };
}
