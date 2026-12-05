"""在 CPU 上覆盖画幅、确定性缩放及局部像素锁定，不消耗推理额度。"""
import unittest
from PIL import Image
from image_ops import QWEN_IMAGE_21, decode, finish_edit, ImageOptionError, model_size, output_size, png_bytes, selection, upscale


class ImageOperationsTest(unittest.TestCase):
    def setUp(self):
        self.card = Image.new("RGBA", (310, 237), (11, 82, 129, 117))
        self.card.putpixel((27, 150), (53, 19, 211, 0))
        self.data = png_bytes(self.card)

    def test_original_and_upscaled_canvas(self):
        self.assertEqual(output_size({"format": "ORIGINAL", "megapixels": 4}, self.card), (310, 237))
        self.assertTrue(all(side % 32 == 0 for side in model_size((310, 237), 4)))
        self.assertEqual(decode(upscale(self.data, 4)).size, (1240, 948))
        self.assertEqual(upscale(self.data, 4), upscale(self.data, 4))

    def test_custom_and_ratios(self):
        job = {"format": "CUSTOM", "megapixels": 4, "options": {"width": 1240, "height": 948}}
        self.assertEqual(output_size(job, None), (1240, 948))
        width, height = output_size({"format": "ULTRAWIDE", "megapixels": 16}, None)
        self.assertEqual(width * 9, height * 21)

    def test_qwen_uses_native_canvas_without_inheriting_h3_high_resolution(self):
        # 旧任务仍按 H3 输出，Qwen 只接受自己的原生画幅。
        job = {"format": "LANDSCAPE", "megapixels": 4, "options": {"model": QWEN_IMAGE_21}}
        self.assertEqual(output_size(job, None), (2752, 1536))
        self.assertEqual(output_size({**job, "format": "PORTRAIT"}, None), (1536, 2752))
        # 参考图改图的成品恢复到原始画布，允许非原生比例。
        self.assertEqual(output_size({**job, "format": "ORIGINAL"}, self.card), (310, 237))
        with self.assertRaisesRegex(ImageOptionError, "INVALID_IMAGE_FORMAT"):
            output_size({**job, "format": "ORIGINAL"}, None)
        with self.assertRaisesRegex(ImageOptionError, "INVALID_IMAGE_FORMAT"):
            output_size({**job, "megapixels": 16}, None)
        with self.assertRaisesRegex(ImageOptionError, "INVALID_IMAGE_FORMAT"):
            output_size({**job, "format": "CUSTOM"}, None)

    def test_only_the_selected_pixels_change(self):
        box = selection(self.card, {"cropX": 33, "cropY": 82, "cropWidth": 245, "cropHeight": 83})
        generated = png_bytes(Image.new("RGB", (900, 304), "#ad7830"))
        result = decode(finish_edit(generated, (245, 83), self.card.copy(), box))
        for outside in ((0, 0, 310, 82), (0, 165, 310, 237), (0, 82, 33, 165), (278, 82, 310, 165)):
            self.assertEqual(result.crop(outside).tobytes(), self.card.crop(outside).tobytes())
        self.assertEqual(result.getpixel((120, 100)), (173, 120, 48, 255))

    def test_invalid_region_and_over_limit_output(self):
        with self.assertRaisesRegex(ImageOptionError, "INVALID_SELECTION"):
            selection(self.card, {"cropX": 260, "cropY": 0, "cropWidth": 110, "cropHeight": 83})
        with self.assertRaisesRegex(ImageOptionError, "IMAGE_SIZE_LIMIT"):
            upscale(png_bytes(Image.new("RGB", (1200, 1200))), 4)


if __name__ == "__main__":
    unittest.main()
