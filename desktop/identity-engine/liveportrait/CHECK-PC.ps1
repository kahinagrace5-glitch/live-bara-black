$ErrorActionPreference = "Continue"

Write-Host ""
Write-Host "LIVE BARA BLACK - diagnostic matériel Windows" -ForegroundColor Magenta
Write-Host "Ce diagnostic ne modifie rien et n'envoie aucune donnée."
Write-Host ""

$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpus = Get-CimInstance Win32_VideoController
$ramGb = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$freeRamGb = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
$systemDrive = $env:SystemDrive
$disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$systemDrive'"
$freeDiskGb = if ($disk) { [math]::Round($disk.FreeSpace / 1GB, 1) } else { "Inconnu" }

Write-Host "WINDOWS"
Write-Host ("Version : " + $os.Caption + " " + $os.Version)
Write-Host ("Architecture : " + $os.OSArchitecture)
Write-Host ""
Write-Host "PROCESSEUR"
Write-Host ("Modèle : " + $cpu.Name)
Write-Host ("Cœurs : " + $cpu.NumberOfCores + " | Threads : " + $cpu.NumberOfLogicalProcessors)
Write-Host ""
Write-Host "MÉMOIRE"
Write-Host ("RAM totale : " + $ramGb + " Go | Disponible maintenant : " + $freeRamGb + " Go")
Write-Host ("Espace libre sur " + $systemDrive + " : " + $freeDiskGb + " Go")
Write-Host ""
Write-Host "CARTE(S) GRAPHIQUE(S)"
foreach ($gpu in $gpus) {
    Write-Host ("- " + $gpu.Name)
    Write-Host ("  Mémoire dédiée déclarée : " + [math]::Round($gpu.AdapterRAM / 1GB, 1) + " Go")
    Write-Host ("  Pilote : " + $gpu.DriverVersion)
}
Write-Host ""
Write-Host "OUTILS IA"
$nvidiaSmi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
if ($nvidiaSmi) {
    Write-Host "nvidia-smi : disponible"
    & nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
} else {
    Write-Host "nvidia-smi : absent (GPU NVIDIA/CUDA non confirmé)"
}
$conda = Get-Command conda -ErrorAction SilentlyContinue
$ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
$ffprobe = Get-Command ffprobe -ErrorAction SilentlyContinue
Write-Host ("Conda : " + [bool]$conda)
Write-Host ("FFmpeg : " + [bool]$ffmpeg)
Write-Host ("FFprobe : " + [bool]$ffprobe)
Write-Host ""
Write-Host "FIN DU DIAGNOSTIC"
Write-Host "Copie-colle le résultat ici. Ne partage pas de numéro de série ni d'information personnelle."
Write-Host "Ce rapport ne prouve pas encore que LivePortrait fonctionnera en temps réel."
Write-Host ""
Read-Host "Appuie sur Entrée pour fermer"
