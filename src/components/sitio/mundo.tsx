"use client";

import { Html } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { TAXAS, amortecer } from "./seguir";
import { AREIA, RAIO, altura, andavel } from "./terreno";

export type PetNoMapa = { slug: string; nome: string; especie: "cao" | "gato"; porte: "P" | "M" | "G"; foto: string | null };

// Atmosfera medida no Parikrama (gl/summary.md): ACES a 0,64, névoa exp² na cor abaixo, sol quente baixo, fov 44°.
// A densidade da névoa foi escalada pela distância típica da câmera ao cenário (~2,5× menor que a deles).
// O sol fica à frente e à direita, como no Parikrama: contraluz de fim de tarde.
const NEVOA = new THREE.Color().setRGB(0.235, 0.222, 0.226);
const DENSIDADE = 0.0046 * 2.5;
const SOL = new THREE.Vector3(0.45, 0.3, -0.84).normalize();
const SOL_CEU = new THREE.Vector3(0.36, 0.035, -0.93).normalize();
const COR_SOL = new THREE.Color().setRGB(1, 0.7, 0.44);
// câmera de cima, inclinada ~12°, nunca gira; baixa o bastante para o céu, o mar e a névoa entrarem no quadro
const OFFSET = new THREE.Vector3(0, 7, 18);
const MIRA = new THREE.Vector3(0, 1.5, -8);
const VELOCIDADE = 7;
const ESCALA = { P: 0.7, M: 1, G: 1.3 };

const VAGAS = {
  cao: [[8, -6], [14, -12], [6, -16], [20, -6], [12, -22], [24, -16], [18, -28], [28, -24]],
  gato: [[-8, -6], [-14, -12], [-6, -16], [-20, -6], [-12, -22], [-24, -16], [-18, -28], [-28, -24]],
} as const;

function aleatorio(semente: number) {
  return () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;
}

const tempo = { value: 0 };

const NEVOA_GLSL = `
  uniform vec3 uFogCol; uniform float uFogDen;
  vec3 nevoa(vec3 c, float d) { return mix(c, uFogCol, 1.0 - exp(-uFogDen * uFogDen * d * d)); }`;

function Ceu() {
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTime: tempo, uSun: { value: SOL_CEU }, uSunCol: { value: COR_SOL }, uFogCol: { value: NEVOA } },
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uSun, uSunCol, uFogCol; varying vec3 vDir;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
            return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
          void main(){
            vec3 d = normalize(vDir);
            float y = max(d.y, 0.);
            vec3 col = mix(vec3(1.0,.62,.42), vec3(.42,.36,.44), pow(y, .45));
            col = mix(col, vec3(.24,.23,.3), smoothstep(.35, 1., y));
            float s = max(dot(d, uSun), 0.);
            col += uSunCol * (pow(s, 6.) * .55 + pow(s, 600.) * 6.);
            vec2 uv = d.xz / (y + .25) * .35 + vec2(uTime * .004, 0.);
            float c = smoothstep(.42, .72, fbm(uv * 3.)) * smoothstep(-.01, .05, d.y);
            vec3 nuvem = mix(vec3(.36,.3,.36), uSunCol * 1.2, pow(s, 4.) * .7);
            col = mix(col, nuvem, c * .85);
            col = mix(col, uFogCol * 1.6, smoothstep(.06, -.02, d.y));
            gl_FragColor = vec4(col, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useFrame(({ camera }) => ref.current?.position.copy(camera.position));
  return <mesh ref={ref} material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[900, 48, 24]} /></mesh>;
}

