import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AnimationMixer, Box3, Group, LoopOnce, SkinnedMesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { criarApoio } from "./apoio.ts";
import { medidasPet } from "./escala.ts";
import { prepararPelo } from "./pelagem.ts";
import { fecharOlhos } from "./olhos.ts";
import { vagasDoCercado, orientarNoPiso, piso } from "./terreno.ts";

async function carregar(especie: "cao" | "gato") {
  const arquivo = especie === "cao" ? "Dog" : "Cat";
  const dados = readFileSync(`public/modelos/animais/${arquivo}.glb`);
  const { scene, animations } = await new GLTFLoader().parseAsync(
    dados.buffer.slice(dados.byteOffset, dados.byteOffset + dados.byteLength), "",
  );
  const { escala, x, y } = medidasPet(especie, "G");
  scene.scale.setScalar(escala);
  scene.rotation.y = -Math.PI / 2;
  scene.position.set(x, y, 0);
  const pele = scene.getObjectsByProperty("isSkinnedMesh", true).find(
    m => m instanceof SkinnedMesh && m.material.name === (especie === "cao" ? "Dog" : "Grey"),
  );
  assert.ok(pele instanceof SkinnedMesh);
  return { scene, animations, mixer: new AnimationMixer(scene), pele };
}

// Mede a pele entre o quadril e a metade do caminho até o jarrete.
// Assim a cauda ou a ponta da pata não contam como apoio da coxa.
function folgaDaCoxa(pele: SkinnedMesh, quadril: Vector3, jarrete: Vector3) {
  const faixa = (jarrete.z - quadril.z) / 2;
  let folga = Infinity;
  const v = new Vector3();
  for (let i = 0; i < pele.geometry.attributes.position.count; i++) {
    pele.getVertexPosition(i, v).applyMatrix4(pele.matrixWorld);
    if (v.z > quadril.z && v.z < quadril.z + faixa && Math.abs(v.x - quadril.x) < faixa) {
      folga = Math.min(folga, v.y);
    }
  }
  return folga;
}

function medirContato(
  { scene, mixer, pele }: Awaited<ReturnType<typeof carregar>>,
  alvo: string[], origem: SkinnedMesh, osso?: string,
) {
  // Distância entre as duas superfícies no GLB, já na escala do quintal.
  const { index, attributes } = pele.geometry;
  assert.ok(index);
  const faces: number[][] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (face.some(j => alvo.includes(pele.skeleton.bones[attributes.skinIndex.getX(j)].name))) {
      faces.push(face);
    }
  }
  const indices = Array.from({ length: origem.geometry.attributes.position.count }, (_, i) => i)
    .filter(i => !osso || origem.skeleton.bones[origem.geometry.attributes.skinIndex.getX(i)].name === osso);
  assert.ok(indices.length && faces.length);
  const pontos = indices.map(() => new Vector3());
  const triangulo = new Triangle();
  const proximo = new Vector3();
  return (t: number) => {
    mixer.setTime(t);
    scene.updateMatrixWorld(true);
    pontos.forEach((p, i) => origem.getVertexPosition(indices[i], p).applyMatrix4(origem.matrixWorld));
    let menor = Infinity;
    for (const [a, b, c] of faces) {
      pele.getVertexPosition(a, triangulo.a).applyMatrix4(pele.matrixWorld);
      pele.getVertexPosition(b, triangulo.b).applyMatrix4(pele.matrixWorld);
      pele.getVertexPosition(c, triangulo.c).applyMatrix4(pele.matrixWorld);
      for (const p of pontos) {
        triangulo.closestPointToPoint(p, proximo);
        menor = Math.min(menor, proximo.distanceToSquared(p));
      }
    }
    return Math.sqrt(menor);
  };
}

