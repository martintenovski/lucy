# Sets up Lucy's local speech engine in the folder given: its own Python (via uv), faster-whisper, and a model.
# NVIDIA GPU: large-v3-turbo on CUDA. Otherwise: the small model on the CPU.
param([Parameter(Mandatory)][string]$Target)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Lucy's own Python, from python.org's package on NuGet: no installer, nothing added to PATH, leaves any other Python alone.
$pythonDir = Join-Path (Split-Path $Target) 'python'
$base = Join-Path $pythonDir 'tools\python.exe'
if (-not (Test-Path $base)) {
  Write-Output 'Downloading Python 3.12...'
  $zip = Join-Path $env:TEMP 'lucy-python.zip'
  Invoke-WebRequest https://www.nuget.org/api/v2/package/python/3.12.10 -OutFile $zip -UseBasicParsing
  Expand-Archive $zip $pythonDir -Force
  Remove-Item $zip
}
Write-Output 'Setting up Python...'
& $base -m venv $Target
if ($LASTEXITCODE) { throw 'Python setup failed' }
$py = Join-Path $Target 'Scripts\python.exe'

$gpu = [bool](Get-Command nvidia-smi -ErrorAction SilentlyContinue)
$packages = @('faster-whisper', 'sounddevice')
if ($gpu) { $packages += 'nvidia-cublas-cu12', 'nvidia-cudnn-cu12' }
Write-Output ("Installing the speech engine for " + $(if ($gpu) { 'your NVIDIA GPU' } else { 'the CPU' }) + ' (this is the big download)...')
& $py -m pip install --disable-pip-version-check --progress-bar off --only-binary=:all: @packages
if ($LASTEXITCODE) { throw 'Installing the speech engine failed' }

$model = if ($gpu) { 'large-v3-turbo' } else { 'small' }
Write-Output "Downloading the $model speech model..."
& $py -c "from faster_whisper import download_model; download_model('$model')"
if ($LASTEXITCODE) { throw 'Downloading the speech model failed' }

Set-Content (Join-Path $Target 'ready') $model
Write-Output 'Speech engine ready.'
