import type { Posicao } from "./colisao.ts";
import { andavel, CERCADO } from "./terreno.ts";
import { OBSTACULOS } from "./vila.ts";

// Clipes de scripts/pets.py. "Andar" usa Walking até um ponto da clareira.
export type Acao = "Idle" | "Andar" | "Sentar" | "Descansar" | "Lamber" | "Cocar" | "Brincar" | "Rolar" | "Deitar" | "Espreguicar" | "Pular" | "Patinha" | "Farejar" | "Trote" | "Correr";

const PESOS: Record<"cao" | "gato", Partial<Record<Acao, number>>> = {
  cao: { Andar: 30, Idle: 8, Farejar: 14, Sentar: 9, Descansar: 6, Lamber: 5, Cocar: 6, Brincar: 7, Rolar: 5, Deitar: 5, Espreguicar: 5, Pular: 4 },
  gato: { Andar: 22, Idle: 10, Farejar: 6, Sentar: 12, Descansar: 7, Lamber: 13, Cocar: 4, Brincar: 6, Rolar: 4, Deitar: 12, Espreguicar: 7, Pular: 4 },
};
// De perto, o pet para e interage com o visitante.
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

// Cada animal explora a vizinhança da sua vaga, sem se afastar da entrada.
export function pontoNaClareira(sorte: () => number, vaga: Posicao, outros: Posicao[]) {
  const noCercado = Math.abs(vaga.x) < CERCADO.lado && vaga.z > CERCADO.fundo && vaga.z < CERCADO.frente;
  for (let i = 0; i < 12; i++) {
    const angulo = sorte() * Math.PI * 2, raio = 0.4 + sorte() * 0.7;
    const x = vaga.x + Math.sin(angulo) * raio, z = vaga.z + Math.cos(angulo) * raio;
    // Reserve a entrada e o corredor até o celeiro mesmo com os portões abertos.
    if (noCercado && (Math.abs(x) < 1.45 || Math.abs(x) > CERCADO.lado - 1 ||
        z < CERCADO.fundo + 1 || z > CERCADO.frente - 1)) continue;
    // Fora do cercado (figurantes), só não pise na praia.
    if (!noCercado && !andavel(x, z)) continue;
    if (OBSTACULOS.some(o => Math.hypot(o.x - x, o.z - z) < o.raio + 0.7)) continue;
    if (outros.every(o => Math.hypot(o.x - x, o.z - z) >= 1.2)) return { x, z };
  }
  return null;
}

/** Gerador determinístico por pet: cada um tem a própria rotina, igual em todo carregamento. */
export function sementeira(semente: number) {
  let s = semente >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296);
}
