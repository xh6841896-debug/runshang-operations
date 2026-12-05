"""验证画面说明、员工指定文字和模型猜出的文字之间的边界。"""

import json
import re
import unittest

from event_visual_references import _reviewed_cases
from image_ops import QWEN_IMAGE_21, ImageOptionError
from prompt_plan import KEY_VISUAL_SYSTEM, QWEN_PLAN_SYSTEM, plan_request, plan_system, prepare_plan


class PromptPlanTest(unittest.TestCase):
    def test_named_event_title_is_used_on_the_conference_visual_in_both_models(self):
        # 直接命名活动就能生成会务方案，标题进入确认框，自动扩写不可添加日期或标语。
        brief = "帮我做一张「企业服务月」的活动主视觉。"
        model = {"draft": "深蓝会务底图，标题居中偏上，简洁的服务连接线沿下方展开",
                 "visual": "A navy conference key visual with a quiet upper title area.",
                 "visible_text": ["11 月 28 日", "一起向未来"],
                 "typography": {"企业服务月": "Broad white sans-serif glyphs centered in the upper middle."}}
        # 参考案例的旧标题只作为批注传给改写模型，即使模型复述也不能上屏。
        notes = "往届标题「旧活动」，参考左侧对齐"
        model["visible_text"].append("旧活动")
        for renderer, system in (("H3", KEY_VISUAL_SYSTEM), (QWEN_IMAGE_21, QWEN_PLAN_SYSTEM)):
            with self.subTest(renderer=renderer):
                job = {"kind": "GENERATE", "prompt": brief,
                       "options": {"model": renderer, "planOnly": True, "referenceNotes": notes}}
                self.assertEqual(plan_system(job), system)
                self.assertIn("formal conference main screen", system)
                request = json.loads(plan_request(job, (2752, 1536)))
                self.assertEqual(request["copy_to_render"], ["企业服务月"])
                self.assertEqual(request["reference_notes"], notes)
                _, copy, image = prepare_plan(json.dumps(model, ensure_ascii=False), job)
                self.assertEqual(copy, "企业服务月")
                self.assertIn('"企业服务月"', image)
                self.assertNotIn("11 月 28 日", image)
                self.assertNotIn("一起向未来", image)
                self.assertNotIn("旧活动", image)

                job["prompt"] = brief + "主标题写「服务与你同行」。"
                self.assertEqual(json.loads(plan_request(job, (2752, 1536)))["copy_to_render"], ["服务与你同行"])
                job["prompt"] = brief + "不要加字。"
                self.assertEqual(prepare_plan(json.dumps(model, ensure_ascii=False), job)[1], "")

    def test_horizontal_event_plans_receive_the_matching_design_notes(self):
        # 公共案例按实际办会目标选取。普通图片、参考图改图和竖版画幅不套用舞台布局。
        samples = {
            "企业服务月": "较长的正式活动名",
            "人工智能产业招商大会": "地域或产业图形",
            "绿色低碳论坛": "低位的地平线",
            "人工智能产业生态大会": "单个立体几何主体",
            "数字经济论坛": "三级字阶",
        }
        for model in ("H3", QWEN_IMAGE_21):
            for title, cue in samples.items():
                with self.subTest(model=model, title=title):
                    job = {"kind": "GENERATE", "prompt": f"为「{title}」做一张活动主视觉。",
                           "options": {"model": model, "referenceNotes": "用我们定稿的橙色标题"}}
                    request = json.loads(plan_request(job, (2752, 1536)))
                    self.assertIn(cue, request["matched_case"])
                    self.assertEqual(request["reference_notes"], "用我们定稿的橙色标题")
                    self.assertEqual(request["copy_to_render"], [title])
                    self.assertNotIn("https://", request["matched_case"])
        for kind, brief, size in (
                ("GENERATE", "一张戴帽子的小狗照片", (2752, 1536)),
                ("GENERATE", "画一台人工智能机器人", (2752, 1536)),
                ("GENERATE", "企业服务月竖版主视觉", (1536, 2752)),
                ("EDIT", "把招商大会主视觉的标题改成白色", (2752, 1536))):
            with self.subTest(kind=kind, brief=brief):
                request = json.loads(plan_request({"kind": kind, "prompt": brief}, size))
                self.assertNotIn("matched_case", request)
                self.assertNotIn("reviewed_case", request)

    def test_technology_motif_and_display_type_are_independent_of_event_references(self):
        # 惠企会也可以用抽象科技方向，手写字体和写实照片的明确要求优先。
        job = {"kind": "GENERATE", "prompt": "给「企业服务月」做一张主视觉，采用抽象科技感和数据波形。",
               "options": {"model": QWEN_IMAGE_21}}
        request = json.loads(plan_request(job, (2752, 1536)))
        self.assertIn("竖向线段", request["technology_reference"])
        self.assertGreaterEqual(len(_reviewed_cases()), 100)
        self.assertIn("波形", request["reviewed_case"])
        glass = json.loads(plan_request({**job, "prompt": "智造论坛主视觉，抽象科技感，做半透几何模块。"}, (2752, 1536)))
        self.assertRegex(glass["reviewed_case"], re.compile(r"半透|透明|磨砂|玻璃"))
        self.assertNotIn("https://", request["reviewed_case"])
        self.assertEqual(request, json.loads(plan_request(job, (2752, 1536))))
        self.assertIn("slightly narrow proportions", request["headline_reference"])
        self.assertEqual(request["copy_to_render"], ["企业服务月"])
        response = json.dumps({"draft": "抽象线条",
                               "visual": "Thin vertical lines form a wave. The headline uses extra-bold glyphs.",
                               "visible_text": [], "typography": {}})
        final = prepare_plan(response, job)[2]
        self.assertIn("roomy inner counters", final)
        self.assertNotIn("extra-bold", final)
        self.assertIn("智造向新", json.loads(plan_request(
            {**job, "prompt": "为「智造向新」制作一张活动主视觉。"}, (2752, 1536)))["copy_to_render"])
        job["prompt"] += "主标题用宋体，画面采用真实摄影。"
        request = json.loads(plan_request(job, (2752, 1536)))
        self.assertNotIn("technology_reference", request)
        self.assertNotIn("headline_reference", request)
        self.assertIn("extra-bold", prepare_plan(response, job)[2])
        job["prompt"] = "给「企业服务月」做一张科技风主视觉，主标题用特粗黑色字。"
        self.assertNotIn("headline_reference", json.loads(plan_request(job, (2752, 1536))))

    def test_event_depth_is_given_separate_space_from_exact_text(self):
        # 科技活动默认有四个空间分工；简洁政策宣讲、普通生图和已确认的极简方案维持简洁。
        launch = {"kind": "GENERATE", "prompt": "为「智造向新」做一张活动主视觉，用于智能制造论坛。",
                  "options": {"model": QWEN_IMAGE_21}}
        request = json.loads(plan_request(launch, (2752, 1536)))
        self.assertEqual(set(request["layered_composition"]), {
            "visual_elements", "foreground", "midground", "background", "connection_details", "readability",
        })
        self.assertEqual(request["copy_to_render"], ["智造向新"])
        for brief, layered in (
                ("企业服务月政策宣讲主视觉，想要十几组元素和丰富层次。", True),
                ("浦东文化艺术节主视觉", True),
                ("智能制造活动主视觉，极简构图，只留一个主体。", False),
                ("企业服务月政策宣讲主视觉", False),
                ("一张有前景与远景的普通街头照片", False)):
            with self.subTest(brief=brief):
                data = json.loads(plan_request({**launch, "prompt": brief}, (2752, 1536)))
                self.assertEqual("layered_composition" in data, layered)
        launch["options"]["approvedPlan"] = "极简构图，保留纯色底和一个小图形"
        self.assertNotIn("layered_composition", json.loads(plan_request(launch, (2752, 1536))))
        launch["options"]["approvedPlan"] = "标题改成暖红色"
        launch["prompt"] = "企业服务月政策宣讲主视觉，要十几组元素。"
        self.assertIn("layered_composition", json.loads(plan_request(launch, (2752, 1536))))

    def test_malformed_final_typography_does_not_discard_a_complete_layered_plan(self):
        # 官方增强模型实机可能在最后的字形字典误用逗号，前面的成图说明仍可使用。
        job = {"kind": "GENERATE", "prompt": "为「智造向新」做一张活动主视觉，用于智能制造论坛。",
               "options": {"model": QWEN_IMAGE_21}}
        raw = (
            '{"draft":"前景有弧环","visual":"A cropped arc enters from the lower edge.",'
            '"visible_text":["旧活动"],"typography":{"智造向新：","无效字形字段"}}'
        )
        draft, copy, prompt = prepare_plan(raw, job)
        self.assertEqual((draft, copy), ("前景有弧环", "智造向新"))
        self.assertIn("A cropped arc", prompt)
        self.assertIn("medium-weight geometric", prompt)
        self.assertNotIn("旧活动", prompt)

    def test_plan_survives_a_second_typography_object_from_the_enhancer(self):
        # 实机有时把排版附在完整方案之后，确认文案仍来自员工输入。
        job = {"kind": "GENERATE", "prompt": "主视觉，主标题：企业服务月。",
               "options": {"model": QWEN_IMAGE_21}}
        raw = ('{"draft":"上缘用淡线框","visual":"A fine arc runs along the upper edge.","visible_text":[]}\n'
               '{"typography":["untrusted copy"]}')
        draft, copy, prompt = prepare_plan(raw, job)
        self.assertEqual((draft, copy), ("上缘用淡线框", "企业服务月"))
        self.assertIn("upper edge", prompt)
        self.assertNotIn("untrusted copy", prompt)

    def test_qwen_short_title_does_not_gain_a_spurious_second_row(self):
        # 实机曾因改写里的第二行指令生成乱码，显式指定分行仍然优先。
        job = {"kind": "GENERATE", "prompt": "主视觉，主标题是「企业服务月」。", "options": {"model": QWEN_IMAGE_21}}
        result = json.dumps({"draft": "深蓝背景", "visual": "The heading has two rows. City linework on the right.",
                             "visible_text": ["企业服务月"], "typography": {"企业服务月": "Bold white on two rows."}})
        _, copy, prompt = prepare_plan(result, job)
        self.assertEqual(copy, "企业服务月")
        self.assertNotIn("two rows", prompt)
        self.assertIn('one line only, reading exactly "企业服务月"', prompt)
        self.assertIn("City linework", prompt)
        job["prompt"] += "题目排两行。"
        self.assertIn("two rows", prepare_plan(result, job)[2])

    def test_qwen_theme_and_style_quotes_are_design_context(self):
        # 预览和正式生成使用同一份上屏清单，主题及引号内的风格词不能自动排入图片。
        job = {"kind": "GENERATE", "prompt": "主视觉，主题是「青年 AI 创新」。风格为「纸雕剧场；标题：纸艺」。",
               "options": {"model": QWEN_IMAGE_21, "planOnly": True}}
        self.assertEqual(plan_system(job), QWEN_PLAN_SYSTEM)
        request = json.loads(plan_request(job, (2752, 1536)))
        self.assertEqual(request["copy_to_render"], [])
        self.assertEqual(request["canvas"], "horizontal, 2752 pixels wide and 1536 pixels high")
        proposed = {"draft": "前景纸张印有随机字母，中景投影形成层次",
                    "visual": "A paper stage surrounded by binary code. The sign has 「样例」.",
                    "visible_text": ["青年 AI 创新", "纸雕剧场", "11 月 25 日"]}
        draft, copy, prompt = prepare_plan(json.dumps(proposed, ensure_ascii=False), job)
        self.assertIn("前景纸张印有抽象几何纹样", draft)
        self.assertEqual(copy, "")
        for unwanted in ("青年 AI 创新", "纸雕剧场", "11 月 25 日", "样例", "binary code"):
            self.assertNotIn(unwanted, prompt)
        self.assertIn("surrounded by abstract geometric marks", prompt)
        self.assertIn("unlettered", prompt)
        self.assertIn("copy area is reserved", prompt)
        self.assertEqual(plan_system({**job, "options": {}}), KEY_VISUAL_SYSTEM)

    def test_qwen_explicit_copy_uses_exact_text_and_individual_lettering(self):
        # 即使改写模型漏掉日期或自己建议标语，真实文字也由明确声明的原文决定。
        job = {"kind": "GENERATE", "options": {"model": QWEN_IMAGE_21, "optimizePrompt": True},
               "prompt": "主视觉，主题是纸艺。标题写「向新而行，2026！」，日期：2026年12月8日，"
                         "地点：福建·福州。不要印上「测试版」。"}
        expected = ["向新而行，2026！", "2026年12月8日", "福建·福州"]
        model = {"draft": "左上宽字与下方小字形成层次", "visual": "A red paper pavilion in the center.",
                 "visible_text": ["向新而行，2026！", "下周见"],
                 "typography": {"向新而行，2026！": "The wide ivory headline anchors the upper left",
                                "福建·福州": "The small caption sits in the bottom right",
                                "下周见": "The red sticker"}}
        self.assertEqual(json.loads(plan_request(job, (2752, 1536)))["copy_to_render"], expected)
        _, copy, prompt = prepare_plan(json.dumps(model, ensure_ascii=False), job)
        self.assertEqual(copy.splitlines(), expected)
        self.assertIn('The wide ivory headline anchors the upper left. That line reads "向新而行，2026！".', prompt)
        self.assertIn('reads "2026年12月8日".', prompt)
        self.assertIn('The small caption sits in the bottom right. That line reads "福建·福州".', prompt)
        self.assertNotIn("下周见", prompt)
        self.assertNotIn("The red sticker", prompt)

        job["options"].update(approvedPlan="左上预留标题区，画面无字", approvedCopy="")
        self.assertEqual(json.loads(plan_request(job, (2752, 1536)))["copy_to_render"], [])
        _, copy, prompt = prepare_plan(json.dumps(model, ensure_ascii=False), job)
        self.assertEqual(copy, "")
        self.assertNotIn(expected[0], prompt)

    def test_long_event_copy_has_distinct_roles_and_keeps_approved_edits(self):
        # 允许先写日期再补标题，设计时仍按标题、分会信息、时间地点组织。
        title = "福建省中小企业数智转型与产业协同发展大会"
        subtitle = "政策解读与供需对接专场"
        job = {
            "kind": "GENERATE", "options": {"model": QWEN_IMAGE_21},
            "prompt": f"横版活动主视觉\n活动日期：2026年12月18日\n举办地点：福建·福州\n副标题：{subtitle}\n"
                      f"主标题：{title}\n协办单位：中小企业服务中心",
        }
        request = json.loads(plan_request(job, (2752, 1536)))
        self.assertEqual(request["copy_to_render"],
                         [title, subtitle, "2026年12月18日", "福建·福州", "中小企业服务中心"])
        self.assertEqual(list(request["copy_roles"].values()), ["headline", "subtitle", "date", "venue", "organizer"])
        raw = json.dumps({"draft": "由上至下分三个字号", "visual": "A navy industrial scene.",
                          "visible_text": ["供应商名单"], "typography": {}})
        _, copy, prompt = prepare_plan(raw, job)
        self.assertEqual(copy.splitlines(), request["copy_to_render"])
        self.assertIn(f'The smaller subtitle immediately below the headline reads "{subtitle}"', prompt)
        self.assertIn('The event date in the compact details group reads "2026年12月18日"', prompt)
        self.assertIn('The venue in the same compact details group reads "福建·福州"', prompt)
        self.assertNotIn("供应商名单", prompt)
        job["options"].update(approvedPlan="标题和副标题用两级字号", approvedCopy=copy.replace("18日", "19日"))
        amended = json.loads(plan_request(job, (2752, 1536)))
        self.assertEqual(amended["copy_roles"]["2026年12月19日"], "date")

    def test_style_words_and_invented_facts_are_not_rendered(self):
        model = {"draft": "深蓝底色，左侧留白", "visual": 'A navy scene with "sample text" in the margin.',
                 "visible_text": ["企业服务月", "深蓝背景", "高级感", "11 月 28 日"]}
        job = {"prompt": "主题是企业服务月。风格为“高级感”，深蓝背景，左侧留白。"}
        draft, copy, image = prepare_plan(json.dumps(model,ensure_ascii=False), job)
        self.assertEqual(draft, "深蓝底色，左侧留白")
        self.assertEqual(copy, "企业服务月")
        self.assertIn('"企业服务月"', image)
        self.assertNotIn("sample text", image)
        self.assertNotIn("11 月 28 日", image)

    def test_explicit_title_is_preserved_even_when_the_model_omits_it(self):
        model = '{"draft":"左侧留白","visual":"A navy poster. The bottom has no visible text.","visible_text":[]}'
        _, copy, image = prepare_plan(model, {"prompt": "主题是企业服务月。深蓝背景，左侧留白。"})
        self.assertEqual(copy, "企业服务月")
        self.assertIn('"企业服务月"', image)
        self.assertNotIn("no visible text", image)
        _, copy, image = prepare_plan(model, {"prompt": "标题是“《企业服务月，一起出发！》”。"})
        self.assertEqual(copy, "《企业服务月，一起出发！》")
        _, copy, image = prepare_plan(model, {"prompt": "主题是企业服务月。只要背景，不要文字。"})
        self.assertEqual(copy, "")
        self.assertNotIn("企业服务月", image)

    def test_approved_copy_is_kept_in_order_and_can_be_empty(self):
        model = '{"draft":"中间留标题区","visual":"A centered layout.","visible_text":["企业服务月"]}'
        job = {"prompt": "主题是企业服务月", "options": {"approvedPlan": "标题在中间", "approvedCopy": "企业服务月\n11 月 25 日"}}
        _, copy, image = prepare_plan(model, job)
        self.assertEqual(copy, "企业服务月\n11 月 25 日")
        self.assertIn('"企业服务月", "11 月 25 日"', image)
        job["options"]["approvedCopy"] = ""
        _, copy, image = prepare_plan(model, job)
        self.assertEqual(copy, "")
        self.assertIn("unlettered", image)
        self.assertNotIn("企业服务月", image)

    def test_typography_is_matched_to_exact_approved_copy(self):
        # 模型猜出的文字或字形示例不能混入实际排版，已确认的两行分别应用设计。
        model = {
            "draft": "竖向标题‘城市奇遇节’搭配右下的小字",
            "visual": "A layered paper city.",
            "visible_text": ["原主题", "额外日期"],
            "typography": {
                "今晚出发": 'Small rounded characters in the lower right. ‘例字’',
                "城市奇遇节": "Tall angular brush shapes stacked in the upper left.",
                "额外日期": "Tiny serif letters in the upper right.",
            },
        }
        job = {"prompt": "主视觉，主题是原主题。",
               "options": {"approvedPlan": "标题在左上，副标题在右下", "approvedCopy": "城市奇遇节\n今晚出发"}}
        draft, copy, english = prepare_plan(json.dumps(model,ensure_ascii=False), job)
        self.assertEqual(draft, "竖向标题搭配右下的小字")
        self.assertEqual(copy, "城市奇遇节\n今晚出发")
        self.assertIn('"城市奇遇节" — Tall angular brush shapes stacked in the upper left.', english)
        self.assertIn('"今晚出发" — Small rounded characters in the lower right.', english)
        self.assertNotIn("额外日期", english)
        self.assertNotIn("例字", english)
        self.assertNotIn("Tiny serif", english)

        job["options"]["approvedCopy"] = ""
        _, copy, english = prepare_plan(json.dumps(model,ensure_ascii=False), job)
        self.assertEqual(copy, "")
        self.assertNotIn("rounded characters", english)

    def test_invalid_structure_is_a_prompt_specific_failure(self):
        with self.assertRaisesRegex(ImageOptionError, "PROMPT_OPTIMIZATION_FAILED"):
            prepare_plan('{"draft":"深蓝海报","visual":"A navy poster","visible_text":"文字"}', {"prompt": "海报"})


if __name__ == "__main__":
    unittest.main()
