# Gera public/modelos/pessoas/Menina.glb: NPC praiana montada a partir de três modelos
# do Ultimate Modular Women (Quaternius, CC0) que compartilham o mesmo esqueleto
# (scripts/modelos/menina): cabelo da Casual, tronco, pernas e pés da Formal e
# short da Adventurer. corpo_menina.py modela as peças e os acessórios. Aqui são
# criados o rosto, a franja, a flor e as texturas, mantendo os clipes de NPC.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/menina.py [-- previa]
# "previa" renderiza vistas em /tmp/menina-previa.
import bmesh, bpy, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "scripts"))
import corpo_menina

FONTES = os.path.join(RAIZ, "scripts/modelos/menina")
SAIDA = os.path.join(RAIZ, "public/modelos/pessoas/Menina.glb")
OPCOES = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
CLIPES = ["Idle", "Idle_Neutral", "Walk", "Run", "Wave", "Interact"]


def linear(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# Papel → (cor sRGB, rugosidade). O código do quintal pode recolorir pelo nome do material
# (a cor multiplica a textura, quando houver). Paleta: verde-mar, creme e coral.
PALETA = {
    "Pele": ("#d9a27a", 0.6), "Cabelo": ("#ffffff", 0.6),
    "Roupa": ("#ffffff", 0.9),
    "Sandalia": ("#b5663c", 0.55), "Short": ("#ffffff", 0.92), "Barra": ("#fff0cb", 0.85),
    "SaiaFloral": ("#ffffff", 0.89), "Vies": ("#117b79", 0.79),
    "Laco": ("#e55343", 0.82), "Ouro": ("#ffc153", 0.38), "Perola": ("#fff3d8", 0.53),
    "Flor": ("#ff6f61", 0.55), "Miolo": ("#ffd23f", 0.5),
}
# Materiais com textura: (cor base, cor secundária)
TEXTURAS = {
    "Roupa": ("#259b93", "#fff2d6"),   # regata creme com listras verde-mar
    "Short": ("#dc6553", None),        # linho coral
    "Cabelo": ("#e77838", "#a3381c"),  # ruivo acobreado, das pontas claras à raiz
}


def material(nome):
    if nome in bpy.data.materials:
        return bpy.data.materials[nome]
    cor, rug = PALETA[nome]
    m = bpy.data.materials.new(nome)
    m.diffuse_color = (*linear(cor), 1)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*linear(cor), 1)
    bsdf.inputs["Roughness"].default_value = rug
    bsdf.inputs["Metallic"].default_value = 0
    return m


# ---------- montagem ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
importados = {}
for nome in ("Casual", "Formal", "Adventurer"):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(FONTES, nome + ".glb"))
    importados[nome] = set(bpy.data.objects) - antes
arm = next(o for o in importados["Casual"] if o.type == "ARMATURE")
arm.name = arm.data.name = "Menina"


def peca(origem, nome):
    return next(o for o in importados[origem] if o.name.startswith(nome))


def separar(obj, manter, novo_nome):
    """Duplica obj só com as faces dos materiais (por prefixo de nome) em `manter`."""
    dup = obj.copy(); dup.data = obj.data.copy(); dup.name = novo_nome
    bpy.context.scene.collection.objects.link(dup)
    bm = bmesh.new(); bm.from_mesh(dup.data)
    fora = [f for f in bm.faces if not any(dup.data.materials[f.material_index].name.startswith(p) for p in manter)]
    bmesh.ops.delete(bm, geom=fora, context="FACES")
    bm.to_mesh(dup.data); bm.free()
    return dup


pecas = {
    "Cabeca": peca("Casual", "Casual_Head"),
    "Corpo": peca("Formal", "Formal_Body"),
    "Pes": peca("Formal", "Formal_Feet"),
}
pecas["Pernas"] = separar(peca("Formal", "Formal_Legs"), ["Skin"], "Pernas")
# O molde novo da saia usa a mesma armadura e transformação das pernas.
pecas["Saia"] = pecas["Pernas"].copy()
pecas["Saia"].data = bpy.data.meshes.new("Saia")
bpy.context.scene.collection.objects.link(pecas["Saia"])
pecas["Short"] = separar(peca("Adventurer", "Adventurer_Legs"), ["Brown_02", "Brown2"], "Short")
for nome, o in pecas.items():
    o.name = nome
    mw = o.matrix_world.copy()
    o.parent = arm
    o.matrix_world = mw
    for m in o.modifiers:
        if m.type == "ARMATURE":
            m.object = arm
