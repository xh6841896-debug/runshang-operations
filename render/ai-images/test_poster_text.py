
"""验证文字真正离开底图，并以独立图层恢复原稿颜色和透明度。"""

import io
import unittest
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from psd_tools import PSDImage

from foreground_isolation import element_regions
from image_ops import png_bytes
from poster_text import PosterTextSplitter, text_tile
from worker import Worker, export_layers, restore_layer_pixels


class PosterTextTest(unittest.TestCase):
    def setUp(self):
        self.canvas = (192, 112)
        self.corners = np.float32([[16, 30], [174, 30], [174, 68], [16, 68]])
        self.splitter = PosterTextSplitter.__new__(PosterTextSplitter)
        self.splitter.regions = Mock(return_value=[(self.corners, 20, 'AINEXT 2026')])

    def fixture(self, background, foreground):
        img = Image.new("RGBA", self.canvas, background)
        ImageDraw.Draw(img).text((28, 31), "AINEXT 2026",
                                 fill=foreground, font=ImageFont.load_default(size=22))
        return img

    def test_keeps_original_look_and_removes_bright_and_dark_text_from_base(self):
        # 两种对比度都要保留抗锯齿，透明字层之外的像素不能被改写。
        for base, ink in [((9, 16, 31, 255), (101, 208, 254, 255)),
                          ((242, 236, 228, 255), (17, 32, 65, 255))]:
            with self.subTest(base=base):
                original = self.fixture(base, ink)
                clean, patches = self.splitter.separate(original)
                self.assertEqual(len(patches), 1)
                part = patches[0]
                changed = np.any(np.asarray(original) != np.asarray(clean), axis=2)
                self.assertEqual(int(changed[:20].sum() + changed[80:].sum()), 0)
                self.assertLess(np.abs(np.asarray(clean, dtype=np.int16)[32:63, 28:160, :3] -
                                       np.array(base[:3])).mean(), 2.0)
                clean.alpha_composite(text_tile(original, clean, part), part.box[:2])
                np.testing.assert_allclose(np.asarray(clean), np.asarray(original), atol=1)

    def test_unconfirmed_text_never_cleans_the_input(self):
        source = self.fixture((5, 10, 20, 255), (248, 245, 252, 255))
        self.splitter.regions.return_value = []
        clean, patches = self.splitter.separate(source)
        self.assertFalse(patches)
        self.assertEqual(source.tobytes(), clean.tobytes())

    def test_cleans_a_bold_headline_without_taking_the_light_below_it(self):
        # 标题实心笔画、投影和近不透明 Alpha 都在同一区域，下方光线应留在底图。
        width, height = 820, 170
        background = np.empty((height, width, 4), dtype=np.uint8)
        background[...] = (10, 60, 150, 255)
        background[:, :, 1] += np.arange(height, dtype=np.uint8)[:, None] // 3
        background[101:105, :, 3] = 254
        source = Image.fromarray(background)
        draw = ImageDraw.Draw(source)
        draw.text((40, 20), "HIGHLIGHTS WEEK", font=ImageFont.load_default(size=85),
                  fill=(255, 250, 250, 255), stroke_width=2, stroke_fill=(8, 20, 48, 255))
        draw.line((43, 132, 760, 132), fill=(60, 205, 255, 255), width=3)
        self.splitter.regions.return_value = [
            (np.float32([[25, 22], [808, 22], [808, 138], [25, 138]]), 66, "HIGHLIGHTS WEEK")]

        clean, patches = self.splitter.separate(source)
        self.assertEqual(len(patches), 1)
        pixels = np.asarray(clean)
        original = np.asarray(source)
        self.assertLess(int(pixels[35:107, :, 0].max()), 25)
        np.testing.assert_array_equal(pixels[101:105, :, 3], original[101:105, :, 3])
        np.testing.assert_array_equal(pixels[131:134], original[131:134])
        clean.alpha_composite(text_tile(source, clean, patches[0]), patches[0].box[:2])
        np.testing.assert_allclose(np.asarray(clean), np.asarray(source), atol=1)

    def test_keeps_dense_date_in_a_tight_ocr_box(self):
        # 窄字框的笔画四周无法各加数像素，缩小羽化宽度后仍要输出完整的日期。
        source = Image.new("RGBA", (210, 70), (5, 20, 74, 255))
        draw = ImageDraw.Draw(source)
        font = ImageFont.load_default(size=29)
        text = "2026.12.08"
        xy = (18, 12)
        draw.text(xy, text, font=font, fill=(245, 248, 255, 255), stroke_width=2)
        x0, y0, x1, y1 = draw.textbbox(xy, text, font=font, stroke_width=2)
        self.splitter.regions.return_value = [
            (np.float32([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), y1 - y0, text)]

        clean, patches = self.splitter.separate(source)
        self.assertEqual([patch.text for patch in patches], [text])
        self.assertLess(int(np.asarray(clean)[:, :, 0].max()), 12)

    def test_dark_subtitle_preserves_background_in_wide_letter_gaps(self):
        # 宽字距副标题的深色笔画不能触发整条标题带修补，字隙里的纹理应保留。
        source = Image.new("RGBA", (780, 130), (143, 162, 190, 255))
        draw = ImageDraw.Draw(source)
        font = ImageFont.load_default(size=58)
        for index, letter in enumerate("WORKSHOP"):
            draw.text((34 + index * 91, 27), letter, font=font, fill=(26, 40, 65, 255))
        draw.line((100, 40, 100, 78), fill=(151, 169, 198, 255), width=2)
        self.splitter.regions.return_value = [
            (np.float32([[18, 23], [727, 23], [727, 92], [18, 92]]), 46, "WORKSHOP")]

        clean, patches = self.splitter.separate(source)
        self.assertEqual(len(patches), 1)
        np.testing.assert_array_equal(np.asarray(clean)[42:77, 100:102], np.asarray(source)[42:77, 100:102])
        self.assertLess(float(np.abs(np.asarray(clean, dtype=np.int16)[42:77, 37:76, :3] -
                                     [143, 162, 190]).mean()), 2.0)

    def test_opaque_subject_pixels_do_not_leak_into_the_background(self):
        # 底层补绘可信时，高饱和度主体只保留在主体层，全开时仍恢复原图。
        base = Image.new("RGBA", (192, 112), (27, 39, 68, 255))
        hint = Image.new("RGBA", base.size)
        obj = (62, 37, 129, 78)
        ImageDraw.Draw(hint).rectangle(obj, fill=(110, 120, 137, 225))
        original = base.copy()
        ImageDraw.Draw(original).rectangle(obj, fill=(255, 54, 21, 255))
        regions = element_regions([base, hint], original)
        self.assertEqual([(i, label) for i, _, label, _ in regions], [(1, "主体")])
        bottom, top = restore_layer_pixels(original, [base, hint], regions)
        self.assertEqual(bottom.getpixel((96, 56)), base.getpixel((96, 56)))
        np.testing.assert_allclose(np.asarray(Image.alpha_composite(bottom, top)), np.asarray(original), atol=1)

    def test_ring_and_full_bleed_background_are_distinguished(self):
        # 同样是大范围有透明度的图层，薄线的稀疏连通轮廓才作为可独立关闭的元素。
        base = Image.new("RGBA", (192, 112), (12, 21, 36, 255))
        line = Image.new("RGBA", base.size)
        ImageDraw.Draw(line).ellipse((50, 24, 141, 93), outline=(232, 240, 255, 120), width=4)
        glow = Image.new("RGBA", base.size)
        ImageDraw.Draw(glow).rectangle((130, 0, 191, 111), fill=(25, 122, 245, 165))
        regions = element_regions([base, line, glow], Image.alpha_composite(base, line))
        self.assertEqual([(i, label) for i, _, label, _ in regions], [(1, "细线元素")])

    def test_exports_two_disconnected_objects_and_merges_the_faint_layer(self):
        # 同一模型层的两个物体可以分别关闭，弱层的颜色并回底图。
        base = Image.new("RGBA", self.canvas, (12, 26, 48, 255))
        faint = Image.new("RGBA", self.canvas, (210, 210, 240, 1))
        elements = Image.new("RGBA", self.canvas)
        draw = ImageDraw.Draw(elements)
        draw.rectangle((20, 20, 58, 51), fill=(214, 126, 96, 255))
        draw.rectangle((124, 64, 168, 97), fill=(97, 211, 182, 255))
        background = Image.alpha_composite(base, faint)
        original = Image.alpha_composite(background, elements)

        png, psd = export_layers([png_bytes(item) for item in (base, faint, elements)], png_bytes(original))
        file = PSDImage.open(io.BytesIO(psd))
        self.assertEqual([layer.name for layer in file],
                         ["Layer 01", "Layer 03｜独立元素 1", "Layer 03｜独立元素 2"])
        np.testing.assert_allclose(np.asarray(Image.open(io.BytesIO(png))), np.asarray(original), atol=1)
        file[1].visible = False
        visible = file.composite(force=True, ignore_preview=True)
        self.assertEqual(visible.getpixel((38, 35)), background.getpixel((38, 35)))
        self.assertEqual(visible.getpixel((146, 78)), original.getpixel((146, 78)))

    def test_split_workflow_sends_background_and_exports_separate_text_group(self):
        original = self.fixture((12, 12, 21, 255), (246, 246, 250, 255))
        worker = Worker({"server": "https://example.invalid", "token": "test", "comfy_base": "."})
        worker.current_model = "layers"
        worker.text_splitter = self.splitter
        transparent = png_bytes(Image.new("RGBA", self.canvas))
        candidates = [Mock(content=png_bytes(Image.new("RGBA", self.canvas, (12, 12, 21, 255)))),
                      Mock(content=transparent)]

        def local(method, route, **options):
            if route == "/upload/image":
                with Image.open(io.BytesIO(options["files"]["image"][1])) as uploaded:
                    self.assertLess(float(np.asarray(uploaded)[32:62, 28:160].max()), 31)
                return Mock(**{"json.return_value": {"subfolder": "test", "name": "source.png"}})
            self.assertEqual(route, "/view")
            return candidates.pop(0)

        with patch.object(worker, "local", side_effect=local), patch.object(worker, "clean_local"), \
             patch.object(worker, "execute_graph", return_value={"save": {"images": [{}, {}]}}):
            png, psd = worker.infer({"kind": "SPLIT", "options": {"layers": 2}}, png_bytes(original))
        file = PSDImage.open(io.BytesIO(psd))
        self.assertEqual(file.size, self.canvas)
        # 模型的透明占位层不再单独导出，文字层仍保持原生 PSD 类型。
        self.assertEqual(len(file), 2)
        group = file[-1]
        self.assertEqual(group.name, "文字")
        self.assertEqual(len(group), 1)
        self.assertEqual(group[0].kind, "type")
        self.assertEqual(group[0].text, "AINEXT 2026")
        self.assertLess(group[0].width * group[0].height, self.canvas[0] * self.canvas[1])
        np.testing.assert_allclose(np.asarray(Image.open(io.BytesIO(png))), np.asarray(original), atol=1)


if __name__ == "__main__":
    unittest.main()
