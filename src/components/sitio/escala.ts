// Uma unidade do sítio equivale a um metro. As alturas vão do chão até os
// ombros. Medir até o ponto mais alto incluiria a cauda levantada do gato.
export const ALTURA_OMBROS = {
  cao: { P: 0.3, M: 0.48, G: 0.66 },
  gato: { P: 0.18, M: 0.24, G: 0.28 },
} as const;

type Especie = keyof typeof ALTURA_OMBROS;
type Porte = keyof typeof ALTURA_OMBROS.cao;

// Medidas locais dos FBX em Idle. O avanço é o percurso da pata dianteira
// apoiada durante meio ciclo de Walking, em unidades do arquivo.
const FBX = {
  cao: { ombros: 325, altura: 439, base: -8, centroZ: -31, avanco: 178 },
  gato: { ombros: 281, altura: 450, base: -4, centroZ: 0, avanco: 147 },
};

export function medidasPet(especie: Especie, porte: Porte) {
  const modelo = FBX[especie];
  const escala = ALTURA_OMBROS[especie][porte] / modelo.ombros;
  return {
    escala,
    altura: modelo.altura * escala,
    // O modelo é girado -90° em Y. O centro lateral passa de Z para -X.
    x: modelo.centroZ * escala,
    y: -modelo.base * escala,
    passada: 2 * modelo.avanco * escala,
  };
}
