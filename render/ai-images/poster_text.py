
"""在本机确认并分离可辨认的文字像素，避免拆层模型把文字和物体混在一起。"""

from dataclasses import dataclass

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image


DETECTION_MODEL = "ch_PP-OCRv5_det_server.onnx"
RECOGNITION_MODEL = "ch_PP-OCRv5_rec_mobile.onnx"
DETECT_LONG_SIDE = 1536
MIN_RECOGNITION_SCORE = 0.72


@dataclass(frozen=True)
class TextPatch:
    """在原画布坐标中保存一个文字区域和它的局部字形掩膜。"""

    box: tuple[int, int, int, int]
    mask: np.ndarray
    text: str | None = None


class PosterTextSplitter:
    """两个固定的本地 ONNX 模型只读取当前图片，无网络调用或文本日志。"""

    def __init__(self, model_dir):
        def load(name):
            options = ort.SessionOptions()
            options.intra_op_num_threads = 4
            options.inter_op_num_threads = 1
            path = model_dir / name
            if not path.is_file():
                raise FileNotFoundError(f"缺少文字分离权重 {name}")
            return ort.InferenceSession(str(path), sess_options=options,
                                        providers=["CPUExecutionProvider"])

        self.detector = load(DETECTION_MODEL)
        self.recognizer = load(RECOGNITION_MODEL)
        self.characters = ["", *self.recognizer.get_modelmeta().custom_metadata_map["character"].splitlines(), " "]

    @staticmethod
    def predict(session, tensor):
        return session.run(None, {session.get_inputs()[0].name: tensor[None]})[0]

    def regions(self, rgb):
        """检测提供候选框，只有识别出足够明确的字符才允许移除对应像素。"""
        h, w = rgb.shape[:2]
        factor = DETECT_LONG_SIDE / max(w, h)
        dw, dh = (max(32, round(n * factor / 32) * 32) for n in (w, h))
        resized = cv2.resize(rgb, (dw, dh), interpolation=cv2.INTER_AREA)
        tensor = resized[:, :, ::-1].transpose(2, 0, 1).astype(np.float32) / 127.5 - 1
        heat = self.predict(self.detector, tensor)[0, 0]
        contours, _ = cv2.findContours((heat >= 0.32).astype(np.uint8), cv2.RETR_EXTERNAL,
                                       cv2.CHAIN_APPROX_SIMPLE)
        scale = np.array([w / heat.shape[1], h / heat.shape[0]], np.float32)
        output = []
        for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:96]:
            if cv2.contourArea(contour) < 16:
                break
            center, (a, b), angle = cv2.minAreaRect(contour.astype(np.float32) * scale)
            short = min(a, b)
            if short < 4 or a * b > w * h * 0.25:
                continue
            # 检测图是收缩后的字行，外扩后读取笔画、描边和抗锯齿边缘。
            pad = short * 0.82
            bw, bh = max(1, round(a + 2 * pad)), max(1, round(b + 2 * pad))
            corners = cv2.boxPoints((center, (float(bw), float(bh)), angle))
            target = np.float32([[0, bh - 1], [0, 0], [bw - 1, 0], [bw - 1, bh - 1]])
            crop = cv2.warpPerspective(rgb, cv2.getPerspectiveTransform(corners, target),
                                       (bw, bh), borderMode=cv2.BORDER_REPLICATE)
            if bh > bw:
                crop = cv2.rotate(crop, cv2.ROTATE_90_COUNTERCLOCKWISE)
            text = self.read_line(crop)
            if text:
                edge = max(np.roll(corners, -1, axis=0) - corners, key=lambda v: float(np.dot(v, v)))
                # 点文字还原横排版式。斜排、竖排及倒向字形保留独立的原像素。
                editable = text if abs(edge[1]) <= 0.1 * abs(edge[0]) else None
                output.append((corners, short, editable))
            elif self.read_line(cv2.rotate(crop, cv2.ROTATE_180)):
                output.append((corners, short, None))
        return sorted(output, key=lambda item: (item[0][:, 1].min(), item[0][:, 0].min()))

    def read_line(self, rgb):
        """保留通过可信度检查的实际文案，供 PSD 文字工具重建。"""
        height, width = rgb.shape[:2]
        used = max(1, min(768, round(width * 48 / height)))
        tensor = np.zeros((3, 48, max(32, (used + 7) // 8 * 8)), np.float32)
        tensor[:, :, :used] = cv2.resize(rgb[:, :, ::-1], (used, 48)).transpose(2, 0, 1) / 127.5 - 1
        pred = self.predict(self.recognizer, tensor)[0]
        ids = pred.argmax(axis=1)
        keep = (ids != 0) & (ids != np.r_[0, ids[:-1]])
        text = "".join(self.characters[i] for i in ids[keep]).strip()
        letters = sum(letter.isalnum() for letter in text)
        if not letters:
            return None
        score = float(pred.max(axis=1)[keep].mean())
        return text if score >= (0.92 if letters == 1 else MIN_RECOGNITION_SCORE) else None

    def separate(self, source):
        """先清出无文字底图，再把底图送去拆物体，避免字形被写回其它图层。"""
        original = np.asarray(source.convert("RGBA"))
        canvas = original.copy()
        # 已透明的原图按其可见效果检测，避免读取任意隐藏 RGB。
        mat = Image.new("RGBA", source.size, (255, 255, 255, 255))
        mat.alpha_composite(source.convert("RGBA"))
        rgb = np.asarray(mat)[:, :, :3]
        claimed = np.zeros(original.shape[:2], dtype=bool)
        patches = []
        for corners, height, text in self.regions(rgb):
            result = split_mask(original, rgb, corners, height, claimed)
            if result is None:
                continue
            candidate, repaired = result
            x0, y0, x1, y1 = candidate.box
            area = canvas[y0:y1, x0:x1]
            mask = candidate.mask
            area[:, :, :3][mask] = repaired[mask]
            # 生成海报的 Alpha 可能有接近不透明的微小波动，仍须保留补底后的透明度。
            # 有实际透明区域的字框则保留原有抠字行为，不在透明输入上加不透明底色。
            alpha = area[:, :, 3]
            if np.count_nonzero(alpha < 250) > alpha.size * 0.01:
                alpha[mask & (alpha < 255)] = 0
            claimed[y0:y1, x0:x1] |= mask
            patches.append(TextPatch(candidate.box, candidate.mask, text))
        return Image.fromarray(canvas), patches


def smooth_background(rgb, outside):
    """平色或柔和渐变用字框外样本补底，避免逐像素修补把细字残影继续传播。"""
    yy, xx = np.nonzero(outside)
    if yy.size < 32:
        return None
    step = max(1, yy.size // 2048)
    yy, xx = yy[::step], xx[::step]
    h, w = outside.shape
    x, y = xx / max(1, w - 1) * 2 - 1, yy / max(1, h - 1) * 2 - 1
    basis = np.stack((np.ones_like(x), x, y, x*x, y*y, x*y), axis=-1)
    pixels = rgb[yy, xx].astype(np.float32)
    fitted = np.linalg.lstsq(basis, pixels, rcond=None)[0]
    for _ in range(4):
        error = np.max(np.abs(pixels - basis @ fitted), axis=-1)
        keep = error <= max(3, np.percentile(error, 68))
        fitted = np.linalg.lstsq(basis[keep], pixels[keep], rcond=None)[0]
    error = np.max(np.abs(pixels - basis @ fitted), axis=-1)
    if np.percentile(error, 68) > 8:
        return None
    y, x = np.mgrid[-1:1:complex(h), -1:1:complex(w)]
    basis = np.stack((np.ones_like(x), x, y, x*x, y*y, x*y), axis=-1)
    return np.rint(basis @ fitted).clip(0, 255).astype(np.uint8)


def dense_title_band(response, inside, height):
    """识别粗标题占据的行带，保护排在它下面的长光线或装饰线。"""
    if response.shape[1] < 5 * response.shape[0]:
        return None
    strength = np.percentile(response[inside], 90)
    if strength < 65:
        return None
    bold = (response >= max(40, strength * 0.5)) & inside
    density = bold.sum(1) / np.maximum(1, inside.sum(1))
    rows = np.flatnonzero(density >= max(0.15, 0.35 * density.max()))
    if not rows.size:
        return None
    # 标题下方的光带单独形成第二个短带，只采用连续跨度最大的笔画区域。
    body = max(np.split(rows, np.flatnonzero(np.diff(rows) > 3) + 1), key=len)
    if body[-1] - body[0] < 0.55 * height:
        return None
    fringe = max(5, min(11, round(height * 0.11)))
    shadow = max(fringe, min(19, round(height * 0.21)))
    columns = np.flatnonzero(bold[body].any(axis=0))
    band = np.zeros(response.shape, dtype=bool)
    band[max(0, body[0] - fringe):min(len(band), body[-1] + shadow + 1),
         max(0, columns[0] - fringe):min(response.shape[1], columns[-1] + fringe + 1)] = True
    return band


def split_mask(original, rgb, corners, height, claimed):
    """局限于确认的文字范围，通过局部对比度取字形，不搬走整块矩形背景。"""
    h, w = rgb.shape[:2]
    margin = max(8, min(40, round(height * 0.32)))
    x0, y0 = np.maximum(0, np.floor(corners.min(axis=0)).astype(int) - margin)
    x1, y1 = np.minimum((w, h), np.ceil(corners.max(axis=0)).astype(int) + margin)
    region = np.zeros((y1 - y0, x1 - x0), np.uint8)
    if not region.size:
        return None
    cv2.fillConvexPoly(region, np.rint(corners - (x0, y0)).astype(np.int32), 1)
    area = rgb[y0:y1, x0:x1]
    inside, outside = region != 0, region == 0
    if not inside.any():
        return None
    fitted = smooth_background(area, outside)
    band = None
    dark_ink = False
    if fitted is not None:
        delta = area.astype(np.int16) - fitted
        light = delta.max(axis=2)
        dark = -delta.min(axis=2)
        light_strength = np.percentile(light[inside], 95)
        dark_strength = np.percentile(dark[inside], 95)
        if dark_strength >= max(18, 1.5 * light_strength):
            # 深色文字用暗笔画定位，避免把字隙里的反向高光纳入稀疏字形。
            response = dark
            band = dense_title_band(dark, inside, height)
            dark_ink = True
        else:
            response = np.maximum(light, dark)
            band = dense_title_band(light, inside, height)
        floor = 4
    else:
        # 复杂背景只取字行的主对比方向，尽量保留其周围的纹理。
        span = max(5, min(65, round(height * 0.75) | 1))
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (span, span))
        light = cv2.morphologyEx(area, cv2.MORPH_TOPHAT, kernel).max(axis=2)
        dark = cv2.morphologyEx(area, cv2.MORPH_BLACKHAT, kernel).max(axis=2)
        # 亮笔画也会在周围产生少量很强的黑帽响应。用中高分位的整体支持
        # 决定字色方向，避免对白色粗标题只抠到阴影和描边。
        quantiles = (65, 75, 85)
        light_support = np.percentile(light[inside], quantiles).mean()
        dark_support = np.percentile(dark[inside], quantiles).mean()
        response = light if light_support >= dark_support else dark
        floor = 8
    noise = np.percentile(response[outside], 80) if outside.any() else 0
    canvas = inside & ~claimed[y0:y1, x0:x1] & (original[y0:y1, x0:x1, 3] > 0)
    if band is not None:
        # 粗标题的投影和描边需要一起擦净。按字形行带补渐变，羽化边缘保留相邻光效。
        feather_width = max(3, min(8, round(height * 0.08)))
        if dark_ink:
            # 深色密排字背后的渐变需要更宽的过渡区，否则整条补底会留下边框。
            band = cv2.dilate(band.astype(np.uint8), np.ones((17, 17), np.uint8)) != 0
            feather_width = max(8, min(24, round(height * 0.34)))
        mask = band & canvas
        edge = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 3)
        feather = edge / feather_width
        # 行带边缘的强笔画也要完全覆盖，只有渐变和弱纹理参与羽化。
        stroke = (response - max(12, 2 * noise)) / 36
        weight = np.clip(np.maximum(feather, stroke), 0, 1)[..., None]
        raw = original[y0:y1, x0:x1, :3]
        # 对齐行带上下方的低频亮度，避免单一渐变在靠近光轨的位置留下暗边。
        rows = np.flatnonzero(band.any(axis=1))
        start, stop = int(rows[0]), int(rows[-1]) + 1
        prior = raw.astype(np.float32) - fitted
        result = fitted.astype(np.float32)
        before = prior[max(0, start - 4):max(1, start)].mean(axis=0)[None]
        after = prior[min(stop, len(prior) - 1):stop + 4].mean(axis=0)[None]
        before = cv2.GaussianBlur(np.clip(before, -32, 32), (0, 0), 11)
        after = cv2.GaussianBlur(np.clip(after, -32, 32), (0, 0), 11)
        t = np.linspace(0, 1, stop - start, dtype=np.float32)[:, None, None]
        if dark_ink:
            result[start:stop] += before * (1 - t) + after * t
        else:
            result[start:stop] += before * (1 - t) ** 2 + after * t ** 2
        repaired = np.rint(weight * result + (1 - weight) * raw).clip(0, 255).astype(np.uint8)
        return TextPatch((int(x0), int(y0), int(x1), int(y1)), mask), repaired
    threshold = max(floor, 1.5 * noise + 1)
    mask = ((response > threshold) & inside).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    keep = np.zeros(count, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= 3
    strokes = keep[labels] | ((mask != 0) & (response > max(17, 2.0 * noise)))
    strokes &= canvas
    pixels = np.count_nonzero(strokes)
    if pixels < 4 or pixels > inside.sum() * 0.79:
        return None
    # 字框很窄时，膨胀的抗锯齿保护区可能占很高比例，仍应保留基础字形。
    expand = max(2, min(8, round(height * 0.08)))
    kernel = np.ones((3, 3), np.uint8)
    mask = (cv2.dilate(strokes.astype(np.uint8), kernel, iterations=expand) != 0) & canvas
    if mask.sum() > inside.sum() * 0.88:
        mask = (cv2.dilate(strokes.astype(np.uint8), kernel) != 0) & canvas
    if fitted is None:
        radius = max(3, min(9, round(height / 8)))
        raw = np.ascontiguousarray(original[y0:y1, x0:x1, :3])
        fitted = cv2.inpaint(raw, mask.astype(np.uint8), radius, cv2.INPAINT_TELEA)
    return TextPatch((int(x0), int(y0), int(x1), int(y1)), mask), fitted


def text_tile(source, background, patch):
    """从原图和实际合成底图反算透明字图，保留装饰字形及字色。"""
    original = np.asarray(source.crop(patch.box), dtype=np.float32)
    base = np.asarray(background.crop(patch.box), dtype=np.float32)
    o, b = original[:, :, :3], base[:, :, :3]
    diff = o - b
    minimum = np.maximum(np.maximum(0, diff) / np.maximum(1, 255 - b),
                         np.maximum(0, -diff) / np.maximum(1, b)).max(axis=2)
    strength = np.abs(diff).max(axis=2) / 255
    alpha = np.ceil(np.maximum(minimum, np.minimum(1, minimum * 1.08 + strength**2)) * 255)
    a = alpha[:, :, None] / 255
    colors = np.rint((o - b * (1 - a)) / np.maximum(1 / 255, a)).clip(0, 255)
    tile = np.concatenate((colors, alpha[:, :, None]), axis=2).astype(np.uint8)
    # 只有已清空的透明像素才需要直接搬回原 RGBA。接近不透明的补底仍按差值提取字形。
    empty = base[:, :, 3] == 0
    tile[empty] = original[empty].astype(np.uint8)
    tile[~patch.mask | (tile[:, :, 3] == 0)] = 0
    return Image.fromarray(tile)
