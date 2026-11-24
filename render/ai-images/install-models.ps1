# 模型名称和校验值来自 Comfy-Org 的发布仓库；镜像切换后仍校验同一组权重。
param([Parameter(Mandatory)][string]$InstallDirectory)
$ErrorActionPreference='Stop'
$base=(New-Item -ItemType Directory -Force -Path $InstallDirectory).FullName
$models=@(
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='diffusion_models/minimax_h3_image_pruned_w4a8.safetensors'; Size=12549794530; Sha256='517cc19b85348386f4df7c806dce80d839d0899e7cdaa3e1dbb09de964381dbb'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors'; Size=15687142551; Sha256='35a88d51044231fe332301d7a62aa81e3f2cba62febeb446e2c1e3e0ef76f2c6'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='vae/minimax_h3_image_vae_fp16.safetensors'; Size=1168505312; Sha256='d80e9c2e5cfc9844869961ff5a58c9a9e52182df6bfb30b26018dd7f348721af'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/diffusion_models/qwen_image_layered_fp8mixed.safetensors'; Size=20533591821; Sha256='e68c406b1bc08c97382a46dce6ed46699bc18a0f50422d97952ee4e8b63ad50a'}
    @{Repo='Comfy-Org/HunyuanVideo_1.5_repackaged'; Path='split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors'; Size=9384670680; Sha256='cb5636d852a0ea6a9075ab1bef496c0db7aef13c02350571e388aea959c5c0b4'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/vae/qwen_image_layered_vae.safetensors'; Size=253816616; Sha256='c5320595fc61859ccdd0282184208f7b781c983b8ce4c6bc3e7723a807d3d28d'}
)
# 独立下载失败时继续其他文件，最终只接受全部得到校验结果的模型。
$ErrorActionPreference='Continue'
$verified=@($models | ForEach-Object -Parallel {
    $ErrorActionPreference='Stop'
    $repo=$_.Repo
    $modelPath=$_.Path
    $size=$_.Size
    $hash=$_.Sha256
    $file=Join-Path $using:base ('runtime/models/'+($modelPath -replace '^split_files/',''))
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
        "https://modelscope.cn/models/$repo/resolve/master/$modelPath",
        "https://huggingface.co/$repo/resolve/main/$modelPath",
        "https://modelscope.cn/api/v1/models/$repo/repo?Revision=master&FilePath=$modelPath"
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
