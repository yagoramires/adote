import * as THREE from "three";
import { ATMOSFERA } from "./atmosfera.ts";
import { aleatorio } from "./distribuicao.ts";
import { CAMPO_TERRENO } from "./gramado.ts";
import { LADO } from "./terreno.ts";

// Mantenha a resolução da praia perto do observador e estenda a borda
// externa da malha até o horizonte, onde as ondulações já são subpixel.
export function criarMar() {
  const geo = new THREE.PlaneGeometry(LADO, LADO, 256, 256).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const borda = (x: number) => Math.sign(x) * (Math.abs(x) + Math.pow(Math.max(0, Math.abs(x) - 77) / 23, 4) * 1400);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, borda(pos.getX(i)), 0, borda(pos.getZ(i)));
  return geo;
}

// Inclinações das ondas curtas, periódicas nas duas direções para usar
// várias escalas com mipmaps. O azul contém as cristas da ondulação.
export function criarOndas() {
  const n = 256, r = aleatorio(891);
  const seno = Float32Array.from({ length: n }, (_, i) => Math.sin(i * Math.PI * 2 / n));
  const dx = new Float32Array(n * n), dz = new Float32Array(n * n), h = new Float32Array(n * n);
  for (let k = 0; k < 40; k++) {
    const ang = (r() - .5) * 2.65, f = 3 * Math.pow(13, r());
    const x = Math.round(Math.sin(ang) * f), z = Math.round(Math.cos(ang) * f);
    const fase = Math.floor(r() * n), peso = .064 * (1 - f * .011);
    for (let i = 0; i < n * n; i++) {
      const a = ((i % n) * x + (i >> 8) * z + fase) & 255;
      const incl = seno[(a + 64) & 255] * peso;
      dx[i] += incl * x / f;
      dz[i] += incl * z / f;
      h[i] += seno[a] * peso * 9 / f;
    }
  }
  const dados = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    dados[i * 4] = (dx[i] + .5) * 255;
    dados[i * 4 + 1] = (dz[i] + .5) * 255;
    dados[i * 4 + 2] = (h[i] + .5) * 255;
    dados[i * 4 + 3] = r() * 255;
  }
  const textura = new THREE.DataTexture(new Uint8Array(dados.buffer), n, n);
  textura.wrapS = textura.wrapT = THREE.RepeatWrapping;
  textura.magFilter = THREE.LinearFilter;
  textura.minFilter = THREE.LinearMipmapLinearFilter;
  textura.generateMipmaps = true;
  textura.needsUpdate = true;
  return textura;
}

export const VERTICE_MAR = `
  uniform float uTempo;
  varying vec3 vPos;
  varying vec2 vDeclive;
  vec3 onda(vec2 k, float amplitude, float fase) {
    float a = dot(k, position.xz) - sqrt(9.81 * length(k)) * uTempo + fase;
    return amplitude * vec3(k * cos(a), sin(a));
  }
  void main() {
    vec3 ondas = onda(vec2(.27,.78),.071,.1) + onda(vec2(-.71,1.21),.039,1.4)
               + onda(vec2(.93,1.93),.018,4.2) + onda(vec2(-1.52,2.21),.012,1.3);
    ondas *= 1. - smoothstep(65.,110.,length(position.xz));
    vDeclive = ondas.xy;
    vPos = position + vec3(0., ondas.z, 0.);
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
  }
`;

