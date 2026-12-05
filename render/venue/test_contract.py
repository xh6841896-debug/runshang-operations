"""验证跨平台渲染的数据边界和图纸隔离，不依赖GPU，也不复制渲染实现。"""
import copy
import unittest
import base64
from contract import digest, validate, wall_sections


def sample():
    return {"document":{"schemaVersion":1,"room":{"width":12,"length":18,"height":6,"estimated":False,"geometry":{
        "outline":[{"x":0,"y":0},{"x":12,"y":0},{"x":12,"y":18},{"x":0,"y":18}],
        "walls":[{"start":{"x":0,"y":0},"end":{"x":5,"y":0},"thickness":.2},{"start":{"x":7,"y":0},"end":{"x":12,"y":0},"thickness":.2}]}},"objects":[]}}


class ContractTest(unittest.TestCase):
    def test_visual_bytes_are_bounded_and_door_window_openings_keep_solid_headers(self):
        # 只使用合成1像素PNG，拒绝把URL或伪造大尺寸图片交给Blender解码。
        png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=')
        source=sample();item={"type":"SCREEN","x":3,"y":4,"width":2,"length":.1,"height":1,"rotation":0,"color":"#abcdef","visual":{"image":base64.b64encode(png).decode(),"mime":"image/png","fit":"contain","brightness":1}}
        source['document']['objects']=[item];self.assertEqual(validate(source)['document']['objects'][0]['visual']['fit'],'contain')
        item['visual']['image']='https://example.invalid/image.png'
        with self.assertRaises(ValueError):validate(source)
        wall={"start":{"x":0,"y":0},"end":{"x":12,"y":0},"thickness":.2}
        sections=wall_sections(wall,[{"type":"WINDOW","x":6,"y":.1,"width":3,"height":2,"bottom":.9,"rotation":0,"opening":{"kind":"window","angle":0}}],3.5)
        center=[s for s in sections if s['x']==6]
        self.assertEqual([s['bottom'] for s in center],[0,2.9]);self.assertAlmostEqual(center[1]['height'],.6)

    def test_openings_and_current_height_are_preserved(self):
        result=validate(sample())
        self.assertEqual(len(result["document"]["room"]["geometry"]["walls"]),2)
        self.assertEqual(result["document"]["room"]["height"],6)
        changed=sample();changed["document"]["room"]["height"]=8
        self.assertNotEqual(digest(result),digest(validate(changed)))

    def test_unverified_or_self_intersecting_plan_is_rejected(self):
        source=sample();source["document"]["room"]["estimated"]=True
        with self.assertRaises(ValueError):validate(source)
        source=sample();points=source["document"]["room"]["geometry"]["outline"];points[1],points[2]=points[2],points[1]
        with self.assertRaises(ValueError):validate(source)

    def test_numeric_furniture_survives_but_private_labels_do_not(self):
        source=sample();source["document"]["objects"]=[{"type":"TABLE","x":3,"y":4,"width":1.8,"length":.6,"height":.75,"rotation":30,"color":"#abcdef","label":"私有姓名","rosterId":"private"}]
        result=validate(source)
        self.assertEqual(result["document"]["objects"][0]["rotation"],30)
        self.assertNotIn("私有姓名",str(result))
        source["document"]["objects"][0]["width"]=float("nan")
        with self.assertRaises(ValueError):validate(source)

    def test_larger_scenes_keep_each_renderable_object(self):
        # 渲染器按实际接收的数组验证边界，600 件全部保留，第 601 件拒绝。
        source = sample()
        chair = {"type":"CHAIR","x":3,"y":4,"width":.5,"length":.5,"height":.9,"rotation":0,"color":"#abcdef"}
        source["document"]["objects"] = [chair.copy() for _ in range(600)]
        self.assertEqual(len(validate(source)["document"]["objects"]), 600)
        source["document"]["objects"].append(chair)
        with self.assertRaisesRegex(ValueError, "600 件可渲染物品"):
            validate(source)

    def test_screen_curve_is_preserved_and_uses_curved_footprint(self):
        # 两个方向都保留。贴近墙边时直屏可放置，弧形屏的拱高会超出房间边界。
        source = sample()
        item = {"type":"SCREEN","x":3,"y":4,"width":4,"length":.15,"height":1,"rotation":0,"color":"#abcdef"}
        source["document"]["objects"] = [item]
        for angle in (-120,0,70,120):
            item["screenCurve"] = angle
            self.assertEqual(validate(source)["document"]["objects"][0]["screenCurve"], angle)
        item["screenCurve"] = 121
        with self.assertRaises(ValueError):
            validate(source)
        item.update(type="TABLE",screenCurve=70)
        with self.assertRaisesRegex(ValueError,"只有屏幕"):
            validate(source)
        item.update(type="SCREEN",screenCurve=0,y=.2)
        validate(source)
        item["screenCurve"] = 120
        with self.assertRaisesRegex(ValueError,"超出画布"):
            validate(source)

    def test_camera_must_stay_in_current_footprint(self):
        source=sample();source["camera"]={"x":1,"y":1,"targetX":6,"targetY":8,"eyeHeight":1.6}
        self.assertEqual(validate(source)["camera"]["eyeHeight"],1.6)
        source["camera"]["x"]=13
        with self.assertRaises(ValueError):validate(source)


if __name__ == "__main__":unittest.main()
