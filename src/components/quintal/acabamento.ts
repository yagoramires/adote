import type * as THREE from "three";
import { CAMPO_TERRENO } from "./gramado";

const VARIAVEIS = `
  varying vec3 vPedaco;
  varying float vAltura, vTom;
`;

const FOLHAS = `
  float luz = smoothstep(.3, 1., vAltura + manchas.r * .21);
  vec3 sombra = vec3(.043, .113, .028);
  vec3 sol = mix(vec3(.25,.39,.056), vec3(.46,.47,.062), vTom);
  vec3 verde = mix(sombra, sol, luz);
  diffuseColor.rgb = mix(diffuseColor.rgb, verde, .84) * (1. + manchas.b * .27);
`;

const CASCA = `
  vec2 casca = texture2D(uGrao, uv * vec2(.086, .012)).rg - .5;
  float raiz = 1. - smoothstep(.012, .096, vAltura + manchas.r * .064 + casca.r * .032);
  vec3 madeira = diffuseColor.rgb * vec3(1.32, 1.46, 1.34) * (1. + .28 * casca.r + .22 * manchas.g);
  diffuseColor.rgb = mix(madeira, vec3(.068,.105,.027) * (1. + casca.g * .51), raiz * .82);
`;

const PEDRA = `
  vec3 grao = texture2D(uGrao, uv * .24).rgb - .5;
  vec3 mineral = mix(vec3(.245,.25,.261), vec3(.43,.353,.255), vTom);
  vec3 rocha = mix(diffuseColor.rgb, mineral, .43);
  rocha *= (.68 + .52 * clamp(vAltura, 0., 1.)) * (1. + manchas.g * .31 + grao.r * .33);
  float musgo = 1. - smoothstep(.03, .36, vAltura + manchas.b * .58 + grao.g * .21);
  float liquen = smoothstep(.39, .56, manchas.r + grao.b * .46);
  diffuseColor.rgb = mix(rocha, vec3(.115,.161,.041) * (1. + grao.b * .64), musgo * .78);
  diffuseColor.rgb += vec3(.13,.132,.071) * liquen;
`;

// Cada conjunto de pedras cobre vários triângulos. Assente cada vértice
// na mesma superfície da grama, com até 2,5 cm de pedra acima do chão.
const ASSENTAR_PEDRAS = `
  vec3 ponto = (instanceMatrix * vec4(position, 1.)).xyz;
  float escala = length(instanceMatrix[0].xyz);
  float base = terreno(ponto.xz).x - max(0., uAltura * escala - .025);
  float ajuste = base + position.y * escala - ponto.y;
  // Converta a correção vertical do mundo para os eixos locais da instância.
  transformed += ajuste * (vec3(0., 1., 0.) * mat3(instanceMatrix)) / (escala * escala);
`;

// O grão acompanha o material em metros. Cada instância varia sem trocar
// a textura do kit nem criar um material por árvore ou pedra.
export function acabamento(
  material: THREE.MeshStandardMaterial,
  altura: number,
  grao: THREE.Texture,
  tempo: { value: number },
  terreno?: THREE.DataTexture,
) {
  const copa = material.name === "Leaves_NormalTree";
  const madeira = material.name === "Bark_NormalTree";
  material.customProgramCacheKey = () => terreno ? "trilha-" + material.name : material.name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: tempo, uAltura: { value: altura }, uGrao: { value: grao } });
    if (terreno) {
      shader.uniforms.uCampo = { value: terreno };
      shader.vertexShader = CAMPO_TERRENO + shader.vertexShader;
    }
    shader.vertexShader = VARIAVEIS + "uniform float uTime, uAltura;\n" + shader.vertexShader
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec2 centro = instanceMatrix[3].xz;
        vPedaco = position * length(instanceMatrix[0].xyz);
        vAltura = position.y / uAltura;
        vTom = fract(dot(centro, vec2(1.737, .583)));
        ${terreno ? ASSENTAR_PEDRAS : ""}
        ${copa ? `
          float brisa = sin(uTime * 1.65 + centro.x + vPedaco.z * 1.6);
          float tremor = sin(uTime * 3.6 + dot(vPedaco, vec3(4.,1.5,3.)));
          transformed.xz += vec2(brisa, tremor * .48) * .045 * vAltura;
        ` : ""}`);
    shader.fragmentShader = VARIAVEIS + "uniform sampler2D uGrao;\n" + shader.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 uv = vPedaco.xz + vec2(.38,.91) * vPedaco.y + vTom * 6.;
        vec3 manchas = texture2D(uGrao, uv * .018).rgb - .5;
        ${copa ? FOLHAS : madeira ? CASCA : PEDRA}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * ${copa ? "(.27 + .42 * luz)" : ".094"};`);
  };
}

// Quando o tronco fica entre a câmera e o animal, revele o pet sem mover
// a câmera nem desligar a colisão. A sombra permanece no chão.
export function abrirVisao(
  shader: THREE.WebGLProgramParametersWithUniforms,
  pisada: { value: THREE.Vector4 },
  raio: number,
) {
  shader.uniforms.uPisada = pisada;
  shader.uniforms.uRaio = { value: raio };
  shader.vertexShader = `
    uniform vec4 uPisada;
    uniform float uRaio;
    varying float vVisivel;
  ` + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec2 origem = instanceMatrix[3].xz;
      float limite = uRaio * length(instanceMatrix[0].xyz);
    #else
      vec2 origem = modelMatrix[3].xz;
      float limite = uRaio;
    #endif
    vec2 mira = cameraPosition.xz - uPisada.xy;
    float alcance = max(.001, length(mira));
    // Distância da origem à frente do pet, ao longo da linha até a câmera.
    float frente = dot(origem - uPisada.xy, mira) / alcance;
    float d = length(origem - uPisada.xy - mira * clamp(frente / alcance, 0., 1.));
    vVisivel = .07 + .93 * smoothstep(limite - .04, limite + .44, d);
    // O que está atrás do pet não o esconde, por maior que seja.
    vVisivel = mix(1., vVisivel, smoothstep(-1.2, -.4, frente));`);
  shader.fragmentShader = "varying float vVisivel;\n" + shader.fragmentShader
    .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      float trama = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
      if (trama > vVisivel) discard;`);
}
