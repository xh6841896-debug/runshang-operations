"""在本机执行固定 ComfyUI 工作流，外部系统只收到扫描前的候选产物。"""

import argparse
import io
import json
import logging
import secrets
import time
from pathlib import Path
from urllib.parse import urlparse

import numpy as np
import requests
from PIL import Image
from psd_tools import PSDImage
from psd_tools.constants import Compression

LOG = logging.getLogger("runshang-ai")
H3_UNET = "minimax_h3_image_pruned_w4a8.safetensors"
H3_CLIP = "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"
H3_VAE = "minimax_h3_image_vae_fp16.safetensors"
QWEN_UNET = "qwen_image_layered_fp8mixed.safetensors"
QWEN_CLIP = "qwen_2.5_vl_7b_fp8_scaled.safetensors"
QWEN_VAE = "qwen_image_layered_vae.safetensors"
COMFY = "http://127.0.0.1:8188"
MAX_MODEL_SECONDS = 30 * 60
OUTPUT = "save"


def node(class_type, **inputs):
    """API 工作流使用固定节点，员工提交的文本仅绑定到模型提示词参数。"""
    return {"class_type": class_type, "inputs": inputs}


def h3_graph(job, source):
    standard = {"LANDSCAPE": (2560, 1440), "PORTRAIT": (1440, 2560), "SQUARE": (2048, 2048)}
    full = {"LANDSCAPE": (5120, 2880), "PORTRAIT": (2880, 5120), "SQUARE": (4096, 4096)}
    width, height = (full if job["megapixels"] == 16 else standard)[job["format"]]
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
    return graph


def layer_graph(source):
    """沿用官方拆层的参考潜变量和帧切片，首版固定为四层以控制等待时长。"""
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
        "latent": node("EmptyQwenImageLayeredLatentImage", width=["size", 0], height=["size", 1], layers=4, batch_size=1),
        "sample": node("KSampler", model=["model", 0], positive=["ref_pos", 0], negative=["ref_neg", 0],
                       latent_image=["latent", 0], seed=secrets.randbits(48), steps=20, cfg=2.5,
                       sampler_name="euler", scheduler="simple", denoise=1),
        "cut": node("LatentCut", samples=["sample", 0], dim="t", index=1, amount=4),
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


def restore_layer_pixels(source, layers):
    """以模型的图层形状和遮挡为参考，用原图像素重建可见部分。"""
    width, height = source.size
    resized = [layer.resize(source.size, Image.Resampling.BICUBIC) for layer in layers]
    restored = [Image.new("RGBA", source.size) for _ in layers]
    columns = np.arange(width)[None, :]
    # 分带计算混合权重和颜色，避免大图同时分配多组整幅浮点画布。
    for top in range(0, height, 128):
        box = (0, top, width, min(top + 128, height))
        original = np.asarray(source.crop(box), dtype=np.float32) / 255
        planes = np.stack([np.asarray(layer.crop(box), dtype=np.float32) / 255 for layer in resized])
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
            pixels = np.rint(np.clip(planes[index], 0, 1) * 255).astype(np.uint8)
            restored[index].paste(Image.fromarray(pixels), box[:2])
    return restored


def export_layers(files, source_data):
    """按原图画布导出从底到顶的像素图层，网页预览由同一组图层合成。"""
    layers = []
    for data in files:
        with Image.open(io.BytesIO(data)) as image:
            if image.mode != "RGBA":
                raise ValueError("Qwen 分层输出缺少透明通道")
            layers.append(image.copy())
    if len(layers) < 2 or any(layer.size != layers[0].size for layer in layers):
        raise ValueError("Qwen 分层输出数量或画布不一致")
    with Image.open(io.BytesIO(source_data)) as original:
        source = original.convert("RGBA")
    layers = restore_layer_pixels(source, layers)
    # 大图图层和合成画布使用无损 ZIP 压缩，避免固定尺寸放大 PSD 体积。
    compression = Compression.ZIP_WITH_PREDICTION
    psd = PSDImage.new("RGBA", source.size, compression=compression)
    psd.background_color = None
    composite = Image.new("RGBA", source.size)
    for index, layer in enumerate(layers, start=1):
        psd.create_pixel_layer(image=layer, name=f"Layer {index:02d}", compression=compression)
        composite.alpha_composite(layer)
    psd_data = io.BytesIO()
    psd.save(psd_data)
    png_data = io.BytesIO()
    composite.save(png_data, format="PNG")
    return png_data.getvalue(), psd_data.getvalue()