# descarta o resto (outras armaduras, malhas e as icosferas soltas dos GLBs)
usados = set(pecas.values()) | {arm}
for o in list(bpy.data.objects):
    if o not in usados:
        bpy.data.objects.remove(o, do_unlink=True)

# materiais por papel
PAPEIS = {"Skin": "Pele", "Hair_Blond": "Cabelo",
          "LimeGreen": "Roupa", "Gold": "Roupa", "Red": "Sandalia", "Brown_02": "Short", "Brown2": "Barra"}
for o in pecas.values():
    for i, m in enumerate(o.data.materials):
        base = m.name.split(".")[0]
        # slots sem faces (sobras da separação) ficam com a pele; o exportador ignora
        o.data.materials[i] = material(PAPEIS.get(base, "Pele"))


# ---------- malha ----------
def soldar_e_suavizar(o, angulo=48):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)
    # costuras de roupa ficam marcadas: a suavização não atravessa troca de material
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index:
            e.smooth = False
    bm.to_mesh(o.data); bm.free()
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angulo), keep_sharp_edges=True)
    o.select_set(False)


def ajustar_short():
    """Remove o cinto da Adventurer antes de modelar a nova faixa."""
    short = pecas["Short"]
    mw = short.matrix_world
    i_barra = indice(short, "Barra")
    bm = bmesh.new(); bm.from_mesh(short.data)
    cinto = [f for f in bm.faces if f.material_index == i_barra and (mw @ f.calc_center_median()).z > 1.0]
    bmesh.ops.delete(bm, geom=cinto, context="FACES")
    bm.to_mesh(short.data); bm.free()


def indice(o, nome):
    return next(i for i, m in enumerate(o.data.materials) if m.name == nome)


def completar_pernas():
    """A perna da Formal acaba antes da barra do short. Prolonga só o anel superior."""
    o = pecas["Pernas"]
    mw = o.matrix_world
    inv = mw.inverted()
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bordas = [e for e in bm.edges if e.is_boundary and all((mw @ v.co).z > 0.75 for v in e.verts)]
    for v in bmesh.ops.extrude_edge_only(bm, edges=bordas)["geom"]:
        if isinstance(v, bmesh.types.BMVert):
            p = mw @ v.co
            p.z += 0.07
            p.y -= 0.010
            p.x *= 0.97
            v.co = inv @ p
    bm.to_mesh(o.data)
    bm.free()


ajustar_short()
for o in pecas.values():
    soldar_e_suavizar(o)
completar_pernas()

corpo_menina.modelar(pecas, material)


# ---------- rosto e flor ----------
# Coordenadas no mundo, em repouso: a menina olha
# para -Y, +X é o lado esquerdo dela.
cab = pecas["Cabeca"]
MW = cab.matrix_world.copy()


def superficie():
    me = cab.data
    return BVHTree.FromPolygons([MW @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def peca_presa_na_cabeca(nome_obj, construir):
    """Cria um objeto em coordenadas de mundo, preso só ao osso Head."""
    me = bpy.data.meshes.new(nome_obj)
    bm = bmesh.new()
    construir(bm)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nome_obj, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    g = o.vertex_groups.new(name="Head")
    g.add(range(len(me.vertices)), 1.0, "REPLACE")
    return o


def flor(bvh):
    """Hibisco preso ao osso da cabeça, encostado no cabelo acima da orelha esquerda."""
    mats = [material("Flor"), material("Miolo")]
    eixo = Vector((1, -0.85, 0.25)).normalized()
    base = eixo.to_track_quat("Z", "Y").to_matrix().to_4x4()
    p, _, _, _ = bvh.ray_cast(Vector((0, -0.048, 1.726)) + eixo * 0.4, -eixo)
    centro = p + eixo * 0.006

    def construir(bm):
        for k in range(5):
            a = k / 5 * math.tau + 0.28
            r = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1)
            # A base de cada pétala se afina perto do centro. A borda vira para a luz.
            for v in r["verts"]:
                v.co.y *= 0.88 + 0.32 * v.co.x
                v.co.z += 0.75 * v.co.y**2 + 0.35 * v.co.y
            m = (Matrix.Translation(centro) @ base @ Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0.017, 0, 0.004))
                 @ Matrix.Rotation(math.radians(-18), 4, "Y") @ Matrix.Diagonal((0.019, 0.015, 0.0035, 1)))
            bmesh.ops.transform(bm, matrix=m, verts=r["verts"])
            for f in {f for v in r["verts"] for f in v.link_faces}: f.material_index = 0
        r = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=1)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(centro + eixo * 0.004) @ base @ Matrix.Diagonal((0.0065, 0.0065, 0.0055, 1)), verts=r["verts"])
        for f in {f for v in r["verts"] for f in v.link_faces}: f.material_index = 1
        for a in (0, math.tau / 3, 2 * math.tau / 3):
            r = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=1)
            m = (Matrix.Translation(centro) @ base @ Matrix.Rotation(a, 4, "Z")
                 @ Matrix.Translation((0.0031, 0, 0.0085)) @ Matrix.Scale(0.0023, 4))
            bmesh.ops.transform(bm, matrix=m, verts=r["verts"])
            for f in {f for v in r["verts"] for f in v.link_faces}: f.material_index = 1

    o = peca_presa_na_cabeca("Flor", construir)
    for m in mats:
        o.data.materials.append(m)
    o.parent = arm
    o.matrix_parent_inverse = arm.matrix_world.inverted()
    mod = o.modifiers.new("Armature", "ARMATURE"); mod.object = arm
    return o


