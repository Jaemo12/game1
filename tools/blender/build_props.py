# Neon Arena prop library, built from code in Blender.
#
#   blender --background --factory-startup --python tools/blender/build_props.py
#
# Makes every prop from simple shapes, gives it procedural materials (noise, wood grain, stripes, woven cloth,
# glowing product slots), then bakes those materials into image textures so the prop works anywhere:
#   assets/blender/neon-props.blend        the library: procedural originals (editable) and baked copies, all marked
#                                          as assets, so Blender's Asset Browser can drag them into other projects
#   assets/blender/textures/<name>_*.jpg   baked colour, ORM (occlusion / roughness / metal), normal, emission
#   public/models/props/<name>.glb         one self-contained glTF per prop, used by the game
#
# Units are metres. Blender axes: X = length, -Y = front, Z = up; the glTF export turns that into the game's
# X = length, +Z = front, Y = up. Every prop's origin is the middle of its footprint, on the ground.
import bpy, bmesh, math, os, random
from mathutils import Matrix, Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LIB = os.path.join(ROOT, 'assets', 'blender')
TEX = os.path.join(LIB, 'textures')
OUT = os.path.join(ROOT, 'public', 'models', 'props')
for d in (LIB, TEX, OUT):
    os.makedirs(d, exist_ok=True)
random.seed(7)

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.world = bpy.data.worlds.new('World')
scene.world.light_settings.distance = 0.35  # how far ambient occlusion looks for nearby surfaces
SRC = bpy.data.collections.new('Neon Props (procedural)')
BAKED = bpy.data.collections.new('Neon Props (baked)')
scene.collection.children.link(SRC)
scene.collection.children.link(BAKED)

# ------------------------------------------------------------------ materials
# Each material records the sockets the baker needs: base colour, roughness, metalness, emission.
INFO = {}

def _node(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n

def _ramp(nt, a, b, interp='LINEAR'):
    r = _node(nt, 'ShaderNodeValToRGB')
    r.color_ramp.interpolation = interp
    r.color_ramp.elements[0].color = (*a, 1)
    r.color_ramp.elements[1].color = (*b, 1)
    return r

def _mix(nt, a, b, blend='MULTIPLY', fac=1.0):
    m = _node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type=blend)
    m.inputs['Factor'].default_value = fac
    ins = {s.identifier: s for s in m.inputs}
    nt.links.new(a, ins['A_Color'])
    nt.links.new(b, ins['B_Color'])
    return [s for s in m.outputs if s.identifier == 'Result_Color'][0]

