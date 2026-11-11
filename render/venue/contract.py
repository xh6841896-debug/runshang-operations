"""云端渲染只接受有界米制数据，拒绝脚本、文件路径、外部素材及未经校准的场地。"""
import hashlib
import json
import math

TYPES = {"TABLE", "ROUND_TABLE", "CHAIR", "STAGE", "LECTERN", "SCREEN", "BOOTH", "CHECKIN", "NAMEPLATE", "OBSTACLE", "DOOR", "EXIT", "SOFA", "COFFEE_TABLE", "SPEAKER", "CUSTOM"}


def number(value, low, high):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError("尺寸、坐标或数量超出渲染范围")
    return value


def point(raw, width, length):
    return {"x": number(raw["x"], 0, width), "y": number(raw["y"], 0, length)}


def inside(p, outline):
    """按真实凹多边形检查镜头和取景目标，不能用外接矩形代替可用地面。"""
    x, y = p
    result = False
    for a, b in zip(outline, outline[1:]+outline[:1]):
        if (a["y"] > y) != (b["y"] > y) and x < (b["x"]-a["x"])*(y-a["y"])/(b["y"]-a["y"])+a["x"]:
            result = not result
    return result


def validate(raw):
    doc = raw["document"]
    room = doc["room"]
    if doc.get("schemaVersion") != 1 or room.get("estimated") is not False:
        raise ValueError("请先校准并应用场地底图")
    width, length, height = (number(room[key], 1, limit) for key, limit in (("width", 300), ("length", 300), ("height", 50)))
    source = room["geometry"]
    if not isinstance(source["outline"], list) or not 3 <= len(source["outline"]) <= 120 or not isinstance(source["walls"], list) or len(source["walls"]) > 240:
        raise ValueError("轮廓和墙段数量无效")
    outline = [point(p, width, length) for p in source["outline"]]
    area = abs(sum(a["x"]*b["y"]-b["x"]*a["y"] for a, b in zip(outline, outline[1:]+outline[:1]))) / 2
    if area < .1:
        raise ValueError("地面面积无效")
    # 凹角可保留；自交轮廓必须拒绝，避免渲染时把不确定的地面补成另一块区域。
    def cross(a, b, c):
        return (b["x"]-a["x"])*(c["y"]-a["y"])-(b["y"]-a["y"])*(c["x"]-a["x"])
    edges = list(zip(outline, outline[1:]+outline[:1]))
    for i, (a, b) in enumerate(edges):
        if math.hypot(a["x"]-b["x"], a["y"]-b["y"]) < .05:
            raise ValueError("轮廓边过短")
        for j, (c, d) in enumerate(edges):
            if j <= i+1 or (i == 0 and j == len(edges)-1):
                continue
            if cross(a,b,c)*cross(a,b,d) <= 0 and cross(c,d,a)*cross(c,d,b) <= 0 and max(min(a["x"],b["x"]),min(c["x"],d["x"])) <= min(max(a["x"],b["x"]),max(c["x"],d["x"])) and max(min(a["y"],b["y"]),min(c["y"],d["y"])) <= min(max(a["y"],b["y"]),max(c["y"],d["y"])):
                raise ValueError("轮廓不能自交")
    walls = []
    for wall in source["walls"]:
        start, end = point(wall["start"], width, length), point(wall["end"], width, length)
        if math.hypot(start["x"]-end["x"], start["y"]-end["y"]) < .05:
            raise ValueError("墙段过短")
        walls.append({"start": start, "end": end, "thickness": number(wall["thickness"], .02, 2)})
    if not isinstance(doc["objects"], list) or len(doc["objects"]) > 300:
        raise ValueError("首轮写实渲染最多支持300件物品")
    objects = []
    for source in doc["objects"]:
        if source["type"] not in TYPES or source.get("shape", "box") not in {"box", "cylinder", "ellipsoid"}:
            raise ValueError("物品类型无效")
        item = {"type": source["type"], "shape": source.get("shape", "box")}
        for key, low, high in (("x",0,width),("y",0,length),("width",.02,300),("length",.02,300),("height",.01,height),("rotation",-360,360)):
            item[key] = number(source[key], low, high)
        angle = math.radians(item["rotation"])
        half_x = (abs(math.cos(angle))*item["width"]+abs(math.sin(angle))*item["length"])/2
        half_y = (abs(math.sin(angle))*item["width"]+abs(math.cos(angle))*item["length"])/2
        if item["x"]-half_x < -.001 or item["x"]+half_x > width+.001 or item["y"]-half_y < -.001 or item["y"]+half_y > length+.001:
            raise ValueError("物品超出画布范围")
        color = source.get("color", "#b8a48a")
        if not isinstance(color, str) or len(color) != 7 or color[0] != "#" or any(c not in "0123456789abcdefABCDEF" for c in color[1:]):
            raise ValueError("颜色无效")
        item["color"] = color
        if "model" in source:
            vertices, indices = source["model"]["vertices"], source["model"]["indices"]
            if not isinstance(vertices, list) or not isinstance(indices, list) or not 12 <= len(vertices) <= 90000 or len(vertices)%3 or not 3 <= len(indices) <= 60000 or len(indices)%3:
                raise ValueError("自定义几何超过渲染限制")
            # 沿用编辑器OBJ规范：水平轴以中心归一化，竖直Y轴从地面0到顶部1。
            for index,v in enumerate(vertices):
                number(v, -.001 if index%3 == 1 else -.501, 1.001 if index%3 == 1 else .501)
            if any(type(i) is not int or not 0 <= i < len(vertices)//3 for i in indices):
                raise ValueError("自定义几何索引无效")
            item["model"] = {"vertices": vertices, "indices": indices}
        # 姓名、桌签、名单关联及原图不离开管理系统；渲染仅消费数值几何和颜色。
        if item["type"] != "NAMEPLATE":
            objects.append(item)
    camera = raw.get("camera")
    if camera is not None:
        camera = {key: number(camera[key], 0, width if key in {"x","targetX"} else length) for key in ("x","y","targetX","targetY")}
        camera["eyeHeight"] = number(raw["camera"].get("eyeHeight", 1.6), 1.2, min(2, height-.1))
        if not inside((camera["x"],camera["y"]), outline) or not inside((camera["targetX"],camera["targetY"]), outline) or math.hypot(camera["x"]-camera["targetX"],camera["y"]-camera["targetY"]) < .5:
            raise ValueError("镜头和目标须位于场地内且相距至少0.5米")
    return {"document": {"schemaVersion": 1, "room": {"width":width,"length":length,"height":height,"estimated":False,"geometry":{"outline":outline,"walls":walls}}, "objects":objects}, "camera":camera}


def digest(scene):
    return hashlib.sha256(json.dumps(scene, sort_keys=True, separators=(",",":"), ensure_ascii=False).encode()).hexdigest()
