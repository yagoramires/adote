import { Matrix4, Quaternion, Vector3 } from "three";
import { CASAS, CELEIRO, CERCADO, GALINHEIROS, GUIA, MOINHO, piso } from "./terreno.ts";

// Medieval Village MegaKit e Farm Buildings (Quaternius), tudo em metros.
// As peças da vila já vêm em escala real: grid de 2 m, andar de 3,12 m e
// porta de 2,1 m, por isso entram com escala 1. Os FBX da fazenda vêm em
// centímetros e são ajustados pela altura real de cada construção.

export type Area = { x: number; z: number; raio: number };

const ANDAR = 3.12;
const CIMA = new Vector3(0, 1, 0);

export const PECAS = new Map<string, Matrix4[]>();
export const OBSTACULOS: Area[] = [];
// Clareiras onde não nascem árvores, rochas nem grama alta.
export const CLAREIRAS: Area[] = [];

type Lugar = { x: number; y: number; z: number; giro: number };

function colocar(nome: string, base: Lugar, x: number, y: number, z: number, giro = 0) {
  const c = Math.cos(base.giro), s = Math.sin(base.giro);
  const posicao = new Vector3(base.x + c * x + s * z, base.y + y, base.z - s * x + c * z);
  const matriz = new Matrix4().compose(posicao, new Quaternion().setFromAxisAngle(CIMA, base.giro + giro), new Vector3(1, 1, 1));
  const lista = PECAS.get(nome) ?? [];
  lista.push(matriz);
  PECAS.set(nome, lista);
}

function obstaculo(base: Lugar, x: number, z: number, raio: number) {
  const c = Math.cos(base.giro), s = Math.sin(base.giro);
  OBSTACULOS.push({ x: base.x + c * x + s * z, z: base.z - s * x + c * z, raio });
}

// Discos de raio 1 m a cada 1 m cobrem a planta com no máximo 27 cm de folga nos cantos.
function solido(base: Lugar, largura: number, fundo: number) {
  const c = Math.cos(base.giro), s = Math.sin(base.giro);
  const nx = Math.max(1, Math.round(largura - 1.8)), nz = Math.max(1, Math.round(fundo - 1.8));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = nx === 1 ? 0 : -largura / 2 + 0.9 + (i * (largura - 1.8)) / (nx - 1);
      const z = nz === 1 ? 0 : -fundo / 2 + 0.9 + (j * (fundo - 1.8)) / (nz - 1);
      OBSTACULOS.push({ x: base.x + c * x + s * z, z: base.z - s * x + c * z, raio: Math.min(1, largura / 2, fundo / 2) });
    }
  }
  CLAREIRAS.push({ x: base.x, z: base.z, raio: Math.hypot(largura, fundo) / 2 + 1.2 });
}

// Cada prédio tem um patamar nivelado na malha do terreno.
function assentar(x: number, z: number, giro: number): Lugar {
  return { x, z, giro, y: piso(x, z) - 0.01 };
}

type Lado = "frente" | "fundos" | "direita" | "esquerda";
type Casa = {
  x: number; z: number; giro: number;
  largura: 4 | 6; fundo: 4 | 6;
  // Uma lista de paredes por andar e por lado, na ordem das células.
  andares: Record<Lado, string[]>[];
  chamine?: "Prop_Chimney" | "Prop_Chimney2";
  extras?: (base: Lugar, topo: number) => void;
};

// Cada lado: posição da célula i e giro que leva o +z da peça para fora.
function celula(lado: Lado, i: number, largura: number, fundo: number): [number, number, number] {
  if (lado === "frente") return [-largura / 2 + 1 + 2 * i, fundo / 2, 0];
  if (lado === "fundos") return [largura / 2 - 1 - 2 * i, -fundo / 2, Math.PI];
  if (lado === "direita") return [largura / 2, fundo / 2 - 1 - 2 * i, Math.PI / 2];
  return [-largura / 2, -fundo / 2 + 1 + 2 * i, -Math.PI / 2];
}