function Mar() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: tempo, uSun: { value: SOL_CEU }, uSunCol: { value: COR_SOL }, uFogCol: { value: NEVOA }, uFogDen: { value: DENSIDADE } },
        vertexShader: `varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position,1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `
          uniform float uTime; uniform vec3 uSun, uSunCol; varying vec3 vPos; ${NEVOA_GLSL}
          void main(){
            vec2 p = vPos.xz; float t = uTime;
            vec3 nrm = normalize(vec3(
              sin(p.x*.35 + t*1.1)*.06 + sin(p.x*.9 - p.y*.6 + t*1.7)*.03,
              1.,
              cos(p.y*.3 + t*.9)*.06 + sin(p.y*1.1 + p.x*.4 - t*1.5)*.03));
            vec3 v = normalize(cameraPosition - vPos);
            float fres = pow(1. - max(dot(nrm, v), 0.), 4.);
            vec3 col = mix(vec3(.05,.12,.15), vec3(.62,.46,.45), fres);
            col += uSunCol * pow(max(dot(reflect(-uSun, nrm), v), 0.), 180.) * 3.;
            float raso = smoothstep(95., 60., length(p));
            col = mix(col, vec3(.12,.3,.3), raso * .5);
            gl_FragColor = vec4(nevoa(col, length(cameraPosition - vPos)), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  return <mesh material={mat} rotation-x={-Math.PI / 2} position-y={0}><planeGeometry args={[3000, 3000]} /></mesh>;
}

function Chao({ aoClicar }: { aoClicar: (p: THREE.Vector3) => void }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(200, 200, 240, 240).rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const cores = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const areia = new THREE.Color("#c9ae7f"), grama = new THREE.Color("#5d7f34"), grama2 = new THREE.Color("#86933f"), pedra = new THREE.Color("#6b5a52");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = altura(x, z);
      pos.setY(i, y);
      const incl = Math.hypot(altura(x + 0.5, z) - y, altura(x, z + 0.5) - y) * 2;
      c.copy(grama).lerp(grama2, (Math.sin(x * 0.11) * Math.cos(z * 0.13) + 1) / 2);
      c.lerp(areia, 1 - THREE.MathUtils.smoothstep(y, AREIA - 0.4, AREIA + 0.3));
      c.lerp(pedra, THREE.MathUtils.smoothstep(incl, 0.7, 1.3));
      cores.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(cores, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} receiveShadow onClick={(e: ThreeEvent<MouseEvent>) => (e.stopPropagation(), aoClicar(e.point))}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

function Grama() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { geo, mat, n } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.07, 0.55, 1, 3).translate(0, 0.275, 0);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = tempo;
      s.vertexShader = "uniform float uTime;\n" + s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vec3 base = instanceMatrix[3].xyz;
         float vento = sin(uTime * 1.6 + base.x * .25 + base.z * .18) * .5 + sin(uTime * 3.1 + base.x * .9) * .15;
         transformed.x += vento * .22 * uv.y * uv.y;
         transformed.z += vento * .08 * uv.y * uv.y;`,
      );
    };
    return { geo, mat, n: 22000 };
  }, []);
  useEffect(() => {
    const m = ref.current!;
    const r = aleatorio(7), o = new THREE.Object3D(), c = new THREE.Color();
    let i = 0;
    for (let k = 0; k < n * 4 && i < n; k++) {
      const x = (r() - 0.5) * 150, z = (r() - 0.5) * 150, y = altura(x, z);
      if (y < AREIA + 0.2) continue;
      o.position.set(x, y - 0.05, z);
      o.rotation.set(0, r() * Math.PI, 0);
      o.scale.setScalar(0.6 + r() * 0.9);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setRGB(0.2 + r() * 0.08, 0.28 + r() * 0.08, 0.1));
      i++;
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
  }, [n]);
  return <instancedMesh ref={ref} args={[geo, mat, n]} receiveShadow frustumCulled={false} />;
}

function Arvores() {
  const lista = useMemo(() => {
    const r = aleatorio(21), out: { x: number; y: number; z: number; s: number; t: number }[] = [];
    while (out.length < 22) {
      const x = (r() - 0.5) * 120, z = (r() - 0.5) * 120, y = altura(x, z);
      const longeDasVagas = [...VAGAS.cao, ...VAGAS.gato].every(([vx, vz]) => Math.hypot(vx - x, vz - z) > 5) && Math.hypot(x, z) > 6;
      if (y > AREIA + 0.5 && longeDasVagas) out.push({ x, y, z, s: 0.8 + r() * 0.8, t: r() * 6 });
    }
    return out;
  }, []);
  return lista.map((a, i) => <Arvore key={i} {...a} />);
}

function Arvore({ x, y, z, s, t }: { x: number; y: number; z: number; s: number; t: number }) {
  const copa = useRef<THREE.Group>(null);
  useFrame(() => copa.current && (copa.current.rotation.z = Math.sin(tempo.value * 0.8 + t) * 0.03));
  return (
    <group position={[x, y, z]} scale={s}>
      <mesh castShadow position-y={1.6}><cylinderGeometry args={[0.18, 0.3, 3.2, 7]} /><meshStandardMaterial color="#5a4334" roughness={1} /></mesh>
      <group ref={copa} position-y={3.2}>
        {[[0, 0.4, 0, 1.7], [0.9, 0, 0.3, 1.2], [-0.8, 0.1, -0.4, 1.3], [0.1, 1.2, -0.2, 1.1]].map(([cx, cy, cz, r], i) => (
          <mesh key={i} castShadow position={[cx, cy, cz]}><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={i % 2 ? "#4f6e2c" : "#5d7d33"} roughness={0.9} flatShading /></mesh>
        ))}
      </group>
    </group>
  );
}

function Pedras() {
  const lista = useMemo(() => {
    const r = aleatorio(5), out: [number, number, number, number][] = [];
    while (out.length < 40) {
      const x = (r() - 0.5) * 140, z = (r() - 0.5) * 140, y = altura(x, z);
      const livre = [[0, 4], ...VAGAS.cao, ...VAGAS.gato].every(([vx, vz]) => Math.hypot(vx - x, vz - z) > 4);
      if (y > 0.1 && livre) out.push([x, y, z, 0.4 + r() * 1.4]);
    }
    return out;
  }, []);
  return lista.map(([x, y, z, s], i) => (
    <mesh key={i} castShadow receiveShadow position={[x, y + s * 0.2, z]} scale={[s, s * 0.7, s * 1.1]} rotation-y={i}>
      <dodecahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#76655c" roughness={1} flatShading />
    </mesh>
  ));
}

// shortcut: corpo feito de primitivas; trocar pelo modelo CC0 por espécie (Quaternius/Kenney) quando entrar no projeto.
function Corpo({ especie, cor, bandana, rabo }: { especie: "cao" | "gato"; cor: string; bandana?: boolean; rabo: React.RefObject<THREE.Mesh | null> }) {
  const orelha = especie === "gato" ? <coneGeometry args={[0.16, 0.32, 4]} /> : <boxGeometry args={[0.14, 0.3, 0.08]} />;
  return (
    <group>
      <mesh castShadow position={[0, 0.6, 0]} rotation-x={Math.PI / 2}><capsuleGeometry args={[0.32, 0.7, 4, 10]} /><meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      {[[-0.2, 0.35], [0.2, 0.35], [-0.2, -0.35], [0.2, -0.35]].map(([px, pz], i) => (
        <mesh key={i} castShadow position={[px, 0.2, pz]}><cylinderGeometry args={[0.08, 0.07, 0.42, 6]} /><meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      ))}
      <mesh castShadow position={[0, 1.0, 0.62]}><sphereGeometry args={[0.3, 14, 10]} /><meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      <mesh position={[-0.15, 1.3, 0.6]}>{orelha}<meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      <mesh position={[0.15, 1.3, 0.6]}>{orelha}<meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      <mesh ref={rabo} position={[0, 0.8, -0.65]} rotation-x={-0.7}><cylinderGeometry args={[0.04, 0.07, 0.5, 6]} /><meshStandardMaterial color={cor} roughness={0.9} /></mesh>
      {bandana && <mesh position={[0, 0.82, 0.48]} rotation-x={1.2}><torusGeometry args={[0.24, 0.07, 6, 16]} /><meshStandardMaterial color="#e3a04b" roughness={0.7} /></mesh>}
    </group>
  );
}

function Bicho({ pet, x, z, perto }: { pet: PetNoMapa; x: number; z: number; perto: boolean }) {
  const g = useRef<THREE.Group>(null);
  const rabo = useRef<THREE.Mesh>(null);
  const fase = x * 3.1;
  useFrame(() => {
    const t = tempo.value;
    if (g.current) g.current.scale.y = ESCALA[pet.porte] * (1 + Math.sin(t * 2 + fase) * 0.015); // respirando
    if (rabo.current) rabo.current.rotation.z = Math.sin(t * (perto ? 14 : 5) + fase) * 0.5; // abana mais com o pet perto
  });
  return (
    <group ref={g} position={[x, altura(x, z), z]} rotation-y={Math.atan2(-x, 20 - z)} scale={ESCALA[pet.porte]}>
      <Corpo especie={pet.especie} cor={pet.especie === "gato" ? "#8a8178" : "#b08a5f"} rabo={rabo} />
      {perto && (
        <Html position={[0, 2.2, 0]} center distanceFactor={14}>
          <div className="flex items-center gap-2 rounded-full bg-card/95 py-1 pr-4 pl-1 text-lg whitespace-nowrap text-card-foreground shadow-lg">
            {pet.foto && <img src={pet.foto} alt="" className="size-10 rounded-full object-cover" />}
            {pet.nome}
          </div>
        </Html>
      )}
    </group>
  );
}

function Avatar({ especie, pets, alvoRef }: { especie: "cao" | "gato"; pets: (PetNoMapa & { x: number; z: number })[]; alvoRef: React.RefObject<THREE.Vector3 | null> }) {
  const g = useRef<THREE.Group>(null);
  const rabo = useRef<THREE.Mesh>(null);
  const teclas = useRef(new Set<string>());
  const etapas = useRef(TAXAS.map(() => new THREE.Vector3()));
  const [perto, setPerto] = useState<string | null>(null);
  const camera = useThree((st) => st.camera);

  useEffect(() => {
    const mapa: Record<string, string> = { KeyW: "f", ArrowUp: "f", KeyS: "t", ArrowDown: "t", KeyA: "e", ArrowLeft: "e", KeyD: "d", ArrowRight: "d" };
    const baixo = (e: KeyboardEvent) => mapa[e.code] && (teclas.current.add(mapa[e.code]), (alvoRef.current = null));
    const cima = (e: KeyboardEvent) => mapa[e.code] && teclas.current.delete(mapa[e.code]);
    etapas.current.forEach((v) => v.copy(g.current!.position));
    addEventListener("keydown", baixo);
    addEventListener("keyup", cima);
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __avatar: g.current }); // para o reanimate medir a câmera
    return () => (removeEventListener("keydown", baixo), removeEventListener("keyup", cima));
  }, [alvoRef]);

  useFrame((_, dtBruto) => {
    const dt = Math.min(dtBruto, 0.1);
    const p = g.current!.position;
    const dir = new THREE.Vector3();
    const k = teclas.current;
    if (k.size) dir.set((k.has("d") ? 1 : 0) - (k.has("e") ? 1 : 0), 0, (k.has("t") ? 1 : 0) - (k.has("f") ? 1 : 0));
    else if (alvoRef.current) {
      dir.subVectors(alvoRef.current, p).setY(0);
      if (dir.length() < 0.2) alvoRef.current = null;
    }
    const andando = dir.lengthSq() > 0;
    if (andando) {
      dir.normalize().multiplyScalar(Math.min(VELOCIDADE * dt, alvoRef.current ? p.distanceTo(alvoRef.current) : Infinity));
      const nx = p.x + dir.x, nz = p.z + dir.z;
      if (andavel(nx, nz)) p.set(nx, altura(nx, nz), nz);
      else alvoRef.current = null;
      const ang = Math.atan2(dir.x, dir.z);
      g.current!.rotation.y += Math.atan2(Math.sin(ang - g.current!.rotation.y), Math.cos(ang - g.current!.rotation.y)) * (1 - Math.exp(-12 * dt));
    }
    if (rabo.current) rabo.current.rotation.z = Math.sin(tempo.value * (andando ? 16 : 6)) * 0.5;

    // câmera do Parikrama: inércias em cascata, cada etapa persegue a anterior
    let fonte = p;
    etapas.current.forEach((v, i) => {
      for (const e of ["x", "y", "z"] as const) v[e] = amortecer(v[e], fonte[e], TAXAS[i], dt);
      fonte = v;
    });
    camera.position.copy(fonte).add(OFFSET);
    camera.lookAt(fonte.x, fonte.y + MIRA.y, fonte.z + MIRA.z);

    const maisPerto = pets.find((a) => Math.hypot(a.x - p.x, a.z - p.z) < 5)?.slug ?? null;
    if (maisPerto !== perto) setPerto(maisPerto);
  });

  return (
    <>
      <group ref={g} position={[0, altura(0, 4), 4]}>
        <Corpo especie={especie} cor={especie === "gato" ? "#e8dccb" : "#3b2f28"} bandana rabo={rabo} />
      </group>
      {pets.map((a) => <Bicho key={a.slug} pet={a} x={a.x} z={a.z} perto={a.slug === perto} />)}
    </>
  );
}

function Relogio() {
  useFrame((_, dt) => (tempo.value += Math.min(dt, 0.1)));
  return null;
}

export default function Mundo({ pets, especie = "cao" }: { pets: PetNoMapa[]; especie?: "cao" | "gato" }) {
  // vagas por espécie, na ordem em que os pets chegam; o resto fica só na lista
  const { noMapa, sobra } = useMemo(() => {
    const usadas = { cao: 0, gato: 0 };
    const noMapa: (PetNoMapa & { x: number; z: number })[] = [];
    for (const p of pets) {
      const vaga = VAGAS[p.especie][usadas[p.especie]++];
      if (vaga) noMapa.push({ ...p, x: vaga[0], z: vaga[1] });
    }
    return { noMapa, sobra: pets.length - noMapa.length };
  }, [pets]);
  const alvoRef = useRef<THREE.Vector3 | null>(null);

  return (
    <div className="relative h-dvh w-full bg-[#3c3839]">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ fov: 44, near: 0.5, far: 2000, position: [0, 11, 22] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.64;
        }}
      >
        <fogExp2 attach="fog" args={[NEVOA, DENSIDADE]} />
        <hemisphereLight args={[new THREE.Color().setRGB(0.6, 0.52, 0.62), new THREE.Color().setRGB(0.3, 0.24, 0.18), 0.9]} />
        <directionalLight
          castShadow
          color={COR_SOL}
          intensity={6.2}
          position={SOL.clone().multiplyScalar(120)}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
          shadow-normalBias={0.12}
          shadow-camera-left={-RAIO}
          shadow-camera-right={RAIO}
          shadow-camera-top={RAIO}
          shadow-camera-bottom={-RAIO}
          shadow-camera-far={300}
        />
        <Relogio />
        <Ceu />
        <Mar />
        <Chao aoClicar={(p) => (alvoRef.current = p.clone())} />
        <Grama />
        <Arvores />
        <Pedras />
        <Avatar especie={especie} pets={noMapa} alvoRef={alvoRef} />
      </Canvas>
      {sobra > 0 && (
        <p className="absolute top-4 right-4 rounded-full bg-card/90 px-4 py-2 text-sm text-card-foreground">+{sobra} na lista</p>
      )}
      <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/30 px-4 py-2 text-sm text-white/90">
        Clique no chão ou use WASD / setas para passear
      </p>
    </div>
  );
}
