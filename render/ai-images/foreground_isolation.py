"""识别可信的紧凑主体，阻止原图修色时将轮廓写回底层。"""

import cv2
import numpy as np
from PIL import Image


def picture_layers(layers, protected_labels):
    """合并缺少可见轮廓的弱层，并把同层内各自成形的物体分开导出。"""
    packed = []
    for index, layer in enumerate(layers):
        label = protected_labels.get(index)
        parts = separated_parts(layer) if index and label != "细线元素" else []
        if not packed or layer.getbbox():
            if packed and (not label or parts) and not packed[-1][1] and weak_layer(layer):
                # 弱层仍可能参与调色，合回下面一层保留其视觉贡献。
                packed[-1][2].alpha_composite(layer)
            else:
                packed.append((index + 1, "其余图像" if parts else label, layer, (0, 0)))
        # 残余图像和独立元素不共享像素，顺序不影响原图合成。
        for number, (part, origin) in enumerate(parts, start=1):
            packed.append((index + 1, f"独立元素 {number}", part, origin))
    return packed


def weak_layer(layer):
    """很弱的 Alpha 只用于合并判断，保留局部尺寸小但轮廓明确的对象。"""
    histogram = layer.getchannel("A").histogram()
    area = layer.width * layer.height
    return (not any(histogram[128:]) and sum(histogram[32:]) <= area * 0.001
            and sum(i * n for i, n in enumerate(histogram)) <= area * 2)


def component_masks(values):
    """只有彼此分离且包含实质像素的轮廓才进入拆分，连续光雾留在原层。"""
    _, labels, stats, _ = cv2.connectedComponentsWithStats((values >= 48).astype(np.uint8))
    masks = []
    for component, (_, _, width, height, size) in enumerate(stats[1:], start=1):
        if min(width, height) >= 8 and max(64, 0.001 * values.size) <= size <= 0.42 * values.size:
            mask = labels == component
            # 小亮点或半透明雾光无足够实体像素，留作原层的一部分。
            if np.count_nonzero((values >= 128) & mask) >= size * 0.2:
                masks.append(mask)
    kernel = np.ones((5, 5), np.uint8)
    return [cv2.dilate(mask.astype(np.uint8), kernel) & ((labels == 0) | mask) for mask in masks] if len(masks) > 1 else []


def separated_parts(layer):
    """按透明轮廓切开物体的原像素，给每个元素保留原来的画布坐标。"""
    alpha = layer.getchannel("A")
    alpha.thumbnail((640, 640), Image.Resampling.BOX)
    parts = []
    for edges in component_masks(np.asarray(alpha)):
        matte = Image.fromarray(edges * 255).resize(layer.size, Image.Resampling.NEAREST)
        box = matte.getbbox()
        matte = matte.crop(box)
        item = layer.crop(box)
        item.paste((0, 0, 0, 0), mask=matte.point(lambda value: 255 - value))
        # 每个原像素只归到一个图层，同开时合成与原层一致。
        layer.paste((0, 0, 0, 0), box, matte)
        parts.append((item, box[:2]))
    return parts


def element_regions(layers, source):
    """从 Qwen 的透明度中保护明确的主体和细线，保持其他复杂区域的原有拆分。"""
    regions = []
    size = source.size
    occupied = np.zeros(size[::-1], dtype=bool)
    foreground = np.zeros_like(np.asarray(layers[-1].getchannel("A")))
    for index in range(len(layers) - 1, 0, -1):
        alpha = np.asarray(layers[index].getchannel("A"))
        mask, label = isolated_element(alpha)
        if label != "细线元素" and (components := component_masks(alpha)):
            # 用模型给出的真实间隔保护多个物体，避免重建时把它们的颜色写进下面的层。
            mask, label = np.maximum.reduce(components), "主体"
        if mask is not None:
            # 更前方的有效元素覆盖了本层时，保持原有遮挡顺序。
            weight = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.5)
            weight[foreground > 110] = 0
            weight = cv2.resize(weight, size, interpolation=cv2.INTER_LINEAR)
            weight[occupied | (weight < 0.012)] = 0
            underpaint = None
            if label == "细线元素":
                weight, underpaint = clean_line(source, weight, alpha.shape[::-1])
            elif index == 1 and label == "主体":
                underpaint = flat_background_repair(source, layers[0], weight)
            if np.any(weight):
                occupied |= weight > 0
                regions.append((index, weight, label, underpaint))
        foreground = np.maximum(foreground, alpha)
    return regions


