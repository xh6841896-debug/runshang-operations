"""2026 年公开活动主视觉批注，工作机按横版活动用途选择一例。"""

import csv
from functools import cache
from pathlib import Path
import re
from zlib import crc32


# 先识别活动成品，再按会议目的匹配；产品图、普通照片和竖版海报不套用主屏参考。
_EVENT_ARTWORK = re.compile(r"主视觉|主\s*kv|\bkey[ -]+visual\b|海报|主屏|大屏|背板|(?:舞台|会场)背景", re.I)

# 源页面留给维护者复核。送给模型的只有整理过的设计做法，不传活动旧文案和原图。
_REFERENCES = (
    # 福建省赋能中小企业高质量发展交流对接活动，省工信厅刊发的现场主屏。
    # https://gxt.fujian.gov.cn/zwgk/xw/jxyw/202606/t20260625_7167997.htm
    (
        r"(?:中小)?企业服务月|惠企|政策(?:解读|宣讲|培训|宣贯)|税(?:收|务)合规|高企认定|企业服务",
        "把最醒目的主标题放在中上部，较长的正式活动名用小一级的高对比无衬线字，按语义分行并收成一个窄块。"
        "可给主标题用略有书写感的粗笔画，辅助信息维持规整字形。用简洁的背景托住文字，底部只留低位线条和弱色带。",
    ),
    # 粤港澳大湾区全球招商大会，粤港澳大湾区门户网刊发的现场主屏。
    # https://www.cnbayarea.org.cn/news/topics/2026zsdh/zxdt/content/mpost_1342931.html
    (
        r"招商|投资(?:合作|推介|大会|促进)|营商环境推介|商贸(?:对接|洽谈)|经贸(?:交流|对接|合作)|集中签约",
        "用横向展开的构图和大字距主标题，居中给会名留整块干净底色。"
        "有指定双语时，把译文排作紧邻标题的第二层小字。地域或产业图形集中在底缘两侧，保留中间低位空带以适配讲台遮挡。",
    ),
    # 全国生态日主场活动，国家发展改革委发布的会场横幅。
    # https://www.ndrc.gov.cn/fzggw/wld/zhb/zyhd/202608/t20260817_1407033.html
    (
        r"生态(?:文明|日|保护|论坛)|环保(?:主题|活动|论坛)|绿色(?:低碳|发展|转型)|碳中和|湿地保护",
        "使用清晰、低位的地平线，主题相关的自然地貌只占画面底部约三分之一。"
        "把高对比主标题与较小的主题行放在中上部的平净底色上。用实际主题的自然色做大色面，弱化亮点和装饰线。",
    ),
    # 中国互联网协会发布的“人工智能+”产业生态大会主视觉。
    # https://www.isc.org.cn/article/30664809307303936.html
    (
        r"人工智能|\bai\s*(?:\+|产业|大会|论坛|创新)|大模型|具身智能|算力|智能制造",
        "在标题一侧形成明确的阅读区，把产业主题提炼成另一侧的单个立体几何主体。"
        "用连接线或小尺度图符带出远近层次，压低辅助图形的反差，给标题和主体之间留出空隙。用本次议题决定主图形的轮廓和材质。",
    ),
    # 中国互联网协会发布的中国互联网大会主视觉。
    # https://www.isc.org.cn/article/28683177888051200.html
    (
        r"数字(?:经济|中国|化|技术)|互联网|科技(?:论坛|创新)|产业(?:论坛|峰会)|创新论坛|数据要素|数智化",
        "一侧将会议主题、正式会名和辅助信息排成紧凑的三级字阶，另一侧只保留一个高辨识度的抽象主题形。"
        "让细线或柔光与主形采用同一种几何逻辑，把亮色集中在图形附近，标题区维持清晰的深浅反差。",
    ),
)


