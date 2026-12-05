"""在本机执行固定 ComfyUI 工作流，外部系统只收到扫描前的候选产物。"""

import argparse
import io
import json
import logging
import secrets
import time
from pathlib import Path
from threading import Event, Thread
from urllib.parse import urlparse

import numpy as np
import requests
import websocket
from PIL import Image
from psd_tools import PSDImage
from psd_tools.api.layers import Group
from psd_tools.constants import Compression, Tag

from image_ops import (
    QWEN_IMAGE_21, ImageOptionError, decode, finish_edit, model_size, output_size, png_bytes, selection, upscale,
)
from prompt_plan import plan_request, plan_system, prepare_plan

LOG = logging.getLogger("runshang-ai")
H3_UNET = "minimax_h3_image_pruned_w4a8.safetensors"
H3_CLIP = "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"
H3_VAE = "minimax_h3_image_vae_fp16.safetensors"
EXPANSION_CLIP = "qwen3.5_9b_w4a8_gptq.safetensors"
# 本地扩写沿用 ComfyUI 官方图像条件、JSON 提取和 Qwen 3.5 节点。
EXPANSION_SYSTEM = (
    "Write one detailed English instruction to edit <Picture 1>. Apply only the requested changes. "
    "Preserve unrelated layout, colors and exact visible text, including numbers and non-English text. "
    "Do not infer unreadable text. Return only JSON containing the string expanded_caption."
)
QWEN_UNET = "qwen_image_layered_fp8mixed.safetensors"
QWEN_CLIP = "qwen_2.5_vl_7b_fp8_scaled.safetensors"
QWEN_VAE = "qwen_image_layered_vae.safetensors"
QWEN_21_UNET = "qwen_image_2.1_turbo_int8_convrot.safetensors"
QWEN_21_CLIP = "qwen3vl_8b_w4a8.safetensors"
QWEN_21_PLAN_CLIP = "qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors"
QWEN_21_VAE = "qwen_image_2.1_vae_bf16.safetensors"
# Turbo 的八步蒸馏需要与官方 ComfyUI 模板相同的噪声日程。
QWEN_21_SIGMAS = "1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0"
# 海报使用八层分解，采样和解码同步保留相同数量的图层。
QWEN_LAYERS = 8
DEFAULT_COMFY_PORT = 8188
JOB_HEARTBEAT_INTERVAL = 15
MAX_MODEL_SECONDS = 30 * 60
# 优化与下一阶段出图共用 40 分钟任务租约，文本阶段留出单独时限。
MAX_PLAN_SECONDS = 180
QWEN_PLAN_SECONDS = 300
# 回传阶段在同一租约内重用内存中的结果，最长重试约四分钟。
RESULT_RETRY_DELAYS = (2, 8, 20, 45)
RESULT_RETRY_SECONDS = 240
RESULT_RETRY_STATUSES = {408, 429, 500, 502, 503, 504}
OUTPUT = "save"


def node(class_type, **inputs):
    """API 工作流使用固定节点，员工提交的文本仅绑定到模型提示词参数。"""
    return {"class_type": class_type, "inputs": inputs}