def isolated_element(alpha):
    """对不透明的紧凑物件与独立薄线采用不同的连通面积判据。"""
    height, width = alpha.shape
    total = height * width
    for threshold, label in ((190, "主体"), (26, "细线元素")):
        count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha >= threshold).astype(np.uint8))
        if count <= 1:
            continue
        winner = 1 + int(stats[1:, cv2.CC_STAT_AREA].argmax())
        x, y, w, h, area = map(int, stats[winner])
        if not (x > 2 and y > 2 and x + w < width - 2 and y + h < height - 2):
            continue
        fill = area / (w * h)
        if threshold == 190 and not (0.004 * total <= area <= 0.42 * total
                                    and fill >= 0.32 and w <= width * 0.82 and h <= height * 0.87):
            continue
        if threshold == 26 and not (0.008 * total <= area <= 0.17 * total and fill <= 0.22
                                   and w >= width * 0.10 and h >= height * 0.10):
            continue
        core = (labels == winner).astype(np.uint8)
        # 轮廓和引脚通常比模型的不透明核心更细，保留临近的弱透明边缘。
        span = max(3, min(13, round(min(w, h) * 0.05) | 1))
        halo = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (span, span)))
        soft = core | (halo & (alpha >= (28 if threshold == 190 else 12)))
        return cv2.dilate(soft, np.ones((5, 5), dtype=np.uint8)), label
    return None, None


def flat_background_repair(source, base, weight):
    """仅当周边底色稳定且模型底图重复了主体颜色时，重建被污染的底色。"""
    core = weight >= 0.9
    if not np.any(core):
        return None
    footprint = (weight > 0).astype(np.uint8)
    ring = cv2.dilate(footprint, np.ones((7, 7), np.uint8)) > footprint
    rgba = np.asarray(source)
    samples = rgba[ring & (rgba[:, :, 3] == 255), :3]
    if len(samples) < 24:
        return None
    background = np.median(samples, axis=0)
    if np.max(np.abs(samples - background)) > 4:
        return None
    # 只处理模型底图中仍像前景的像素，保留模型已经补好的遮挡细节。
    original = rgba[core, :3].astype(np.int16)
    bottom = np.asarray(base.resize(source.size, Image.Resampling.BICUBIC)).copy()
    guessed = bottom[core, :3].astype(np.int16)
    distinct = np.max(np.abs(original - background), axis=1) > 24
    duplicated = np.max(np.abs(original - guessed), axis=1) <= 8
    if np.count_nonzero(distinct & duplicated) < max(16, np.count_nonzero(distinct) * 0.6):
        return None
    rgb = bottom[:, :, :3].copy()
    duplicate = np.max(np.abs(rgba[:, :, :3].astype(np.int16) - rgb), axis=2) <= 8
    rgb[(footprint > 0) & duplicate] = np.rint(background).astype(np.uint8)
    return rgb


def clean_line(source, hint, detection_size):
    """细线边缘从原图局部补齐，避免把整块半透明底色误当成线条的一部分。"""
    reduced = np.asarray(source.convert("RGB").resize(detection_size, Image.Resampling.LANCZOS))
    gray = cv2.cvtColor(reduced, cv2.COLOR_RGB2GRAY)
    contrast = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT,
                               cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    edges = cv2.dilate((contrast >= 7).astype(np.uint8), np.ones((5, 5), np.uint8))
    edges = cv2.resize(edges, source.size, interpolation=cv2.INTER_NEAREST)
    mask = (hint >= 0.12) & (edges > 0) & (np.asarray(source.getchannel("A")) == 255)
    weight = mask.astype(np.float32)
    if not np.any(mask):
        return weight, None
    rgb = np.ascontiguousarray(source.convert("RGB"))
    radius = max(3, min(12, round(max(source.size) / 480)))
    clean = cv2.inpaint(rgb, mask.astype(np.uint8), radius, cv2.INPAINT_TELEA)
    return weight, clean


def restore_subjects(planes, model_planes, original, regions, top):
    """在受保护区域使用模型补绘的底层，再由主体单独承担原图的颜色差。"""
    for index, weight, _label, underpaint in regions:
        mix = weight[top:top + planes.shape[1]]
        selected = (mix > 0) & (original[:, :, 3] >= 1)
        if not selected.any():
            continue
        corrected = planes[:, selected]
        guessed = model_planes[:, selected]
        fade = mix[selected, None]
        lower = corrected[:index] * (1 - fade) + guessed[:index] * fade
        if underpaint is not None:
            lower[:] = 0
            lower[0, :, :3] = underpaint[top:top + planes.shape[1]][selected] / 255
        lower[0, :, 3] = 1.0
        back = lower[0, :, :3].copy()
        for item in lower[1:]:
            back = item[:, :3] * item[:, 3:4] + back * (1 - item[:, 3:4])
        target = original[selected, :3]
        difference = target - back
        minimum = np.maximum(np.maximum(difference, 0) / np.maximum(1 - back, 1e-6),
                             np.maximum(-difference, 0) / np.maximum(back, 1e-6)).max(axis=1)
        # 向上量化透明度，保证写入 8 位后仍能在底图上恢复原图颜色。
        opacity = np.ceil(np.maximum(minimum, guessed[index, :, 3] * fade[:, 0]).clip(0, 1) * 255) / 255
        color = (target - (1 - opacity[:, None]) * back) / np.maximum(opacity[:, None], 1e-6)
        corrected[:index] = lower
        corrected[index, :, :3] = color.clip(0, 1)
        corrected[index, :, 3] = opacity
        corrected[index + 1:] = 0
        planes[:, selected] = corrected
