// Câmera do Parikrama medida quadro a quadro: três inércias exponenciais em cascata,
// taxas 2,5/s, 2,8/s e 8/s (RMSE 0,5% contra o gl-track; ver .reanimate/mundo/spec.md). Independe do FPS.
export const TAXAS = [2.5, 2.8, 8] as const;

export function amortecer(atual: number, alvo: number, taxa: number, dt: number) {
  return atual + (alvo - atual) * (1 - Math.exp(-taxa * dt));
}
