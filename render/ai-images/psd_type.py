"""把可靠识别的文字写成标准 PSD 文字层，缓存仍采用原始字形。"""

import os
from pathlib import Path

import numpy as np
from PIL import ImageFont
from psd_tools.constants import Tag
from psd_tools.psd import descriptor as desc
from psd_tools.psd import engine_data as engine


def engine_value(value):
    """PSD 的文字引擎使用带类型的字典、字符串和数值。"""
    if isinstance(value, dict):
        result = engine.Dict()
        for key, item in value.items():
            result[key] = engine_value(item)
        return result
    if isinstance(value, list):
        return engine.List([engine_value(item) for item in value])
    if isinstance(value, bool):
        return engine.Bool(value)
    if isinstance(value, int):
        return engine.Integer(value)
    if isinstance(value, float):
        return engine.Float(value)
    return engine.String(value)


def set_editable_type(layer, text, glyph):
    """为原像素预览补写 TySh，供文字工具改字并用估算字体重新排版。"""
    text = text.strip()
    if not text:
        return
    east_asian = any(ord(letter) >= 0x2E80 for letter in text)
    font_name, filename = ("MicrosoftYaHei", "msyh.ttc") if east_asian else ("ArialMT", "arial.ttf")
    windows = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts" / filename
    # 首次打开继续显示缓存的原字形，换字时使用本机/编辑器可匹配的通用字体。
    try:
        font = ImageFont.truetype(str(windows), 100)
    except OSError:
        font = ImageFont.load_default(size=100)
    left, top, right, bottom = font.getbbox(text, anchor="ls")
    size = round(100.0 * glyph.height / max(1, bottom - top), 3)
    scale = glyph.width / max(1.0, (right - left) * size / 100)
    scale = float(max(0.45, min(2.5, scale)))
    ox = layer.left - left * size * scale / 100
    oy = layer.top - top * size / 100
    pixels = np.asarray(glyph)
    limit = np.percentile(pixels[:, :, 3][pixels[:, :, 3] > 0], 80)
    color = np.median(pixels[:, :, :3][pixels[:, :, 3] >= limit], axis=0) / 255

    style = {
        "Font": 0, "FontSize": size, "FauxBold": False, "FauxItalic": False,
        "AutoLeading": True, "HorizontalScale": 1.0, "VerticalScale": 1.0,
        "FillFlag": True, "FillColor": {"Type": 1, "Values": [1.0, *map(float, color)]},
    }
    paragraph = {"DefaultStyleSheet": 0, "Properties": {"Justification": 0}}
    resources = {
        "FontSet": [{"Name": font_name, "Script": 0, "FontType": 1, "Synthetic": 0}],
        "StyleSheetSet": [{"Name": "Normal RGB", "StyleSheetData": style}],
        "ParagraphSheetSet": [{"Name": "Normal RGB", **paragraph}],
        "TheNormalStyleSheet": 0, "TheNormalParagraphSheet": 0,
    }
    line = text + "\r"
    lengths = [len(line.encode("utf-16-be")) // 2]
    shape = {
        "ShapeType": 0, "Procession": 0, "Lines": {"WritingDirection": 0, "Children": []},
        "Cookie": {"Photoshop": {"ShapeType": 0, "PointBase": [0.0, 0.0],
            "Base": {"ShapeType": 0, "TransformPoint0": [1.0, 0.0],
                     "TransformPoint1": [0.0, 1.0], "TransformPoint2": [0.0, 0.0]}}},
    }
    engine_dict = {
        "Editor": {"Text": line},
        "ParagraphRun": {"RunArray": [{"ParagraphSheet": paragraph}], "RunLengthArray": lengths, "IsJoinable": 1},
        "StyleRun": {"RunArray": [{"StyleSheet": {"StyleSheetData": style}}], "RunLengthArray": lengths, "IsJoinable": 2},
        "AntiAlias": 3, "UseFractionalGlyphWidths": True,
        "Rendered": {"Version": 1, "Shapes": {"WritingDirection": 0, "Children": [shape]}},
    }
    data = engine.EngineData()
    for key, value in (("EngineDict", engine_dict), ("ResourceDict", resources), ("DocumentResources", resources)):
        data[key] = engine_value(value)
    bounds = desc.Descriptor(classID=b"Rctn")
    for name, value in zip((b"Left", b"Top ", b"Rght", b"Btom"),
                           (0, top * size / 100, glyph.width / scale, bottom * size / 100), strict=True):
        bounds[name] = desc.UnitFloat(float(value), b"#Pxl")
    body = desc.DescriptorBlock(classID=b"TxLr")
    body[b"Txt "] = desc.String(text + "\0")
    body[b"textGridding"] = desc.Enumerated(b"textGridding", b"None")
    body[b"Ornt"] = desc.Enumerated(b"Ornt", b"Hrzn")
    body[b"AntA"] = desc.Enumerated(b"Annt", b"AnSm")
    body[b"bounds"] = body[b"boundingBox"] = bounds
    body[b"TextIndex"] = desc.Integer(0)
    body[b"EngineData"] = desc.RawData(data.tobytes())
    warp = desc.DescriptorBlock(classID=b"warp")
    warp[b"warpStyle"] = desc.Enumerated(b"warpStyle", b"warpNone")
    for key in (b"warpValue", b"warpPerspective", b"warpPerspectiveOther"):
        warp[key] = desc.Double(0.0)
    warp[b"warpRotate"] = desc.Enumerated(b"Ornt", b"Hrzn")
    layer.tagged_blocks.set_data(Tag.TYPE_TOOL_OBJECT_SETTING, transform=(scale, 0.0, 0.0, 1.0, ox, oy),
                                 text_version=50, text_data=body, warp=warp)
