"""Build reusable wall modules, in metres, front towards -Y. Run with Blender -b -P.
Set NEON_CITY_KIT to the source kit.blend. The saved library also works standalone.
"""
import bpy, math, os
from pathlib import Path
from math import sin, cos, pi

root = Path(__file__).resolve().parents[2]
out = root / 'public/models/architecture'
out.mkdir(exist_ok=True)
source = os.environ.get('NEON_CITY_KIT', Path.home() / 'BlenderEnviornments/kit/kit.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
with bpy.data.libraries.load(str(source)) as (src, dst):
    dst.objects = ['SM_Kit_' + name for name in ('Ground_EntryRes', 'AC_Unit', 'Awning_Bay')]
kit = {o.name: o for o in dst.objects}
mat = bpy.data.materials.new('Paint')
mat.use_nodes = True
node = mat.node_tree.nodes.new('ShaderNodeVertexColor')
node.layer_name = 'Color'
shader = mat.node_tree.nodes.get('Principled BSDF')
mat.node_tree.links.new(node.outputs[0], shader.inputs['Base Color'])
shader.inputs['Roughness'].default_value = .56
verts, faces, colors = [], [], []
groups = {}
def rgb(s):
    return tuple((int(s[i:i+2],16)/255)**2.2 for i in (0,2,4))

def mesh(points, polygons, color):
    offset = len(verts)
    verts.extend(points)
    for f in polygons:
        faces.append(tuple(i + offset for i in f))
        colors.append(rgb(color) if isinstance(color,str) else color)

# Coordinates in elevation: horizontal centre, height, projection from wall.
def prism(points, depth, thick, color):
    n = len(points)
    ps = [(x,-d,z) for d in (depth,depth-thick) for x,z in points]
    fs = [tuple(range(n)), tuple(reversed(range(n,2*n)))]
    fs.extend((i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n))
    mesh(ps,fs,color)

def box(x,z,w,h,d,c,t=.018,angle=0):
    a,b = cos(angle),sin(angle)
    prism([(x+a*i-b*j,z+b*i+a*j) for i,j in ((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2))],d,t,c)

def disc(x,z,r,d,c,n=16):
    prism([(x+r*cos(2*pi*i/n),z+r*sin(2*pi*i/n)) for i in range(n)],d,.012,c)

def reuse(name,w,h,d):
    ob = kit['SM_Kit_'+name]
    ps = [v.co for v in ob.data.vertices]
    lo = [min(v[i] for v in ps) for i in range(3)]
    scale = [size/(max(v[i] for v in ps)-lo[i]) for i,size in enumerate([w,d,h])]
    for f in ob.data.polygons:
        color = tuple(ob.data.materials[f.material_index].diffuse_color[:3])
        mesh([((ps[i].x-lo[0])*scale[0]-w/2,(ps[i].y-lo[1])*scale[1]-d-.012,(ps[i].z-lo[2])*scale[2]) for i in f.vertices],[range(len(f.vertices))],color)

def save(zone,name):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(verts,[],faces)
    geo.update()
    geo.materials.append(mat)
    attr = geo.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    for poly, col in zip(geo.polygons,colors):
        for i in poly.loop_indices:
            attr.data[i].color = (*col,1)
    ob = bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(ob)
    ob.asset_mark()
    groups.setdefault(zone,[]).append(ob)
    verts.clear(); faces.clear(); colors.clear()

ink,steel,white,gold = '202832','717c83','d6dedb','efab47'
reuse('Ground_EntryRes',1.94,3.18,.145)
box(0,1.55,1.9,3.1,.009,ink)
save('split','Brownstone')
reuse('AC_Unit',1.1,.82,.45)
save('split','Condenser')
def shutter(color):
    box(0,1.27,2.28,2.54,.044,ink,.04)
    for i in range(22):
        box(0,.066+i*.11,2.08,.102,.071,color,.035)
    for s in [-1,1]:
        box(1.085*s,1.25,.104,2.5,.095,steel,.07)
    box(0,2.5,2.34,.19,.14,ink,.12)
    box(0,.09,2.07,.11,.088,ink)
shutter('58616a')
reuse('Awning_Bay',2.36,.67,.92)
# Raise the awning above the shutter.
n = sum(len(f.vertices) for f in kit['SM_Kit_Awning_Bay'].data.polygons)
verts[-n:] = [(x,y,z+2.48) for x,y,z in verts[-n:]]
save('split','Shop')
# Inlaid cedar gate with horseshoe arch.
for r,d,c in [(1.08,.075,'b97448'),(.99,.09,'fae1b0'),(.91,.103,'3d2522')]:
    prism([(-r,0),(r,0)]+[(r*cos(i*pi/24),1.66+r*sin(i*pi/24)) for i in range(25)],d,.065,c)
for i in range(12):
    x=(i-5.5)*.15
    h=1.65+math.sqrt(.9**2-(abs(x)+.075)**2)
    box(x,h/2,.141,h,.116,['80452c','904d30','743f29'][i%3])
for s in [-1,1]:
    for z in (.28,1.66):
        box(.45*s,z,.86,.08,.13,ink)
        for x in (.14,.44,.76): disc(s*x,z,.021,.144,gold,8)
    disc(.14*s,1.08,.074,.135,ink)
    disc(.14*s,1.08,.038,.15,gold)
save('bazaar','Cedar')
box(0,.87,1.64,1.74,.065,'f7d197',.06)
box(0,.87,1.48,1.58,.084,'172f38')
for i in range(9):
    box(0,.18+i*.17,1.4,.103,.107,'287476')
for x in (-.72,0,.72): box(x,.87,.057,1.58,.13,'18484b',.05)
box(0,.055,1.79,.11,.21,'b86c46',.18)
save('bazaar','Shutters')
for i in range(11):
    c = 'fbe0ab' if i%2 else 'b3412c'
    x=(i-5)*.21
    mesh([(x+dx,-y,z) for y,z in ((0,.7),(1,.28),(1,.105)) for dx in (-.105,.105)],[(0,2,3,1),(2,4,5,3),(1,3,2,0),(3,5,4,2)],c)
    disc(x,.105,.104,1.007,c)
for s in (-1,1): box(s*1.09,.32,.049,.055,1.025,'644432',1.025)
save('bazaar','Canopy')
shutter('6a7578')
for i in range(-5,6): box(i*.18,.32,.105,.22,.095,gold,.014,-.44)
save('foundry','Loading')
for x,r,c in [(-.26,.067,'9da6ac'),(0,.11,'ce6229'),(.27,.08,'537680')]:
    n=12
    for z,h,radius,color in [(0,4.6,r,c)]+[(i,.09,r+.018,steel) for i in (.34,2.24,4.32)]:
        mesh([(x+radius*cos(i*2*pi/n),-.06+radius*sin(i*2*pi/n),a) for a in (z,z+h) for i in range(n)],[(i,(i+1)%n,n+(i+1)%n,i+n) for i in range(n)],color)
for z in (.38,2.28,4.36): box(0,z,.87,.045,.2,ink,.045)
save('foundry','Risers')
box(0,.9,1.8,1.8,.13,steel,.12)
disc(0,.9,.82,.148,ink,32)
for i in range(8):
    a=i*pi/4
    box(.45*cos(a),.9+.45*sin(a),.56,.22,.17,'56616a',.02,a+.29)
disc(0,.9,.22,.19,'ac5329')
for i in range(-6,7): box(0,.9+.12*i,1.65,.038,.207,'30363c')
save('foundry','Exhaust')
blue='247496'
box(0,1.37,2.25,2.74,.06,ink,.06)
for s in (-1,1):
    box(s*.505,1.23,.987,2.4,.088,white,.033)
    box(s*.507,1.65,.82,.56,.106,ink)
    box(s*.507,1.65,.75,.49,.119,'426275')
    box(s*.505,.88,.987,.23,.113,blue)
    box(s*.505,.13,.987,.19,.11,steel)
    box(s*.1,1.1,.04,.29,.138,ink)
box(0,2.58,1.38,.045,.088,'58fafa')
save('facility','Airlock')
box(0,.87,2.34,1.74,.084,ink,.082)
for i in (-1,0,1):
    box(i*.758,.87,.718,1.61,.102,'355568')
    for j in range(10): box(i*.758,.21+j*.15,.71,.088,.119,'86acb9')
    box(i*.758,.31,.718,.18,.125,white)
save('facility','Frosted')
box(0,1.17,1.09,2.34,.086,'374550',.078)
box(0,1.17,1,2.22,.104,'9aaab0')
box(0,1.56,.87,1.09,.115,ink)
for i in range(7):
    box(-.07,1.15+.134*i,.58,.084,.13,'506372')
    box(.314,1.15+.134*i,.1,.035,.139,gold if i==4 else '44e4da')
for i in range(9): box(0,.22+.064*i,.82,.036,.122,ink)
save('facility','Cabinet')

for row,(zone,objects) in enumerate(groups.items()):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects: ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(zone+'.glb')),use_selection=True,export_materials='EXPORT',export_vertex_color='ACTIVE',export_normals=True,export_yup=True)
    for i,ob in enumerate(objects): ob.location=(i*3,row*3,0)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'assets/blender/architecture.blend'),compress=True)
