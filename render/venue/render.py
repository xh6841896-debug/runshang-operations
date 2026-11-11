"""把当前VenueDocument生成Cycles室内效果图；饰面和灯光为方案设定，绝不读取华庭厅库存几何或图片。"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from contract import digest, inside, validate


def material(name, color, roughness=.7, grain=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color,1)
    shader.inputs["Roughness"].default_value = roughness
    if grain:
        noise = mat.node_tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = grain
        bump = mat.node_tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .18
        bump.inputs["Distance"].default_value = .004
        mat.node_tree.links.new(noise.outputs["Fac"],bump.inputs["Height"])
        mat.node_tree.links.new(bump.outputs["Normal"],shader.inputs["Normal"])
    return mat


def mesh(name, vertices, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices,[],faces)
    data.update()
    obj = bpy.data.objects.new(name,data)
    bpy.context.scene.collection.objects.link(obj)
    data.materials.append(mat)
    return obj


def box(name, position, size, mat, angle=0, bevel=0):
    x,y,z = (v/2 for v in size)
    obj = mesh(name,[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)],
               [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
    obj.location = position
    obj.rotation_euler.z = angle
    if bevel:
        modifier = obj.modifiers.new("边缘倒角","BEVEL")
        modifier.width = min(bevel,min(size)/4)
        modifier.segments = 3
        obj.modifiers.new("加权法线","WEIGHTED_NORMAL")
    return obj


def cloth(width, depth, height, round_table, mat):
    """按真实桌面尺寸生成带褶皱的下垂台布，不用实心盒子代替布料。"""
    count = 96
    vertices = [(0,0,height+.012)]
    profiles = [(1,height+.012),(1.025,height-.025),(1.04,height*.7),(1.04,.06)]
    for row,(scale,z) in enumerate(profiles):
        for i in range(count):
            a = math.tau*i/count
            c,s = math.cos(a),math.sin(a)
            multiplier = 1 if round_table else 1/max(abs(c),abs(s))
            fold = .016*math.sin(24*a)*row/3
            vertices.append((c*(width/2*scale+fold)*multiplier,s*(depth/2*scale+fold)*multiplier,z+.008*math.sin(24*a)*row/3))
    faces = [(0,1+i,1+(i+1)%count) for i in range(count)]
    for row in range(1,len(profiles)):
        for i in range(count):
            a,b = 1+(row-1)*count+i,1+(row-1)*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    obj = mesh("桌布（方案面料）",vertices,faces,mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    obj.modifiers.new("台布厚度","SOLIDIFY").thickness = .002
    return obj


def furniture(item, mats):
    """物品局部坐标整体旋转后放到平面图位置，始终使用同一套真实长宽高。"""
    before = set(bpy.context.scene.objects)
    kind,w,d,h = item["type"],item["width"],item["length"],item["height"]
    color = tuple(int(item["color"][i:i+2],16)/255 for i in (1,3,5))
    chosen = material("物品颜色",color,.65)
    if "model" in item:
        values,indices = item["model"]["vertices"],item["model"]["indices"]
        mesh("自定义数值几何",[(values[i]*w,values[i+2]*d,values[i+1]*h) for i in range(0,len(values),3)],
             [indices[i:i+3] for i in range(0,len(indices),3)],chosen)
    elif kind in {"TABLE","ROUND_TABLE","COFFEE_TABLE","CHECKIN"}:
        round_table = kind == "ROUND_TABLE" or item["shape"] == "cylinder"
        if round_table:
            bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=.5,depth=.07,location=(0,0,h-.035))
            top=bpy.context.object;top.scale=(w,d,1);top.data.materials.append(mats["wood"])
        else:
            box("桌面",(0,0,h-.035),(w,d,.07),mats["wood"],bevel=.03)
        for x in (-w*.32,w*.32):
            for y in (-d*.32,d*.32):
                box("桌脚",(x,y,h/2),(.04,.04,h),mats["wood"],bevel=.008)
        if kind in {"TABLE","ROUND_TABLE","CHECKIN"}:
            # 与编辑器一致：默认宴会桌为暖白桌布；用户自选面料色必须随当前文档进入效果图。
            cloth_mat = mats["cloth"] if item["color"].lower() == "#b8a48a" else material("定制桌布面料",color,.85,160)
            if kind == "CHECKIN" and item["color"].lower() == "#c39169":
                cloth_mat=material("默认签到台面料",(.14,.22,.32),.85,160)
            cloth(w,d,h,round_table,cloth_mat)
    elif kind == "CHAIR":
        box("软包座面",(0,0,h*.53),(w,d*.9,h*.09),chosen,bevel=.035)
        box("软包靠背",(0,-d*.4,h*.82),(w*.95,d*.12,h*.36),chosen,bevel=.035)
        for x in (-w*.38,w*.38):
            for y in (-d*.33,d*.33):
                box("椅脚",(x,y,h*.25),(.025,.025,h*.5),mats["wood"],bevel=.005)
    elif item["shape"] in {"cylinder","ellipsoid"}:
        if item["shape"] == "cylinder":
            bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.5,depth=1,location=(0,0,h/2))
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.5,location=(0,0,h/2))
        obj = bpy.context.object
        obj.scale = (w,d,h)
        obj.data.materials.append(chosen)
    elif kind not in {"DOOR","EXIT"}:
        # 出入口只是位置标识，不用实心家具堵住原墙段中保留的门洞。
        box("场地物品",(0,0,h/2),(w,d,h),mats["dark"] if kind in {"STAGE","SCREEN","SPEAKER"} else chosen,bevel=.02)
        if kind == "SCREEN":
            box("屏幕示意面",(0,-d/2-.005,h/2),(w*.98,.01,h*.97),mats["screen"])
    angle = math.radians(item["rotation"])
    for obj in set(bpy.context.scene.objects)-before:
        x,y,z = obj.location
        obj.location = (item["x"]+math.cos(angle)*x-math.sin(angle)*y,item["y"]+math.sin(angle)*x+math.cos(angle)*y,z)
        obj.rotation_euler.z += angle


def render(scene_data, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    room,objects = scene_data["document"]["room"],scene_data["document"]["objects"]
    outline,walls,height = room["geometry"]["outline"],room["geometry"]["walls"],room["height"]
    mats = {"wall":material("米灰墙面（方案设定）",(.55,.49,.4),.8,30),"ceiling":material("暖白顶棚（方案设定）",(.75,.72,.65)),
            "floor":material("地毯（方案设定）",(.19,.17,.14),.95,120),"wood":material("木饰面（方案设定）",(.12,.065,.03),.4,25),
            "cloth":material("暖白桌布（方案设定）",(.78,.74,.65),.85,160),"dark":material("设备深色面",(.025,.03,.04)),
            "screen":material("屏幕示意",(.18,.28,.34))}
    # Blender 4.4返回原顶点索引，凹多边形按真实边界三角化，不能用外接矩形填地面。
    polygon = [Vector((p["x"],p["y"],0)) for p in outline]
    faces = tessellate_polygon([polygon])
    triangles = [[polygon[index] for index in face] for face in faces]
    vertices = [(v.x,v.y,0) for v in polygon]
    mesh("实际轮廓地面",vertices,faces,mats["floor"])
    mesh("完整层高顶棚",[(x,y,height) for x,y,z in vertices],[tuple(reversed(f)) for f in faces],mats["ceiling"])
    for wall in walls:
        a,b = wall["start"],wall["end"]
        span = math.hypot(b["x"]-a["x"],b["y"]-a["y"])
        angle = math.atan2(b["y"]-a["y"],b["x"]-a["x"])
        center = ((a["x"]+b["x"])/2,(a["y"]+b["y"])/2)
        # 仅装饰当前墙段，不补轮廓边、不跨门洞，也不使用三维预览的剖切低墙高度。
        box("实际墙段",(*center,height/2),(span,wall["thickness"],height),mats["wall"],angle,.008)
        box("木质墙裙（方案设定）",(*center,.35),(span,wall["thickness"]+.03,.7),mats["wood"],angle,.008)
    for item in objects:
        furniture(item,mats)
    minimum_x,maximum_x = min(p["x"] for p in outline),max(p["x"] for p in outline)
    minimum_y,maximum_y = min(p["y"] for p in outline),max(p["y"] for p in outline)
    nx,ny = min(8,max(2,math.ceil((maximum_x-minimum_x)/5))),min(8,max(2,math.ceil((maximum_y-minimum_y)/5)))
    for ix in range(nx):
        for iy in range(ny):
            x,y = minimum_x+(ix+.5)*(maximum_x-minimum_x)/nx,minimum_y+(iy+.5)*(maximum_y-minimum_y)/ny
            if not inside((x,y),outline):
                continue
            lamp = bpy.data.lights.new("室内面光（方案设定）","AREA")
            lamp.energy = 100*(height/3.5)**1.6
            lamp.color = (1,.84,.66)
            lamp.shape = "DISK"
            lamp.size = 2.5
            obj = bpy.data.objects.new(lamp.name,lamp)
            scene.collection.objects.link(obj)
            obj.location = (x,y,height-.12)
    camera = scene_data["camera"]
    if camera is None:
        triangle = max(triangles,key=lambda t:(t[1]-t[0]).cross(t[2]-t[0]).length)
        center = sum(triangle,Vector())/3
        position = triangle[0]*.65+center*.35
        camera = {"x":position.x,"y":position.y,"targetX":center.x,"targetY":center.y,"eyeHeight":min(1.6,height-.1)}
    bpy.ops.object.camera_add(location=(camera["x"],camera["y"],camera["eyeHeight"]))
    view = bpy.context.object
    target = Vector((camera["targetX"],camera["targetY"],camera["eyeHeight"]+.25))
    view.rotation_euler = (target-view.location).to_track_quat("-Z","Y").to_euler()
    view.data.lens = 20
    view.data.clip_end = 1000
    scene.camera = view
    scene.render.engine = "CYCLES"
    device = "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX","CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            for candidate in prefs.devices:
                candidate.use = candidate.type == backend
            if any(candidate.use for candidate in prefs.devices):
                scene.cycles.device = "GPU"
                device = backend
                break
        except (TypeError,RuntimeError):
            continue
    if device == "CPU" and os.environ.get("RENDER_REQUIRE_GPU","1") == "1":
        raise RuntimeError("GPU not available; refusing paid CPU fallback")
    draft = os.environ.get("RENDER_DRAFT") == "1"
    scene.cycles.samples = 8 if draft else 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.render.resolution_x,scene.render.resolution_y = (640,360) if draft else (1280,720)
    scene.render.resolution_percentage = 100
    scene.world = bpy.data.worlds.new("环境光")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .12
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .7
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
    metadata = {"device":device,"blender":bpy.app.version_string,"sceneHash":digest(scene_data),"height":height,"walls":len(walls),"objects":len(objects),"camera":camera,"resolution":[scene.render.resolution_x,scene.render.resolution_y]}
    # 元数据追加后缀，避免输入scene.json与输出scene.png同名时覆盖原始场地快照。
    output.with_name(output.name+".json").write_text(json.dumps(metadata),encoding="utf-8")
    print(json.dumps(metadata),flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--scene",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:])
    render(validate(json.loads(args.scene.read_text(encoding="utf-8-sig"))),args.output)