let alterna = 0;
// Batentes, portas, janelas e venezianas usam o mesmo pivô da parede.
function aberturas(parede: string, base: Lugar, x: number, y: number, z: number, giro: number) {
  const tijolo = parede.includes("UnevenBrick");
  const redonda = parede.includes("Round");
  const local = (dx: number, dz: number) => [x + Math.cos(giro) * dx + Math.sin(giro) * dz, z - Math.sin(giro) * dx + Math.cos(giro) * dz] as const;
  if (parede.includes("Door") && !parede.includes("Inset")) {
    colocar(`DoorFrame_${redonda ? "Round" : "Flat"}_${tijolo ? "Brick" : "WoodDark"}`, base, x, y, z, giro);
    const [px, pz] = local(-0.53, -0.05);
    colocar(`Door_${alterna++ % 2 ? 1 : 8}_${redonda ? "Round" : "Flat"}`, base, px, y, pz, giro);
  }
  if (parede.includes("Door_RoundInset")) {
    const [px, pz] = local(-0.53, -0.95);
    colocar("Door_8_Round", base, px, y, pz, giro);
  }
  const janela = parede.match(/Window_(Wide|Thin)_(Flat|Round)/);
  if (janela) {
    const [, largura, forma] = janela;
    colocar(`Window_${largura}_${forma}1`, base, x, y, z, giro);
    colocar(`WindowShutters_${largura}_${forma}_${alterna++ % 3 ? "Open" : "Closed"}`, base, x, y, z, giro);
  }
}

function casa(p: Casa) {
  const base = assentar(p.x, p.z, p.giro);
  const { largura, fundo } = p;
  p.andares.forEach((paredes, andar) => {
    const y = andar * ANDAR;
    for (const lado of ["frente", "fundos", "direita", "esquerda"] as const) {
      paredes[lado].forEach((parede, i) => {
        const [x, z, giro] = celula(lado, i, largura, fundo);
        colocar(parede, base, x, y, z, giro);
        if (andar === 0) colocar("Wall_BottomCover", base, x, 0, z, giro);
        aberturas(parede, base, x, y, z, giro);
      });
    }
    const quina = paredes.frente[0].includes("UnevenBrick") ? "Corner_Exterior_Brick" : "Corner_Exterior_Wood";
    for (const [sx, sz, giro] of [[1, 1, 0], [1, -1, Math.PI / 2], [-1, -1, Math.PI], [-1, 1, -Math.PI / 2]] as const) {
      colocar(quina, base, (sx * largura) / 2, y, (sz * fundo) / 2, giro);
    }
  });

  const topo = p.andares.length * ANDAR;
  colocar(`Roof_RoundTiles_${largura}x${fundo}`, base, 0, topo, 0);
  // Frontões de tijolo fecham os dois triângulos do telhado.
  for (const [z, giro] of [[fundo / 2, 0], [-fundo / 2, Math.PI]] as const) {
    if (largura === 4) colocar("Roof_Front_Brick4", base, 0, topo, z, giro);
    else {
      colocar("Roof_Front_Brick6_Half_L", base, 0, topo, z, giro);
      colocar("Roof_Front_Brick6_Half_R", base, 0, topo, z, giro);
    }
  }
  if (p.chamine) colocar(p.chamine, base, largura / 2 - 1.1, topo - 0.5, -fundo / 2 + 1.2);
  p.extras?.(base, topo);
  solido(base, largura + 0.2, fundo + 0.2);
}

// As três montagens C01, C02 e C03, voltadas para o terreiro.

casa({
  ...CASAS.pedra, chamine: "Prop_Chimney",
  andares: [{
    frente: ["Wall_UnevenBrick_Door_Round", "Wall_UnevenBrick_Window_Wide_Round"],
    direita: ["Wall_UnevenBrick_Window_Thin_Round", "Wall_UnevenBrick_Straight"],
    fundos: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Window_Wide_Flat"],
    esquerda: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Door_Flat"],
  }],
  extras(base, topo) {
    colocar("Roof_FrontSupports", base, 0, topo, 2);
    colocar("Prop_Vine1", base, 1, 2.9, 2.1);
    colocar("Prop_Vine4", base, -2.1, 2.6, 0.8, -Math.PI / 2);
  },
});

