import * as THREE from "three";
import type { Disco } from "./colisao.ts";
import { LOTES } from "./distribuicao.ts";
import { RAIO, piso } from "./terreno.ts";

const FAIXA = 5.12; // metros, 4 cm por pixel
const RECUPERACAO = 1.35; // segundos

// O mapa grande só é pintado ao montar o cenário. O pequeno guarda as pisadas
// em coordenadas do mundo, inclusive quando o pet cruza a borda da textura.
function campo(lado: number, metros: number, repetir = false) {
  const pixels = new Uint8Array(lado * lado);
  const mapa = new THREE.DataTexture(pixels, lado, lado, THREE.RedFormat);
  mapa.magFilter = mapa.minFilter = THREE.LinearFilter;
  if (repetir) mapa.wrapS = mapa.wrapT = THREE.RepeatWrapping;
  mapa.needsUpdate = true;
  const escala = lado / metros;
  const centro = (repetir ? 0 : lado / 2) - 0.5;

  function marcar(x: number, z: number, raio: number, borda: number, peso = 1) {
    const cx = centro + x * escala, cz = centro + z * escala;
    const r = (raio + borda) * escala;
    for (let j = Math.ceil(cz - r); j <= cz + r; j++) {
      for (let i = Math.ceil(cx - r); i <= cx + r; i++) {
        const d = Math.hypot(i - cx, j - cz) / escala;
        if (d >= raio + borda) continue;
        const intensidade = 1 - THREE.MathUtils.smoothstep(d, raio, raio + borda);
        // Os dois mapas têm lados em potência de dois.
        const indice = (j & (lado - 1)) * lado + (i & (lado - 1));
        pixels[indice] = Math.max(pixels[indice], Math.round(255 * peso * intensidade));
      }
    }
  }
  return { mapa, pixels, marcar };
}

export function criarPressao(objetos: Disco[]) {
  const fixos = campo(2048, 2 * RAIO);
  for (const { x, z, raio } of objetos) {
    fixos.marcar(x, z, raio * 0.86, Math.min(0.33, raio * 0.45 + 0.08));
  }
  for (const [nome, pontos] of LOTES) {
    if (!nome.startsWith("RockPath_") && !nome.startsWith("Pebble_")) continue;
    for (const p of pontos) fixos.marcar(p.x, p.z, p.tamanho * 0.4, 0.09);
  }

  const marcas = campo(128, FAIXA, true);
  const pata = new THREE.Vector3();
  let fracao = 0;
  function atualizar(dt: number, patas: THREE.Object3D[], especie: "cao" | "gato") {
    // Acumule as frações de um nível de cinza para a volta das folhas não depender do FPS.
    fracao += dt * 255 / RECUPERACAO;
    const queda = Math.floor(fracao);
    fracao -= queda;
    const dados = marcas.pixels;
    for (let i = 0; i < dados.length; i++) dados[i] = Math.max(0, dados[i] - queda);

    const porte = especie === "cao" ? 1 : 0.55;
    for (const osso of patas) {
      osso.getWorldPosition(pata);
      const altura = pata.y - piso(pata.x, pata.z);
      const peso = 1 - THREE.MathUtils.smoothstep(altura, 0.04 * porte, 0.068 * porte);
      if (peso > 0) marcas.marcar(pata.x, pata.z, 0.085 * porte, 0.14 * porte, peso);
    }
    marcas.mapa.needsUpdate = true;
  }

  return {
    visitante: { value: new THREE.Vector3() },
    uniformes: {
      uFixos: { value: fixos.mapa },
      uMarcas: { value: marcas.mapa },
      uPisada: { value: new THREE.Vector4(0, 4, 0, -0.22) },
    },
    atualizar,
    liberar() {
      fixos.mapa.dispose();
      marcas.mapa.dispose();
    },
  };
}

export type Pressao = ReturnType<typeof criarPressao>;

export const PISADA = `
  uniform vec4 uPisada;
  uniform sampler2D uFixos, uMarcas;
  vec2 afastamento(vec2 p) {
    vec2 delta = p - uPisada.xy;
    vec2 eixo = uPisada.zw;
    return delta - eixo * clamp(dot(delta, eixo) / dot(eixo, eixo), -1., 1.);
  }
  float contato(vec2 p) {
    float fixo = texture2D(uFixos, p / ${2 * RAIO}. + .5).r;
    float rastro = texture2D(uMarcas, p / ${FAIXA}).r;
    rastro *= 1. - smoothstep(2., 2.5, distance(p, uPisada.xy));
    float corpo = 1. - smoothstep(.2, 1.45, length(afastamento(p)) / length(uPisada.zw));
    return max(fixo, max(rastro, corpo * .34));
  }
`;
