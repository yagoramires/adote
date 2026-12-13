import { AREIA, CERCADO, ESCALA_ILHA, GUIA, INICIOS, TRILHAS, distanciaTrilha, piso } from "./terreno.ts";
import { LIVRE_DE_CONSTRUCOES } from "./vila.ts";

export const ARVORES = ["CommonTree_1", "CommonTree_2", "CommonTree_3", "CommonTree_5"];
export const GRAMAS = ["Grass_Common_Short", "Grass_Common_Tall", "Grass_Wispy_Short", "Grass_Wispy_Tall"];
export const ROCHAS = ["Rock_Medium_1", "Rock_Medium_2", "Rock_Medium_3"];
const SEIXOS = [
  ...Array.from({ length: 5 }, (_, i) => `Pebble_Round_${i + 1}`),
  "Pebble_Square_2",
];
const PEDRAS = ["Small_1", "Thin", "Small_2", "Wide", "Small_3"];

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

  // Só os inícios originais: o da trilha e o guia não podem apagar as rochas ao lado deles.
  const inicios = [INICIOS.vale, INICIOS.praia, INICIOS.mirante];
  const noPasto = (x: number, z: number) =>
    Math.abs(x) < CERCADO.lado + 1.5 && z > CERCADO.fundo - 1.5 && z < CERCADO.frente + 1.5;
  const livre = (x: number, z: number, raio: number) =>
    inicios.every(([vx, vz]) => (vx - x) ** 2 + (vz - z) ** 2 > raio ** 2) &&
    LIVRE_DE_CONSTRUCOES(x, z, raio / 2);

  // Árvores emolduram as saídas, sem encobrir o celeiro e as casas.
  incluir(ARVORES[0], -14.6, 1.8, 7.2);
  incluir(ARVORES[1], 14.8, 2.4, 7.8);
  incluir(ARVORES[2], -19.4, -21, 9.5);
  incluir(ARVORES[3], 15.8, -18.6, 7.1);
  // A quantidade de árvores e rochas acompanha a área da ilha.
  const area = ESCALA_ILHA ** 2;
  for (let i = 0, tentativa = 0; i < Math.round(32 * area) && tentativa < 300; tentativa++) {
    const x = (r() - 0.5) * 110 * ESCALA_ILHA, z = (r() - 0.5) * 100 * ESCALA_ILHA;
    if (piso(x, z) < AREIA + 0.5 || distanciaTrilha(x, z) < 3 || !livre(x, z, 5)) continue;
    if (noPasto(x, z) || (Math.abs(x) < 22 && z < 0 && z > -19)) continue;
    incluir(ARVORES[i++ % ARVORES.length], x, z, 6 + r() * 4);
  }

  for (let i = 0, tentativa = 0; i < Math.round(42 * area) && tentativa < 300; tentativa++) {
    const x = (r() - 0.5) * 115 * ESCALA_ILHA, z = (r() - 0.5) * 100 * ESCALA_ILHA;
    if (noPasto(x, z) || piso(x, z) < 0.3 || distanciaTrilha(x, z) < 2 || !livre(x, z, 3)) continue;
    incluir(ROCHAS[i++ % ROCHAS.length], x, z, 0.65 + r() * 1.15, r() * 6, -0.08);
  }

  // Cada glTF RockPath já contém várias pedras. Separe os conjuntos ao
  // longo da curva, com seixos menores nas duas bordas.
  for (const { pontos, passoInicial = 0.9, entrada, alternarQuadradas } of TRILHAS) {
    // Distribua os passos entre a pedra da bifurcação e a soleira, sem
    // acumular dois conjuntos na junção nem deixar um vazio na porta.
    let intervalo = 1.06;
    if (entrada) {
      const atePorta = pontos.slice(1).reduce((soma, [x, z], j) =>
        soma + Math.hypot(x - pontos[j][0], z - pontos[j][1]), 0) - 0.65;
      intervalo = atePorta / Math.max(1, Math.round(atePorta / intervalo));
    }
    let passo = entrada ? intervalo : passoInicial, i = 0;
    for (let j = 1; j < pontos.length; j++) {
      const [a, b] = pontos[j - 1], dx = pontos[j][0] - a, dz = pontos[j][1] - b;
      const comprimento = Math.hypot(dx, dz), giro = Math.atan2(dx, dz);
      const tx = dx / comprimento, tz = dz / comprimento;
      for (; passo < comprimento; passo += intervalo, i++) {
        const x = a + passo * tx, z = b + passo * tz;
        if (!entrada && !LIVRE_DE_CONSTRUCOES(x, z, -1)) continue;
        if (Math.abs(piso(x, z - 0.5) - piso(x, z + 0.5)) > 0.5) continue;
        const tipo = PEDRAS[i % PEDRAS.length];
        const nome = alternarQuadradas && x > CERCADO.lado && i % 2 === 0 ? "Square_Small_1" : "Round_" + tipo;
        const largura = tipo === "Wide" ? 1.08 : tipo === "Thin" ? 0.76 : 0.52 + r() * 0.22;
        incluir("RockPath_" + nome, x, z, largura, giro);
        for (let n = 0; n < 3; n++) {
          const margem = (n % 2 ? 1 : -1) * (0.65 + r() * 0.42), t = r() - 0.5;
          incluir(SEIXOS[(i * 3 + n) % SEIXOS.length], x + t * tx + margem * tz, z + t * tz - margem * tx, 0.04 + r() * 0.075);
        }
      }
      passo -= comprimento;
    }
  }

  // Capim curto no cercado, alto só na periferia.
  for (let i = 0; i < 2400; i++) {
    const x = (r() - 0.5) * (i < 550 ? 26 : 62), z = (r() - 0.5) * (i < 550 ? 22 : 55);
    const dist = distanciaTrilha(x, z);
    if (dist < 0.98 || piso(x, z) < AREIA || !livre(x, z, 0.5) || Math.hypot(x - GUIA.x, z - GUIA.z) < 1) continue;
    const alta = !noPasto(x, z) && dist > 1.6 && r() < 0.3;
    const nome = GRAMAS[(r() < 0.28 ? 2 : 0) + (alta ? 1 : 0)];
    incluir(nome, x, z, alta ? 0.22 + r() * 0.16 : 0.07 + r() * 0.075);
  }
  return lotes;
}

export const LOTES = distribuir();
