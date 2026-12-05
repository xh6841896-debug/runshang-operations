# 模型名称和校验值来自 Comfy-Org 的发布仓库；镜像切换后仍校验同一组权重。
param([Parameter(Mandatory)][string]$InstallDirectory,[switch]$PromptExpansion,[switch]$QwenImage21)
$ErrorActionPreference='Stop'
$base=(New-Item -ItemType Directory -Force -Path $InstallDirectory).FullName
$models=@(
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='diffusion_models/minimax_h3_image_pruned_w4a8.safetensors'; Size=12549794530; Sha256='517cc19b85348386f4df7c806dce80d839d0899e7cdaa3e1dbb09de964381dbb'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors'; Size=15687142551; Sha256='35a88d51044231fe332301d7a62aa81e3f2cba62febeb446e2c1e3e0ef76f2c6'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='vae/minimax_h3_image_vae_fp16.safetensors'; Size=1168505312; Sha256='d80e9c2e5cfc9844869961ff5a58c9a9e52182df6bfb30b26018dd7f348721af'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/diffusion_models/qwen_image_layered_fp8mixed.safetensors'; Size=20533591821; Sha256='e68c406b1bc08c97382a46dce6ed46699bc18a0f50422d97952ee4e8b63ad50a'}
    @{Repo='Comfy-Org/HunyuanVideo_1.5_repackaged'; Path='split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors'; Size=9384670680; Sha256='cb5636d852a0ea6a9075ab1bef496c0db7aef13c02350571e388aea959c5c0b4'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/vae/qwen_image_layered_vae.safetensors'; Size=253816616; Sha256='c5320595fc61859ccdd0282184208f7b781c983b8ce4c6bc3e7723a807d3d28d'}
    # RapidOCR 的固定发行版只安装文字检测与复核权重，识别和修补均在工作机运行。
    @{Repo='RapidAI/RapidOCR'; Revision='v3.9.2'; Path='onnx/PP-OCRv5/det/ch_PP-OCRv5_det_server.onnx'; Target='text_detectors/ch_PP-OCRv5_det_server.onnx'; Size=88118768; Sha256='0f8846b1d4bba223a2a2f9d9b44022fbc22cc019051a602b41a7fda9667e4cad'}
    @{Repo='RapidAI/RapidOCR'; Revision='v3.9.2'; Path='onnx/PP-OCRv5/rec/ch_PP-OCRv5_rec_mobile.onnx'; Target='text_detectors/ch_PP-OCRv5_rec_mobile.onnx'; Size=16631306; Sha256='5825fc7ebf84ae7a412be049820b4d86d77620f204a041697b0494669b1742c5'}
)
# 扩写使用官方参考图工作流的额外权重，普通生图与改图可继续沿用已有权重。
if ($PromptExpansion) {
    $models+=@{Repo='Comfy-Org/Qwen3.5'; Path='text_encoders/qwen3.5_9b_w4a8_gptq.safetensors'; Size=7343591088; Sha256='4cc6a1543ad2061806da46f35f90cadb4801dcba246c44782cf42ec0feb6407c'}
}
# 一并安装 Qwen Turbo 生图权重和其官方文生图提示词增强权重。
if ($QwenImage21) {
    $models+=@(
        @{Repo='Comfy-Org/Qwen-Image-2.1'; Path='diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors'; Size=7256787829; Sha256='8144a0182964aa8403ad6dbc011db837304167d235161b9aabaa8532e967314c'}
        @{Repo='Comfy-Org/Qwen-Image-2.1'; Path='text_encoders/qwen3vl_8b_w4a8.safetensors'; Size=6312105364; Sha256='7754425e55e7bea2bfde4dde59a4cc236cb44e5ee9c215ea66ef8d47012824eb'}
        @{Repo='Comfy-Org/Qwen-Image-2.1'; Path='text_encoders/qwen3.5_9b_qwen_image_2.1_pe_t2i.int8_convrot.safetensors'; Size=9471072252; Sha256='9182abae56fe05459840a86d22abd21f972061c92fce032630af680c8c5178d3'}
        @{Repo='Comfy-Org/Qwen-Image-2.1'; Path='vae/qwen_image_2.1_vae_bf16.safetensors'; Size=675509688; Sha256='bb21f7473051e1ac368515dd3f2e15cd44d7a11748ee8823e1ddca3e4876b7c9'}
    )
}
# 独立下载失败时继续其他文件，最终只接受全部得到校验结果的模型。
$ErrorActionPreference='Continue'
$verified=@($models | ForEach-Object -Parallel {
    $ErrorActionPreference='Stop'
    $repo=$_.Repo
    $modelPath=$_.Path
    $size=$_.Size
    $hash=$_.Sha256
    $target=$_.Target ?? ($modelPath -replace '^split_files/','')
    $revision=$_.Revision ?? 'master'
    $file=Join-Path $using:base ('runtime/models/'+$target)
    if (Test-Path -LiteralPath $file) {
        if ((Get-Item -LiteralPath $file).Length -ne $size -or (Get-FileHash -LiteralPath $file).Hash -ne $hash) {
            throw "已安装权重与发行文件不符 $modelPath"
        }
        Write-Output $modelPath
        return
    }
    New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null
    $part="$file.part"
    $urls=@(
        "https://modelscope.cn/models/$repo/resolve/$revision/$modelPath",
        "https://huggingface.co/$repo/resolve/main/$modelPath",
        "https://modelscope.cn/api/v1/models/$repo/repo?Revision=$revision&FilePath=$modelPath"
    )
    # 连接重置和限速允许下一轮从已写入的字节继续；完整性失败保留现场。
    $PSNativeCommandUseErrorActionPreference=$false
    for ($attempt=0; $attempt -lt 6; $attempt++) {
        if ((Test-Path -LiteralPath $part) -and (Get-Item -LiteralPath $part).Length -eq $size) { break }
        curl.exe -4 -fSsL --connect-timeout 25 --max-time 1200 --speed-time 75 --speed-limit 32768 --continue-at - --output $part $urls[$attempt % $urls.Count]
    }
    if (!(Test-Path -LiteralPath $part) -or (Get-Item -LiteralPath $part).Length -ne $size) { throw "权重下载未完整 $modelPath" }
    if ((Get-FileHash -LiteralPath $part).Hash -ne $hash) { throw "权重 SHA256 不匹配 $modelPath" }
    Move-Item -LiteralPath $part -Destination $file
    Write-Output $modelPath
} -ThrottleLimit 4)
$verified | ForEach-Object { Write-Output "模型校验通过 $_" }
if ($verified.Count -ne $models.Count) { throw '仍有模型缺失或校验失败，续传文件已保留' }
