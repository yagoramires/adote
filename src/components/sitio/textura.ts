import * as THREE from "three";

// Os FBX da fazenda não têm UV: só uma cor por face. Para dar textura sem
// remodelar, projetamos as texturas da vila nos três eixos do objeto
// (triplanar). A cor original continua mandando; a textura entra como detalhe
// (dividida pela própria média) e como relevo derivado do brilho.
export const TEXTURAS = {
  pedra: "/modelos/vila/T_UnevenBrick_BaseColor.webp",
  madeira: "/modelos/vila/T_WoodTrim_BaseColor.webp",
  telha: "/modelos/vila/T_RoundTiles_BaseColor.webp",
  reboco: "/modelos/vila/T_Plaster_BaseColor.webp",
} as const;

// Material do FBX → tipo de superfície (0 = sem textura, ex.: vidro).
export const TIPOS_MOINHO: Record<string, number> = {
  Grey: 1, DarkGrey: 1, LightBrown: 2, DarkBrown: 2, RoofBlack: 3, White: 4,
};

export function prepararTexturas(lista: THREE.Texture[]) {
  for (const t of lista) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
}

/** `texturas` e `escalas` (repetições por unidade do objeto) na ordem de TEXTURAS. */
export function texturizar(material: THREE.MeshStandardMaterial, texturas: THREE.Texture[], escalas: THREE.Vector4, relevo: number) {
  const uniforms = {
    uPedra: { value: texturas[0] }, uMadeira: { value: texturas[1] }, uTelha: { value: texturas[2] }, uReboco: { value: texturas[3] },
    uEscalas: { value: escalas }, uRelevo: { value: relevo },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = "attribute float aTipo;\nvarying float vTipo;\nvarying vec3 vPosObj, vNorObj;\n" + s.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nvTipo = aTipo; vPosObj = position; vNorObj = normal;");
    s.fragmentShader = GLSL + s.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\ntexturizar(diffuseColor.rgb);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = relevo(-vViewPosition, normal, faceDirection);");
  };
  material.customProgramCacheKey = () => "textura-triplanar";
}

const GLSL = /* glsl */ `
uniform sampler2D uPedra, uMadeira, uTelha, uReboco;
uniform vec4 uEscalas;
uniform float uRelevo;
varying float vTipo;
varying vec3 vPosObj, vNorObj;
float altura = 0.0;

vec3 tri(sampler2D t, vec3 p, vec3 w) {
  return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}

void texturizar(inout vec3 cor) {
  int tipo = int(vTipo + 0.5);
  if (tipo == 0) return;
  vec3 w = pow(abs(normalize(vNorObj)), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 c, media;
  // O último nível de mipmap é a cor média da textura.
  if (tipo == 1) { c = tri(uPedra, vPosObj * uEscalas.x, w); media = textureLod(uPedra, vec2(0.5), 12.0).rgb; }
  else if (tipo == 2) { c = tri(uMadeira, vPosObj * uEscalas.y, w); media = textureLod(uMadeira, vec2(0.5), 12.0).rgb; }
  else if (tipo == 3) { c = tri(uTelha, vPosObj * uEscalas.z, w); media = textureLod(uTelha, vec2(0.5), 12.0).rgb; }
  else { c = tri(uReboco, vPosObj * uEscalas.w, w); media = textureLod(uReboco, vec2(0.5), 12.0).rgb; }
  vec3 detalhe = c / max(media, vec3(0.03));
  // Detalhe em tons de cinza mantém a paleta do modelo; um pouco do matiz real dá vida.
  float lum = dot(detalhe, vec3(0.299, 0.587, 0.114));
  cor *= clamp(mix(vec3(lum), detalhe, 0.35), 0.25, 1.9);
  altura = dot(c, vec3(0.299, 0.587, 0.114));
}

// Bump a partir das derivadas de tela (mesma ideia do bumpMap do three).
vec3 relevo(vec3 pos, vec3 n, float face) {
  if (vTipo < 0.5) return n;
  vec2 dH = vec2(dFdx(altura), dFdy(altura)) * uRelevo;
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(det) * n - grad);
}
`;