class Worker:
    """工作机只能向配置的 HTTPS 地址领取任务，本机推理端口固定在回环地址。"""

    def __init__(self, config):
        self.api = config["server"].rstrip("/") + "/api/v1/ai-worker"
        if urlparse(self.api).scheme != "https":
            raise ValueError("工作机连接必须使用 HTTPS")
        self.server = requests.Session()
        self.server.headers["X-AI-Worker-Token"] = config["token"]
        self.server.verify = config.get("ca_file", True)
        self.comfy = requests.Session()
        self.comfy.trust_env = False
        self.current_model = None
        self.base_directory = Path(config["comfy_base"]).resolve()

    def backend(self, method, path, **options):
        response = self.server.request(method, self.api + path, timeout=(8, 150), allow_redirects=False, **options)
        if not 200 <= response.status_code < 300:
            response.raise_for_status()
            raise ValueError(f"工作机接口返回意外状态 {response.status_code}")
        return response

    def local(self, method, path, **options):
        response = self.comfy.request(method, COMFY + path, timeout=(5, 90), **options)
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

    def infer(self, job, source_data=None, pulse=None):
        split = job["kind"] == "SPLIT"
        model = "layers" if split else "h3"
        if self.current_model != model:
            self.local("POST", "/free", json={"unload_models": True, "free_memory": True})
            self.current_model = model
        source = None
        generated = []
        try:
            if source_data:
                source_name = secrets.token_hex(16) + ".png"
                source = self.local("POST", "/upload/image",
                                    files={"image": (source_name, prepare_source(source_data, split), "image/png")},
                                    data={"type": "input", "subfolder": "runshang-ai"}).json()
            name = f'{source["subfolder"]}/{source["name"]}' if source else None
            graph = layer_graph(name) if split else h3_graph(job, name)
            prompt_id = self.local("POST", "/prompt", json={"prompt": graph}).json()["prompt_id"]
            started = last_pulse = time.monotonic()
            while time.monotonic() - started < MAX_MODEL_SECONDS:
                history = self.local("GET", "/history/" + prompt_id).json().get(prompt_id)
                if history and history["status"]["completed"]:
                    generated = history["outputs"][OUTPUT]["images"]
                    images = [self.local("GET", "/view", params=output).content for output in generated]
                    return export_layers(images, source_data) if split else (images[0], None)
                if history and history["status"]["status_str"] == "error":
                    error_type = next((msg[1].get("exception_type", "") for msg in history["status"]["messages"]
                                       if msg[0] == "execution_error"), "")
                    raise RuntimeError(f"ComfyUI 推理失败 {error_type}")
                if pulse and time.monotonic() - last_pulse >= 20:
                    pulse()
                    last_pulse = time.monotonic()
                time.sleep(2)
            self.local("POST", "/interrupt", json={"prompt_id": prompt_id})
            raise TimeoutError("ComfyUI 推理超时")
        finally:
            for output in generated:
                self.clean_local("output", output)
            if source:
                self.clean_local("input", {"filename": source["name"], "subfolder": source["subfolder"]})

    def serve(self):
        self.ensure_ready()
        LOG.info("工作机已启动")
        while True:
            try:
                # 推理进程退出时暂停领取，已排队任务可在恢复后继续。
                self.local("GET", "/system_stats")
                response = self.backend("POST", "/claim")
                if response.status_code == 204:
                    time.sleep(5)
                    continue
                job = response.json()
                self.run_job(job)
            except (requests.RequestException, ValueError) as error:
                LOG.warning("工作机连接暂不可用 %s", type(error).__name__)
                time.sleep(8)

    def run_job(self, job):
        path = "/" + job["id"]
        lease = {"X-AI-Job-Lease": job["lease"]}
        try:
            source = self.backend("GET", path + "/source", headers=lease).content if job["source"] else None

            def pulse():
                try:
                    self.backend("POST", "/heartbeat")
                except requests.RequestException:
                    LOG.warning("工作机心跳失败，继续当前推理")

            png, psd = self.infer(job, source, pulse)
            files = {"png": ("image.png", png, "image/png")}
            if psd is not None:
                files["psd"] = ("layers.psd", psd, "image/vnd.adobe.photoshop")
            self.backend("POST", path + "/complete", files=files, headers=lease)
            LOG.info("任务完成 %s", job["id"])
        except (requests.RequestException, OSError, RuntimeError, ValueError, KeyError, IndexError) as error:
            LOG.warning("任务处理失败 id=%s reason=%s", job["id"], type(error).__name__)
            try:
                self.backend("POST", path + "/failed", headers=lease)
            except requests.RequestException:
                LOG.warning("任务失败状态未回传，将由服务端租期恢复 id=%s", job["id"])


def main():
    args = argparse.ArgumentParser(description="润商 AI 图片工作机")
    args.add_argument("--config", type=Path, required=True, help="工作区外的私有 JSON 配置")
    args.add_argument("--smoke-output", type=Path, help="仅通过当前本机模型试生成一张横屏图")
    args.add_argument("--prompt", help="试生成使用的提示词")
    args = args.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    worker = Worker(json.loads(args.config.read_text(encoding="utf-8-sig")))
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