def material(name, color, rough=0.5, metal=0.0, var=0.12, nscale=4.0, bump=0.15, bscale=40.0, dirt=0.0,
             pattern=None, color2=(0, 0, 0), pscale=5.0, emit=None, emitk=0.0):
    """pattern: None | 'stripes' | 'hazard' | 'wood' | 'weave' | 'slots'. emit: an RGB, or 'self' (glows in its own colour)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = _node(nt, 'ShaderNodeOutputMaterial')
    bsdf = _node(nt, 'ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
    co = _node(nt, 'ShaderNodeTexCoord').outputs['Object']

    # colour: the base colour or a pattern, times a soft mottling (and grime, if dirt)
    flat = _node(nt, 'ShaderNodeRGB', name='PAINT')
    flat.outputs[0].default_value = (*color, 1)
    col = flat.outputs[0]
    pat_fac = None
    if pattern in ('stripes', 'hazard'):
        w = _node(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='DIAGONAL' if pattern == 'hazard' else 'X')
        w.inputs['Scale'].default_value = pscale
        nt.links.new(co, w.inputs['Vector'])
        r = _ramp(nt, color, color2, 'CONSTANT')
        r.color_ramp.elements[1].position = 0.5
        nt.links.new(w.outputs['Fac'], r.inputs['Fac'])
        col = r.outputs['Color']
        if pattern == 'stripes':  # stripe colour = PAINT, the other band = color2
            r2 = _node(nt, 'ShaderNodeMath', operation='GREATER_THAN')
            r2.inputs[1].default_value = 0.5
            nt.links.new(w.outputs['Fac'], r2.inputs[0])
            m2 = _node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
            ins = {s.identifier: s for s in m2.inputs}
            nt.links.new(r2.outputs[0], m2.inputs['Factor'])
            nt.links.new(flat.outputs[0], ins['A_Color'])
            ins['B_Color'].default_value = (*color2, 1)
            col = [s for s in m2.outputs if s.identifier == 'Result_Color'][0]
    elif pattern == 'wood':
        w = _node(nt, 'ShaderNodeTexWave', wave_type='RINGS', rings_direction='X')
        w.inputs['Scale'].default_value = pscale
        w.inputs['Distortion'].default_value = 6
        w.inputs['Detail'].default_value = 3
        nt.links.new(co, w.inputs['Vector'])
        r = _ramp(nt, color, color2)
        nt.links.new(w.outputs['Fac'], r.inputs['Fac'])
        col = r.outputs['Color']
        pat_fac = w.outputs['Fac']
    elif pattern == 'weave':
        for d in ('X', 'Z'):
            w = _node(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction=d)
            w.inputs['Scale'].default_value = pscale
            nt.links.new(co, w.inputs['Vector'])
            pat_fac = w.outputs['Fac'] if pat_fac is None else _node_add(nt, pat_fac, w.outputs['Fac'])
    elif pattern == 'slots':  # rows of lit products behind glass
        b = _node(nt, 'ShaderNodeTexBrick')
        b.inputs['Scale'].default_value = pscale
        b.inputs['Mortar Size'].default_value = 0.03
        b.inputs['Color1'].default_value = (*color, 1)
        b.inputs['Color2'].default_value = (*color2, 1)
        b.inputs['Mortar'].default_value = (0.02, 0.02, 0.025, 1)
        b.offset = 0.0
        sep = _node(nt, 'ShaderNodeSeparateXYZ')  # the products face the front (x/z plane): lay the rows out in x and z
        comb = _node(nt, 'ShaderNodeCombineXYZ')
        nt.links.new(co, sep.inputs[0])
        nt.links.new(sep.outputs['X'], comb.inputs['X'])
        nt.links.new(sep.outputs['Z'], comb.inputs['Y'])
        nt.links.new(comb.outputs[0], b.inputs['Vector'])
        col = b.outputs['Color']
    n1 = _node(nt, 'ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = nscale
    n1.inputs['Detail'].default_value = 6
    nt.links.new(co, n1.inputs['Vector'])
    lo = max(0.0, 1 - var - dirt)
    mott = _ramp(nt, (lo, lo, lo), (1, 1, 1))
    nt.links.new(n1.outputs['Fac'], mott.inputs['Fac'])
    base = _mix(nt, col, mott.outputs['Color'], 'MULTIPLY', 1.0)
    nt.links.new(base, bsdf.inputs['Base Color'])

    # roughness wanders a little with the same noise; metalness is constant
    mr = _node(nt, 'ShaderNodeMapRange')
    nt.links.new(n1.outputs['Fac'], mr.inputs['Value'])
    mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = 0.3, 0.7
    mr.inputs['To Min'].default_value = max(0.02, rough - 0.12)
    mr.inputs['To Max'].default_value = min(1.0, rough + 0.12)
    nt.links.new(mr.outputs['Result'], bsdf.inputs['Roughness'])
    mv = _node(nt, 'ShaderNodeValue')
    mv.outputs[0].default_value = metal
    nt.links.new(mv.outputs[0], bsdf.inputs['Metallic'])

    # surface relief: fine noise, plus the pattern for grain / weave
    if bump > 0:
        n2 = _node(nt, 'ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = bscale
        n2.inputs['Detail'].default_value = 8
        nt.links.new(co, n2.inputs['Vector'])
        h = n2.outputs['Fac']
        if pat_fac is not None:
            h = _node_add(nt, h, pat_fac, 0.6)
        bp = _node(nt, 'ShaderNodeBump')
        bp.inputs['Strength'].default_value = bump
        bp.inputs['Distance'].default_value = 0.02
        nt.links.new(h, bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])

    em = None
    if emit is not None:
        if emit == 'self':
            em = base
        else:
            e = _node(nt, 'ShaderNodeRGB')
            e.outputs[0].default_value = (*emit, 1)
            em = e.outputs[0]
        nt.links.new(em, bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = emitk
        k = _node(nt, 'ShaderNodeRGB')  # the baked glow map holds colour x strength / 4 (the baked material multiplies by 4)
        k.outputs[0].default_value = (emitk / 4, emitk / 4, emitk / 4, 1)
        em = _mix(nt, em, k.outputs[0], 'MULTIPLY', 1.0)
    INFO[name] = {'base': base, 'rough': mr.outputs['Result'], 'metal': mv.outputs[0], 'emit': em, 'out': out, 'bsdf': bsdf}
    return m

def _node_add(nt, a, b, kb=1.0):
    s = _node(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD')
    nt.links.new(b, s.inputs[0])
    s.inputs[1].default_value = kb
    nt.links.new(a, s.inputs[2])
    return s.outputs[0]

M = {}
def mats():
    g = lambda v: (v, v, v)
    specs = [
        ('Concrete', dict(color=(0.6, 0.59, 0.55), rough=0.88, var=0.18, nscale=3, bump=0.35, bscale=45, dirt=0.22)),
        ('Hazard paint', dict(color=(0.95, 0.66, 0.04), color2=g(0.03), pattern='hazard', pscale=3.0, rough=0.6, var=0.15, nscale=6, bump=0.1)),
        ('Rusty steel', dict(color=(0.32, 0.22, 0.16), rough=0.7, metal=0.6, var=0.3, nscale=8, bump=0.2)),
        ('Burlap', dict(color=(0.62, 0.53, 0.37), rough=0.95, var=0.2, nscale=5, pattern='weave', pscale=60, bump=0.35, bscale=90, dirt=0.15)),
        ('Burlap dark', dict(color=(0.5, 0.43, 0.3), rough=0.95, var=0.2, nscale=5, pattern='weave', pscale=60, bump=0.35, bscale=90, dirt=0.15)),
        ('Car paint', dict(color=(0.55, 0.06, 0.05), rough=0.22, metal=0.55, var=0.05, nscale=2, bump=0.02)),
        ('Car glass', dict(color=(0.03, 0.045, 0.06), rough=0.05, metal=0.9, var=0.05, bump=0.0)),
        ('Tyre rubber', dict(color=g(0.035), rough=0.9, var=0.15, nscale=20, bump=0.3, bscale=120)),
        ('Alloy', dict(color=g(0.72), rough=0.28, metal=1.0, var=0.08, nscale=10, bump=0.05)),
        ('Black plastic', dict(color=g(0.05), rough=0.6, var=0.1, nscale=12, bump=0.1, bscale=150)),
        ('Headlight', dict(color=(0.95, 0.93, 0.85), rough=0.1, var=0.0, bump=0.0, emit=(1.0, 0.95, 0.82), emitk=4.0)),
        ('Taillight', dict(color=(0.6, 0.03, 0.02), rough=0.15, var=0.0, bump=0.0, emit=(1.0, 0.08, 0.04), emitk=3.0)),
        ('Number plate', dict(color=(0.9, 0.88, 0.78), rough=0.45, var=0.08, bump=0.0)),
        ('Vending body', dict(color=(0.62, 0.05, 0.06), rough=0.35, metal=0.4, var=0.08, nscale=3, bump=0.03)),
        ('Vending products', dict(color=(0.9, 0.25, 0.08), color2=(0.1, 0.55, 0.9), pattern='slots', pscale=6.0, rough=0.1, var=0.0, bump=0.0, emit='self', emitk=1.2)),
        ('Dark metal', dict(color=g(0.07), rough=0.4, metal=0.8, var=0.1, nscale=6, bump=0.05)),
        ('Button glow', dict(color=(0.2, 0.9, 1.0), rough=0.2, var=0.0, bump=0.0, emit=(0.2, 0.9, 1.0), emitk=3.0)),
        ('Sign glow', dict(color=(0.9, 0.85, 0.75), rough=0.2, var=0.0, bump=0.0, emit=(0.75, 0.7, 0.6), emitk=1.4)),
        ('Wood', dict(color=(0.48, 0.3, 0.16), color2=(0.3, 0.17, 0.08), pattern='wood', pscale=3.0, rough=0.72, var=0.12, nscale=8, bump=0.25, bscale=70)),
        ('Wood dark', dict(color=(0.3, 0.19, 0.1), color2=(0.18, 0.1, 0.05), pattern='wood', pscale=3.0, rough=0.75, var=0.12, nscale=8, bump=0.25, bscale=70)),
        ('Cast iron', dict(color=g(0.06), rough=0.55, metal=0.7, var=0.12, nscale=10, bump=0.12)),
        ('Canopy', dict(color=(0.7, 0.1, 0.08), color2=(0.93, 0.89, 0.78), pattern='stripes', pscale=2.2, rough=0.9, var=0.12, nscale=4, bump=0.2, bscale=100, dirt=0.1)),
        ('Fruit red', dict(color=(0.7, 0.06, 0.05), rough=0.4, var=0.15, nscale=20, bump=0.05)),
        ('Fruit orange', dict(color=(0.95, 0.45, 0.05), rough=0.5, var=0.15, nscale=20, bump=0.15, bscale=200)),
        ('Fruit green', dict(color=(0.3, 0.6, 0.12), rough=0.45, var=0.15, nscale=20, bump=0.05)),
        ('Lamp lens', dict(color=(1.0, 0.97, 0.9), rough=0.1, var=0.0, bump=0.0, emit=(1.0, 0.97, 0.9), emitk=4.0)),
    ]
    for n, kw in specs:
        M[n] = material(n, **kw)
mats()

# ------------------------------------------------------------------ geometry
class Prop:
    """Collects parts into one bmesh; each part keeps its own material slot."""
    def __init__(self, name):
        self.name, self.bm, self.slots = name, bmesh.new(), []

    def _slot(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def _finish(self, verts, mat, loc, rot, bevel, seg):
        faces = {f for v in verts for f in v.link_faces}
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(loc)) @ Euler(rot).to_matrix().to_4x4(), verts=verts)
        i = self._slot(mat)
        for f in faces:  # before bevelling: the faces a bevel rebuilds copy their material from these
            f.material_index = i
        if bevel > 0:
            edges = [e for e in {e for f in faces for e in f.edges} if e.is_manifold and e.calc_face_angle(0) > 0.6]
            if edges:
                res = bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
                for f in res['faces']:
                    f.material_index = i

    def box(self, size, loc, mat, rot=(0, 0, 0), bevel=0.0, seg=2, taper=None):
        """taper = (sx, sy, dx): scale the top face (and shift it along x), for car cabins and slanted parts."""
        v = bmesh.ops.create_cube(self.bm, size=1.0)['verts']
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=v)
        if taper:
            for p in v:
                if p.co.z > 0:
                    p.co.x = p.co.x * taper[0] + taper[2]
                    p.co.y *= taper[1]
        self._finish(v, M[mat], loc, rot, bevel, seg)

    def cyl(self, r1, r2, depth, loc, mat, rot=(0, 0, 0), seg=20, bevel=0.0):
        v = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)['verts']
        self._finish(v, M[mat], loc, rot, bevel, 2)

    def ball(self, r, loc, mat, squash=1.0):
        v = bmesh.ops.create_icosphere(self.bm, subdivisions=2, radius=r)['verts']
        bmesh.ops.scale(self.bm, vec=Vector((1, 1, squash)), verts=v)
        self._finish(v, M[mat], loc, (0, 0, 0), 0, 1)

    def prism(self, profile, x0, x1, mat, bevel=0.0):
        """profile: (y, z) points of a cross-section, extruded along x."""
        a = [self.bm.verts.new((x0, y, z)) for y, z in profile]
        b = [self.bm.verts.new((x1, y, z)) for y, z in profile]
        n = len(profile)
        self.bm.faces.new(list(reversed(a)))
        self.bm.faces.new(b)
        for i in range(n):
            j = (i + 1) % n
            self.bm.faces.new((a[i], a[j], b[j], b[i]))
        self._finish(a + b, M[mat], (0, 0, 0), (0, 0, 0), bevel, 2)

    def build(self):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            f.smooth = True
        for e in bm.edges:  # crisp edges stay crisp, round things stay round
            e.smooth = not e.is_manifold or e.calc_face_angle(0) < 0.75
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for m in self.slots:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name + ' (procedural)', me)
        ob['base'] = self.name
        SRC.objects.link(ob)
        # UVs for baking
        bpy.context.view_layer.objects.active = ob
        for o in bpy.context.view_layer.objects:
            o.select_set(o == ob)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01, area_weight=0.0, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        return ob

# ------------------------------------------------------------------ props
def jersey_barrier():
    p = Prop('jersey_barrier')
    prof = [(-0.4, 0), (0.4, 0), (0.4, 0.08), (0.22, 0.33), (0.13, 0.86), (0.13, 1.1), (-0.13, 1.1), (-0.13, 0.86), (-0.22, 0.33), (-0.4, 0.08)]
    p.prism(prof, -1.22, 1.22, 'Concrete', bevel=0.015)
    p.box((2.3, 0.275, 0.16), (0, 0, 0.97), 'Hazard paint', bevel=0.004)
    for x in (-0.8, 0.8):  # lifting loops
        p.box((0.05, 0.14, 0.05), (x, 0, 1.12), 'Rusty steel', bevel=0.01)
    for x in (-0.75, 0.75):  # drainage slots at the foot
        p.box((0.3, 0.82, 0.05), (x, 0, 0.025), 'Black plastic')
    return p.build()

def sandbags():
    p = Prop('sandbag_wall')
    rows, bw = 6, 0.5
    for r in range(rows):
        z = 0.09 + r * 0.17
        off = (r % 2) * bw / 2
        for y in (-0.2, 0.2):
            n = 5 if r % 2 == 0 else 4
            for i in range(n):
                x = -1.0 + off + i * bw
                s = random.uniform(0.94, 1.04)
                p.box((bw * 0.98 * s, 0.36, 0.2), (x, y + random.uniform(-0.02, 0.02), z), 'Burlap' if (i + r) % 3 else 'Burlap dark',
                      rot=(random.uniform(-0.04, 0.04), random.uniform(-0.05, 0.05), random.uniform(-0.07, 0.07)), bevel=0.075, seg=3)
    return p.build()

def car():
    p = Prop('car')
    p.box((4.2, 1.8, 0.55), (0, 0, 0.62), 'Car paint', bevel=0.09, seg=3)
    p.box((2.3, 1.62, 0.52), (-0.15, 0, 1.155), 'Car glass', bevel=0.04, taper=(0.7, 0.82, -0.12))
    p.box((1.52, 1.3, 0.06), (-0.3, 0, 1.43), 'Car paint', bevel=0.03)
    p.box((2.34, 1.66, 0.08), (-0.15, 0, 0.93), 'Car paint', bevel=0.02)
    p.box((0.12, 1.52, 0.48), (-0.12, 0, 1.16), 'Car paint', bevel=0.02, taper=(1, 0.86, 0))
    for s in (-1, 1):
        p.box((0.22, 1.84, 0.24), (s * 2.1, 0, 0.47), 'Black plastic', bevel=0.05)
        p.box((0.025, 0.42, 0.1), (s * 2.215, 0, 0.5), 'Number plate', bevel=0.005)
        p.box((0.12, 0.14, 0.09), (0.72, s * 0.96, 1.0), 'Car paint', bevel=0.02)
        p.box((0.06, 0.4, 0.13), (2.11, s * 0.6, 0.77), 'Headlight', bevel=0.02)
        p.box((0.06, 0.42, 0.1), (-2.11, s * 0.6, 0.8), 'Taillight', bevel=0.02)
        for x in (-1.35, 1.35):
            p.cyl(0.36, 0.36, 0.26, (x, s * 0.83, 0.36), 'Tyre rubber', rot=(math.pi / 2, 0, 0), seg=24, bevel=0.05)
            p.cyl(0.22, 0.22, 0.27, (x, s * 0.83, 0.36), 'Alloy', rot=(math.pi / 2, 0, 0), seg=16)
    p.box((0.04, 0.75, 0.17), (2.12, 0, 0.62), 'Dark metal', bevel=0.01)
    return p.build()

def vending():
    p = Prop('vending_machine')
    p.box((1.0, 0.8, 1.94), (0, 0, 1.0), 'Vending body', bevel=0.03)
    p.box((0.96, 0.76, 0.06), (0, 0, 0.03), 'Dark metal')
    p.box((0.68, 0.03, 1.22), (-0.12, -0.39, 1.2), 'Dark metal', bevel=0.01)
    p.box((0.62, 0.03, 1.15), (-0.12, -0.405, 1.2), 'Vending products')
    p.box((0.22, 0.03, 0.55), (0.33, -0.405, 1.25), 'Dark metal', bevel=0.01)
    for i in range(4):
        for j in range(3):
            p.box((0.04, 0.02, 0.04), (0.27 + j * 0.06, -0.425, 1.42 - i * 0.07), 'Button glow')
    p.box((0.05, 0.02, 0.11), (0.33, -0.425, 1.07), 'Black plastic')
    p.box((0.62, 0.05, 0.18), (-0.12, -0.4, 0.36), 'Black plastic', bevel=0.01)
    p.box((0.9, 0.03, 0.2), (0, -0.405, 1.84), 'Sign glow', bevel=0.01)
    return p.build()

def bench():
    p = Prop('bench')
    for i in range(4):
        p.box((1.8, 0.1, 0.04), (0, -0.18 + i * 0.12, 0.47), 'Wood', bevel=0.008)
    for i in range(3):
        p.box((1.8, 0.035, 0.09), (0, 0.25 + i * 0.012, 0.62 + i * 0.12), 'Wood', rot=(-0.2, 0, 0), bevel=0.008)
    for x in (-0.78, 0.78):
        p.box((0.06, 0.06, 0.45), (x, -0.18, 0.225), 'Cast iron', bevel=0.01)
        p.box((0.06, 0.06, 0.9), (x, 0.22, 0.45), 'Cast iron', rot=(-0.12, 0, 0), bevel=0.01)
        p.box((0.06, 0.48, 0.05), (x, 0.0, 0.43), 'Cast iron', bevel=0.01)
        p.box((0.07, 0.46, 0.04), (x, -0.02, 0.66), 'Wood dark', bevel=0.01)
        p.box((0.05, 0.05, 0.22), (x, -0.2, 0.55), 'Cast iron', bevel=0.01)
    return p.build()

def stall():
    p = Prop('market_stall')
    p.box((2.4, 1.1, 0.85), (0, 0, 0.425), 'Wood', bevel=0.02)
    p.box((2.5, 1.2, 0.06), (0, 0, 0.88), 'Wood dark', bevel=0.015)
    fruit = ['Fruit red', 'Fruit orange', 'Fruit green']
    for k, x in enumerate((-0.75, 0, 0.75)):
        p.box((0.62, 0.46, 0.16), (x, -0.12, 0.99), 'Wood dark', bevel=0.01)
        for i in range(4):
            for j in range(3):
                p.ball(0.07, (x - 0.21 + i * 0.14 + random.uniform(-0.01, 0.01), -0.27 + j * 0.15, 1.1 + random.uniform(0, 0.02)), fruit[k], squash=0.9)
    for x in (-0.95, 0.95):
        p.box((0.34, 0.3, 0.36), (x, 0.38, 1.09), 'Burlap', bevel=0.09, seg=3)
    for x in (-1.15, 1.15):
        for y in (-0.6, 0.6):
            p.cyl(0.035, 0.035, 2.35, (x, y, 1.175), 'Wood dark', seg=10)
    p.box((2.6, 1.6, 0.03), (0, 0, 2.36), 'Canopy', rot=(0.12, 0, 0))
    p.box((2.6, 0.02, 0.2), (0, -0.8, 2.17), 'Canopy')
    return p.build()

def lamp():
    p = Prop('street_lamp')
    p.box((0.36, 0.36, 0.3), (0, 0, 0.15), 'Concrete', bevel=0.03)
    p.cyl(0.085, 0.06, 5.3, (0, 0, 2.95), 'Dark metal', seg=16)
    p.cyl(0.1, 0.1, 0.12, (0, 0, 0.36), 'Dark metal', seg=16, bevel=0.02)
    p.cyl(0.09, 0.09, 0.1, (0, 0, 5.55), 'Dark metal', seg=16, bevel=0.02)
    p.box((0.9, 0.5, 0.12), (0, 0, 5.62), 'Dark metal', bevel=0.03, taper=(0.92, 0.9, 0))
    p.box((0.8, 0.42, 0.02), (0, 0, 5.555), 'Lamp lens')
    return p.build()

# ------------------------------------------------------------------ baking
def _img(name, size, data=False):
    im = bpy.data.images.new(name, size, size, alpha=False)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im

def _bake(ob, image, kind, socket_of=None):
    """Bake one pass of ob into image. socket_of(material) -> socket: bake that socket as light (EMIT)."""
    saved = []
    for m in ob.data.materials:
        nt = m.node_tree
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image
        nt.nodes.active = t
        info = INFO[m.name]
        if socket_of:
            e = nt.nodes.new('ShaderNodeEmission')
            s = socket_of(info)
            if s is None:
                e.inputs['Color'].default_value = (0, 0, 0, 1)
            elif isinstance(s, tuple):
                e.inputs['Color'].default_value = s
            else:
                nt.links.new(s, e.inputs['Color'])
            nt.links.new(e.outputs[0], info['out'].inputs['Surface'])
            saved.append((nt, t, e, info))
        else:
            saved.append((nt, t, None, info))
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.view_layer.objects:
        o.select_set(o == ob)
    if kind == 'EMIT':
        scene.cycles.samples = 1
        bpy.ops.object.bake(type='EMIT', margin=12)
    elif kind == 'NORMAL':
        scene.cycles.samples = 1
        bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=12)
    elif kind == 'AO':
        scene.cycles.samples = 48
        bpy.ops.object.bake(type='AO', margin=12)
    for nt, t, e, info in saved:
        nt.nodes.remove(t)
        if e:
            nt.nodes.remove(e)
            nt.links.new(info['bsdf'].outputs[0], info['out'].inputs['Surface'])

def _rough_metal(info):
    c = info['bsdf'].id_data.nodes.new('ShaderNodeCombineColor')
    nt = info['bsdf'].id_data
    c.inputs['Red'].default_value = 1.0
    nt.links.new(info['rough'], c.inputs['Green'])
    nt.links.new(info['metal'], c.inputs['Blue'])
    return c.outputs[0]

def _save(im, path, fmt='JPEG'):
    im.filepath_raw = path
    im.file_format = fmt
    im.save()

def bake_prop(ob, size, variants):
    """variants: [(suffix, {material name: new PAINT colour}), ...]. Bakes the shared maps once, colour per variant."""
    name = ob['base']
    nrm = _img(name + '_normal', size, True)
    _bake(ob, nrm, 'NORMAL')
    _save(nrm, os.path.join(TEX, name + '_normal.jpg'))
    ao = _img(name + '_ao', size, True)
    _bake(ob, ao, 'AO')
    rm = _img(name + '_rm', size, True)
    _bake(ob, rm, 'EMIT', _rough_metal)
    # ORM: occlusion in red, roughness in green, metalness in blue (the glTF layout)
    a = list(ao.pixels)
    px = list(rm.pixels)
    for i in range(0, len(px), 4):
        px[i] = 0.35 + 0.65 * a[i]  # keep occlusion gentle
    orm = _img(name + '_orm', size, True)
    orm.pixels = px
    _save(orm, os.path.join(TEX, name + '_orm.jpg'))
    glow = any(INFO[m.name]['emit'] is not None for m in ob.data.materials)
    if glow:
        em = _img(name + '_emit', size)
        _bake(ob, em, 'EMIT', lambda info: info['emit'])
        _save(em, os.path.join(TEX, name + '_emit.jpg'))
    out = []
    for suffix, paints in variants:
        vname = name + suffix
        for mname, rgb in paints.items():
            M[mname].node_tree.nodes['PAINT'].outputs[0].default_value = (*rgb, 1)
        col = _img(vname + '_color', size)
        _bake(ob, col, 'EMIT', lambda info: info['base'])
        _save(col, os.path.join(TEX, vname + '_color.jpg'))
        out.append((vname, glow))
    # put the first variant's colours back on the procedural original
    for mname, rgb in variants[0][1].items():
        M[mname].node_tree.nodes['PAINT'].outputs[0].default_value = (*rgb, 1)
    return out

def baked_copy(src, vname, glow):
    """A copy of src wearing one material made of the baked textures."""
    me = src.data.copy()
    me.name = vname + '_baked'
    me.materials.clear()
    m = bpy.data.materials.new(vname + ' (baked)')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    load = lambda f, data=False: _load(nt, os.path.join(TEX, f), data)
    nt.links.new(load(vname + '_color.jpg').outputs['Color'], bsdf.inputs['Base Color'])
    orm = load(src['base'] + '_orm.jpg', True)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs['Color'], sep.inputs[0])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(load(src['base'] + '_normal.jpg', True).outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if glow:
        nt.links.new(load(src['base'] + '_emit.jpg').outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 4.0
    me.materials.append(m)
    ob = bpy.data.objects.new(vname, me)
    BAKED.objects.link(ob)
    return ob

def _load(nt, path, data):
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path, check_existing=True)
    if data:
        t.image.colorspace_settings.name = 'Non-Color'
    return t

def export(ob, path):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
              export_image_format='JPEG', export_materials='EXPORT')
    try:
        bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=85)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)

# ------------------------------------------------------------------ build everything
PROPS = [
    (jersey_barrier, 512, [('', {})]),
    (sandbags, 1024, [('', {})]),
    (car, 1024, [('_red', {'Car paint': (0.55, 0.06, 0.05)}), ('_blue', {'Car paint': (0.05, 0.17, 0.42)}),
                 ('_white', {'Car paint': (0.78, 0.78, 0.76)})]),
    (vending, 512, [('_red', {'Vending body': (0.62, 0.05, 0.06)}), ('_blue', {'Vending body': (0.04, 0.2, 0.55)})]),
    (bench, 512, [('', {})]),
    (stall, 1024, [('_red', {'Canopy': (0.7, 0.1, 0.08)}), ('_green', {'Canopy': (0.08, 0.42, 0.24)})]),
    (lamp, 512, [('', {})]),
]
only = os.environ.get('PROPS')  # e.g. PROPS=car,bench to rebuild a few
report = []
for make, size, variants in PROPS:
    if only and make.__name__ not in only.split(','):
        continue
    src = make()
    src.asset_mark()
    src.asset_data.tags.new('neon-arena')
    for vname, glow in bake_prop(src, size, variants):
        b = baked_copy(src, vname, glow)
        b.asset_mark()
        b.asset_data.tags.new('baked')
        path = os.path.join(OUT, vname + '.glb')
        export(b, path)
        report.append((vname, len(src.data.polygons), round(os.path.getsize(path) / 1024)))
    print('built', src['base'], flush=True)

# keep the library tidy: procedural originals in a row on the left, baked copies on the right
for i, o in enumerate(SRC.objects):
    o.location = (i * 5.0, 0, 0)
for i, o in enumerate(BAKED.objects):
    o.location = (i * 5.0, 6, 0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(LIB, 'neon-props.blend'), relative_remap=True)
for r in report:
    print('PROP %-24s %6d faces %6d KB' % r, flush=True)
