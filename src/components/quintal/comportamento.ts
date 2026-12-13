import { CERCADO } from "./terreno.ts";

// Clipes de scripts/pets.py. "Andar" usa Walking até um ponto do cercadinho.
export type Acao = "Idle" | "Andar" | "Sentar" | "Descansar" | "Lamber" | "Cocar" | "Brincar" | "Rolar" | "Deitar" | "Espreguicar" | "Pular" | "Patinha" | "Farejar" | "Trote" | "Correr";

const PESOS: Record<"cao" | "gato", Partial<Record<Acao, number>>> = {
  cao: { Andar: 30, Idle: 8, Farejar: 14, Sentar: 9, Descansar: 6, Lamber: 5, Cocar: 6, Brincar: 7, Rolar: 5, Deitar: 5, Espreguicar: 5, Pular: 4 },
  gato: { Andar: 22, Idle: 10, Farejar: 6, Sentar: 12, Descansar: 7, Lamber: 13, Cocar: 4, Brincar: 6, Rolar: 4, Deitar: 12, Espreguicar: 7, Pular: 4 },
};
// Com alguém do lado de fora da cerca: o pet vem até a frente e interage.
const PERTO: Record<"cao" | "gato", Partial<Record<Acao, number>>> = {
  cao: { Patinha: 5, Sentar: 3, Descansar: 1, Pular: 3, Brincar: 2, Idle: 2 },
  gato: { Sentar: 4, Descansar: 2, Lamber: 3, Patinha: 2, Idle: 3, Rolar: 1 },
};

function sortear(pesos: Partial<Record<Acao, number>>, sorte: number, evitar?: Acao): Acao {
  const lista = Object.entries(pesos).filter(([a]) => a !== evitar) as [Acao, number][];
  let resto = sorte * lista.reduce((s, [, p]) => s + p, 0);
  for (const [acao, peso] of lista) if ((resto -= peso) < 0) return acao;
  return lista[lista.length - 1][0];
}

/** Próxima ação, sem repetir a anterior (exceto andar), para o pet não parecer em loop. */
export function proximaAcao(especie: "cao" | "gato", perto: boolean, anterior: Acao | undefined, sorte: number) {
  return sortear(perto ? PERTO[especie] : PESOS[especie], sorte, anterior === "Andar" ? undefined : anterior);
}

// Casinha no canto do fundo (vila.ts), em coordenadas locais do cercadinho.
export const CASINHA = { x: -CERCADO.largura / 2 + 1.5, z: -CERCADO.fundo / 2 + 1.4, raio: 1.3 };
const MARGEM = 0.7;

/** Ponto livre dentro do cercadinho (x, z locais), longe da casinha e dos outros pets. */
export function pontoNoCercado(sorte: () => number, outros: { x: number; z: number }[], folga = 0.9) {
  let melhor = { x: 0, z: 0 }, distMelhor = -1;
  for (let i = 0; i < 12; i++) {
    const x = (sorte() - 0.5) * (CERCADO.largura - 2 * MARGEM);
    const z = (sorte() - 0.5) * (CERCADO.fundo - 2 * MARGEM);
    if (Math.hypot(x - CASINHA.x, z - CASINHA.z) < CASINHA.raio) continue;
    const d = Math.min(Infinity, ...outros.map((o) => Math.hypot(o.x - x, o.z - z)));
    if (d >= folga) return { x, z };
    if (d > distMelhor) [melhor, distMelhor] = [{ x, z }, d];
  }
  return melhor;
}

/** Gerador determinístico por pet: cada um tem a própria rotina, igual em todo carregamento. */
export function sementeira(semente: number) {
  let s = semente >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296);
}