for (const especie of ["cao", "gato"] as const) {
  test(`${especie} senta com as patas dianteiras entre as traseiras e os jarretes baixos`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    mixer.clipAction(animations.find(c => c.name === "Sentar")!).play();
    const ponto = (nome: string) => scene.getObjectByName(nome)!.getWorldPosition(new Vector3());
    const abertura = () => Math.abs(ponto("Bone010").x - ponto("Bone013").x);
    const jarretes = () => Math.max(ponto("TarsoE").y, ponto("TarsoD").y);
    mixer.setTime(0);
    const larguraEmPe = abertura();
    const alturaEmPe = jarretes();
    for (const t of [0.8, 1.8, 3, 4.8]) {
      mixer.setTime(t);
      scene.updateMatrixWorld(true);
      for (const [quadril, jarrete] of [["Bone008", "TarsoE"], ["Bone011", "TarsoD"]]) {
        const folga = folgaDaCoxa(pele, ponto(quadril), ponto(jarrete));
        assert.ok(folga < 0.02, `Coxa ${quadril} a ${(folga * 100).toFixed(1)} cm do chão aos ${t}s`);
      }
      assert.ok(abertura() <= larguraEmPe * 1.15, `Patas afastadas aos ${t}s`);
      assert.ok(jarretes() < alturaEmPe * 0.65, `Jarretes altos aos ${t}s`);
      // De frente, o gato quase encosta as patas e o cão deixa um vão entre elas.
      const proporcao = Math.abs(ponto("Bone016").x - ponto("Bone019").x) / abertura();
      const [min, max] = especie === "gato" ? [0.32, 0.48] : [0.53, 0.75];
      assert.ok(proporcao >= min && proporcao <= max, `Abertura dianteira de ${proporcao} aos ${t}s`);
    }
  });

  test(`${especie} apoia a bacia ao sentar e a barriga ao descansar`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    const ponto = (nome: string) => scene.getObjectByName(nome)!.getWorldPosition(new Vector3());
    const { skinIndex } = pele.geometry.attributes;
    const v = new Vector3();
    for (const nome of ["Sentar", "Descansar"]) {
      const sentado = nome === "Sentar";
      const clipe = animations.find(c => c.name === nome)!;
      mixer.clipAction(clipe).play();
      for (const t of sentado ? [0.8, 1.8, 3, 4.8] : [1.4, 2, 3.2, 4.8, 6.4]) {
        mixer.setTime(t);
        scene.updateMatrixWorld(true);
        const bacia = ponto("Bone008").lerp(ponto("Bone011"), 0.5);
        const lombar = ponto("Bone001");
        const tronco = ponto("Bone002").z - lombar.z;
        // Três faixas da pele sob a bacia ou ao longo da barriga. As patas e
        // a cauda podem tocar o chão mesmo quando o corpo está suspenso.
        const inicio = sentado ? bacia.z - 0.15 * tronco : lombar.z;
        const largura = tronco * (sentado ? 0.07 : 0.25);
        const alturas = [Infinity, Infinity, Infinity];
        for (let i = 0; i < skinIndex.count; i++) {
          const osso = pele.skeleton.bones[skinIndex.getX(i)].name;
          if (!["Bone", "Bone001", "Bone008", "Bone011"].includes(osso)) continue;
          pele.getVertexPosition(i, v).applyMatrix4(pele.matrixWorld);
          if (Math.abs(v.x - bacia.x) > 0.2 * tronco) continue;
          const faixa = Math.floor((v.z - inicio) / largura);
          if (faixa >= 0 && faixa < 3) alturas[faixa] = Math.min(alturas[faixa], v.y);
        }
        assert.ok(alturas.every(y => y >= -0.002 && y < 0.012), `${nome} aos ${t}s, alturas em metros ${alturas}`);
      }
      mixer.setTime(clipe.duration - 0.05);
      assert.ok(pele.morphTargetInfluences?.every(w => w === 0), `Correção de ${nome} ainda ativa em pé`);
      mixer.stopAllAction();
    }
  });

  test(`${especie} recolhe as duas patas traseiras e apoia os dedos por igual`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    const ponto = (nome: string) => scene.getObjectByName(nome)!.getWorldPosition(new Vector3());
    const abertura = () => Math.abs(ponto("Bone010").x - ponto("Bone013").x);
    const { skinIndex } = pele.geometry.attributes;
    // O osso pode estar alinhado mesmo com a ponta da malha virada para cima.
    const dedos = (osso: string) => {
      const vertices: Vector3[] = [];
      for (let i = 0; i < skinIndex.count; i++) {
        if (pele.skeleton.bones[skinIndex.getX(i)].name !== osso) continue;
        vertices.push(pele.getVertexPosition(i, new Vector3()).applyMatrix4(pele.matrixWorld));
      }
      assert.ok(vertices.length);
      const { min, max } = new Box3().setFromPoints(vertices);
      // A sola pode tocar o chão só na base dos dedos. Mede o trecho da frente.
      const ponta = vertices.filter(v => v.z >= max.z - 0.4 * (max.z - min.z));
      return { avanco: max.z, altura: Math.min(...ponta.map(v => v.y)) };
    };
    for (const nome of ["Sentar", "Descansar"]) {
      mixer.stopAllAction();
      mixer.clipAction(animations.find(c => c.name === nome)!).play();
      mixer.setTime(0);
      const largura = abertura();
      for (const t of [1.4, 2.6, 4.0, 4.8]) {
        mixer.setTime(t);
        scene.updateMatrixWorld(true);
        const e = dedos("Bone010"), d = dedos("Bone013");
        const onde = `${nome} aos ${t}s`;
        assert.ok(abertura() < largura * 1.2, `Patas abertas em ${onde}`);
        assert.ok(Math.abs(e.avanco - d.avanco) < 0.01, `Uma pata adiantada em ${onde}`);
        assert.ok(Math.abs(e.altura - d.altura) < 0.006, `Apoio desigual em ${onde}`);
        assert.ok(Math.max(e.altura, d.altura) < 0.008, `Dedos suspensos em ${onde}`);
      }
    }
  });

  test(`${especie} articula os membros sem alongar os ossos nem inverter a dobra durante a passada`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    const membros = [
      ["EscapulaD", "Bone014", "Bone015", "CarpoD", "Bone016"],
      ["EscapulaE", "Bone017", "Bone018", "CarpoE", "Bone019"],
      ["Bone011", "Bone012", "TarsoD", "Bone013"],
      ["Bone008", "Bone009", "TarsoE", "Bone010"],
    ].map(nomes => nomes.map(nome => scene.getObjectByName(nome)!));
    for (const membro of membros) {
      for (let i = 1; i < membro.length; i++) {
        assert.equal(membro[i].parent?.name, membro[i - 1].name);
      }
    }
    const comprimentos = new Map<string, number>();
    for (const nome of ["Idle", "Walking", "Trote", "Correr", "Sentar"]) {
      mixer.stopAllAction();
      const clipe = animations.find(c => c.name === nome)!;
      mixer.clipAction(clipe).play();
      for (let i = 0; i < 60; i++) {
        mixer.setTime(clipe.duration * i / 60);
        for (const membro of membros) {
          const pontos = membro.map(osso => osso.getWorldPosition(new Vector3()));
          for (let j = 1; j < membro.length; j++) {
            const osso = membro[j].name;
            const comprimento = pontos[j].distanceTo(pontos[j - 1]);
            if (!comprimentos.has(osso)) comprimentos.set(osso, comprimento);
            assert.ok(Math.abs(comprimento - comprimentos.get(osso)!) < 0.0001, osso);
          }
          // No perfil do animal (+Z para a frente), cotovelo e joelho
          // ficam em lados opostos do eixo que vai da cintura até os dedos.
          const [raiz, junta, , dedos] = pontos.slice(-4);
          const eixo = dedos.sub(raiz);
          const dobra = junta.sub(raiz);
          const sentido = eixo.z * dobra.y - eixo.y * dobra.z;
          assert.ok(membro.length === 5 ? sentido < 0 : sentido > 0, `${nome} ${membro[0].name} ${i}`);
        }
      }
    }
  });

  test(`${especie} tem um olho de cada lado do rosto e ambos acompanham a cabeça`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    const cabeca = scene.getObjectByName("Bone003")!;
    const uv = pele.geometry.getAttribute("_olho");
    const olhos = [new Box3(), new Box3()];
    const vertices: number[] = [];
    const p = new Vector3();
    for (let i = 0; i < uv.count; i++) {
      if (!uv.getZ(i) || Math.hypot(uv.getX(i), uv.getY(i)) > 1) continue;
      vertices.push(i);
      olhos[uv.getZ(i) > 0 ? 1 : 0].expandByPoint(p.fromBufferAttribute(pele.geometry.attributes.position, i));
    }
    assert.ok(olhos.every(o => !o.isEmpty()));
    assert.ok(!olhos[0].intersectsBox(olhos[1]));

    // Para cada ponto da íris, a posição relativa ao crânio deve permanecer constante.
    const repouso = new Map<number, Vector3>();
    for (const clipe of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clipe).play();
      mixer.setTime(clipe.duration * 0.45);
      scene.updateMatrixWorld(true);
      for (const i of vertices) {
        cabeca.worldToLocal(pele.getVertexPosition(i, p).applyMatrix4(pele.matrixWorld));
        if (!repouso.has(i)) repouso.set(i, p.clone());
        assert.ok(p.distanceTo(repouso.get(i)!) < 0.001, clipe.name);
      }
    }
  });

  test(`${especie} mantém o focinho, a testa e as bochechas no lugar ao virar a cabeça`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    prepararPelo(scene);
    const cabeca = scene.getObjectByName("Bone003")!;
    const nariz = scene.getObjectsByProperty("isSkinnedMesh", true).find(
      m => m instanceof SkinnedMesh && m.material.name === (especie === "cao" ? "Nariz" : "Pink"),
    );
    assert.ok(nariz instanceof SkinnedMesh);
    const p = new Vector3();
    const amostras: { mesh: SkinnedMesh; i: number; origem: Vector3 }[] = [];
    scene.updateMatrixWorld(true);
    function amostrar(mesh: SkinnedMesh, i: number) {
      const origem = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
      amostras.push({ mesh, i, origem: cabeca.worldToLocal(origem) });
    }
    const pelo = pele.geometry.getAttribute("aPelo");
    for (let i = 0; i < pelo.count; i += 7) {
      const { x, y } = p.fromBufferAttribute(pelo, i);
      const rosto = especie === "cao" ? x > 2.03 && y > 2.61 : x > 1.56 && y > 2.42;
      const testa = especie === "cao" ? x > 1.4 && y > 3.25 : x > 1.18 && y > 3.01;
      if (rosto || testa) amostrar(pele, i);
    }
    assert.ok(amostras.length > 30);
    for (let i = 0; i < nariz.geometry.attributes.position.count; i += 13) amostrar(nariz, i);
    for (const clipe of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clipe).play();
      for (const fase of [0.2, 0.45, 0.7]) {
        mixer.setTime(clipe.duration * fase);
        scene.updateMatrixWorld(true);
        for (const { mesh, i, origem } of amostras) {
          cabeca.worldToLocal(mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld));
          assert.ok(p.distanceTo(origem) < 0.001, `${clipe.name} no vértice ${i}`);
        }
      }
    }
  });

  test(`${especie} encosta a língua na pata e a recolhe a cada lambida`, async () => {
    const pet = await carregar(especie);
    const { scene, animations, mixer } = pet;
    const parte = scene.getObjectsByProperty("isSkinnedMesh", true).find(
      m => m instanceof SkinnedMesh && m.material.name === "Lingua",
    );
    assert.ok(parte instanceof SkinnedMesh);
    const lingua = parte;
    mixer.clipAction(animations.find(c => c.name === "Lamber")!).play();

    const distancia = medirContato(pet, ["Bone018", "CarpoE", "Bone019"], lingua);
    const ciclo = especie === "gato" ? 0.36 : 0.45;
    for (let i = 0; i < (especie === "gato" ? 10 : 8); i++) {
      const inicio = 1.2 + i * ciclo;
      assert.ok(distancia(inicio) > 0.01, `língua recolhida em ${inicio}s`);
      for (const fase of [0.42, 0.5, 0.58]) {
        const t = inicio + fase * ciclo;
        const vao = distancia(t);
        assert.ok(vao < 0.002, `vão de ${vao} m aos ${t}s`);
      }
    }
  });

  test(`${especie} coça a lateral da cabeça com os dedos da pata traseira`, async () => {
    const pet = await carregar(especie);
    const { scene, animations, mixer, pele } = pet;
    mixer.clipAction(animations.find(c => c.name === "Cocar")!).play();
    const distancia = medirContato(pet, ["Bone003"], pele, "Bone010");
    const cabeca = scene.getObjectByName("Bone003")!;
    const dedos = scene.getObjectByName("Bone010")!;
    const posicao = () => cabeca.worldToLocal(dedos.getWorldPosition(new Vector3()));
    const ciclos = especie === "gato" ? 10 : 8;
    for (let i = 0; i < ciclos; i++) {
      const t = 1.2 + 2 * i / ciclos;
      assert.ok(distancia(t) < 0.002, `início da coçada aos ${t}s`);
      const alto = posicao();
      for (const fase of [0.25, 0.5]) {
        const vao = distancia(t + fase * 2 / ciclos);
        assert.ok(vao < 0.002, `vão de ${vao} m na coçada ${i + 1}`);
      }
      assert.ok(posicao().distanceTo(alto) > 0.05, "a pata deve deslizar sobre a pele");
    }
    // A outra pata traseira e as duas dianteiras sustentam o corpo.
    const apoio = (...ossos: string[]) => {
      const { skinIndex } = pele.geometry.attributes;
      const p = new Vector3();
      let altura = Infinity;
      for (let i = 0; i < skinIndex.count; i++) {
        if (!ossos.includes(pele.skeleton.bones[skinIndex.getX(i)].name)) continue;
        pele.getVertexPosition(i, p).applyMatrix4(pele.matrixWorld);
        altura = Math.min(altura, p.y);
      }
      assert.ok(Math.abs(altura) < 0.005, `${ossos.join("/")} a ${altura} m do chão`);
    };
    for (const osso of ["Bone013", "Bone016", "Bone019"]) apoio(osso);
    assert.ok(distancia(3.7) > 0.05, "a pata se afasta da cabeça");
    // Ao sentar, o jarrete pode chegar ao chão antes dos dedos.
    apoio("TarsoE", "Bone010");
    distancia(4.39);
    apoio("Bone010");
  });

  test(`${especie} mantém cada pata fixa no mapa durante o apoio`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    const { passadas } = medidasPet(especie, "G");
    for (const nome of ["Walking", "Trote", "Correr"] as const) {
      mixer.stopAllAction();
      const clipe = animations.find(c => c.name === nome)!;
      mixer.clipAction(clipe).play();
      // A pata deve compensar a distância percorrida no quintal por um
      // trecho contínuo, inclusive quando o apoio atravessa o fim do ciclo.
      const minimo = { Walking: 45, Trote: 32, Correr: 17 }[nome];
      for (const osso of ["Bone010", "Bone013", "Bone016", "Bone019"]) {
        const pata = scene.getObjectByName(osso)!;
        const p = new Vector3();
        const posicoes = Array.from({ length: 100 + minimo }, (_, i) => {
          mixer.setTime(clipe.duration * i / 100);
          return pata.getWorldPosition(p).z + passadas[nome] * i / 100;
        });
        const estavel = posicoes.some((_, i) => {
          if (i >= 100) return false;
          const trecho = posicoes.slice(i, i + minimo + 1);
          return Math.max(...trecho) - Math.min(...trecho) < 0.002;
        });
        assert.ok(estavel, `${nome} ${osso} desliza durante o apoio`);
      }
    }
  });

  test(`${especie} rola com o peito e o quadril em tempos diferentes`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    mixer.clipAction(animations.find(c => c.name === "Rolar")!).play();
    // A rotação local da coluna exclui o giro global da bacia.
    const peito = scene.getObjectByName("Bone001")!;
    mixer.setTime(0);
    const repouso = peito.quaternion.clone();
    let amplitude = 0;
    for (let i = 0; i < 60; i++) {
      mixer.setTime(1.7 + i / 24);
      amplitude = Math.max(amplitude, repouso.angleTo(peito.quaternion));
    }
    assert.ok(amplitude > Math.PI / 12, "Tronco rígido ao rolar de costas");
  });

  test(`${especie} preserva os dois impulsos do galope no terreno`, async () => {
    const { scene, animations, mixer, pele } = await carregar(especie);
    const pai = new Group();
    pai.add(scene);
    const [x, z, giro] = vagasDoCercado(12)[0];
    pai.position.set(x, piso(x, z), z);
    pai.quaternion.copy(orientarNoPiso(x, z, medidasPet(especie, "G").altura * 0.4, giro));
    const apoiar = criarApoio(scene, piso);
    const galope = animations.find(c => c.name === "Correr")!;
    mixer.clipAction(galope).play();
    const p = new Vector3();
    for (const fase of [0.1, 0.41, 0.6, 0.91]) {
      mixer.setTime(galope.duration * fase);
      apoiar(false, true);
      pai.updateMatrixWorld(true);
      let folga = Infinity;
      for (let i = 0; i < pele.geometry.attributes.position.count; i++) {
        pele.getVertexPosition(i, p).applyMatrix4(pele.matrixWorld);
        folga = Math.min(folga, p.y - piso(p.x, p.z));
      }
      const suspenso = fase === 0.41 || fase === 0.91;
      assert.ok(suspenso ? folga > 0.004 : folga >= 0 && folga < 0.004, `Fase ${fase}, folga de ${folga} m`);
    }
  });

  test(`${especie} mantém apoio entre os quadros, com suspensão nos saltos e no galope`, async () => {
    const { scene, animations, mixer } = await carregar(especie);
    assert.equal(animations.length, 15);
    const caixa = new Box3();
    const falhas: string[] = [];
    for (const clipe of animations) {
      mixer.stopAllAction();
      const acao = mixer.clipAction(clipe).setLoop(LoopOnce, 1).play();
      acao.clampWhenFinished = true;
      let fundo = Infinity, topo = -Infinity;
      let suspensoes = 0, noAr = false;
      // Inclui o meio de cada intervalo de 1/60 s. A caixa precisa considerar a pele deformada.
      const passos = Math.round(clipe.duration * 120);
      for (let i = 0; i <= passos; i++) {
        mixer.setTime(i * clipe.duration / passos);
        scene.updateMatrixWorld(true);
        const altura = caixa.setFromObject(scene, true).min.y;
        if (altura > 0.004 && !noAr) suspensoes++;
        noAr = altura > 0.004;
        fundo = Math.min(fundo, altura);
        topo = Math.max(topo, altura);
      }
      const salta = clipe.name === "Brincar" || clipe.name === "Pular";
      const galope = clipe.name === "Correr";
      if (galope) assert.equal(suspensoes, 2, "O galope tem suspensão estendida e recolhida");
      if (fundo < -0.001 || (salta ? topo < 0.04 : galope ? topo < 0.01 || topo > 0.05 : topo > 0.004)) {
        falhas.push(`${clipe.name} de ${(fundo * 1000).toFixed(1)} a ${(topo * 1000).toFixed(1)} mm`);
      }
    }
    assert.deepEqual(falhas, []);
  });
}

