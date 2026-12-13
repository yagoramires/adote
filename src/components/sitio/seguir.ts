// Câmera do Parikrama medida quadro a quadro: três inércias exponenciais em cascata,
// taxas ajustadas aos tempos de cruzamento de 10% até 98% da distância.
export const TAXAS = [2, 3.96, 8.5] as const;

export function amortecer(atual: number, alvo: number, taxa: number, dt: number) {
  return atual + (alvo - atual) * (1 - Math.exp(-taxa * dt));
}