def h3_graph(job, source, dimensions):
    """预设与自定义画幅共用推理图；是否扩写由本次任务显式选择。"""
    width, height = dimensions
    inputs = {"clip": ["clip", 0], "vae": ["vae", 0], "prompt": job["prompt"], "width": width, "height": height}
    graph = {
        "unet": node("UNETLoader", unet_name=H3_UNET, weight_dtype="default"),
        "clip": node("CLIPLoader", clip_name=H3_CLIP, type="minimax", device="default"),
        "vae": node("VAELoader", vae_name=H3_VAE),
        "condition": node("MiniMaxH3ImageConditioning", **inputs),
        "negative": node("ConditioningZeroOut", conditioning=["condition", 0]),
        "sample": node("KSampler", model=["unet", 0], positive=["condition", 0], negative=["negative", 0],
                       latent_image=["condition", 1], seed=secrets.randbits(48), steps=6, cfg=1,
                       sampler_name="euler", scheduler="simple", denoise=1),
        "decode": node("VAEDecodeTiled", samples=["sample", 0], vae=["vae", 0], tile_size=512, overlap=96,
                       temporal_size=64, temporal_overlap=8),
        OUTPUT: node("SaveImage", images=["decode", 0], filename_prefix="runshang-ai/result"),
    }
    if source:
        graph["source"] = node("LoadImage", image=source)
        graph["reference"] = node("ImageScaleToMaxDimension", image=["source", 0], upscale_method="lanczos", largest_size=1536)
        graph["condition"]["inputs"]["images.image_1"] = ["reference", 0]
        graph["condition"]["inputs"]["prompt"] = "Edit <Picture 1>. " + job["prompt"]
        if (job.get("options") or {}).get("expandPrompt"):
            graph["pe_clip"] = node("CLIPLoader", clip_name=EXPANSION_CLIP, type="minimax", device="default")
            graph["pe_generate"] = node("TextGenerateV2", clip=["pe_clip", 0], prompt=job["prompt"],
                                        system_prompt=EXPANSION_SYSTEM, max_length=2048, sampling_mode="off",
                                        thinking=False, use_default_template=True, **{"images.image1": ["reference", 0]})
            graph["pe_caption"] = node("JsonExtractString", json_string=["pe_generate", 0], key="expanded_caption")
            graph["condition"]["inputs"]["prompt"] = ["pe_caption", 0]
    return graph


def qwen_21_graph(prompt, dimensions, source=None):
    """Turbo 生图和改图共用采样器，改图显式把原图绑定到官方参考图节点。"""
    width, height = dimensions
    graph = {
        "unet": node("UNETLoader", unet_name=QWEN_21_UNET, weight_dtype="default"),
        "clip": node("CLIPLoader", clip_name=QWEN_21_CLIP, type="qwen_image", device="default"),
        "vae": node("VAELoader", vae_name=QWEN_21_VAE),
        "condition": node("TextEncodeQwenImage21", clip=["clip", 0], prompt=prompt, negative_prompt="",
                          resolution=1024, vae=["vae", 0]),
        "latent": node("EmptyLatentImage", width=width, height=height, batch_size=1),
        "cache": node("QwenImage21Cache", model=["unet", 0], device="auto", dtype="default"),
        "guider": node("CFGGuider", model=["cache", 0], positive=["condition", 0], negative=["condition", 1], cfg=1),
        "noise": node("RandomNoise", noise_seed=secrets.randbits(48)),
        "sampler": node("KSamplerSelect", sampler_name="euler"),
        "sigmas": node("ManualSigmas", sigmas=QWEN_21_SIGMAS),
        "sample": node("SamplerCustomAdvanced", noise=["noise", 0], guider=["guider", 0],
                       sampler=["sampler", 0], sigmas=["sigmas", 0], latent_image=["latent", 0]),
        "decode": node("VAEDecode", samples=["sample", 0], vae=["vae", 0]),
        OUTPUT: node("SaveImage", images=["decode", 0], filename_prefix="runshang-ai/result"),
    }
    if source:
        graph["source"] = node("LoadImage", image=source)
        graph["condition"]["inputs"].update(prompt="<image1> " + prompt,
                                            **{"images.image_1": ["source", 0]})
    return graph


def layer_graph(source, layer_count=QWEN_LAYERS):
    """沿用官方拆层的参考潜变量，帧切片跳过合成参考帧，仅输出可编辑图层。"""
    return {
        "source": node("LoadImage", image=source),
        "size": node("GetImageSize", image=["source", 0]),
        "unet": node("UNETLoader", unet_name=QWEN_UNET, weight_dtype="default"),
        "clip": node("CLIPLoader", clip_name=QWEN_CLIP, type="qwen_image", device="default"),
        "vae": node("VAELoader", vae_name=QWEN_VAE),
        "model": node("ModelSamplingAuraFlow", model=["unet", 0], shift=1),
        "pos": node("CLIPTextEncode", clip=["clip", 0], text=""),
        "neg": node("CLIPTextEncode", clip=["clip", 0], text=""),
        "encoded": node("VAEEncode", pixels=["source", 0], vae=["vae", 0]),
        "ref_pos": node("ReferenceLatent", conditioning=["pos", 0], latent=["encoded", 0]),
        "ref_neg": node("ReferenceLatent", conditioning=["neg", 0], latent=["encoded", 0]),
        "latent": node("EmptyQwenImageLayeredLatentImage", width=["size", 0], height=["size", 1], layers=layer_count, batch_size=1),
        "sample": node("KSampler", model=["model", 0], positive=["ref_pos", 0], negative=["ref_neg", 0],
                       latent_image=["latent", 0], seed=secrets.randbits(48), steps=20, cfg=2.5,
                       sampler_name="euler", scheduler="simple", denoise=1),
        "cut": node("LatentCut", samples=["sample", 0], dim="t", index=1, amount=layer_count),
        "batch": node("LatentCutToBatch", samples=["cut", 0], dim="t", slice_size=1),
        "decode": node("VAEDecode", samples=["batch", 0], vae=["vae", 0]),
        OUTPUT: node("SaveImage", images=["decode", 0], filename_prefix="runshang-ai/result"),
    }