# 来源见各类案例原发布者。科技参考只在科技题材或用户要求科技风时启用。
_TECH_CUE = re.compile(r"科技感|科技风|抽象科技|未来感|人工智能|大模型|算力|数据要素|数字经济|智能制造|数智化|(?<![a-z])ai(?![a-z])", re.I)
_PHOTO_CUE = re.compile(r"纪实(?:摄影|照片)|实景(?:图|摄影|照片)|写实(?:摄影|照片)|真实(?:照片|摄影)")
# 华为中国合作伙伴大会 2026 用单一几何结构表现协作，标题放在大块净色区域。
# https://e.huawei.com/cn/news/2026/branding/huawei-china-partner-conference-2026
# PEC 2026 用一组有规则的波形代替实景，文字与波形分层。
# https://www.pec.asia/2026/conference
_TECH_STRUCTURES = (
    (re.compile(r"数据|算力|网络|模型|通信"), "用成组的竖向线段与稀疏节点构成一道起伏的数据波形。线条疏密沿同一轴变化，保留大块干净的标题区。"),
    (re.compile(r"制造|能源|装备|芯片|工业"), "以错位咬合的哑光几何模块表现工序或能量传递，主结构由面与留缝构成，前后层靠明暗区分。"),
    (re.compile(r"合作|协同|连接|生态|对接"), "用两到三片薄面沿同一中心朝向彼此合拢，围出清晰的开放几何轮廓。交叠处可透色，净色标题区保留明显边界。"),
)
# 数智体样张用于区分科技字的字重和字面，GDC 获奖字体「定风波」提供方折与内白的观察样例。
# https://developer.aliyun.com/article/1248345
# https://www.gdcaward.com/gdc-show-584.html?lang=cn
_TECH_TITLE = (
    "a flat medium-weight geometric sans-serif headline with slightly narrow proportions and roomy inner counters. "
    "Keep strokes visibly slim, with a level baseline and a small, deliberate gap between glyphs. "
    "Shallow diagonal cuts may edge a few outer stroke terminals"
)
_FORMAL_TITLE = (
    "a flat medium-to-semibold humanist sans-serif headline with balanced character width, "
    "open counters, even spacing and a common baseline; choose a single solid high-contrast color"
)
_EXPLICIT_TYPE = re.compile(
    r"宋体|楷体|隶书|书法|手写|圆体|像素字|衬线|立体字|镂空字|粗体|粗黑|特粗|加粗|细体|窄体|等宽"
    r"|字体|字距|字重|字宽|字形|字样|艺术字|书写感",
    re.I,
)


def technology_reference(brief):
    """在抽象科技方向中只选一个与题意相符的主体，保留用户要求的写实表现。"""
    if not _EVENT_ARTWORK.search(brief) or not _TECH_CUE.search(brief) or _PHOTO_CUE.search(brief):
        return None
    return next((notes for topic, notes in _TECH_STRUCTURES if topic.search(brief)),
                "用一组有统一曲率的错层弧片形成单一焦点。让面、细线和柔光沿同一个运动方向，保留标题净区。")


# 科技展会或明确要求丰富层次的活动可以把多个元素组织进同一个空间。
_LAYERED_CUE = re.compile(
    r"层次(?:感)?(?:再|更)?丰富|丰富的(?:画面|层次|元素)|(?:多层次|多景深|多层构图|丰富层次|画面丰富|元素丰富|十几[层组个])"
    r"|(?:1[0-9]|十[一二三四五六七八九])\s*(?:层|[组个](?:元素|图形|视觉元素))"
)
_MINIMAL_CUE = re.compile(r"(?<!不)(?<!不要)(?<!别)(?:极简|简约构图|只留一个主体|只保留一个元素|不加其他元素)")
_LARGE_EVENT_CUE = re.compile(r"博览会|文化节|艺术节|动漫节|设计周|文旅节|文创展|嘉年华|新春活动")


