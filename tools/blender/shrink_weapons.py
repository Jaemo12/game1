# Re-export the Blender weapon pack (C:\Users\saman\BlenderEnviornments\WeaponPack) small enough for the browser:
# same meshes, rig and animations, textures shrunk and saved as JPEG, meshes Draco-compressed.
#
#   blender --background --factory-startup --python tools/blender/shrink_weapons.py -- <WeaponPack/export folder>
#
# Writes public/models/guns3/<game weapon id>.glb.
import bpy, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'guns3')
os.makedirs(OUT, exist_ok=True)
SRC = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else r'C:\Users\saman\BlenderEnviornments\WeaponPack\export'

# game weapon id: (pack weapon, texture size)
WEAPONS = {
    'rifle': ('VX4_Carbine', 1024),
    'burst': ('KR47_Rifle', 1024),
    'smg': ('MX9_SMG', 1024),
    'sniper': ('LR7_Sniper', 1024),
    'pistol': ('P9_Pistol', 512),
    'knife': ('Combat_Knife', 512),
}
only = os.environ.get('WEAPONS')
for wid, (name, size) in WEAPONS.items():
    if only and wid not in only.split(','):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name, name + '.glb'))
    for im in bpy.data.images:
        if im.size[0] > size:
            im.scale(size, size)
    for o in bpy.context.scene.objects:
        o.select_set(True)
    path = os.path.join(OUT, wid + '.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_image_format='JPEG',
              export_animations=True, export_animation_mode='ACTIONS', export_skins=True, export_yup=True,
              # Draco squeezes the dense meshes (the game decodes it with three's DRACOLoader)
              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
              export_draco_position_quantization=14, export_draco_normal_quantization=10,
              export_draco_texcoord_quantization=12)
    try:
        bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=85)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print('WEAPON %-7s %-14s %5d KB' % (wid, name, os.path.getsize(path) // 1024), flush=True)