def prepare_source(data, split):
    """上传给 ComfyUI 前统一成 PNG。拆层画布边长对齐到模型的潜变量采样单位。"""
    with Image.open(io.BytesIO(data)) as loaded:
        image = loaded.convert("RGB")
    if split:
        image.thumbnail((640, 640), Image.Resampling.LANCZOS)
        width, height = (max(16, round(value / 16) * 16) for value in image.size)
        image = image.resize((width, height), Image.Resampling.LANCZOS)
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def restore_layer_pixels(source, layers, regions=()):
    """以模型的图层形状和遮挡为参考，用原图像素重建可见部分。"""
    from foreground_isolation import restore_subjects

    width, height = source.size
    resized = [layer.resize(source.size, Image.Resampling.BICUBIC) for layer in layers]
    restored = [Image.new("RGBA", source.size) for _ in layers]
    columns = np.arange(width)[None, :]
    # 分带计算混合权重和颜色，避免大图同时分配多组整幅浮点画布。
    for top in range(0, height, 128):
        box = (0, top, width, min(top + 128, height))
        original = np.asarray(source.crop(box), dtype=np.float32) / 255
        planes = np.stack([np.asarray(layer.crop(box), dtype=np.float32) / 255 for layer in resized])
        model_planes = planes.copy() if regions else None
        colors, opacity = planes[..., :3], planes[..., 3]
        weights = np.empty_like(opacity)
        transmission = np.ones(original.shape[:2], dtype=np.float32)
        for index in range(len(layers) - 1, 0, -1):
            weights[index] = opacity[index] * transmission
            transmission *= 1 - opacity[index]
        weights[0] = transmission

        # 原图纹理优先归给当前位置最可见的层，避免重复写进多个层或污染被遮挡的补全部分。
        visible = weights[..., None]
        target = original[..., :3]
        merged = (colors * visible).sum(axis=0)
        dominant = (weights.argmax(axis=0), np.arange(original.shape[0])[:, None], columns)
        colors[dominant] = np.clip(colors[dominant] + (target - merged) / weights[dominant][..., None], 0, 1)
        merged = (colors * visible).sum(axis=0)
        residual = target - merged
        # 主导层达到色域边界时，将剩余色差分给仍可见的层，保护合成后的颜色和细字。
        brighter = np.maximum(residual, 0) / np.maximum(1 - merged, 1e-6)
        darker = np.maximum(-residual, 0) / np.maximum(merged, 1e-6)
        colors += np.where(visible > 0, brighter * (1 - colors) - darker * colors, 0)

        # 按原图透明度重新分配每层的有效贡献，保留透明输入的边缘和空白区。
        source_alpha = original[..., 3]
        transmission.fill(1)
        for index in range(len(layers) - 1, -1, -1):
            contribution = weights[index] * source_alpha
            np.divide(contribution, transmission, out=opacity[index], where=transmission > 1e-6)
            transmission -= contribution
        if regions:
            restore_subjects(planes, model_planes, original, regions, top)
        for index, restored_layer in enumerate(restored):
            pixels = np.rint(np.clip(planes[index], 0, 1) * 255).astype(np.uint8)
            # 完全透明的像素清除无可见贡献的颜色，缩小 PSD 回传文件。
            pixels[pixels[:, :, 3] == 0, :3] = 0
            restored_layer.paste(Image.fromarray(pixels), box[:2])
    return restored


