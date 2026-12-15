$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Engine = Join-Path $Root "LivePortrait"
$EnvName = "livebara-liveportrait"

Write-Host ""
Write-Host "LIVE BARA BLACK - installation locale LivePortrait" -ForegroundColor Magenta
Write-Host "Aucun service cloud ni API payante ne sera utilisé."
Write-Host ""

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git est absent. Installe Git for Windows puis relance ce script."
}
if (-not (Get-Command conda -ErrorAction SilentlyContinue)) {
    throw "Conda est absent. Installe Miniconda/Anaconda puis relance ce script."
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue) -or
    -not (Get-Command ffprobe -ErrorAction SilentlyContinue)) {
    throw "FFmpeg et ffprobe sont requis. Installe FFmpeg et ajoute son dossier bin au PATH."
}

if (-not (Test-Path $Engine)) {
    git clone https://github.com/KwaiVGI/LivePortrait.git $Engine
    if ($LASTEXITCODE -ne 0) { throw "Échec du clonage du dépôt officiel." }
} else {
    Write-Host "Le dossier LivePortrait existe déjà : aucune modification écrasante."
}

Push-Location $Engine
try {
    $existingEnv = conda env list | Select-String -SimpleMatch $EnvName
    if (-not $existingEnv) {
        conda create -y -n $EnvName python=3.9
        if ($LASTEXITCODE -ne 0) { throw "Création de l'environnement Conda impossible." }
    }

    conda run -n $EnvName python -m pip install --upgrade pip
    if ($LASTEXITCODE -ne 0) { throw "Mise à jour de pip impossible." }

    conda run -n $EnvName pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw "Installation des dépendances impossible." }

    conda run -n $EnvName pip install -U "huggingface_hub[cli]"
    if ($LASTEXITCODE -ne 0) { throw "Installation de l'outil de téléchargement des poids impossible." }

    Write-Host ""
    Write-Host "Dépendances installées." -ForegroundColor Green
    Write-Host "Les poids IA ne sont PAS téléchargés automatiquement."
    Write-Host "Pour les obtenir depuis la source officielle, exécute ensuite :"
    Write-Host "  conda run -n $EnvName huggingface-cli download KwaiVGI/LivePortrait --local-dir pretrained_weights --exclude '*.git*' 'README.md' 'docs'"
    Write-Host ""
    Write-Host "Vérifie les licences des poids et les conditions d'utilisation avant tout usage public/commercial."
    Write-Host "Puis lance RUN-WINDOWS.bat."
}
finally {
    Pop-Location
}
