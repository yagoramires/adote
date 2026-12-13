import * as THREE from "three";
import { PISADA, type Pressao } from "./pressao.ts";
import { aleatorio } from "./distribuicao.ts";
import { AREIA, CELEIRO, DIVISOES, LADO, altura, distanciaTrilha, ruido } from "./terreno.ts";

export type Movimento = { tempo: { value: number }; pressao: Pressao };

// Os quatro canais guardam altura, distância da trilha, tom do pasto e inclinação.
// A malha e as raízes compartilham os mesmos dados, inclusive nas encostas.
export function criarTerreno() {
  const geo = new THREE.PlaneGeometry(LADO, LADO, DIVISOES, DIVISOES).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const dados = new Float32Array(pos.count * 4);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = altura(x, z);
    pos.setY(i, y);
    dados[i * 4] = y;
    // Dentro do celeiro fica só a terra batida, sem capim.
    const baia = Math.max(Math.abs(x - CELEIRO.x), Math.abs(z - CELEIRO.z)) - 4.45;
    dados[i * 4 + 1] = Math.min(distanciaTrilha(x, z), baia) + (ruido(x * 0.85, z * 0.85) - 0.5) * 0.45;
    dados[i * 4 + 2] = ruido(x * 0.16, z * 0.16) * 0.6 + ruido(x * 0.54, z * 0.54) * 0.4;
    dados[i * 4 + 3] = Math.hypot(altura(x + 0.5, z) - y, altura(x, z + 0.5) - y) * 2;
  }
  geo.setAttribute("campo", new THREE.BufferAttribute(dados, 4));
  geo.computeVertexNormals();
  const mapa = new THREE.DataTexture(dados, DIVISOES + 1, DIVISOES + 1, THREE.RGBAFormat, THREE.FloatType);
  mapa.needsUpdate = true;
  return { geo, mapa };
}

// Textura pequena, com mipmaps para que o detalhe não cintile na distância.
export function criarGrao() {
  const r = aleatorio(312);
  const dados = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < dados.length; i++) dados[i] = r() * 256;
  const textura = new THREE.DataTexture(dados, 256, 256);
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  textura.magFilter = THREE.LinearFilter;
  textura.minFilter = THREE.LinearMipmapLinearFilter;
  textura.generateMipmaps = true;
  textura.anisotropy = 4;
  textura.needsUpdate = true;
  return textura;
}

// Uma área móvel com tufos de cinco lâminas, desenhada em uma única chamada.
// Ao andar, só os tufos fora da área visível reaparecem na borda oposta.
const FAIXA = 24;
export function criarGrama() {
  const n = 218, r = aleatorio(97);
  const geo = new THREE.InstancedBufferGeometry();
  const vertices = [], normais = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a);
    const h = 0.72 + r() * 0.45, w = 0.09 + r() * 0.04;
    const raio = i === 0 ? 0 : 0.23;
    vertices.push(
      x * raio - z * w, 0, z * raio + x * w,
      x * raio + z * w, 0, z * raio - x * w,
      x * raio * 2.5, h, z * raio * 2.5,
    );
    for (let k = 0; k < 3; k++) normais.push(x * 0.18, 1, z * 0.18);
  }
  const tufos = new Float32Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    tufos[i * 4] = (i % n + r()) * FAIXA / n;
    tufos[i * 4 + 1] = (Math.floor(i / n) + r()) * FAIXA / n;
    tufos[i * 4 + 2] = r() * Math.PI * 2;
    tufos[i * 4 + 3] = r();
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normais, 3));
  geo.setAttribute("tufo", new THREE.InstancedBufferAttribute(tufos, 4));
  geo.instanceCount = n * n;
  return geo;
}

const PASTO = `
  ${PISADA}
  uniform sampler2D uGrao;
  float cobertura(vec4 campo, float detalhe) {
    float borda = smoothstep(.46, .93, campo.y + detalhe);
    float praia = smoothstep(${AREIA} - .32, ${AREIA} + .1, campo.x + detalhe * .35);
    return borda * praia * (1. - smoothstep(.56, 1.1, campo.w));
  }
  vec3 verde(float t) {
    return mix(vec3(.035,.112,.044), vec3(.31,.401,.072), smoothstep(.19, .99, t));
  }
`;

