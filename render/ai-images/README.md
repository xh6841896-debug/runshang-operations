# AI 生图与分层

内部员工从左侧「赛事大屏」下方进入「AI 生图与分层」。工作机经 HTTPS 主动从系统领取任务，单卡按顺序处理。历史、输入及生成文件限任务发起人访问。工作机将缩小的副本交给 Qwen 识别图层，导出时用原图像素重建可见区域。PSD 和合成预览保留原图尺寸，包含四个像素图层，被遮挡区域由模型补全。

## 部署

1. 在 GPU 电脑安装 ComfyUI 0.46.0，绑定 `127.0.0.1:8188`，禁用第三方节点。通过 `--base-directory` 指定独立数据目录，避免工作流和临时文件进入个人 ComfyUI 目录。
2. 在 Windows 上可从本目录执行 `./install-models.ps1 -InstallDirectory E:/Runshang-AI`。该脚本向 `runtime/models` 下载并校验以下文件。安装目录可按磁盘容量调整。
   - `diffusion_models/minimax_h3_image_pruned_w4a8.safetensors`
   - `text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`
   - `vae/minimax_h3_image_vae_fp16.safetensors`
   - `diffusion_models/qwen_image_layered_fp8mixed.safetensors`
   - `text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors`
   - `vae/qwen_image_layered_vae.safetensors`
3. 服务端按现有发布流程执行新迁移、构建并切换镜像。在受限运行配置中设置独立的随机 `APP_AI_IMAGE_WORKER_TOKEN`，长度至少 32。私有存储继续使用 `resources/ai-images/`，员工不能直接访问工作机端口。
4. GPU 电脑在源码目录外建立私有 JSON 文件，填入 `server`（现有系统 HTTPS 根地址）、`token`（与后端一致）、`comfy_base`（ComfyUI 的独立数据目录）。本机预发布如使用自签 CA，另设 `ca_file` 指向受信 CA 文件。
5. 使用独立的 Python 环境安装本目录的 `requirements.txt`，运行 `python worker.py --config <私有 JSON 路径>`。工作机可作为当前用户登录后的后台任务运行。
6. 在页面提交一张横屏主视觉，从任务列表预览并下载 PNG。选「拆分此图」后下载 PSD，确认逐层可见。用另一员工账号核对历史和下载权限。没有工作机心跳时，新任务保留在服务端等待。

H3-Image 使用 MiniMax 社区许可，正式启用前须根据使用主体核对条款。模型或所用推理组件更换后，重新验证长时间运行、下载和分层输出。

- [MiniMax 权重及许可](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image)
- [ComfyUI 量化 H3 权重](https://huggingface.co/Comfy-Org/MiniMax-H3-Image)
- [Qwen 拆层模板及权重](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/image_qwen_image_layered.json)