def export_layers(files, source_data, text_patches=(), original=None):
    """底图还原后再叠独立文字组，PSD 与网页预览始终使用同一组图层。"""
    layers = []
    for data in files:
        with Image.open(io.BytesIO(data)) as image:
            if image.mode != "RGBA":
                raise ValueError("Qwen 分层输出缺少透明通道")
            layers.append(image.copy())
    if len(layers) < 2 or any(layer.size != layers[0].size for layer in layers):
        raise ValueError("Qwen 分层输出数量或画布不一致")
    with Image.open(io.BytesIO(source_data)) as clean_input:
        source = clean_input.convert("RGBA")
    from foreground_isolation import element_regions, picture_layers

    regions = element_regions(layers, source)
    protected_labels = {index: label for index, _mask, label, _underpaint in regions}
    layers = restore_layer_pixels(source, layers, regions)
    # 大图图层和合成画布使用无损 ZIP 压缩，避免固定尺寸放大 PSD 体积。
    compression = Compression.ZIP_WITH_PREDICTION
    psd = PSDImage.new("RGBA", source.size, compression=compression)
    psd.background_color = None
    composite = Image.new("RGBA", source.size)
    # 使用与 PSD 相同的精简图层生成预览，并保留拆出的元素在原画布上的位置。
    for index, label, layer, (left, top) in picture_layers(layers, protected_labels):
        output = psd.create_pixel_layer(image=layer, name=f"Layer {index:02d}", top=top, left=left,
                                        compression=compression)
        if label:
            output.tagged_blocks.set_data(Tag.UNICODE_LAYER_NAME, f"Layer {index:02d}｜{label}")
        composite.alpha_composite(layer, (left, top))
    if text_patches:
        from poster_text import text_tile
        from psd_type import set_editable_type

        group = None
        for index, patch in enumerate(text_patches, start=1):
            tile = text_tile(original, composite, patch)
            box = tile.getchannel("A").getbbox()
            if not box:
                continue
            if group is None:
                group = Group.new(psd, name="Text")
                # PSD 的旧版名称用 ASCII，Unicode 字段显示中文图层组名称。
                group.tagged_blocks.set_data(Tag.UNICODE_LAYER_NAME, "文字")
            tile = tile.crop(box)
            left, top = patch.box[0] + box[0], patch.box[1] + box[1]
            layer = group.create_pixel_layer(tile, f"Text {index:02d}", top=top, left=left,
                                             compression=compression)
            kind = "可编辑文字" if patch.text else "原字形"
            layer.tagged_blocks.set_data(Tag.UNICODE_LAYER_NAME, f"{kind} {index:02d}")
            if patch.text:
                set_editable_type(layer, patch.text, tile)
            composite.alpha_composite(tile, (left, top))
    psd_data = io.BytesIO()
    psd.save(psd_data)
    png_data = io.BytesIO()
    composite.save(png_data, format="PNG")
    return png_data.getvalue(), psd_data.getvalue()