test("interromper uma pose baixa no meio do movimento não enterra o pet", async () => {
  const { scene, animations, mixer } = await carregar("cao");
  const caixa = new Box3();
  const apoiar = criarApoio(scene);
  const andar = mixer.clipAction(animations.find(c => c.name === "Walking")!);
  for (const nome of ["Rolar", "Sentar", "Deitar", "Patinha"]) {
    mixer.stopAllAction();
    const anterior = mixer.clipAction(animations.find(c => c.name === nome)!).play();
    anterior.time = 2;
    anterior.fadeOut(0.35);
    andar.reset().fadeIn(0.35).play();
    for (let i = 0; i < 21; i++) {
      mixer.update(1 / 60);
      apoiar(true, false);
      scene.updateMatrixWorld(true);
      const y = caixa.setFromObject(scene, true).min.y;
      assert.ok(y >= -0.001 && y <= 0.004, `${nome} → andar, quadro ${i}, apoio em ${y} m`);
    }
  }
});

test("ao rolar na clareira, o dorso se apoia no relevo mesmo longe do centro do pet", async () => {
  const { scene, animations, mixer } = await carregar("cao");
  const pai = new Group();
  pai.add(scene);
  const { altura } = medidasPet("cao", "G");
  const apoiar = criarApoio(scene, piso);
  mixer.clipAction(animations.find(c => c.name === "Rolar")!).play();
  const p = new Vector3();
  for (const [x, z, giro] of vagasDoCercado(12)) {
    pai.position.set(x, piso(x, z), z);
    pai.quaternion.copy(orientarNoPiso(x, z, altura * 0.4, giro));
    for (const t of [1.12, 1.7, 2.65, 4.2]) {
      mixer.setTime(t);
      apoiar(false, false);
      pai.updateMatrixWorld(true);
      let folga = Infinity;
      scene.traverse(m => {
        if (!(m instanceof SkinnedMesh)) return;
        for (let i = 0; i < m.geometry.attributes.position.count; i++) {
          m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
          folga = Math.min(folga, p.y - piso(p.x, p.z));
        }
      });
      assert.ok(folga >= 0 && folga <= 0.003, `Em (${x}, ${z}) aos ${t}s, folga de ${folga} m`);
    }
  }
});

