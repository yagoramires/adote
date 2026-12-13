import { AREIA, VAGAS, centroTrilha, distanciaTrilha, piso } from "./terreno.ts";
import { LIVRE_DE_CONSTRUCOES } from "./vila.ts";

export const ARVORES = ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_5"];
export const GRAMAS = ["Grass_Common_Short", "Grass_Common_Tall", "Grass_Wispy_Short", "Grass_Wispy_Tall"];
export const ROCHAS = ["Rock_Medium_1", "Rock_Medium_2", "Rock_Medium_3"];
const SEIXOS = [
  ...Array.from({ length: 5 }, (_, i) => `Pebble_Round_${i + 1}`),
  ...Array.from({ length: 6 }, (_, i) => `Pebble_Square_${i + 1}`),
];
const PISOS = ["Small_1", "Thin", "Small_2", "Wide", "Small_3"];

export function aleatorio(semente: number) {
  return () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;
}

export type Ponto = { x: number; z: number; tamanho: number; giro: number; elevar: number };

// Tamanhos em metros. Plantas e árvores são medidas pela altura acima do
// pivô do glTF. Para pedras e conjuntos de calçamento usamos a largura.
function distribuir() {
  const lotes = new Map<string, Ponto[]>();
  const r = aleatorio(21);
  function incluir(nome: string, x: number, z: number, tamanho: number, giro = r() * Math.PI * 2, elevar = 0) {
    const pontos = lotes.get(nome) ?? [];
    pontos.push({ x, z, tamanho, giro, elevar });
    lotes.set(nome, pontos);
  }

  const vagas = [...VAGAS.cao, ...VAGAS.gato, [0, 4]];
  // Fora das vagas dos pets e das casas, celeiros e cercados.
  const livre = (x: number, z: number, raio: number) =>
    vagas.every(([vx, vz]) => (vx - x) ** 2 + (vz - z) ** 2 > raio ** 2) && LIVRE_DE_CONSTRUCOES(x, z, raio / 4);

  function arvore(i: number, x: number, z: number, altura: number) {
    incluir(ARVORES[i % ARVORES.length], x, z, altura);
    // O Laetiporus cresce na madeira. Encaixe a base no lado frontal do tronco.
    if (i % 3 === 0) incluir("Mushroom_Laetiporus", x, z + altura * 0.043, 0.16 + r() * 0.08, 0, 0.38 + r() * 0.42);
    for (let k = 0; k < 3; k++) {
      incluir("Mushroom_Common", x + r() * 0.8 - 0.4, z + 0.7 + r() * 0.55, 0.1 + r() * 0.08);
    }
  }

  arvore(0, -6.7, -0.7, 6.5);
  arvore(1, 7.2, -1.5, 7.2);
  arvore(2, -30, -32, 10.5);
  for (let i = 0, tentativa = 0; i < 32 && tentativa < 300; tentativa++) {
    const x = (r() - 0.5) * 110, z = (r() - 0.5) * 100;
    if (piso(x, z) < AREIA + 0.5 || distanciaTrilha(x, z) < 3 || !livre(x, z, 5)) continue;
    if (Math.abs(x) < 10 && z > -18 && z < 16) continue;
    arvore(i++, x, z, 6 + r() * 4);
  }

  for (let i = 0, tentativa = 0; i < 42 && tentativa < 300; tentativa++) {
    const x = (r() - 0.5) * 115, z = (r() - 0.5) * 100;
    if (piso(x, z) < 0.15 || distanciaTrilha(x, z) < 2 || !livre(x, z, 2.5)) continue;
    incluir(ROCHAS[i++ % ROCHAS.length], x, z, 0.65 + r() * 1.15, r() * 6, -0.08);
  }

  // Cada glTF RockPath já contém várias pedras. Separe os conjuntos ao
  // longo da curva, com seixos menores nas duas bordas.
  function trilha(lado: number, inicio: number, fim: number) {
    const forma = lado > 0 ? "Square" : "Round";
    const passo = lado === 0 ? 1.14 : 0.92;
    for (let i = 0, z = inicio; z >= fim; i++, z -= passo) {
      const x = centroTrilha(z, lado);
      if (Math.abs(piso(x, z - 0.5) - piso(x, z + 0.5)) > 0.5) continue;
      const giro = Math.atan(centroTrilha(z + 0.5, lado) - centroTrilha(z - 0.5, lado));
      const tipo = PISOS[i % PISOS.length];
      const largura = tipo === "Wide" ? 1.14 : tipo === "Thin" ? 0.76 : 0.52 + r() * 0.22;
      incluir(`RockPath_${forma}_${tipo}`, x + (r() - 0.5) * 0.35, z, largura, giro);
      for (let k = 0; k < 3; k++) {
        const pz = z + r() - 0.5;
        const px = centroTrilha(pz, lado) + (k % 2 ? 1 : -1) * (0.61 + r() * 0.48);
        incluir(SEIXOS[(i * 3 + k) % SEIXOS.length], px, pz, 0.04 + r() * 0.075);
      }
    }
  }
  trilha(0, 21, 1);
  trilha(-1, 0, -33);
  trilha(1, 0, -33);

  // Touceiras baixas perto dos animais, capim mais alto fora das trilhas.
  for (let i = 0; i < 3400; i++) {
    const z = i < 1900 ? 10 - r() * 35 : (r() - 0.5) * 98;
    const lado = r() < 0.5 ? -1 : 1;
    const x = i < 1900 ? centroTrilha(z, lado) + (r() - 0.5) * 10 : (r() - 0.5) * 82;
    const dist = distanciaTrilha(x, z);
    if (dist < 0.98 || piso(x, z) < AREIA || !livre(x, z, 0.48)) continue;
    const alta = dist > 1.6 && livre(x, z, 1.35) && r() < 0.3;
    const nome = GRAMAS[(r() < 0.28 ? 2 : 0) + (alta ? 1 : 0)];
    incluir(nome, x, z, alta ? 0.22 + r() * 0.16 : 0.08 + r() * 0.095);
  }
  // Pequenos grupos nas bordas da clareira, fora dos pontos de encontro.
  arvore(3, -14.6, -14.4, 7.1);
  arvore(4, -16.2, -9.4, 6.3);
  arvore(2, 6.4, -21, 6.6);
  incluir(ROCHAS[0], 4.45, 0.55, 1.42, 1.96, -0.07);
  incluir(ROCHAS[1], 3.73, 0.91, 0.69, 3.1, -0.06);
  incluir(ROCHAS[2], 5.05, 1.06, 0.52, 0.16, -0.05);
  incluir(ROCHAS[1], -4.78, -0.47, 1.21, 0.18, -0.06);
  incluir(ROCHAS[2], -5.43, -0.35, 0.7, 2.1, -0.07);
  return lotes;
}

export const LOTES = distribuir();
