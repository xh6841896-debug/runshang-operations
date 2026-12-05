"""检查移走前景后底图的实际像素，并验证小元素独立导出的合成结果。"""
import unittest

import numpy as np
from PIL import Image, ImageDraw

from foreground_isolation import element_regions, picture_layers, restore_subjects


class ElementIsolationTest(unittest.TestCase):
    def test_duplicate_subject_removed_from_flat_background(self):
        clean = Image.new("RGBA", (256, 160), (20, 38, 70, 255))
        hint = Image.new("RGBA", clean.size)
        ImageDraw.Draw(hint).rectangle((50, 40, 120, 90), fill=(200, 100, 50, 255))
        source = Image.alpha_composite(clean, hint)
        # 故意把完整原图也放入模型底层，原位合成正常，移开后才能看到重复主体。
        layers = [source, hint]
        regions = element_regions(layers, source)
        planes = np.stack([np.asarray(im, dtype=np.float32) / 255 for im in layers])
        restore_subjects(planes, planes.copy(), np.asarray(source, dtype=np.float32) / 255, regions, 0)
        bottom, top = [Image.fromarray(np.rint(p * 255).astype(np.uint8)) for p in planes]
        np.testing.assert_array_equal(np.asarray(bottom), np.asarray(clean))
        np.testing.assert_allclose(np.asarray(Image.alpha_composite(bottom, top)), np.asarray(source), atol=1)

    def test_small_separate_objects_keep_pixels_and_positions(self):
        layer = Image.new("RGBA", (500, 400))
        draw = ImageDraw.Draw(layer)
        for x in (80, 300):
            draw.rectangle((x, 75, x + 20, 95), fill="orange")
        expected = layer.copy()
        parts = picture_layers([Image.new("RGBA", layer.size), layer], {})
        self.assertEqual(sum(bool(name and name.startswith("独立元素")) for _, name, _, _ in parts), 2)
        result = Image.new("RGBA", layer.size)
        for _, _, image, position in parts:
            result.alpha_composite(image, position)
        self.assertEqual(result.tobytes(), expected.tobytes())


if __name__ == "__main__":
    unittest.main()
