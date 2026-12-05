# AI 生图与分层

内部员工从左侧「赛事大屏」下方进入「AI 生图与分层」。工作机经 HTTPS 主动从系统领取任务，单卡按顺序处理。历史、输入及生成文件限任务发起人访问。工作机先在本地检测并复核文字，把识别出的字形从送入 Qwen 的底图分离，导出时放入可单独移动或隐藏的「文字」组。可靠识别的横排文案带有 PSD 文字工具数据，首次显示缓存的原字形；修改文字后按估算字体重新排版。倾斜或竖排的文字以独立的原字形像素层导出。PSD 和合成预览保留原图尺寸，4、6 或 8 层控制画面图层数，文字组另外显示。对有明确透明度轮廓的主体和细线，工作机先恢复其底层再补主体色，避免把主体边缘复制到背景。复杂柔光和重叠区域仍依赖模型分层，低对比度文字及非常规字形可能漏识别。

改图默认保持原图宽高，支持多种预设比例及自定义尺寸。局部改图只把用户圈选的区域交给模型，结果合回原图，选区外像素保持一致。等比放大支持 2 倍或 4 倍，按原图重采样并保留 PNG，最大 2000 万像素。

图库仅个人可见，项目归档以独立的私有材料副本保存，由项目管理权限和材料审计控制。员工通过 `DELETE /api/v1/ai-images/jobs/{id}` 删除本人已完成的成图。删除后停止签发下载和预览地址，并禁止再选作参考图。已提交任务引用的对象及已归档副本继续可用。图像结果完成后，工作机不直接发布预览地址，服务端在扫描、重编码后生成私有缩略图。

## 部署

1. 在 GPU 电脑安装 ComfyUI 0.46.0，绑定 `127.0.0.1:8188`，禁用第三方节点。通过 `--base-directory` 指定独立数据目录，避免工作流和临时文件进入个人 ComfyUI 目录。
2. 在 Windows 上可从本目录执行 `./install-models.ps1 -InstallDirectory E:/Runshang-AI`。该脚本向 `runtime/models` 下载并校验以下文件。安装目录可按磁盘容量调整。
   - `diffusion_models/minimax_h3_image_pruned_w4a8.safetensors`
   - `text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`
   - `vae/minimax_h3_image_vae_fp16.safetensors`
   - `diffusion_models/qwen_image_layered_fp8mixed.safetensors`
   - `text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors`
   - `vae/qwen_image_layered_vae.safetensors`
   - `text_detectors/ch_PP-OCRv5_det_server.onnx`
   - `text_detectors/ch_PP-OCRv5_rec_mobile.onnx`

   启用生图提示词助手或改图扩写时，加 `-PromptExpansion` 安装官方参考图模板使用的 Qwen 3.5 9B 权重。该步骤需要约 7.35 GB 额外下载。使用 Qwen‑Image‑2.1 时，加 `-QwenImage21` 安装 Turbo INT8、量化编码器、VAE 和官方 PE‑T2I 提示词增强权重，共约 23.7 GB。已装好 Turbo 的工作机只需补齐约 9.47 GB 的增强权重。
3. 服务端按现有发布流程执行新迁移、构建并切换镜像。在受限运行配置中设置独立的随机 `APP_AI_IMAGE_WORKER_TOKEN`，长度至少 32。私有存储继续使用 `resources/ai-images/`，员工不能直接访问工作机端口。Qwen‑Image‑2.1 的默认许可仅适用于研究和评估。取得部门商用授权且工作机装好模型后，才在后端运行环境设置 `APP_AI_IMAGE_QWEN_ENABLED=true`，开放生图的两种模型选择。Qwen 使用原生 2K 预设画幅，H3 提供现有高清、自定义和改图能力。
4. GPU 电脑在源码目录外建立私有 JSON 文件，填入 `server`（现有系统 HTTPS 根地址）、`token`（与后端一致）、`comfy_base`（ComfyUI 的独立数据目录）。本机预发布如使用自签 CA，另设 `ca_file` 指向受信 CA 文件。
5. 使用独立的 Python 环境安装本目录的 `requirements.txt`，运行 `python worker.py --config <私有 JSON 路径>`。工作机可作为当前用户登录后的后台任务运行。手动更换回环端口时，给工作机传入 `--comfy-port`，端口值应与 ComfyUI 的 `--port` 一致。

提示词助手会为横版活动主视觉按办会用途匹配一份[公开案例批注](event_visual_references.py)。批注写在工作机源代码中，运行时直接使用本地文本。员工提交的需求、已确认方案和自己填的参考批注优先于公开案例。科技主题会额外带入一个抽象图形参考和标题字形要求。用户指定字体、字重或其他排版属性时，不再添加默认字形要求。[已批注案例](event_visual_cases.csv)按形体、字形、版式等标注，可为明确提出设计细节的活动需求再补充一条相近做法。原始来源列用于复核，运行时只发送设计批注。同步工作机代码时需一并复制这份 CSV。科技与文创活动或明确要求丰富层次的需求，会另外安排前景、中景、远景和视觉细节共 12–16 组图形元素，保留独立标题区。明确要求极简时跳过这套构图安排。图形按整幅画面的重心分布，必要时用低对比的上缘元素呼应。用户指定的留白位置优先。活动上屏文字可在图片描述里按「主标题」「副标题」「活动日期」「举办地点」「主办单位」分别填写，助手把原文按用途排成不同字号的层级。
6. 提交一张横屏主视觉，在队列检查采样进度，再从图库预览并下载 PNG。选「拆分此图」后下载 PSD，确认画面逐层可见，使用含有中英文的主视觉检查关闭文字组后底图是否仍有字。用另一员工账号核对历史和下载权限。没有工作机心跳时，新任务保留在服务端等待。

H3-Image 使用 MiniMax 社区许可，正式启用前须根据使用主体核对条款。模型或所用推理组件更换后，重新验证长时间运行、下载和分层输出。

- [MiniMax 权重及许可](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image)
- [ComfyUI 量化 H3 权重](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)
- [Qwen 拆层模板及权重](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/image_qwen_image_layered.json)
- [RapidOCR 权重来源及许可](https://github.com/RapidAI/RapidOCR/blob/v3.9.2/python/MODEL_LICENSES.md)
