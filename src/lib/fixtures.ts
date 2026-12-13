// Dados de exemplo: usados no desenvolvimento sem chave de serviço e pelo botão "Gerar dados de teste".
import { slugify } from "./medidas.ts";
import { animalVazio, type Animal, type Config, type Lar } from "./tipos.ts";

/** Foto de exemplo por número. shortcut: serviços públicos de placeholder, podem cair; trocar por fotos em /public se incomodar. */
export const fotoExemplo = (especie: string, n: number) =>
  especie === "gato" ? `https://cataas.com/cat?width=800&height=1000&n=${n}` : `https://placedog.net/800/1000?id=${(n % 230) + 1}`;

export const LARES_EXEMPLO: Lar[] = [
  { nome: "Marina", whatsapp: "11900000001", cidade: "São Paulo", bairro: "Pinheiros", whatsappPublico: true },
  { nome: "Carlos", whatsapp: "11900000002", cidade: "São Paulo", bairro: "Mooca", whatsappPublico: false },
  { nome: "Juliana", whatsapp: "11900000003", cidade: "Osasco", bairro: "Centro", whatsappPublico: true },
];

type Exemplo = Partial<Animal> &
  Pick<Animal, "nome" | "especie" | "sexo" | "idade" | "porte" | "pelagem" | "status"> & { lar?: number };

export const ANIMAIS_EXEMPLO: Exemplo[] = [
  { nome: "Thor", especie: "cao", sexo: "macho", idade: "adulto", porte: "G", pelagem: "Caramelo", status: "disponivel", lar: 0, contato: "lar", castrado: true, vacinado: true, vermifugado: true, convive: { criancas: "sim", caes: "sim", gatos: "nao_sei" }, descricao: "Resgatado numa avenida movimentada. Calmo, adora passeio e deita no pé de quem estiver por perto." },
  { nome: "Mel", especie: "cao", sexo: "femea", idade: "filhote", porte: "P", pelagem: "Preto", status: "disponivel", lar: 1, vacinado: true, convive: { criancas: "sim", caes: "sim", gatos: "sim" }, descricao: "Brincalhona e curiosa. Ainda está aprendendo a fazer xixi no lugar certo." },
  { nome: "Frajola", especie: "gato", sexo: "macho", idade: "adulto", porte: "M", pelagem: "Frajola", status: "disponivel", lar: 0, castrado: true, vacinado: true, vermifugado: true, fivFelv: true, convive: { criancas: "nao_sei", caes: "nao", gatos: "sim" }, descricao: "Independente, mas pede carinho na hora do café da manhã." },
  { nome: "Pipoca", especie: "gato", sexo: "femea", idade: "filhote", porte: "P", pelagem: "Tricolor", status: "em_conversa", lar: 2, contato: "lar", vacinado: true, descricao: "Encontrada numa caixa com os irmãos. É a mais corajosa da ninhada." },
  { nome: "Bidu", especie: "cao", sexo: "macho", idade: "idoso", porte: "M", pelagem: "Cinza", status: "disponivel", castrado: true, vacinado: true, vermifugado: true, cidade: "Guarulhos", bairro: "Vila Galvão", convive: { criancas: "sim", caes: "nao", gatos: "nao" }, descricao: "Senhorzinho tranquilo, quer um sofá e companhia. Toma remédio para o coração (barato)." },
  { nome: "Luna", especie: "gato", sexo: "femea", idade: "adulto", porte: "M", pelagem: "Branco", status: "disponivel", lar: 2, castrado: true, vacinado: true, fivFelv: true, descricao: "Tem um olho de cada cor e um ronronar que dá para ouvir da sala." },
  { nome: "Paçoca", especie: "cao", sexo: "femea", idade: "adulto", porte: "M", pelagem: "Malhado", status: "adotado", lar: 1, castrado: true, vacinado: true, vermifugado: true, descricao: "Foi adotada por uma família com quintal grande." },
  { nome: "Biscoito", especie: "cao", sexo: "macho", idade: "filhote", porte: "P", pelagem: "Marrom", status: "pausado", lar: 0, descricao: "Em tratamento de sarna, logo volta para o site." },
  { nome: "Nina", especie: "gato", sexo: "femea", idade: "idoso", porte: "P", pelagem: "Cinza", status: "disponivel", lar: 0, castrado: true, vacinado: true, fivFelv: true, descricao: "Calminha, gosta de janela com sol." },
  { nome: "Pretinho", especie: "cao", sexo: "macho", idade: "adulto", porte: "P", pelagem: "Preto", status: "disponivel", lar: 2, castrado: true, vacinado: true, vermifugado: true, descricao: "Pequeno no tamanho, gigante no abano de rabo." },
  { nome: "Amora", especie: "cao", sexo: "femea", idade: "adulto", porte: "G", pelagem: "Tigrado", status: "disponivel", cidade: "São Paulo", bairro: "Ipiranga", castrado: true, vacinado: true, descricao: "Grandona e doce, ótima com crianças." },
  { nome: "Mingau", especie: "gato", sexo: "macho", idade: "filhote", porte: "P", pelagem: "Branco", status: "disponivel", lar: 2, vacinado: true, descricao: "Persegue qualquer barbante que se mexa." },
];

/** Animal completo a partir do exemplo; `larIds` liga o índice do lar ao id real (ou fictício). */
export function animalDeExemplo(m: Exemplo, n: number, larIds: string[], responsavelEmail: string): Animal {
  const { lar, ...resto } = m;
  return {
    ...animalVazio(responsavelEmail),
    ...resto,
    slug: slugify(m.nome),
    larId: lar === undefined ? null : larIds[lar],
    fotos: [1, 2].map((k) => ({ url: fotoExemplo(m.especie, n * 10 + k), og: fotoExemplo(m.especie, n * 10 + k) })),
    fotoFinalFeliz: m.status === "adotado" ? fotoExemplo(m.especie, 999) : null,
  };
}

/** Banco inteiro de mentira, para as páginas públicas lerem sem Firestore. */
export function bancoDeExemplo() {
  const larIds = LARES_EXEMPLO.map((_, i) => `lar-${i}`);
  const email = "exemplo@adote.local";
  const config: Config = {
    pixChave: "adote.exemplo@example.com",
    pixNome: "Adote Exemplo",
    pixCidade: "São Paulo",
    whatsappCentral: "11900000099",
    emailCentral: email,
    textoDoar: "",
    textoLar: "",
  };
  return {
    animais: ANIMAIS_EXEMPLO.map((m, n) => animalDeExemplo(m, n, larIds, email)),
    lares: new Map(LARES_EXEMPLO.map((l, i) => [larIds[i], l])),
    admins: new Map([[email, { whatsapp: "11900000098" }]]),
    config,
  };
}
