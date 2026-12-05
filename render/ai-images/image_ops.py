"""约束输出画布，并将局部改图合回经过安全处理的原图。"""

import io
import math
from PIL import Image, ImageOps


RATIOS = {
    "FOUR_THREE": (4, 3), "THREE_FOUR": (3, 4), "THREE_TWO": (3, 2),
    "TWO_THREE": (2, 3), "ULTRAWIDE": (21, 9),
}
# Qwen 官方 2K 档按总像素定义，各画幅采用模型推荐的 32 像素对齐尺寸。
QWEN_IMAGE_21 = "QWEN_IMAGE_2_1"
QWEN_IMAGE_21_SIZES = {
    "LANDSCAPE": (2752, 1536), "PORTRAIT": (1536, 2752), "SQUARE": (2048, 2048),
    "FOUR_THREE": (2400, 1792), "THREE_FOUR": (1792, 2400),
    "THREE_TWO": (2528, 1696), "TWO_THREE": (1696, 2528),
}
MAX_PIXELS = 20_000_000


class ImageOptionError(ValueError):
    """固定错误码可安全回传给任务队列，输入文字和工作机日志不外传。"""


def decode(data):
    with Image.open(io.BytesIO(data)) as image:
        return image.convert("RGBA" if image.has_transparency_data else "RGB")


def png_bytes(image):
    result = io.BytesIO()
    image.save(result, format="PNG")
    return result.getvalue()


def output_size(job, original):
    """保留原图尺寸、自定义像素或精确预设比例。模型对齐另行处理。"""
    format_name = job["format"]
    options = job.get("options") or {}
    megapixels = job["megapixels"]
    if options.get("model") == QWEN_IMAGE_21:
        if megapixels != 4:
            raise ImageOptionError("INVALID_IMAGE_FORMAT")
        if format_name != "ORIGINAL" or original is None:
            if format_name not in QWEN_IMAGE_21_SIZES:
                raise ImageOptionError("INVALID_IMAGE_FORMAT")
            return QWEN_IMAGE_21_SIZES[format_name]
    if format_name == "ORIGINAL":
        return original.size
    if format_name == "CUSTOM":
        return options["width"], options["height"]
    if format_name in RATIOS:
        x, y = RATIOS[format_name]
        factor = max(1, round(math.sqrt(megapixels * 1_000_000 / (x * y))))
        return x * factor, y * factor
    landscape = (5120, 2880) if megapixels == 16 else (2560, 1440)
    return {"LANDSCAPE": landscape, "PORTRAIT": landscape[::-1],
            "SQUARE": (4096, 4096) if megapixels == 16 else (2048, 2048)}[format_name]


def model_size(size, megapixels):
    """推理画布按 32 像素对齐；极窄比例使用受限推理画布后中心裁切。"""
    width, height = size
    ratio = max(1 / 8, min(8, width / height))
    side = math.sqrt(megapixels * 1_000_000 / ratio)
    return max(32, int(side * ratio / 32) * 32), max(32, int(side / 32) * 32)


def selection(image, options):
    """从原图像素坐标取样，不把网页显示坐标或未校验矩形交给推理。"""
    if options.get("cropX") is None:
        return None
    x, y, width, height = (options[key] for key in ("cropX", "cropY", "cropWidth", "cropHeight"))
    if x < 0 or y < 0 or width < 16 or height < 16 or x + width > image.width or y + height > image.height:
        raise ImageOptionError("INVALID_SELECTION")
    return x, y, x + width, y + height


def finish_edit(data, size, original=None, box=None):
    """只替换选区内的像素，选区外沿用原图像素。普通任务按目标比例裁切。"""
    model = decode(data)
    if box is None and model.size == size:
        return data
    result = ImageOps.fit(model, size, method=Image.Resampling.LANCZOS)
    if box is not None:
        original.paste(result.convert(original.mode), box[:2])
        result = original
    return png_bytes(result)


def upscale(data, factor):
    """等比放大走确定性重采样，输出仍遵守私有 PNG 的像素上限。"""
    image = decode(data)
    size = image.width * factor, image.height * factor
    if size[0] * size[1] > MAX_PIXELS:
        raise ImageOptionError("IMAGE_SIZE_LIMIT")
    return png_bytes(image.resize(size,Image.Resampling.LANCZOS))
