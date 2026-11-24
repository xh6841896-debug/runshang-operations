# 仅将通过上游 SHA256 校验的完整权重交给 ComfyUI；断线文件保留用于续传。
param([Parameter(Mandatory)][string]$InstallDirectory)
$ErrorActionPreference='Stop'
$base=(New-Item -ItemType Directory -Force -Path $InstallDirectory).FullName
$models=@(
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='diffusion_models/minimax_h3_image_pruned_w4a8.safetensors'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors'}
    @{Repo='Comfy-Org/MiniMax-H3-Image'; Path='vae/minimax_h3_image_vae_fp16.safetensors'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/diffusion_models/qwen_image_layered_fp8mixed.safetensors'}
    @{Repo='Comfy-Org/HunyuanVideo_1.5_repackaged'; Path='split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors'}
    @{Repo='Comfy-Org/Qwen-Image-Layered'; Path='split_files/vae/qwen_image_layered_vae.safetensors'}
)
$models | ForEach-Object -Parallel {
    $ErrorActionPreference='Stop'
    $PSNativeCommandUseErrorActionPreference=$false
    $repo=$_.Repo
    $modelPath=$_.Path
    $file=Join-Path $using:base ('runtime/models/'+($modelPath -replace '^split_files/',''))
    if (Test-Path -LiteralPath $file) { return }
    $catalog="https://modelscope.cn/api/v1/models/$repo/repo/files?Revision=master&Recursive=true"
    $metadata=(Invoke-RestMethod -TimeoutSec 50 $catalog).Data.Files | Where-Object Path -eq $modelPath
    if (!$metadata.Sha256) { throw "缺少模型校验值 $modelPath" }
    New-Item -ItemType Directory -Force -Path (Split-Path $file) | Out-Null
    $part="$file.part"
    # 官方解析和 API 下载端点提供同一文件，网络限速时轮换后继续校验。
    $urls=@(
        "https://modelscope.cn/models/$repo/resolve/master/$modelPath",
        "https://modelscope.cn/api/v1/models/$repo/repo?Revision=master&FilePath=$modelPath"
    )
    for ($attempt=0; $attempt -lt 32; $attempt++) {
        if ((Test-Path -LiteralPath $part) -and (Get-Item -LiteralPath $part).Length -eq $metadata.Size) { break }
        curl.exe -4 -fSsL --connect-timeout 30 --max-time 900 --speed-time 60 --speed-limit 32768 --continue-at - --output $part $urls[$attempt % $urls.Count]
        if ($LASTEXITCODE -eq 0 -and (Get-Item -LiteralPath $part).Length -eq $metadata.Size) { break }
        Start-Sleep -Seconds 3
    }
    if (!(Test-Path -LiteralPath $part) -or (Get-Item -LiteralPath $part).Length -ne $metadata.Size) { throw "权重下载未完整 $modelPath" }
    if ((Get-FileHash -LiteralPath $part).Hash -ne $metadata.Sha256) { throw "权重 SHA256 不匹配 $modelPath" }
    Move-Item -LiteralPath $part -Destination $file
    Write-Output "模型校验通过 $modelPath"
} -ThrottleLimit 4
