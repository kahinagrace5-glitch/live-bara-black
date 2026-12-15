$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Engine = Join-Path $Root "LivePortrait"
$Weights = Join-Path $Engine "pretrained_weights"
$Temp = Join-Path $Engine "temp_pretrained_weights"

Write-Host ""
Write-Host "LIVE BARA BLACK - téléchargement des poids LivePortrait" -ForegroundColor Magenta
Write-Host "Téléchargement direct depuis le dépôt officiel Hugging Face."
Write-Host "Les fichiers peuvent être volumineux et consommer beaucoup de données."
Write-Host ""

if (-not (Test-Path (Join-Path $Engine "app.py"))) {
    throw "Le moteur LivePortrait est introuvable. Lance d'abord INSTALL-WINDOWS.ps1."
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw "Git for Windows est requis."
}
git lfs version *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Git LFS n'est pas installé. Réinstalle Git for Windows avec Git LFS, puis relance."
}
if (Test-Path $Weights) {
    throw "Le dossier pretrained_weights existe déjà. Vérifie-le avant toute opération; aucun fichier ne sera écrasé."
}
if (Test-Path $Temp) {
    throw "Le dossier temporaire existe déjà : $Temp. Vérifie-le ou supprime-le manuellement si le téléchargement précédent a échoué."
}

New-Item -ItemType Directory -Path $Weights -Force | Out-Null
Push-Location $Engine
try {
    git lfs install
    if ($LASTEXITCODE -ne 0) { throw "Initialisation de Git LFS impossible." }

    git clone https://huggingface.co/KwaiVGI/LivePortrait $Temp
    if ($LASTEXITCODE -ne 0) { throw "Téléchargement interrompu. Vérifie la connexion Internet et l'espace disque." }

    $Required = @(
        "insightface\models\buffalo_l\2d106det.onnx",
        "insightface\models\buffalo_l\det_10g.onnx",
        "liveportrait\base_models\appearance_feature_extractor.pth",
        "liveportrait\base_models\motion_extractor.pth",
        "liveportrait\base_models\spade_generator.pth",
        "liveportrait\base_models\warping_module.pth",
        "liveportrait\landmark.onnx",
        "liveportrait\retargeting_models\stitching_retargeting_module.pth"
    )
    foreach ($Relative in $Required) {
        if (-not (Test-Path (Join-Path $Temp $Relative))) {
            throw "Poids manquant après téléchargement : $Relative"
        }
    }

    Get-ChildItem -LiteralPath $Temp -Force |
        Where-Object { $_.Name -ne ".git" -and $_.Name -ne ".gitattributes" } |
        ForEach-Object { Move-Item -LiteralPath $_.FullName -Destination $Weights }

    Write-Host ""
    Write-Host "Poids téléchargés et fichiers essentiels vérifiés." -ForegroundColor Green
    Write-Host "Tu peux maintenant lancer RUN-WINDOWS.bat pour ouvrir l'interface locale."
}
finally {
    if (Test-Path $Temp) {
        Remove-Item -LiteralPath $Temp -Recurse -Force
    }
    Pop-Location
}