test("o cão deita com a cabeça erguida e os antebraços estendidos no chão", async () => {
  const { scene, animations, mixer } = await carregar("cao");
  mixer.clipAction(animations.find(c => c.name === "Deitar")!).play();
  const ponto = (nome: string) => scene.getObjectByName(nome)!.getWorldPosition(new Vector3());
  const altura = ponto("Bone003").y;
  const quadril = ponto("Bone").y;
  mixer.setTime(0.7);
  const quadrilNaDescida = ponto("Bone").y;
  assert.ok(ponto("Bone015").y < quadrilNaDescida / 2, "O cotovelo baixa antes da bacia");
  for (const t of [1.7, 2.8, 4.2, 6.5, 8]) {
    mixer.setTime(t);
    assert.ok(ponto("Bone").y < quadril * 0.55 && ponto("Bone").y < quadrilNaDescida);
    assert.ok(ponto("Bone003").y > altura * 0.65);
    for (const [cotovelo, dedos] of [["Bone015", "Bone016"], ["Bone018", "Bone019"]]) {
      const pata = ponto(dedos);
      const junta = ponto(cotovelo);
      assert.ok(pata.y < 0.06 && junta.y < 0.12, `Apoio de ${dedos} aos ${t}s`);
      assert.ok(pata.z - junta.z > 0.2, `Extensão de ${dedos} aos ${t}s`);
    }
  }
});