def read_sampling_progress(stream, prompt_id):
    """只读取当前任务采样节点的步数，本机预览帧和其它节点事件均不外传。"""
    deadline = time.monotonic() + 2
    latest = None
    while (remaining := deadline - time.monotonic()) > 0:
        stream.settimeout(remaining)
        try:
            message = stream.recv()
        except websocket.WebSocketTimeoutException:
            break
        if not message:
            raise websocket.WebSocketConnectionClosedException()
        if not isinstance(message, str):
            continue
        event = json.loads(message)
        data = event.get("data", {})
        if event.get("type") == "progress" and data.get("prompt_id") == prompt_id and data.get("node") == "sample":
            done, total = data["value"], data["max"]
            if total > 0:
                latest = max(latest or 0, min(100, 100 * done // total))
    return latest


class Worker:
    """工作机只能向配置的 HTTPS 地址领取任务，本机推理端口固定在回环地址。"""

    def __init__(self, config, comfy_port=DEFAULT_COMFY_PORT):
        self.api = config["server"].rstrip("/") + "/api/v1/ai-worker"
        if urlparse(self.api).scheme != "https":
            raise ValueError("工作机连接必须使用 HTTPS")
        self.server = requests.Session()
        self.server.headers["X-AI-Worker-Token"] = config["token"]
        self.server.verify = config.get("ca_file", True)
        # 启动器可以更换端口，但推理请求始终限定在本机回环地址。
        if not 1 <= comfy_port <= 65535:
            raise ValueError("ComfyUI 端口必须在 1 至 65535 之间")
        self.comfy_url = f"http://127.0.0.1:{comfy_port}"
        self.comfy_progress_url = f"ws://127.0.0.1:{comfy_port}/ws"
        self.comfy = requests.Session()
        self.comfy.trust_env = False
        self.current_model = None
        self.text_splitter = None
        self.base_directory = Path(config["comfy_base"]).resolve()

    def backend(self, method, path, *, timeout=(8, 150), **options):
        response = self.server.request(method, self.api + path, timeout=timeout, allow_redirects=False, **options)
        if not 200 <= response.status_code < 300:
            response.raise_for_status()
            raise ValueError(f"工作机接口返回意外状态 {response.status_code}")
        return response

    def return_result(self, path, **options):
        """只重试服务端可重复接收的结果接口，保留原租约和产物，不重新推理。"""
        deadline = time.monotonic() + RESULT_RETRY_SECONDS
        # urllib3 发送请求体时仍使用连接超时，高清 PNG 或 PSD 要留出完整上传的时间。
        connection_timeout = 120 if "files" in options else 8
        for attempt in range(len(RESULT_RETRY_DELAYS) + 1):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise ImageOptionError("RESULT_TRANSFER_FAILED")
            try:
                connect = min(connection_timeout, remaining / 2)
                self.backend("POST", path, timeout=(connect, min(150, remaining - connect)), **options)
                return
            except requests.RequestException as error:
                status = error.response.status_code if error.response is not None else None
                retryable = status in RESULT_RETRY_STATUSES if status is not None else isinstance(
                    error, (requests.exceptions.ConnectionError, requests.exceptions.Timeout,
                            requests.exceptions.ChunkedEncodingError))
                # TLS 连接重置可重试；明确的证书校验失败保持拒绝。
                if not retryable or (isinstance(error, requests.exceptions.SSLError)
                                     and "CERTIFICATE_VERIFY_FAILED" in str(error)):
                    raise
                if attempt == len(RESULT_RETRY_DELAYS):
                    raise ImageOptionError("RESULT_TRANSFER_FAILED") from error
                delay = RESULT_RETRY_DELAYS[attempt]
                if deadline - time.monotonic() <= delay + 1:
                    raise ImageOptionError("RESULT_TRANSFER_FAILED") from error
                LOG.warning("结果回传暂时失败 %s reason=%s，%s 秒后补传", path, status or type(error).__name__, delay)
                time.sleep(delay)

    def local(self, method, path, **options):
        response = self.comfy.request(method, self.comfy_url + path, timeout=(5, 90), **options)
        if not response.ok:
            LOG.warning("ComfyUI 请求失败 %s %s", response.status_code, path)
        response.raise_for_status()
        return response

    def ensure_ready(self):
        """模型文件及节点就绪时才发送在线心跳，避免返回虚假的可用状态。"""
        for path in (
            "diffusion_models/" + H3_UNET, "text_encoders/" + H3_CLIP, "vae/" + H3_VAE,
            "diffusion_models/" + QWEN_UNET, "text_encoders/" + QWEN_CLIP, "vae/" + QWEN_VAE,
        ):
            if not (self.base_directory / "models" / path).is_file():
                raise FileNotFoundError(path)
        for name in ("MiniMaxH3ImageConditioning", "EmptyQwenImageLayeredLatentImage"):
            if name not in self.local("GET", "/object_info/" + name).json():
                raise ValueError(f"ComfyUI 缺少节点 {name}")
        if not any(device.get("type") == "cuda" for device in self.local("GET", "/system_stats").json().get("devices", [])):
            raise ValueError("ComfyUI 没有检测到计算设备")

    def clean_local(self, folder, metadata):
        # 只删除固定工作目录内、属于这一笔任务的本机临时文件。
        base = (self.base_directory / folder).resolve()
        path = (base / metadata.get("subfolder", "") / metadata["filename"]).resolve()
        if path.is_relative_to(base):
            path.unlink(missing_ok=True)

    def infer(self, job, source_data=None, report=None, describe=None):
        options = job.get("options") or {}
        if job["kind"] == "UPSCALE":
            return upscale(source_data, options["scale"]), None
        split = job["kind"] == "SPLIT"
        layer_source, text_patches, original_split = source_data, (), None
        if split:
            # 只在拆层时加载 OCR，不占用生图、提示词和改图的启动时间。
            try:
                from poster_text import PosterTextSplitter
            except ImportError as error:
                raise RuntimeError("工作机未安装本地文字分离依赖") from error
            if self.text_splitter is None:
                self.text_splitter = PosterTextSplitter(self.base_directory / "models" / "text_detectors")
            original_split = decode(source_data).convert("RGBA")
            clean, text_patches = self.text_splitter.separate(original_split)
            if text_patches:
                layer_source = png_bytes(clean)
        layer_count = options.get("layers") or QWEN_LAYERS
        original = decode(source_data) if job["kind"] == "EDIT" else None
        box = selection(original, options) if original is not None else None
        reference = png_bytes(original.crop(box)) if box else layer_source
        target = output_size(job, original) if not split else None
        if box:
            target = box[2] - box[0], box[3] - box[1]
        if describe and target:
            describe(*(original.size if box else target))
        if options.get("expandPrompt") and not (self.base_directory / "models" / "text_encoders" / EXPANSION_CLIP).is_file():
            raise ImageOptionError("EXPANSION_UNAVAILABLE")
        qwen_21 = options.get("model") == QWEN_IMAGE_21
        model = QWEN_IMAGE_21 if qwen_21 else "layers" if split else "h3"
        if qwen_21:
            # 新模型权重按需安装，缺失时仅拒绝选择了 Qwen 的任务。
            paths = ("diffusion_models/" + QWEN_21_UNET, "text_encoders/" + QWEN_21_CLIP, "vae/" + QWEN_21_VAE)
            if not all((self.base_directory / "models" / path).is_file() for path in paths):
                raise ImageOptionError("QWEN_UNAVAILABLE")
        if self.current_model != model:
            self.local("POST", "/free", json={"unload_models": True, "free_memory": True})
            self.current_model = model
        if options.get("optimizePrompt"):
            # 未修改的确认方案直接使用服务端保存的成图指令，避免再次改写排版。
            english = options.get("approvedRenderPrompt") or self.optimize(job)[2]
            job = {**job, "prompt": english}
        source = None
        generated = []
        try:
            if reference:
                source_name = secrets.token_hex(16) + ".png"
                source = self.local("POST", "/upload/image",
                                    files={"image": (source_name, prepare_source(reference, split), "image/png")},
                                    data={"type": "input", "subfolder": "runshang-ai"}).json()
            name = f'{source["subfolder"]}/{source["name"]}' if source else None
            if split:
                graph = layer_graph(name, layer_count)
            elif qwen_21:
                # 原图和局部选区保留交付尺寸，采样先对齐至模型可用画布。
                dimensions = model_size(target, 4) if job["format"] == "ORIGINAL" else target
                graph = qwen_21_graph(job["prompt"], dimensions, name)
            else:
                # 保留原有画幅的原生尺寸。任意像素尺寸先用对齐后的推理画布，最终恢复目标尺寸。
                dimensions = target if job["format"] in ("LANDSCAPE", "PORTRAIT", "SQUARE") else model_size(target, job["megapixels"])
                graph = h3_graph(job, name, dimensions)
            generated = self.execute_graph(graph, report)[OUTPUT]["images"]
            images = [self.local("GET", "/view", params=output).content for output in generated]
            if split:
                if len(images) != layer_count:
                    raise ValueError("分层结果数量与请求不一致")
                return export_layers(images, layer_source, text_patches, original_split)
            return finish_edit(images[0], target, original, box), None
        finally:
            for output in generated:
                self.clean_local("output", output)
            if source:
                self.clean_local("input", {"filename": source["name"], "subfolder": source["subfolder"]})

    def optimize(self, job):
        """Qwen 采用官方文生图增强权重，沿用系统的方案与排版文字输出格式。"""
        qwen = (job.get("options") or {}).get("model") == QWEN_IMAGE_21
        checkpoint = QWEN_21_PLAN_CLIP if qwen else EXPANSION_CLIP
        if not (self.base_directory / "models" / "text_encoders" / checkpoint).is_file():
            raise ImageOptionError("EXPANSION_UNAVAILABLE")
        # 加载类型与采样参数跟随官方工作流；节点的第一路输出只取最终回答。
        sampling = {"sampling_mode": "off"}
        if qwen:
            sampling = {"sampling_mode": "on", "sampling_mode.temperature": 1.0,
                        "sampling_mode.top_k": 20, "sampling_mode.top_p": 0.95,
                        "sampling_mode.min_p": 0.0, "sampling_mode.repetition_penalty": 1.0,
                        "sampling_mode.presence_penalty": 1.5, "sampling_mode.seed": secrets.randbits(32)}
        graph = {
            "clip": node("CLIPLoader", clip_name=checkpoint, type="stable_diffusion" if qwen else "minimax", device="default"),
            "plan": node("TextGenerateV2", clip=["clip", 0], prompt=plan_request(job, output_size(job, None)),
                         system_prompt=plan_system(job), max_length=16256 if qwen else 1500,
                         thinking=qwen, use_default_template=True, **sampling),
            "text": node("PreviewAny", source=["plan", 0]),
        }
        try:
            raw = self.execute_graph(graph, limit=QWEN_PLAN_SECONDS if qwen else MAX_PLAN_SECONDS)["text"]["text"][0]
        except (KeyError,IndexError,RuntimeError) as error:
            raise ImageOptionError("PROMPT_OPTIMIZATION_FAILED") from error
        return prepare_plan(raw, job)

    def execute_graph(self, graph, report=None, limit=MAX_MODEL_SECONDS):
        """文案和成图共用本机队列与超时处理，采样事件仅从成图流程订阅。"""
        stream = None
        try:
            request = {"prompt": graph}
            if report:
                client_id = secrets.token_hex(16)
                try:
                    stream = websocket.create_connection(self.comfy_progress_url + "?clientId=" + client_id,
                                                         timeout=2, http_no_proxy=["127.0.0.1"])
                    request["client_id"] = client_id
                except (OSError, websocket.WebSocketException):
                    LOG.warning("本机采样进度暂不可用，继续推理")
            prompt_id = self.local("POST", "/prompt", json=request).json()["prompt_id"]
            started = time.monotonic()
            while time.monotonic() - started < limit:
                history = self.local("GET", "/history/" + prompt_id).json().get(prompt_id)
                if history and history["status"]["completed"]:
                    if report:
                        report(100)
                    return history["outputs"]
                if history and history["status"]["status_str"] == "error":
                    error_type = next((msg[1].get("exception_type", "") for msg in history["status"]["messages"]
                                       if msg[0] == "execution_error"), "")
                    raise RuntimeError(f"ComfyUI 推理失败 {error_type}")
                if stream is None:
                    time.sleep(2)
                    continue
                try:
                    percent = read_sampling_progress(stream, prompt_id)
                    if percent is not None:
                        report(percent)
                except (OSError, websocket.WebSocketException, ValueError, KeyError, TypeError, AttributeError):
                    # 预览通道断开时沿用历史轮询，避免生成成功的文件因进度异常而丢失。
                    stream.shutdown()
                    stream = None
                    LOG.warning("本机采样进度中断，继续等待推理结果")
            self.local("POST", "/interrupt", json={"prompt_id": prompt_id})
            raise TimeoutError("ComfyUI 推理超时")
        finally:
            if stream is not None:
                stream.shutdown()

    def keep_job_online(self, stopped):
        """下载、推理、整理和上传都可能阻塞任务线程，忙碌时由独立连接续心跳。"""
        with requests.Session() as comfy, requests.Session() as server:
            comfy.trust_env = False
            # 令牌只随正式站的 HTTPS 请求发送；心跳不复用正在上传的连接。
            server.headers["X-AI-Worker-Token"] = self.server.headers["X-AI-Worker-Token"]
            server.verify = self.server.verify
            server.trust_env = self.server.trust_env
            while not stopped.wait(JOB_HEARTBEAT_INTERVAL):
                try:
                    ready = comfy.get(self.comfy_url + "/system_stats", timeout=(2, 2), allow_redirects=False)
                    if ready.status_code != 200 or not any(
                            device.get("type") == "cuda" for device in ready.json().get("devices", [])):
                        raise ValueError("本机推理服务暂不可用")
                    heartbeat = server.post(self.api + "/heartbeat", timeout=(3, 3), allow_redirects=False)
                    if heartbeat.status_code != 204:
                        raise ValueError("正式站未确认工作机心跳")
                except (requests.RequestException, ValueError) as error:
                    LOG.warning("工作机任务心跳未送达 %s", type(error).__name__)

    def serve(self):
        self.ensure_ready()
        LOG.info("工作机已启动，本机推理地址 %s", self.comfy_url)
        connected = False
        while True:
            try:
                # 推理进程退出时暂停领取，已排队任务可在恢复后继续。
                self.local("GET", "/system_stats")
                response = self.backend("POST", "/claim")
                if not connected:
                    # 领取接口成功响应才确认远端已经接受工作机的心跳。
                    LOG.info("工作机已连接服务器")
                    connected = True
                if response.status_code == 204:
                    time.sleep(5)
                    continue
                job = response.json()
                stopped = Event()
                Thread(target=self.keep_job_online, args=(stopped,), daemon=True).start()
                try:
                    self.run_job(job)
                finally:
                    stopped.set()
            except (requests.RequestException, ValueError) as error:
                LOG.warning("工作机连接暂不可用 %s", type(error).__name__)
                time.sleep(8)

    def run_job(self, job):
        path = "/" + job["id"]
        lease = {"X-AI-Job-Lease": job["lease"]}
        try:
            source = self.backend("GET", path + "/source", headers=lease).content if job["source"] else None

            if (job.get("options") or {}).get("planOnly"):
                draft, copy, render_prompt = self.optimize(job)
                # 方案正文供员工编辑，最终成图指令随租约保存，由服务端核对后复用。
                self.return_result(path + "/plan", headers=lease,
                                   json={"text": draft, "copy": copy, "renderPrompt": render_prompt})
                return

            last_percent = -1

            def publish_progress(params):
                # 进度回传走现有租约和独立短超时，网络故障仍由完成接口发布结果。
                try:
                    self.backend("POST", path + "/progress", headers=lease, params=params, timeout=(2, 2))
                except (requests.RequestException, ValueError):
                    LOG.warning("采样进度未回传，继续当前任务")

            def report(percent):
                nonlocal last_percent
                if percent > last_percent:
                    last_percent = percent
                    publish_progress({"percent": percent})

            def describe(width, height):
                publish_progress({"width": width, "height": height})

            png, psd = self.infer(job, source, report, describe)
            files = {"png": ("image.png", png, "image/png")}
            if psd is not None:
                files["psd"] = ("layers.psd", psd, "image/vnd.adobe.photoshop")
            self.return_result(path + "/complete", files=files, headers=lease)
            LOG.info("任务完成 %s", job["id"])
        except (requests.RequestException, OSError, RuntimeError, ValueError, KeyError, IndexError) as error:
            LOG.warning("任务处理失败 id=%s reason=%s", job["id"], type(error).__name__)
            try:
                reason = str(error) if isinstance(error, ImageOptionError) else "WORKER_TIMEOUT" if isinstance(error, TimeoutError) else "WORKER_FAILED"
                self.backend("POST", path + "/failed", headers=lease, params={"reason": reason})
            except requests.RequestException:
                LOG.warning("任务失败状态未回传，将由服务端租期恢复 id=%s", job["id"])


def main():
    args = argparse.ArgumentParser(description="润商 AI 图片工作机")
    args.add_argument("--config", type=Path, required=True, help="工作区外的私有 JSON 配置")
    args.add_argument("--comfy-port", type=int, default=DEFAULT_COMFY_PORT, help="本机 ComfyUI 的监听端口")
    args.add_argument("--smoke-output", type=Path, help="仅通过当前本机模型试生成一张横屏图")
    args.add_argument("--prompt", help="试生成使用的提示词")
    args = args.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    worker = Worker(json.loads(args.config.read_text(encoding="utf-8-sig")), args.comfy_port)
    if args.smoke_output:
        if not args.prompt:
            raise ValueError("试生成需要填写 --prompt")
        job = {"kind": "GENERATE", "format": "LANDSCAPE", "megapixels": 4, "prompt": args.prompt}
        png, _ = worker.infer(job)
        args.smoke_output.write_bytes(png)
    else:
        worker.serve()


if __name__ == "__main__":
    main()
