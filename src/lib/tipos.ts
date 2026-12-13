// Modelo de dados — ver docs/spec.md → "Dados (Firestore)".

export type Especie = "cao" | "gato";
export type Sexo = "macho" | "femea";
export type Idade = "filhote" | "adulto" | "idoso";
export type Porte = "P" | "M" | "G";
export type Convivio = "sim" | "nao" | "nao_sei";
export type Status = "pausado" | "disponivel" | "em_conversa" | "adotado";
export type Foto = { url: string; og: string };

export type Animal = {
  slug: string;
  nome: string;
  especie: Especie;
  raca: string;
  sexo: Sexo;
  idade: Idade;
  porte: Porte;
  pelagem: string;
  castrado: boolean;
  vacinado: boolean;
  vermifugado: boolean;
  fivFelv: boolean;
  convive: { criancas: Convivio; caes: Convivio; gatos: Convivio };
  descricao: string;
  status: Status;
  fotos: Foto[];
  fotoFinalFeliz: string | null;
  responsavelEmail: string;
  contato: "responsavel" | "lar";
  larId: string | null;
  cidade: string;
  bairro: string;
  protetorId: string | null;
};

export type Lar = {
  nome: string;
  whatsapp: string;
  cidade: string;
  bairro: string;
  whatsappPublico: boolean;
};

export const ESPECIES: Record<Especie, string> = { cao: "Cão", gato: "Gato" };
export const SEXOS: Record<Sexo, string> = { macho: "Macho", femea: "Fêmea" };
export const IDADES: Record<Idade, string> = { filhote: "Filhote", adulto: "Adulto", idoso: "Idoso" };
export const PORTES: Record<Porte, string> = { P: "Pequeno", M: "Médio", G: "Grande" };
export const CONVIVIOS: Record<Convivio, string> = { sim: "Sim", nao: "Não", nao_sei: "Não sei" };
export const STATUS: Record<Status, string> = {
  pausado: "Pausado",
  disponivel: "Disponível",
  em_conversa: "Em conversa",
  adotado: "Adotado",
};
export const PELAGENS = [
  "Preto",
  "Branco",
  "Caramelo",
  "Cinza",
  "Marrom",
  "Tigrado",
  "Frajola",
  "Tricolor",
  "Malhado",
  "Rajado",
] as const;
export const RACAS_SUGERIDAS: Record<Especie, string[]> = {
  cao: ["SRD", "Poodle", "Pinscher", "Shih-tzu", "Labrador", "Pit Bull", "Beagle", "Dachshund", "Border Collie"],
  gato: ["SRD", "Siamês", "Persa", "Angorá", "Maine Coon", "Bengal"],
};

export const MAX_FOTOS = 6;

export function animalVazio(responsavelEmail: string): Animal {
  return {
    slug: "",
    nome: "",
    especie: "cao",
    raca: "SRD",
    sexo: "femea",
    idade: "adulto",
    porte: "M",
    pelagem: "Caramelo",
    castrado: false,
    vacinado: false,
    vermifugado: false,
    fivFelv: false,
    convive: { criancas: "nao_sei", caes: "nao_sei", gatos: "nao_sei" },
    descricao: "",
    status: "pausado",
    fotos: [],
    fotoFinalFeliz: null,
    responsavelEmail,
    contato: "responsavel",
    larId: null,
    cidade: "",
    bairro: "",
    protetorId: null,
  };
}

export type StatusInteresse = "novo" | "em_conversa" | "aprovado";
export const STATUS_INTERESSE: Record<StatusInteresse, string> = {
  novo: "Novo",
  em_conversa: "Em conversa",
  aprovado: "Aprovado",
};

export type Interessado = {
  animalId: string;
  nome: string;
  cidade: string;
  bairro: string;
  whatsapp: string;
  email: string;
  mensagem: string;
  status: StatusInteresse;
  anotacoes: string;
};

export type Aceita = "cao" | "gato" | "ambos";
export type Tempo = "semanas" | "meses" | "indefinido";
export const ACEITA: Record<Aceita, string> = { cao: "Cães", gato: "Gatos", ambos: "Cães e gatos" };
export const TEMPOS: Record<Tempo, string> = { semanas: "Algumas semanas", meses: "Alguns meses", indefinido: "Enquanto precisar" };

export type Voluntario = {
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
};

export type Config = {
  pixChave: string;
  pixNome: string;
  pixCidade: string;
  whatsappCentral: string;
  emailCentral: string;
  textoDoar: string;
  textoLar: string;
};

export const CONFIG_VAZIA: Config = {
  pixChave: "",
  pixNome: "",
  pixCidade: "",
  whatsappCentral: "",
  emailCentral: "",
  textoDoar: "",
  textoLar: "",
};
