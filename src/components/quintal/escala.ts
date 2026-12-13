// Uma unidade do quintal equivale a um metro. As alturas vão do chão até os
// ombros. Medir até o ponto mais alto incluiria a cauda levantada do gato.
export const ALTURA_OMBROS = {
  cao: { P: 0.3, M: 0.48, G: 0.66 },
  gato: { P: 0.18, M: 0.24, G: 0.28 },
} as const;

type Especie = keyof typeof ALTURA_OMBROS;
type Porte = keyof typeof ALTURA_OMBROS.cao;

// GLB de scripts/pets.py. Cada ciclo de marcha percorre PASSOS unidades da
// armadura (escala 1,215 no cão, 1 no gato); um clipe repete ao fim do ciclo.
const MODELOS = {
  cao: { ombros: 3.16, altura: 4.23, centroZ: -0.33, armadura: 1.215 },
  gato: { ombros: 2.74, altura: 4.37, centroZ: 0, armadura: 1 },
};
export type Marcha = "Walking" | "Trote" | "Correr";
const PASSOS: Record<Especie, Record<Marcha, number>> = {
  cao: { Walking: 2.85, Trote: 4.0, Correr: 5.1 },
  gato: { Walking: 2.65, Trote: 3.8, Correr: 4.9 },
};

// m/s no porte M. Os pets passeiam na clareira; o avatar trota e corre com Shift.
export const VELOCIDADES: Record<Especie, Record<Marcha, number>> = {
  cao: { Walking: 0.75, Trote: 1.9, Correr: 4.2 },
  gato: { Walking: 0.42, Trote: 1.3, Correr: 2.8 },
};

export function medidasPet(especie: Especie, porte: Porte) {
  const modelo = MODELOS[especie];
  const escala = ALTURA_OMBROS[especie][porte] / modelo.ombros;
  return {
    escala,
    altura: modelo.altura * escala,
    // O modelo é girado -90° em Y. O centro lateral passa de Z para -X.
    x: modelo.centroZ * escala,
    y: 0,
    passadas: Object.fromEntries(Object.entries(PASSOS[especie]).map(([m, p]) => [m, p * modelo.armadura * escala])) as Record<Marcha, number>,
  };
}