export const SOLO = `
  ${PASTO}
  varying vec4 vCampo;
  varying vec2 vSolo;
  vec3 corDoSolo(out vec2 relevo) {
    vec2 p = vSolo;
    vec3 manchas = texture2D(uGrao, p * .009).rgb - .5;
    vec2 uv = mat2(.8, .6, -.6, .8) * p;
    vec3 terra = texture2D(uGrao, uv * .041 + manchas.xy * .006).rgb - .5;
    vec3 grao = texture2D(uGrao, p * .18).rgb - .5;
    vec3 fibras = texture2D(uGrao, uv * vec2(.31, .105)).rgb - .5;
    float detalhe = manchas.g * .45 + terra.r * .36 + grao.b * .25;
    float folhas = cobertura(vCampo, detalhe);
    vec3 relva = verde(vCampo.z + manchas.r * .32 + terra.g * .22);
    relva *= 1. + grao.x * .42 + fibras.r * .58;
    vec3 barro = mix(vec3(.26,.135,.06), vec3(.61,.42,.21), .55 + detalhe + terra.g * .29);
    barro *= 1. + grao.g * .46 + fibras.b * .19;
    vec3 areia = vec3(.59,.43,.235) * (1. + grao.r * .22);
    // Faixa úmida acima do alcance das ondas.
    areia *= mix(vec3(.52,.62,.69), vec3(1.), smoothstep(.12,.45,vCampo.x + detalhe * .16));
    vec3 base = mix(areia, barro, smoothstep(.45, 1.1, vCampo.x));
    vec3 cor = mix(base, relva, folhas);
    cor = mix(cor, vec3(.155,.112,.092) * (1. + terra.g * .46), smoothstep(.7, 1.25, vCampo.w));
    float peso = contato(p);
    cor = mix(cor, barro, peso * folhas * .22);
    cor *= 1. - peso * .52;
    relevo = (grao.rb + fibras.gr) * mix(.21, .32, folhas);
    return cor;
  }
`;

export const CAMPO_TERRENO = `
  uniform sampler2D uCampo;
  // Mesma diagonal de PlaneGeometry e de piso() no controle do avatar.
  vec4 terreno(vec2 p) {
    vec2 grade = clamp((p / ${LADO}. + .5) * ${DIVISOES}., 0., ${DIVISOES - 1}.999);
    ivec2 celula = ivec2(floor(grade));
    vec2 f = fract(grade);
    vec4 b = texelFetch(uCampo, celula + ivec2(0, 1), 0);
    vec4 d = texelFetch(uCampo, celula + ivec2(1, 0), 0);
    if (f.x + f.y <= 1.) return (1. - f.x - f.y) * texelFetch(uCampo, celula, 0) + f.x * d + f.y * b;
    return (f.x + f.y - 1.) * texelFetch(uCampo, celula + ivec2(1), 0) + (1. - f.x) * b + (1. - f.y) * d;
  }
`;

export const LAMINAS = `
  ${PASTO}
  ${CAMPO_TERRENO}
  uniform float uTime;
  attribute vec4 tufo;
  varying vec3 vFolha;
  vec3 lamina() {
    // A faixa fica à frente da câmera, em qualquer direção que ela olhe.
    vec2 frente = -vec2(viewMatrix[0][2], viewMatrix[2][2]);
    vec2 centro = cameraPosition.xz + normalize(frente) * 9.;
    vec2 p = tufo.xy + floor((centro - tufo.xy) / ${FAIXA}. + .5) * ${FAIXA}.;
    vec4 campo = terreno(p);
    vec3 manchas = textureLod(uGrao, p * .009, 0.).rgb - .5;
    float volume = cobertura(campo, manchas.g * .45 + (tufo.w - .5) * .22);
    float longe = 1. - smoothstep(6.5, ${FAIXA / 2}., distance(centro, p));
    float altura = (.058 + tufo.w * .079 + manchas.b * .086) * volume * longe;
    float s = sin(tufo.z), c = cos(tufo.z);
    vec2 haste = mat2(c,s,-s,c) * position.xz;
    float ponta = position.y;
    float vento = sin(uTime * 1.6 + p.x * .9 + p.y * .58) * .17 + sin(uTime * 3.1 + p.x * 3.) * .055;
    float peso = contato(p);
    vec2 deitada = vec2(.48, .21) + haste * .76;
    haste += ponta * mix(vec2(vento, vento * .36), deitada, peso);
    float tom = campo.z + manchas.r * .32 + (tufo.w - .5) * .27;
    vFolha = verde(tom) * mix(.35, 1.55, ponta) + vec3(.068,.067,.009) * ponta;
    vFolha *= 1. - peso * .42;
    return vec3(p.x, campo.x - .006, p.y) + vec3(haste.x, ponta * (1. - .945 * peso), haste.y) * altura;
  }
`;
