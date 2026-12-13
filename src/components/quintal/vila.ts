import { Matrix4, Quaternion, Vector3 } from "three";
import { CERCADO, CERCADOS, noCercado, piso } from "./terreno.ts";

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

// Apoia a construção no ponto mais baixo da planta: o lado de cima do
// terreno enterra um pouco a parede, mas nada fica flutuando.
function assentar(x: number, z: number, giro: number, largura: number, fundo: number): Lugar {
  let y = Infinity;
  const c = Math.cos(giro), s = Math.sin(giro);
  for (const u of [-0.5, 0, 0.5]) {
    for (const v of [-0.5, 0, 0.5]) {
      const lx = u * largura, lz = v * fundo;
      y = Math.min(y, piso(x + c * lx + s * lz, z - s * lx + c * lz));
    }
  }
  return { x, y: y - 0.04, z, giro };
}

type Lado = "frente" | "fundos" | "direita" | "esquerda";
type Casa = {
  x: number; z: number; giro: number;
  largura: 4 | 6; fundo: 4 | 6;
  // Uma lista de paredes por andar e por lado, na ordem das células.
  andares: Record<Lado, string[]>[];
  telhado: "RoundTiles" | "Tower";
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
  const base = assentar(p.x, p.z, p.giro, p.largura, p.fundo);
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
  if (p.telhado === "Tower") {
    colocar("Roof_Tower_RoundTiles", base, 0, topo, 0);
  } else {
    colocar(`Roof_RoundTiles_${largura}x${fundo}`, base, 0, topo, 0);
    // Frontões de tijolo fecham os dois triângulos do telhado.
    for (const [z, giro] of [[fundo / 2, 0], [-fundo / 2, Math.PI]] as const) {
      if (largura === 4) colocar("Roof_Front_Brick4", base, 0, topo, z, giro);
      else {
        colocar("Roof_Front_Brick6_Half_L", base, 0, topo, z, giro);
        colocar("Roof_Front_Brick6_Half_R", base, 0, topo, z, giro);
      }
    }
  }
  if (p.chamine) colocar(p.chamine, base, largura / 2 - 1.1, topo - 0.5, -fundo / 2 + 1.2);
  p.extras?.(base, topo);
  solido(base, largura + 0.2, fundo + 0.2);
}

// ——— A vila, a leste da trilha dos cães ———

casa({
  x: 26.5, z: -4.5, giro: -0.35, largura: 4, fundo: 4, telhado: "RoundTiles", chamine: "Prop_Chimney",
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
    for (let i = 0; i < 2; i++) colocar("Floor_RedBrick", base, -1 + 2 * i, 0.02, 3);
  },
});

casa({
  x: 34, z: -8.5, giro: -0.6, largura: 4, fundo: 6, telhado: "RoundTiles", chamine: "Prop_Chimney2",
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
  x: 31, z: -16.5, giro: -0.1, largura: 6, fundo: 6, telhado: "RoundTiles", chamine: "Prop_Chimney",
  andares: [{
    frente: ["Wall_Plaster_Window_Wide_Flat", "Wall_Plaster_Door_RoundInset", "Wall_Plaster_Window_Wide_Round"],
    direita: ["Wall_Plaster_Straight_Base", "Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Straight_Base"],
    fundos: ["Wall_Plaster_Straight_L", "Wall_Plaster_Window_Wide_Flat2", "Wall_Plaster_Straight_R"],
    esquerda: ["Wall_Plaster_WoodGrid", "Wall_Plaster_Door_Flat", "Wall_Plaster_WoodGrid"],
  }],
  extras(base) {
    // Alpendre de madeira com guarda-corpo na frente.
    for (let i = 0; i < 3; i++) {
      colocar("Floor_WoodLight", base, -2 + 2 * i, 0.05, 4);
      if (i !== 1) colocar("Balcony_Simple_Straight", base, -2 + 2 * i, 0.05, 4);
    }
    colocar("Balcony_Simple_Corner", base, 2, 0.05, 4, -Math.PI / 2);
    colocar("Balcony_Simple_Corner", base, -2, 0.05, 4, 0);
    colocar("Prop_Vine5", base, 3.1, 2.8, 1, Math.PI / 2);
    colocar("Prop_Vine9", base, -1.5, 3.2, 3.1);
  },
});