export const COR_MAR = `
  ${ATMOSFERA}
  ${CAMPO_TERRENO}
  uniform sampler2D uOndas, uEspelho;
  uniform vec2 uProjecao;
  varying vec3 vPos;
  varying vec2 vDeclive;

  void main() {
    vec2 p = vPos.xz;
    float t = uTempo;
    vec3 v = normalize(cameraPosition - vPos);
    float dist = distance(cameraPosition, vPos);
    float prof = max(0., vPos.y - terreno(p).x);
    vec4 a = texture2D(uOndas, p * .081 - vec2(.012,.092) * t) - .5;
    vec4 b = texture2D(uOndas, p * .193 + vec2(.042,-.118) * t + .021 * a.rg) - .5;
    vec4 c = texture2D(uOndas, p * .62 - vec2(.048,.185) * t + .037 * b.rg) - .5;
    vec2 ondulacao = .32 * a.rg + .23 * b.rg + .14 * c.rg;
    vec2 incl = (vDeclive * .78 + ondulacao) * (1. - .8 * smoothstep(20.,120.,dist));
    // Marolas longas também quebram o reflexo além da enseada.
    incl += .12 * smoothstep(41.,105.,dist) * (texture2D(uOndas, p * .009 - vec2(.002,.015) * t).rg - .5);
    vec3 n = normalize(vec3(-incl.x, 1., -incl.y));

    // Fundo arenoso visível na arrebentação. A água absorve o vermelho
    // primeiro e passa de verde-água a azul com a profundidade.
    float fundo = prof + smoothstep(48.,103.,length(p)) * 6.;
    vec3 areia = vec3(.56,.51,.32) * (.91 + .28 * c.a);
    float caustica = pow(max(0.,1. - abs(b.b * 1.4 + a.g + .42 * c.r)), 8.);
    areia += caustica * vec3(.21,.24,.2) * smoothstep(.0,.55,prof);
    vec3 agua = mix(vec3(.008,.416,.418), vec3(.006,.092,.226), smoothstep(.8,8.,fundo + a.b * .53));
    agua = mix(agua, areia, exp(-vec3(2.4,.92,.66) * prof));
    agua *= 1. + .17 * a.b + .23 * b.b + .32 * vPos.y;

    // A direção refletida consulta o céu e as ilhas na mesma projeção.
    vec3 r = reflect(-v, n);
    vec3 reflexo = ceu(vec3(r.x,abs(r.y),r.z), 0.);
    vec2 uv = .5 + r.xy / max(.01,-r.z) * uProjecao;
    vec4 costa = textureLod(uEspelho, clamp(uv, 0., 1.), 2.6);
    float margem = max(abs(uv.x - .5),abs(uv.y - .5));
    float silhueta = costa.a * (1. - smoothstep(.43,.5,margem));
    vec3 ilhas = costa.rgb / max(.01,costa.a);
    reflexo = mix(reflexo, ilhas, silhueta * .88);
    reflexo = mix(reflexo, vec3(.145,.465,.86), smoothstep(31.,104.,dist) * .925);
    float fresnel = .027 + .58 * pow(1. - clamp(dot(n,v),0.,1.), 5.);
    vec3 cor = mix(agua, reflexo * vec3(.39,.56,.73), fresnel);
    cor = mix(cor, vec3(.62,1.05,1.68), smoothstep(90.,720.,dist) * .68);

    // Reflexos pontuais do disco solar. Amplie o lóbulo à distância
    // para manter a cintilação sob controle quando a onda é subpixel.
    float erro = dot(r - uSol, r - uSol);
    float largura = .00037 + .0022 * smoothstep(15.,95.,dist);
    float brilho = .34 * exp(-erro * 66.) + .005 / largura * exp(-erro / largura);
    cor += vec3(1.,.95,.8) * brilho * (1. - silhueta) * smoothstep(.0,.22,prof);

    // Língua de espuma que acompanha a interseção real das ondas com o solo.
    float espuma = prof + .062 * b.b + .052 * c.b + .135 * c.a;
    float borda = 1. - smoothstep(.009,.078,espuma);
    float crista = smoothstep(.46,.89,sin(prof * 23. + t * 1.45 + 2.7 * a.b + 1.6 * b.b));
    float bolhas = smoothstep(-.06,.28,b.b + .65 * c.b + .94 * c.a);
    float renda = (1. - smoothstep(.06,.54,prof)) * crista * bolhas;
    cor = mix(cor, vec3(2.7,3.4,3.45), clamp(borda * (.49 + .48 * bolhas) + .8 * renda,0.,1.));
    gl_FragColor = vec4(cor,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