casa({
  ...CASAS.sobrado, chamine: "Prop_Chimney2",
  andares: [
    {
      frente: ["Wall_UnevenBrick_Window_Wide_Flat", "Wall_UnevenBrick_Door_Flat"],
      direita: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Window_Wide_Round", "Wall_UnevenBrick_Straight"],
      fundos: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Straight"],
      esquerda: ["Wall_UnevenBrick_Window_Thin_Round", "Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Door_Round"],
    },
    {
      frente: ["Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Window_Wide_Flat2"],
      direita: ["Wall_Plaster_WoodGrid", "Wall_Plaster_Window_Wide_Flat", "Wall_Plaster_WoodGrid"],
      fundos: ["Wall_Plaster_Straight_L", "Wall_Plaster_Straight_R"],
      esquerda: ["Wall_Plaster_Window_Wide_Round", "Wall_Plaster_WoodGrid", "Wall_Plaster_Window_Thin_Round"],
    },
  ],
  extras(base, topo) {
    colocar("Roof_Dormer_RoundTile", base, 0.4, topo + 0.25, 0);
    colocar("Window_Roof_Wide", base, 0, topo, 3);
    // Puxado de madeira na lateral, sobre a carroça.
    ["Roof_Wooden_2x1_L", "Roof_Wooden_2x1", "Roof_Wooden_2x1_R"].forEach((nome, i) =>
      colocar(nome, base, -2.05, 2.75, -2 + 2 * i, -Math.PI / 2));
    for (const z of [-2.6, 2.6]) colocar("Prop_Support", base, -2.05, 0, z, -Math.PI / 2);
    colocar("Prop_Wagon", base, -4.1, 0.02, 1.4, 0.15);
    // A carroça tem 4 m: três discos ao longo do eixo.
    for (const t of [0.4, -1.1, -2.6]) obstaculo(base, -4.1 + Math.sin(0.15) * t, 1.4 + Math.cos(0.15) * t, 0.85);
    colocar("Prop_Crate", base, -3.4, 0, -2.3, 0.3);
    obstaculo(base, -3.45, -2.25, 0.62);
    colocar("Prop_Crate", base, -3.5, 1.06, -2.2, 0.9);
    colocar("Prop_Vine2", base, -1, 5.95, 3.1);
    colocar("Prop_Vine6", base, 0, 2.6, -3.1, Math.PI);
  },
});

casa({
  ...CASAS.varanda, chamine: "Prop_Chimney",
  andares: [{
    frente: ["Wall_Plaster_Window_Wide_Flat", "Wall_Plaster_Door_RoundInset", "Wall_Plaster_Window_Wide_Round"],
    direita: ["Wall_Plaster_Straight_Base", "Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Straight_Base"],
    fundos: ["Wall_Plaster_Straight_L", "Wall_Plaster_Window_Wide_Flat2", "Wall_Plaster_Straight_R"],
    esquerda: ["Wall_Plaster_WoodGrid", "Wall_Plaster_Door_Flat", "Wall_Plaster_WoodGrid"],
  }],
  extras(base) {
    // Guarda-corpo da varanda, com o vão central aberto.
    for (const lado of [-1, 1]) {
      colocar("Balcony_Simple_Straight", base, 2 * lado, 0.01, 4);
      colocar("Balcony_Simple_Corner", base, 2 * lado, 0.01, 4, lado === 1 ? -Math.PI / 2 : 0);
      for (const t of [1.3, 2, 2.7]) obstaculo(base, t * lado, 4.93, 0.35);
      for (const t of [3.3, 4, 4.65]) obstaculo(base, 2.95 * lado, t, 0.35);
    }
    colocar("Prop_Vine5", base, 3.1, 2.8, 1, Math.PI / 2);
    colocar("Prop_Vine9", base, -1.5, 3.2, 3.1);
  },
});

// Altura real (m) e tamanho do FBX em centímetros: largura, altura, fundo.
export const FAZENDA_MODELOS = {
  TowerWindmill: { altura: MOINHO.altura, fbx: [792, 1141, 499] },
  OpenBarn: { altura: CELEIRO.altura, fbx: [574, 474, 618] },
  WaterTower: { altura: 8.5, fbx: [253, 843, 249] },
  ChickenCoop: { altura: 1.85, fbx: [241, 185, 215] },
  Well: { altura: 2.2, fbx: [128, 215, 149] },
} as const;