def layered_composition(brief, approved_plan=""):
    """给层次丰富的 KV 设定空间分工，已确认的极简需求优先。"""
    # 只改了色彩或字形时，原需求的构图密度继续适用。
    layout_brief = approved_plan if _LAYERED_CUE.search(approved_plan) or _MINIMAL_CUE.search(approved_plan) else brief
    if not _EVENT_ARTWORK.search(brief) or _MINIMAL_CUE.search(layout_brief):
        return None
    if not (_LAYERED_CUE.search(layout_brief) or technology_reference(brief) or _LARGE_EVENT_CUE.search(brief)):
        return None
    return {
        "visual_elements": "12–16 individually distinguishable graphic elements, grouped by depth; typography is separate",
        "foreground": "3 or 4 visually different near-camera elements distributed across both lower corners; let one be clipped by the edge",
        "midground": "one dominant silhouette around a third of the artwork and at least two related structures with visible air gaps, including a supporting group across the canvas",
        "background": "3 or 4 quieter far-field forms at different scales. A faint extension toward an upper edge can balance stronger graphics below where the brief allows it",
        "connection_details": "3 or 4 visible accents or connectors, including a visual path linking near and far groups and a second restrained accent at the composition edges",
        "readability": "reserve a compact quiet title field and distribute the other groups around the canvas. Describe which forms overlap and which are separate",
    }


def headline_reference(brief):
    """对活动主视觉给出字形参考，用户指定的字体与排版属性优先。"""
    if not _EVENT_ARTWORK.search(brief) or _EXPLICIT_TYPE.search(brief):
        return None
    if technology_reference(brief):
        return _TECH_TITLE
    if any(re.search(keywords, brief, re.I) for keywords, _ in _REFERENCES):
        return _FORMAL_TITLE
    return None


# 按需求里明确写出的设计要素选案例。候选的原始活动名和链接从不交给成图模型。
_FEATURE_CUES = {
    "grid": r"网格|栅格|对齐|分栏|信息层级|双语|排版",
    "line": r"线框|细线|线稿|线条|轮廓线|波形|点阵|节点|线路|光轨",
    "form": r"几何|抽象|模块|弧形|圆环|折面|切面|立体图形|晶体",
    "type": r"字体|字形|字距|字宽|字重|标题字|展示字|宋体|楷体|黑体|笔画",
    "depth": r"磨砂|玻璃|半透|透明材质|叠层|叠加|透视|前景|中景|远景|纵深|层次感|错位",
    "color": r"配色|撞色|色块|渐变|同色系|冷暖对比",
    "motion": r"动势|流线|流动|动效|能量流|聚拢|围合|收拢|丝带|彩带",
    "culture": r"非遗|书法|人文|文化节|传统文化|书香",
    "formal": r"正式会务|政企(?:风|调性|活动)|远距离|留白|净区",
}


# 同类形体中优先贴合用户点名的材质或笔画做法，避免只按大类命中相反的例子。
_DETAIL_CUES = (
    r"半透|透明|磨砂|玻璃",
    r"金属|受光|反射|高光",
    r"晶体|主峰|峰群",
    r"丝带|彩带|色带",
    r"细线|线稿|线框|轮廓线",
    r"波形|起伏|数据波",
    r"圆环|弧形|弧线|环形|曲率",
    r"模块|网格|栅格",
    r"字距|间距|字腔|内白|字面",
    r"远距离|远看|远读|可读性",
)


@cache
def _reviewed_cases():
    """随工作机读取已批注案例，缓存本地资料，生成过程无需请求案例网站。"""
    path = Path(__file__).with_name("event_visual_cases.csv")
    with path.open(encoding="utf-8", newline="") as stream:
        return tuple((frozenset(row["features"].split()), row["notes"]) for row in csv.DictReader(stream))


def reviewed_reference(brief):
    """按命中的明确特征数选一条图面经验，同分按同一需求稳定选取。"""
    if not _EVENT_ARTWORK.search(brief):
        return None
    requested = {feature for feature, cue in _FEATURE_CUES.items() if re.search(cue, brief)}
    if not requested:
        return None
    details = [cue for cue in _DETAIL_CUES if re.search(cue, brief)]
    seed = crc32(brief.encode("utf-8"))
    matches = ((sum(bool(re.search(cue, notes)) for cue in details), len(requested & features),
                crc32(notes.encode("utf-8"), seed), notes)
               for features, notes in _reviewed_cases() if requested & features)
    selected = max(matches, default=None)
    return selected[3] if selected else None


def event_reference(brief, dimensions):
    """已知用途才匹配。政企活动的实际办会目的优先于技术题材。"""
    width, height = dimensions
    if width <= height or not _EVENT_ARTWORK.search(brief):
        return None
    return next((notes for keywords, notes in _REFERENCES if re.search(keywords, brief, re.I)), None)