casa({
  x: 38.5, z: -15, giro: -0.9, largura: 4, fundo: 4, telhado: "Tower",
  andares: [
    {
      frente: ["Wall_UnevenBrick_Door_Round", "Wall_UnevenBrick_Straight"],
      direita: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Window_Thin_Round"],
      fundos: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Straight"],
      esquerda: ["Wall_UnevenBrick_Window_Thin_Round", "Wall_UnevenBrick_Straight"],
    },
    {
      frente: ["Wall_UnevenBrick_Window_Wide_Round", "Wall_UnevenBrick_Window_Thin_Round"],
      direita: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Straight"],
      fundos: ["Wall_UnevenBrick_Window_Thin_Round", "Wall_UnevenBrick_Straight"],
      esquerda: ["Wall_UnevenBrick_Straight", "Wall_UnevenBrick_Window_Wide_Flat"],
    },
    {
      frente: ["Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Window_Thin_Round"],
      direita: ["Wall_Plaster_Window_Wide_Round", "Wall_Plaster_WoodGrid"],
      fundos: ["Wall_Plaster_WoodGrid", "Wall_Plaster_Window_Wide_Round"],
      esquerda: ["Wall_Plaster_Window_Thin_Round", "Wall_Plaster_Window_Thin_Round"],
    },
  ],
  extras(base) {
    for (let i = 0; i < 2; i++) colocar("Floor_Brick", base, -1 + 2 * i, 0.03, 3);
    colocar("Prop_Vine6", base, 0, 5.6, 2.1);
  },
});


// ——— A fazenda, no lado dos gatos ———

// Altura real (m) e tamanho do FBX em centímetros: largura, altura, fundo.
export const FAZENDA_MODELOS = {
  TowerWindmill: { altura: 13, fbx: [792, 1141, 499] },
  OpenBarn: { altura: 6.2, fbx: [574, 474, 618] },
  WaterTower: { altura: 9.5, fbx: [253, 843, 249] },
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
  const base = assentar(x, z, giro, largura, fundo);
  FAZENDA.push({ nome, ...base, escala });
  if (raio) {
    OBSTACULOS.push({ x, z, raio });
    CLAREIRAS.push({ x, z, raio: raio + 2 });
  } else solido(base, largura, fundo);
}

// O moinho fica no alto do morro, onde estava o farol, de frente para o vale.
export const MOINHO = { x: 21, z: -34, raio: 2.4 };
construcao("TowerWindmill", MOINHO.x, MOINHO.z, Math.atan2(-MOINHO.x, 4 - MOINHO.z), MOINHO.raio);

construcao("OpenBarn", -33, 4, 0.5);
construcao("WaterTower", -26, 12, 0);
construcao("ChickenCoop", -24.5, 3.5, 2.2);
construcao("Well", -28, 8.5, 0.3, 0.75);

// Cerca de madeira em módulos de 2 m. Cada módulo fica no chão sob o seu
// centro e ganha três discos de colisão. `portao` abre o meio da frente.
function cercado(cx: number, cz: number, giro: number, largura: number, fundo: number, portao = false) {
  const modulos = ["Prop_WoodenFence_Single", "Prop_WoodenFence_Extension1", "Prop_WoodenFence_Extension2"];
  const c = Math.cos(giro), s = Math.sin(giro);
  const lados: [number, number, number][] = [];
  for (let x = -largura / 2 + 1; x < largura / 2; x += 2) {
    lados.push([x, -fundo / 2, 0]);
    if (!portao || Math.abs(x) > 1.1) lados.push([x, fundo / 2, 0]);
  }
  for (let z = -fundo / 2 + 1; z < fundo / 2; z += 2) lados.push([largura / 2, z, Math.PI / 2], [-largura / 2, z, Math.PI / 2]);
  lados.forEach(([x, z, g], k) => {
    const wx = cx + c * x + s * z, wz = cz - s * x + c * z;
    colocar(modulos[k % 3], { x: cx, y: piso(wx, wz) - 0.02, z: cz, giro }, x, 0, z, g);
    const [ux, uz] = g === 0 ? [c, -s] : [s, c];
    for (const t of [-0.65, 0, 0.65]) OBSTACULOS.push({ x: wx + ux * t, z: wz + uz * t, raio: 0.35 });
  });
  CLAREIRAS.push({ x: cx, z: cz, raio: Math.hypot(largura, fundo) / 2 + 1.5 });
}

// Galinheiro da fazenda, com passagem aberta na frente.
cercado(-24.5, 3.5, 0.2, 6, 6, true);

// Os pets ficam em dois cercadinhos com casinha, um por espécie, de frente
// para a trilha central (as vagas da fila estão em terreno.ts).
for (const c of Object.values(CERCADOS)) {
  cercado(c.x, c.z, c.giro, CERCADO.largura, CERCADO.fundo);
  const [x, z] = noCercado(c, -CERCADO.largura / 2 + 1.5, -CERCADO.fundo / 2 + 1.4);
  construcao("ChickenCoop", x, z, c.giro);
}

export const LIVRE_DE_CONSTRUCOES = (x: number, z: number, folga = 0) =>
  CLAREIRAS.every((a) => (a.x - x) ** 2 + (a.z - z) ** 2 > (a.raio + folga) ** 2);