# ---------- texturas ----------
# Procedurais (numpy), assadas em imagens e mapeadas por projeção cilíndrica no
# corpo: listras ficam horizontais e contínuas entre a blusa e a saia.
TAM = 512
rng = np.random.default_rng(7)
grade = np.stack(np.meshgrid(np.arange(TAM) / TAM, np.arange(TAM) / TAM), -1)  # [..., 0]=u, [..., 1]=v
U, V = grade[..., 0], grade[..., 1]


def ruido(freqs, amp=1.0, eixo=None):
    """Soma de senos com frequências inteiras: repete sem costura nas bordas."""
    r = np.zeros((TAM, TAM))
    for f in freqs:
        fu, fv = (f, 0) if eixo == "u" else (0, f) if eixo == "v" else (rng.integers(1, f + 1), rng.integers(1, f + 1))
        r += np.sin(math.tau * (fu * U + fv * V) + rng.uniform(0, math.tau)) / len(freqs) ** 0.5
    return r * amp


def srgb(hexa):
    return np.array([int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def trama(fios=96, amp=0.035):
    """Tecido: fios de urdidura e trama alternados, com leve irregularidade."""
    tu = np.sin(math.tau * fios * U) * np.sin(math.pi * fios * V * 2 + math.pi / 2)
    irregular = ruido([fios // 3, fios // 2], 0.5)
    return 1 + amp * (0.7 * tu + 0.3 * irregular)


def imagem(nome, cor):
    h, w, _ = cor.shape
    img = bpy.data.images.new(nome, w, h, alpha=False)
    rgba = np.concatenate([np.clip(cor, 0, 1), np.ones((h, w, 1))], -1)
    # o Blender guarda a primeira linha embaixo: v cresce para cima, como no UV
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.pack()
    return img


def tex_vestido():
    base, listra = srgb(TEXTURAS["Roupa"][0]), srgb(TEXTURAS["Roupa"][1])
    # 7 listras por repetição vertical; bordas suaves para não serrilhar
    fase = (V * 7) % 1
    w = np.clip((np.abs(fase - 0.5) - 0.125) / 0.035, 0, 1)[..., None]
    cor = base * (1 - w) + listra * w
    mancha = 1 + ruido([2, 3, 5], 0.025)
    return cor * (trama() * mancha)[..., None]


def tex_linho():
    base = srgb(TEXTURAS["Short"][0])
    # linho: fios irregulares (slubs) nas duas direções
    slub = ruido([24, 40, 60], 0.03, "v") + ruido([30, 52], 0.02, "u")
    return base * (trama(120, 0.05) + slub)[..., None]


def tex_cabelo():
    pontas, raiz = srgb(TEXTURAS["Cabelo"][0]), srgb(TEXTURAS["Cabelo"][1])
    # v: 0 nas pontas, 1 no alto da cabeça
    t = np.clip((V - 0.15) / 0.6, 0, 1)
    t = (t * t * (3 - 2 * t))[..., None]
    cor = pontas * (1 - t) + raiz * t
    mechas = ruido([4, 7, 11, 17], 0.046, "u") + ruido([29, 43], 0.015, "u")
    brilho = np.exp(-((V - 0.61 - 0.012 * np.cos(math.tau * 4 * U)) / 0.085)**2)
    return cor * (1 + mechas + 0.105 * brilho)[..., None]


def uv_cilindrico(o, mats, voltas, altura, centro):
    """u: ângulo em torno do eixo vertical (`voltas` repetições); v: altura / `altura`."""
    me, mw = o.data, o.matrix_world
    # os GLBs do pack já trazem um UVMap vazio, que é o exportado
    uv = me.uv_layers.active or me.uv_layers.new(name="UV")
    alvo = {i for i, m in enumerate(me.materials) if m.name in mats}
    zs = [(mw @ me.vertices[v].co).z for p in me.polygons if p.material_index in alvo for v in p.vertices]
    z0 = min(zs)
    for p in me.polygons:
        if p.material_index not in alvo:
            continue
        pts = [mw @ me.vertices[v].co for v in p.vertices]
        us = [math.atan2(q.x - centro[0], -(q.y - centro[1])) / math.tau * voltas for q in pts]
        if max(us) - min(us) > voltas / 2:  # face na costura das costas
            us = [u + voltas if u < 0 else u for u in us]
        for li, u, q in zip(p.loop_indices, us, pts):
            uv.data[li].uv = (u, (q.z - z0) / altura)


def texturizar(nome_mat, img):
    nt = bpy.data.materials[nome_mat].node_tree
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])


texturizar("Roupa", imagem("Vestido", tex_vestido()))
texturizar("Short", imagem("Linho", tex_linho()))
texturizar("Cabelo", imagem("Mechas", tex_cabelo()))
texturizar("SaiaFloral", imagem("Hibiscos", corpo_menina.estampa(U, V, srgb, trama)))
uv_cilindrico(pecas["Corpo"], {"Roupa"}, 3, 0.30, (0, -0.06))
uv_cilindrico(pecas["Short"], {"Short"}, 3, 0.22, (0, -0.06))
uv_cilindrico(cab, {"Cabelo"}, 4, 1, (0, -0.047))
# cabelo: v normalizado na altura do próprio cabelo (pontas → raiz)
me = cab.data; i_cab = next(i for i, m in enumerate(me.materials) if m.name == "Cabelo")
zs = [(MW @ me.vertices[v].co).z for p in me.polygons if p.material_index == i_cab for v in p.vertices]
uvl = me.uv_layers.active
for p in me.polygons:
    if p.material_index == i_cab:
        for li, v in zip(p.loop_indices, p.vertices):
            uvl.data[li].uv[1] = ((MW @ me.vertices[v].co).z - min(zs)) / (max(zs) - min(zs))


# ---------- rosto ----------
# As medidas do molde e da pintura são em mm no repouso. A frente olha para -Y.
# A mesma coordenada (x, z) posiciona cada traço e seu relevo na malha.
OLHO_X, OLHO_Z = 35, 1670
NARIZ_Z, BOCA_Z = 1643, 1621
LADO, Z0, TR = 192, 1560, 1024


def tex_rosto():
    passo = LADO / TR
    eixo = (np.arange(TR, dtype=np.float32) + 0.5) * passo
    x, z = np.meshgrid(eixo - LADO / 2, eixo + Z0)
    ax = np.abs(x)
    cor = np.empty((*x.shape, 3), dtype=np.float32)
    cor[:] = srgb(PALETA["Pele"][0])

    def borda(d, largura=passo):
        return np.clip(0.5 - d / largura, 0, 1)

    def pintar(alfa, tinta):
        alvo = srgb(tinta) if isinstance(tinta, str) else tinta
        cor[:] += (alvo - cor) * alfa[..., None]

    def mancha(cx, cz, rx, rz):
        return np.exp(-(((ax - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))

    # Luz quente no centro e rubor difuso no alto das bochechas.
    pintar(0.30 * mancha(0, 1660, 63, 74), "#ffd4b6")
    pintar(0.58 * mancha(48, 1645, 21, 11), "#fa7a74")
    pintar(0.16 * mancha(0, 1646, 47, 9), "#ed7c62")
    for lado, pontos in [(-1, [(37, 1646), (47, 1649), (52, 1644), (57, 1648)]),
                         (1, [(36, 1648), (44, 1645), (50, 1649), (56, 1646)])]:
        for i, (fx, fz) in enumerate(pontos):
            pintar(0.40 * borda(np.hypot(x - lado * fx, z - fz) - (1.1 - 0.15 * i), 0.8), "#a44c36")

    # Sobrancelhas arqueadas, leves nas pontas e sem inclinação para o centro.
    t = np.clip((ax - 17) / 41, 0, 1)
    arco = 1696 + 5 * np.sin(np.pi * t) - 4 * t
    largura = 2.6 * (1 - t ** 1.8) * (0.70 + 0.30 * np.sin(np.pi * t))
    pintar(0.94 * borda(np.hypot(ax - 17 - 41 * t, z - arco) - largura, 0.65), "#844625")

    # A pálpebra e a esclera compartilham a mesma curva, inclusive no canto externo.
    u = (ax - OLHO_X) / 19.1
    v = z - OLHO_Z - 0.4 * u
    arco = np.maximum(0, 1 - u * u)
    topo = 15.5 * arco ** 0.57 - 1.4
    base = -11.4 * arco ** 0.76 - 1.4
    limite = np.maximum((np.abs(u) - 1) * 19.1, np.maximum(v - topo, base - v))
    dentro = borda(limite)
    pintar(0.40 * mancha(OLHO_X, OLHO_Z + 7, 22, 13), "#a54737")
    pintar(0.48 * borda(limite - 0.68, 0.9), "#84392b")
    pintar(dentro, "#fff9eb")
    pintar(0.34 * dentro * borda(topo - v - 4, 6), "#b17a79")

    # Castanho escuro com luz âmbar embaixo, como nos olhos dos pets do quintal.
    dx, dz = ax - (OLHO_X - 1.1), z - (OLHO_Z + 1)
    r = np.hypot(dx, 0.90 * dz)
    iris = borda(r - 13.9) * dentro
    pintar(iris, "#301922")
    luz = np.clip((5 - dz) / 16, 0, 1)
    pintar(iris * borda(r - 12.1, 1.2), srgb("#462329") + luz[..., None] * (srgb("#dd8838") - srgb("#462329")))
    pintar(0.55 * iris * borda(np.abs(r - 10.5) - 0.8, 1.6) * borda(dz + 6, 4), "#ffb95c")
    pintar(iris * borda(r - 8.7, 1.0), "#211622")
    pintar(0.51 * iris * mancha(OLHO_X, OLHO_Z + 8, 10, 4), "#674453")
    # Os dois reflexos recebem luz do mesmo lado.
    for tx, tz, raio, tom in [(-4.1, 6.2, 3.3, "#ffffff"), (5.4, -4.8, 1.5, "#ffedbb")]:
        pintar(iris * borda(np.hypot(dx * np.sign(x) - tx, dz - tz) - raio), tom)

    # Sombra suave na dobra da pálpebra.
    dobra = 19 - 8 * u * u
    pintar(0.34 * borda(np.abs(v - dobra) - 0.65 * arco, 1.15) * arco, "#a54227")
    # Traço superior com espessura crescente e cílios afilados.
    pintar(borda(np.abs(v - topo) - (1.8 + 0.8 * u) * arco ** 0.28) * (arco > 0), "#361b24")
    for inicio, fim, altura in [(0.68, 1.28, 10.8), (0.88, 1.18, 5.4)]:
        t = np.clip((u - inicio) / (fim - inicio), 0, 1)
        y = 15.5 * (1 - inicio ** 2) ** 0.57 - 1.4
        linha = y - 8 * t + (altura + 8 - y) * t ** 2
        pintar(borda(np.abs(v - linha) - 2.1 * (1 - t ** 2)) * (t > 0) * (t < 1), "#361b24")

    # Ponta do nariz, sem linha na ponte.
    pintar(0.34 * mancha(0, NARIZ_Z, 9, 6), "#f37d67")
    pintar(0.31 * mancha(0, NARIZ_Z - 3.5, 5, 1.65), "#a34937")
    pintar(0.55 * mancha(0, NARIZ_Z + 1.6, 3.2, 1.6), "#ffe2bb")

    # Sorriso suave com lábio inferior iluminado e covinhas nas pontas.
    t = np.clip(ax / 18, 0, 1)
    linha = BOCA_Z + 4.2 * t**2 + 0.6 * np.sin(x / 13)
    pintar(0.60 * mancha(0, BOCA_Z - 2, 13, 5.5), "#e37869")
    pintar(0.58 * mancha(0, BOCA_Z - 3, 9, 2.4), "#fa887a")
    pintar(0.44 * mancha(18, BOCA_Z + 4.5, 2.5, 2.2), "#ba6140")
    pintar(borda(np.hypot(ax - 18 * t, z - linha) - (1.36 - 0.40 * t), 0.7), "#862f2d")
    pintar(0.7 * mancha(3, BOCA_Z - 3.5, 3.5, 0.72), "#ffd0a7")
    return cor


# Perfil da cabeça em anéis (altura, meia largura, frente, nuca). O queixo
# termina em curva contínua e os anéis ficam mais próximos na ponta do nariz.
PERFIL = [
    (1583, 0, -111, -111), (1585, 17, -130, -84), (1590, 32, -142, -58),
    (1599, 50, -150, -30), (1610, 65, -155, -8), (1623, 78, -157, 12),
    (1636, 86, -158, 28), (1646, 89, -158, 37), (1658, 91, -157, 43),
    (1676, 92, -157, 46), (1698, 92, -160, 44), (1720, 90, -163, 39),
    (1742, 85, -162, 30), (1765, 76, -155, 15), (1782, 60, -141, -7),
    (1795, 36, -117, -35), (1801, 0, -78, -78),
]


def spline(controle):
    """Amostras internas de uma B-spline cúbica uniforme."""
    pontos = np.array(controle, dtype=float)
    for i in range(len(pontos) - 1):
        a, b = pontos[i:i + 2]
        anterior = pontos[i - 1] if i else 2 * a - b
        seguinte = pontos[i + 2] if i + 2 < len(pontos) else 2 * b - a
        for t in (0, 0.5):
            if i == 0 and t == 0:
                continue
            yield ((1 - t)**3 * anterior + (4 - 6*t*t + 3*t**3) * a
                   + (1 + 3*t + 3*t*t - 3*t**3) * b + t**3 * seguinte) / 6


def ponto_rosto(z, raio, frente, nuca, angulo):
    ca = math.cos(angulo)
    x = raio * math.sin(angulo)
    y = (frente + nuca + (frente - nuca) * ca) / 2
    if ca > 0:
        def relevo(cx, cz, rx, rz):
            return math.exp(-(((abs(x) - cx) / rx)**2 + ((z - cz) / rz)**2))

        # Testa ampla, bochechas cheias e um nariz curto arredondado.
        y -= 13 * ca * (1 - ca * ca)
        y -= ca * (3.0 * relevo(46, 1643, 25, 18) + 1.6 * relevo(0, BOCA_Z, 21, 11)
                   + 1.6 * relevo(OLHO_X, OLHO_Z, 16, 14)
                   + 3.5 * relevo(0, NARIZ_Z, 9, 8) + 1.2 * relevo(0, 1650, 7, 14))
    return Vector((x, y, z))


# Cada seção descreve o centro da mecha (x, y, z), meia largura e profundidade.
# A risca lateral e as pontas acompanham a linha do rosto.
FRANJA = [
    [(40, -121, 1777, 4, 6), (25, -157, 1788, 20, 23), (8, -172, 1777, 33, 24),
     (-16, -173, 1765, 34, 22), (-46, -171, 1746, 26, 17), (-75, -166, 1725, 19, 14),
     (-87, -164, 1702, 13, 11), (-88, -163, 1672, 7, 8), (-81, -159, 1653, 4, 5), (-70, -155, 1636, 0, 0)],
    [(33, -141, 1782, 1, 2), (23, -169, 1769, 9, 12), (7, -178, 1744, 12, 10),
     (-22, -180, 1726, 10, 10), (-51, -170, 1716, 7, 7), (-71, -161, 1699, 4, 5),
     (-74, -156, 1678, 3, 4), (-68, -150, 1659, 0, 0)],
    [(22, -130, 1767, 3, 5), (31, -158, 1774, 19, 22), (52, -159, 1756, 24, 20),
     (67, -149, 1734, 18, 18), (79, -131, 1708, 14, 13), (76, -143, 1680, 8, 8),
     (74, -141, 1653, 5, 5), (67, -140, 1631, 0, 0)],
]


def franja(bm, uv, i_cabelo, vertice):
    # A mecha dianteira original é uma ilha separada e termina longe da testa.
    cabelo = {v for f in bm.faces if f.material_index == i_cabelo for v in f.verts}
    ponta = min(cabelo, key=lambda v: (MW @ v.co).y)
    antiga, pilha = {ponta}, [ponta]
    while pilha:
        v = pilha.pop()
        for e in v.link_edges:
            outro = e.other_vert(v)
            if outro not in antiga:
                pilha.append(outro)
                antiga.add(outro)
    assert len(antiga) == 45, "Mecha frontal da Casual não localizada"
    bmesh.ops.delete(bm, geom=list(antiga), context="VERTS")
    n = 10
    for pontos in FRANJA:
        secoes = [pontos[0], *spline(pontos), pontos[-1]]
        aneis = []
        for i, (x, y, z, largura, profundidade) in enumerate(secoes):
            anterior, seguinte = secoes[max(0, i - 1)], secoes[min(i + 1, len(secoes) - 1)]
            eixo = Vector((anterior[2] - seguinte[2], 0, seguinte[0] - anterior[0])).normalized()
            centro = Vector((x, y, z))
            anel = []
            for j in range(n if largura else 1):
                a = math.tau * j / n
                p = centro + eixo * float(largura * math.cos(a)) + Vector((0, -profundidade * math.sin(a), 0))
                anel.append(vertice(p))
            aneis.append(anel)
        for i, (a, b) in enumerate(zip(aneis, aneis[1:])):
            for j in range(n):
                k = (j + 1) % n
                vs = [a[j], a[k], b[k], b[j]] if len(b) > 1 else [a[j], a[k], b[0]]
                f = bm.faces.new(vs)
                f.material_index = i_cabelo
                f.smooth = True
                for loop, du, dv in zip(f.loops, (0, 1, 1, 0), (0, 0, 1, 1)):
                    loop[uv].uv = ((j + du) / n, 0.98 - 0.85 * (i + dv) / (len(aneis) - 1))


def montar_rosto():
    me = cab.data
    me.materials.append(material("Rosto"))
    i_rosto = len(me.materials) - 1
    i_cabelo = indice(cab, "Cabelo")
    bm = bmesh.new()
    bm.from_mesh(me)
    # O pescoço agora faz parte do tronco. Da Casual só fica o cabelo.
    remover = [f for f in bm.faces if f.material_index != i_cabelo]
    bmesh.ops.delete(bm, geom=remover, context="FACES")
    inv = MW.inverted()

    # Compensa a inclinação do Idle ao redor do centro do crânio.
    centro = Vector((0, -0.06, 1.675))
    girar = Matrix.Rotation(math.radians(-8), 3, "X")

    def local(p):
        return inv @ (centro + girar @ (p - centro))

    pesos = bm.verts.layers.deform.verify()
    uv = bm.loops.layers.uv.active
    head = cab.vertex_groups["Head"].index
    coords = {}

    def vertice(p):
        v = bm.verts.new(local(p / 1000))
        v[pesos][head] = 1.0
        coords[v] = ((p.x + LADO / 2) / LADO, (p.z - Z0) / LADO)
        return v

    def face(vs, frente):
        f = bm.faces.new(vs)
        f.smooth = True
        f.material_index = i_rosto
        for loop in f.loops:
            u, v = coords[loop.vert]
            loop[uv].uv = (u, min(0.998, v)) if frente else (0.003, 0.003)

    for v in {v for f in bm.faces if f.material_index == i_cabelo for v in f.verts}:
        v.co = local(MW @ v.co)
    franja(bm, uv, i_cabelo, vertice)

    # Mais amostras na frente para acompanhar o desenho sem deformar os olhos.
    angulos = [math.radians(a) for a in [*range(-90, 90, 3), *range(90, 270, 12)]]
    n = len(angulos)
    baixo = vertice(Vector((0, PERFIL[0][2], PERFIL[0][0])))
    alto = vertice(Vector((0, PERFIL[-1][2], PERFIL[-1][0])))
    aneis = [[vertice(ponto_rosto(*perfil, a)) for a in angulos] for perfil in spline(PERFIL)]
    for i, a in enumerate(angulos):
        j = (i + 1) % n
        frente = a < math.pi / 2
        face([baixo, aneis[0][j], aneis[0][i]], frente)
        for inf, sup in zip(aneis, aneis[1:]):
            face([inf[i], inf[j], sup[j], sup[i]], frente)
        face([aneis[-1][i], aneis[-1][j], alto], frente)
    bm.to_mesh(me)
    bm.free()
    texturizar("Rosto", imagem("Rosto", tex_rosto()))


PALETA["Rosto"] = PALETA["Pele"]
montar_rosto()
pecas["Flor"] = flor(superficie())
# Baixa o conjunto inteiro em repouso, preservando o desenho do rosto e o encaixe da flor.
for parte in (cab, pecas["Flor"]):
    deslocamento = parte.matrix_world.to_3x3().inverted() @ Vector((0, 0.005, -0.022))
    parte.data.transform(Matrix.Translation(deslocamento))


# ---------- prévia ----------
def previa(nome_arquivo, alvo, distancia, azimute, altura=0.0, lente=50, roupa="vestido", acao="Idle", quadro=1):
    sc = bpy.context.scene
    pecas["Saia"].hide_render = roupa != "vestido"
    pecas["Short"].hide_render = roupa == "vestido"
    if arm.animation_data and acao in bpy.data.actions:
        arm.animation_data.action = bpy.data.actions[acao]
    sc.frame_set(quadro)
    cam = sc.camera
    a = math.radians(azimute)
    cam.location = Vector(alvo) + Vector((math.sin(a) * distancia, -math.cos(a) * distancia, altura))
    cam.data.lens = lente
    direcao = Vector(alvo) - cam.location
    cam.rotation_euler = direcao.to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join("/tmp/menina-previa", nome_arquivo)
    bpy.ops.render.render(write_still=True)


def montar_cena():
    sc = bpy.context.scene
    try:
        sc.render.engine = "BLENDER_EEVEE"
    except TypeError:
        sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x, sc.render.resolution_y = 640, 800
    sc.view_settings.view_transform = "AgX"
    mundo = bpy.data.worlds.new("Ceu"); sc.world = mundo
    if bpy.app.version < (5, 0, 0):
        mundo.use_nodes = True
    mundo.node_tree.nodes["Background"].inputs[0].default_value = (*linear("#bfe3f2"), 1)
    mundo.node_tree.nodes["Background"].inputs[1].default_value = 0.45
    sol = bpy.data.objects.new("Sol", bpy.data.lights.new("Sol", "SUN"))
    sol.data.energy = 3.2; sol.data.color = (1, 0.94, 0.79); sol.data.angle = math.radians(8)
    sol.rotation_euler = (math.radians(50), math.radians(-20), math.radians(-30))
    sc.collection.objects.link(sol)
    bpy.ops.mesh.primitive_plane_add(size=20)
    chao = bpy.context.active_object
    chao.data.materials.append(bpy.data.materials.new("Areia"))
    chao.data.materials[0].diffuse_color = (*linear("#f3d9b1"), 1)
    if bpy.app.version < (5, 0, 0):
        chao.data.materials[0].use_nodes = True
    chao.data.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*linear("#f3d9b1"), 1)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    sc.collection.objects.link(cam); sc.camera = cam
    return [sol, chao, cam]


# ---------- ações ----------
for a in list(bpy.data.actions):
    base = a.name.split("|")[-1]
    if a.name.startswith("CharacterArmature|") and "." not in base and base in CLIPES:
        a.name = base
        a.use_fake_user = True
    else:
        bpy.data.actions.remove(a)
if not arm.animation_data:
    arm.animation_data_create()
arm.animation_data.action = bpy.data.actions["Idle"]
corpo_menina.encurtar_pernas(pecas)

if "info" in OPCOES:
    osso = arm.data.bones["Head"]
    print("HEAD", arm.matrix_world @ osso.head_local, arm.matrix_world @ osso.tail_local)
    for nome, o in pecas.items():
        pts = [o.matrix_world @ v.co for v in o.data.vertices]
        print("BBOX", nome, len(pts), [round(min(p[i] for p in pts), 3) for i in range(3)], [round(max(p[i] for p in pts), 3) for i in range(3)])

if "previa" in OPCOES:
    os.makedirs("/tmp/menina-previa", exist_ok=True)
    extras = montar_cena()
    altura = max((cab.matrix_world @ v.co).z for v in cab.data.vertices)
    centro = (0, 0, altura/2)
    rosto = (0, 0, altura-0.18)
    previa("corpo_frente.png", centro, 3.9, 0, 0.2, 50)
    previa("corpo_34.png", centro, 3.9, 35, 0.4, 50)
    previa("short_34.png", centro, 3.9, -35, 0.4, 50, roupa="short")
    previa("rosto.png", rosto, 1.1, 0, 0.0, 85)
    previa("rosto_34.png", rosto, 1.1, 40, 0.05, 85)
    previa("costas.png", centro, 3.9, 180, 0.3, 50)
    for o in extras:
        bpy.data.objects.remove(o, do_unlink=True)

# ---------- exportação ----------
for nome, o in pecas.items():
    o.hide_render = False
    o.data.name = nome
arm.animation_data.action = bpy.data.actions["Idle"]
os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in [arm, *pecas.values()]:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=SAIDA, export_format="GLB", use_selection=True, export_animation_mode="ACTIONS",
    export_frame_step=1, export_optimize_animation_size=True, export_apply=False, export_yup=True,
    export_texcoords=True, export_def_bones=False, export_image_format="WEBP", export_image_quality=95,
    export_vertex_color="ACTIVE", export_all_vertex_colors=False,
)
print("OK", SAIDA, os.path.getsize(SAIDA) // 1024, "KB", sorted(a.name for a in bpy.data.actions))
