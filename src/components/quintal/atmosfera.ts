import * as THREE from "three";

// Mesma direção para o disco solar, as sombras e a faixa de reflexos no mar.
export const SOL = new THREE.Vector3(-0.18, 0.25, -1).normalize();
export const COR_SOL = new THREE.Color().setRGB(1, 0.94, 0.79);
export const BRUMA = new THREE.Color().setRGB(0.56, 0.86, 1.25);

export const ATMOSFERA = `
  uniform vec3 uSol;
  uniform float uTempo;
  uniform sampler2D uNuvens;

  // No pixel em que o ângulo dá a volta, descarte o salto de uma volta inteira.
  vec2 derivada(vec2 d, float volta) {
    return vec2(d.x - volta * floor(d.x / volta + .5), d.y);
  }

  vec3 ceu(vec3 d, float disco) {
    float y = max(0., d.y);
    float angulo = length(d - uSol);
    vec3 azul = mix(vec3(.036,.284,.78), vec3(.015,.087,.35), smoothstep(.28,.97,y));
    vec3 cor = mix(azul, vec3(1.1,1.85,2.5), exp(-y * 12.));
    vec3 luz = vec3(1.,.93,.73);
    cor += luz * (.21 * exp(-angulo * 4.) + 1.9 * exp(-angulo * 23.));

    // Coordenadas angulares. A faixa distante corre mais devagar.
    vec2 a = vec2(atan(d.x, -d.z), asin(clamp(y,0.,1.)));
    // Uma volta completa no horizonte cobre um número inteiro de repetições
    // (3 perto, 8 ao longe), para não haver emenda atrás do pet.
    vec2 uv = a * vec2(3. / 6.2832, 2.);
    vec2 longe = vec2(uv.x * 8. / 3. - uTempo * .00034, uv.y * 3.6);
    vec4 fundo = textureGrad(uNuvens, vec2(fract(longe.x), longe.y), derivada(dFdx(longe), 8.), derivada(dFdy(longe), 8.));
    cor = mix(cor, vec3(1.1,1.5,2.) + fundo.r * 1.9,
      fundo.a * .76 * smoothstep(.005,.055,y) * (1. - smoothstep(.09,.135,y)));

    float t = uTempo * .00086;
    uv.x += .5 - t;
    uv.y += sin(uv.x * 41.888 + uTempo * .22) * .002 + sin(uv.x * 16.755 - uTempo * .13) * .005;
    vec4 nuvem = textureGrad(uNuvens, vec2(fract(uv.x), uv.y), derivada(dFdx(uv), 3.), derivada(dFdy(uv), 3.));
    float cobertura = nuvem.a * smoothstep(.015,.09,y) * (1. - smoothstep(.44,.49,y));
    float claridade = smoothstep(.08,.87,nuvem.r);
    vec3 vapor = mix(vec3(.76,1.06,1.49), vec3(5.,4.93,4.62), claridade);
    vapor += luz * exp(-angulo * 7.) * (1. + 4. * claridade);
    cor = mix(cor, vapor, cobertura);

    // Núcleo branco, penumbra e halo de luz espalhada pela atmosfera.
    float borda = max(.0005, fwidth(angulo));
    float sol = 1. - smoothstep(.012 - borda, .012 + borda, angulo);
    cor += luz * (1. - cobertura * .99) * (disco * sol * 32. + 3.5 * exp(-angulo * 80.));
    return cor;
  }
`;
