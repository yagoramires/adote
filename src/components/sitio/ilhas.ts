import * as THREE from "three";
import { aleatorio } from "./distribuicao.ts";
import { ruido } from "./terreno.ts";

// Centro, raios em planta e altura em metros. As massas se sobrepõem para
// formar cabos, enseadas e rochedos isolados, deixando o centro aberto.
const RELEVO = [
  [-188,-266,97,44,34], [-115,-293,69,34,37], [-65,-318,48,28,18],
  [-35,-354,22,25,9], [50,-319,63,42,22], [98,-304,48,34,33], [177,-288,71,34,47],
  [-95,-162,28,23,10], [-63,-153,24,17,14.2], [-49,-149,14,12,7],
  [-36,-123,6,5,4.0], [-30,-120,3,2.8,2.2],
  [25,-172,8,6,3.8], [37,-182,12,9,8], [67,-174,29,17,11], [79,-161,27,21,10],
  [35,-108,6,5.6,4.4], [40,-107,4.2,3.4,3.1], [30,-104,2.5,1.8,1.6],
  [82,-94,14,10,7], [94,-90,22,15,10], [-79,-86,13,11,7], [-67,-83,5,4,3.8],
];

// O contorno e os veios variam com a posição de cada rochedo.
export function criarIlhas() {
  const pos: number[] = [], indices: number[] = [], cobertura: number[] = [];
  const rand = aleatorio(421);
  function ligar(inicio: number, n: number, i: number, j: number) {
    if (j === 0) return;
    const b = inicio + (j - 1) * n;
    const k = b + i, l = b + (i + 1) % n;
    if (j > 1) indices.push(k, l, k + n);
    indices.push(l, l + n, k + n);
  }

  // Vegetação baixa no cume e fragmentos de pedra na linha d'água.
  // A essa distância cada grupo ocupa apenas alguns pixels.
  function grupo(x: number, y: number, z: number, raio: number, folhagem: boolean) {
    const inicio = pos.length / 3;
    const h = raio * (.65 + rand() * .7), tom = folhagem ? .35 + .65 * rand() : 0;
    for (let j = 0; j <= 3; j++) {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        const r = raio * [0,.82,1,.64][j] * (.78 + rand() * .4);
        pos.push(x + Math.cos(a) * r, y + h * (1 - j * .54) + r * .32 * rand(), z + Math.sin(a) * r);
        cobertura.push(tom);
        ligar(inicio, 6, i, j);
      }
    }
  }

  for (const [cx, cz, rx, rz, altura] of RELEVO) {
    const n = rx > 10 ? 92 : 44;
    const aneis = rx > 10 ? 20 : 10;
    const primeiro = pos.length / 3;
    const arbustos: number[] = [], pedras: number[] = [];
    for (let j = 0; j <= aneis; j++) {
      const r = j / aneis;
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n;
        const u = Math.cos(a), v = Math.sin(a);
        const recorte = .8 + .34 * ruido(cx + 2.4 * u, cz + 2.4 * v)
          + .13 * ruido(8 * u, 8 * v + cz) + .04 * Math.sin(a * 18);
        const x = cx + rx * u * recorte * r;
        const z = cz + rz * v * recorte * r;
        const dobra = .49 + .82 * ruido(cx + r * u * 2.2, cz + r * v * 2.2)
          + .27 * (ruido(x * .31, z * .31) - .5) + .12 * (ruido(x * 1.4, z * 1.4) - .5);
        const perfil = rx > 30 ? 1.7 : cx < 0 ? 4.4 : 3.2;
        const y = altura * dobra * (1 - Math.pow(r, perfil)) - .65;
        const px = x + .13 * y;
        const k = pos.length / 3;
        const erosao = .72 * r * (ruido(x * 1.7, z * 1.7 + y * .7) - .5);
        pos.push(px + erosao * u, y, z + erosao * v);
        cobertura.push(0);
        ligar(primeiro, n, i, j);
        if (cz < -230) continue;
        if (r === 1 && rand() < .46) pedras.push(k);
        if (y > 1.6 && r < .82 && rand() < .27 && ruido(x * .22, z * .22) > .34) arbustos.push(k);
      }
    }
    for (const k of pedras) {
      const raio = .36 + rand() * 1.35;
      grupo(pos[k * 3], -.33, pos[k * 3 + 2], raio, false);
    }
    for (const k of arbustos) {
      const raio = .36 + rand() * Math.min(.82, rx * .124);
      grupo(pos[k * 3], pos[k * 3 + 1] - .22, pos[k * 3 + 2], raio, true);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("cobertura", new THREE.Float32BufferAttribute(cobertura, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export const VERTICE_ILHAS = `
  attribute float cobertura;
  varying vec3 vPos, vNormal;
  varying float vCobertura;
  void main() {
    vPos = position;
    vNormal = normal;
    vCobertura = cobertura;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

export const COR_ILHAS = `
  uniform vec3 uSol, uBruma;
  uniform sampler2D uGrao;
  varying vec3 vPos, vNormal;
  varying float vCobertura;
  void main() {
    vec3 face = normalize(cross(dFdx(vPos), dFdy(vPos)));
    vec3 n = normalize(mix(normalize(vNormal),face,.42));
    if (vPos.y < -.06) discard;
    vec2 p = vPos.xy + vec2(.26,.6) * vPos.z;
    vec3 manchas = texture2D(uGrao, p * .0035).rgb - .5;
    vec3 grao = texture2D(uGrao, p * .016).rgb - .5;
    float rocha = texture2D(uGrao, (vPos.xy + vPos.z * .1) * vec2(.005,.024)).r;
    float estrato = sin(vPos.y * 4.6 + p.x * .37 + manchas.r * 3.) * .11;
    float declive = n.y + manchas.g * .49 + grao.r * .34;
    float verde = smoothstep(.35,.71,declive) * smoothstep(.68,2.4,vPos.y + manchas.b);
    vec3 pedra = vec3(.52,.43,.32) * (.64 + rocha * .59 + manchas.b * .42 + grao.g * .6 + estrato);
    vec3 musgo = mix(vec3(.022,.11,.03), vec3(.27,.38,.056), .5 + manchas.r);
    vec3 cor = mix(pedra, musgo, verde);
    if (vCobertura > .0) cor = mix(vec3(.017,.085,.016),vec3(.235,.405,.042),vCobertura) * (1. + grao.r * .74);
    float luz = max(0., dot(n, uSol));
    cor *= vec3(.42,.51,.64) * (.8 + .46 * n.y) + vec3(2.7,2.52,1.8) * luz;
    cor *= .43 + .57 * smoothstep(.1,1.35,vPos.y + grao.r);
    cor = mix(cor, vec3(.98,1.23,1.37), 1. - smoothstep(.03,.26,vPos.y + grao.b * .24));
    float d = distance(cameraPosition, vPos);
    float bruma = 1. - exp(-.000019 * d * d);
    cor = mix(cor, uBruma, bruma);
    gl_FragColor = vec4(cor, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