test("o gato dorme enroscado, com a cabeça sobre a pata e a cauda virada para ela", async () => {
  const { scene, animations, mixer } = await carregar("gato");
  mixer.clipAction(animations.find(c => c.name === "Deitar")!).play();
  const ponto = (nome: string) => scene.getObjectByName(nome)!.getWorldPosition(new Vector3());
  const comprimento = ponto("Bone003").distanceTo(ponto("Bone004"));
  for (const t of [2, 4, 6, 8]) {
    mixer.setTime(t);
    const cabeca = ponto("Bone003");
    const pata = ponto("Bone016");
    const raiz = ponto("Bone004");
    const ponta = ponto("Bone007");
    assert.ok(cabeca.distanceTo(raiz) < comprimento * 0.85);
    assert.ok(cabeca.y > pata.y && cabeca.distanceTo(ponto("CarpoD")) < comprimento * 0.25);
    assert.ok(ponta.distanceTo(pata) < raiz.distanceTo(pata));
  }
});

test("o gato fecha os olhos para dormir e abre ao levantar", () => {
  assert.equal(fecharOlhos(1, 0, "Deitar", 1, true), 0);
  assert.equal(fecharOlhos(4, 0, "Deitar", 4, true), 1);
  assert.equal(fecharOlhos(9, 0, "Deitar", 9, true), 0);
});

test("o cão deitado continua alerta e os pets semicerram os olhos durante a coçada", () => {
  assert.equal(fecharOlhos(4, 0, "Deitar", 4, false), 0);
  for (const gato of [true, false]) {
    assert.equal(fecharOlhos(1, 0, "Cocar", 0.7, gato), 0);
    const parcial = fecharOlhos(1, 0, "Cocar", 2, gato);
    assert.ok(parcial > 0.5 && parcial < 1);
    assert.equal(fecharOlhos(1, 0, "Cocar", 4, gato), 0);
  }
});
