"""验证跨平台渲染的数据边界和图纸隔离，不依赖GPU，也不复制渲染实现。"""
import copy
import unittest
from contract import digest, validate


def sample():
    return {"document":{"schemaVersion":1,"room":{"width":12,"length":18,"height":6,"estimated":False,"geometry":{
        "outline":[{"x":0,"y":0},{"x":12,"y":0},{"x":12,"y":18},{"x":0,"y":18}],
        "walls":[{"start":{"x":0,"y":0},"end":{"x":5,"y":0},"thickness":.2},{"start":{"x":7,"y":0},"end":{"x":12,"y":0},"thickness":.2}]}},"objects":[]}}


class ContractTest(unittest.TestCase):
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

    def test_camera_must_stay_in_current_footprint(self):
        source=sample();source["camera"]={"x":1,"y":1,"targetX":6,"targetY":8,"eyeHeight":1.6}
        self.assertEqual(validate(source)["camera"]["eyeHeight"],1.6)
        source["camera"]["x"]=13
        with self.assertRaises(ValueError):validate(source)


if __name__ == "__main__":unittest.main()