export type Construcao = { nome: keyof typeof FAZENDA_MODELOS; x: number; y: number; z: number; giro: number; escala: number };
export const FAZENDA: Construcao[] = [];

export function escalaFazenda(nome: keyof typeof FAZENDA_MODELOS) {
  const m = FAZENDA_MODELOS[nome];
  return m.altura / m.fbx[1];
}

function construcao(nome: keyof typeof FAZENDA_MODELOS, x: number, z: number, giro: number, raio?: number) {
  const escala = escalaFazenda(nome);
  const [largura, , fundo] = FAZENDA_MODELOS[nome].fbx.map((v) => v * escala);
  const base = assentar(x, z, giro);
  FAZENDA.push({ nome, ...base, escala });
  if (nome === "OpenBarn") {
    // O FBX é aberto em +Z. A empena tem um pilar central entre dois vãos.
    const lateral = 267 * escala, frente = 264 * escala;
    for (let i = 0; i <= 20; i++) {
      const t = i / 10 - 1;
      for (const lado of [-1, 1]) obstaculo(base, lado * lateral, t * frente, 0.29);
      obstaculo(base, t * lateral, -frente, 0.29);
    }
    obstaculo(base, 0, frente, 0.27);
    for (const [u, v, angulo] of [[-3.7, 2.7, 0.12], [-3.55, 1.45, -0.16], [3.7, -3.65, 0.2]]) {
      colocar("Prop_Crate", base, u, 0.01, v, angulo);
      obstaculo(base, u, v, 0.63);
    }
    CLAREIRAS.push({ x, z, raio: Math.hypot(largura, fundo) / 2 });
  } else if (raio) {
    OBSTACULOS.push({ x, z, raio });
    CLAREIRAS.push({ x, z, raio: raio + 2 });
  } else solido(base, largura, fundo);
}

construcao("TowerWindmill", MOINHO.x, MOINHO.z, MOINHO.giro, MOINHO.raio);
construcao("OpenBarn", CELEIRO.x, CELEIRO.z, 0);
construcao("Well", -7.6, -6.6, 0.3, 0.75);
construcao("WaterTower", 11, -6.8, -0.25);
for (const { x, z, giro } of GALINHEIROS) construcao("ChickenCoop", x, z, giro);

// Trechos de dois metros. O primeiro traz os dois postes, os demais
// compartilham o poste com o trecho anterior.
function cerca(x: number, z: number, giro: number, n: number) {
  const base = assentar(x, z, giro);
  for (let i = 0; i < n; i++) {
    const nome = i === 0 ? "Single" : i % 2 ? "Extension1" : "Extension2";
    colocar("Prop_WoodenFence_" + nome, base, 2 * i + 1, 0, 0);
    for (const t of [0.25, 0.75, 1.25, 1.75]) obstaculo(base, 2 * i + t, 0, 0.22);
  }
}

// A frente do celeiro fecha o fundo do cercado. Deixe uma passagem
// na frente e mais duas nas laterais, em direção às casas e ao moinho.
const { lado, fundo, frente, portao } = CERCADO;
for (const sinal of [-1, 1]) {
  const giro = sinal === 1 ? 0 : Math.PI;
  cerca(sinal * portao, frente, giro, (lado - portao) / 2);
  cerca(sinal * 5, fundo, giro, (lado - 5) / 2);
  cerca(sinal * lado, fundo, -Math.PI / 2, 1);
  cerca(sinal * lado, 0, -Math.PI / 2, frente / 2);
}

// A carroça e o guarda-corpo se estendem além das paredes das casas.
for (const nome of ["Prop_Wagon", "Balcony_Simple_Straight"]) {
  for (const { elements: m } of PECAS.get(nome) ?? []) {
    CLAREIRAS.push({ x: m[12], z: m[14], raio: nome === "Prop_Wagon" ? 3.5 : 1.6 });
  }
}

OBSTACULOS.push({ x: GUIA.x, z: GUIA.z, raio: 0.5 });

export const LIVRE_DE_CONSTRUCOES = (x: number, z: number, folga = 0) =>
  CLAREIRAS.every((a) => (a.x - x) ** 2 + (a.z - z) ** 2 > (a.raio + folga) ** 2);
