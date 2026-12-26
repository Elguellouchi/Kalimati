# Essai du bloc à coller, dans Windows PowerShell 5.1, comme un collage.
# Seuls Read-Host, Start-Process et Set-Clipboard sont imités (et gh, par un faux programme).
param([Parameter(Mandatory = $true)][string]$Cas)
$ErrorActionPreference = 'Stop'
$bloc    = Join-Path $env:GITHUB_WORKSPACE 'docs\stores\google-play\BLOC_CLE_ENVOI_PC.ps1'
$dossier = Join-Path $HOME 'Kalimati-cle-android'
$pfx     = Join-Path $dossier 'kalimati-cle-envoi.pfx'
$fake    = Join-Path $env:GITHUB_WORKSPACE '.github\essai-bloc-windows'
$capt    = Join-Path $env:RUNNER_TEMP 'faux-gh'
New-Item -ItemType Directory -Force -Path $capt | Out-Null
$env:FAKEGH_DIR = $capt
$pw = (Get-Content (Join-Path $env:RUNNER_TEMP 'mdp-essai.txt') -Raw).Trim()

function Sans-Gh { $env:PATH = (($env:PATH -split ';') | Where-Object { $_ -and -not (Test-Path (Join-Path $_ 'gh.exe')) -and -not (Test-Path (Join-Path $_ 'gh.cmd')) }) -join ';' }
function Avec-FauxGh([string]$mode) { $env:FAKEGH_MODE = $mode; $env:PATH = $fake + ';' + $env:PATH }

$global:Reponses = New-Object System.Collections.Queue
$global:Presse = New-Object System.Collections.ArrayList
$global:Ouvertures = 0
function global:Read-Host {
  [CmdletBinding()] param([Parameter(Position = 0)]$Prompt, [switch]$AsSecureString)
  if ($global:Reponses.Count -eq 0) { throw "Read-Host appelé sans réponse prévue : $Prompt" }
  $v = [string]$global:Reponses.Dequeue()
  if ($AsSecureString) { return (ConvertTo-SecureString -String $v -AsPlainText -Force) }
  return $v
}
function global:Start-Process { param([Parameter(Position = 0)]$FilePath) $global:Ouvertures++ }
function global:Set-Clipboard { param($Value) [void]$global:Presse.Add([string]$Value) }

switch ($Cas) {
  'mdp-differents'   { Sans-Gh; $rep = @($pw, ($pw + 'x')) }
  'mdp-trop-court'   { Sans-Gh; $rep = @('abc', 'abc') }
  'gh-absent'        { Sans-Gh; $rep = @($pw, $pw, '', '') }
  'cle-deja-la-non'  { Sans-Gh; $rep = @('N') }
  'reprise-faux-mdp' { Sans-Gh; $rep = @('O', 'MauvaisMotDePasse123') }
  'gh-pas-connecte'  { Avec-FauxGh 'notauth'; $rep = @($pw, $pw, '', '') }
  'gh-refus'         { Avec-FauxGh 'refuse'; $rep = @($pw, $pw) }
  'gh-reprise'       { Avec-FauxGh 'ok'; $rep = @('O', $pw) }
  default { throw "Cas inconnu : $Cas" }
}
foreach ($r in $rep) { $global:Reponses.Enqueue($r) }
$cmd = Get-Command gh -ErrorAction SilentlyContinue
Write-Host ("[essai] cas=$Cas · PowerShell " + $PSVersionTable.PSVersion + " · gh vu : " + $(if ($cmd) { $cmd.Source } else { 'aucun' }))
$avant = if (Test-Path $pfx) { (Get-FileHash $pfx -Algorithm SHA256).Hash } else { '' }

# Le collage : le texte exact du fichier, lu en UTF-8.
$texte = [IO.File]::ReadAllText($bloc, [Text.Encoding]::UTF8)
$sortie = (Invoke-Expression $texte 6>&1 | ForEach-Object { "$_" }) -join "`n"
Write-Host $sortie

$apres = if (Test-Path $pfx) { (Get-FileHash $pfx -Algorithm SHA256).Hash } else { '' }
$restes = @(Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.FriendlyName -eq 'kalimati-upload' -or $_.Subject -like '*Kalimati*' })
$erreurs = @()
function Doit([bool]$ok, [string]$quoi) { if (-not $ok) { $script:erreurs += $quoi } }
Doit ($global:Reponses.Count -eq 0) 'toutes les réponses prévues ont été lues'
Doit ($restes.Count -eq 0) 'aucune clé laissée dans le magasin de Windows'
switch ($Cas) {
  'mdp-differents'   { Doit ($sortie -match 'pas pareils') 'message mots de passe différents'; Doit (-not (Test-Path $pfx)) 'pas de clé créée' }
  'mdp-trop-court'   { Doit ($sortie -match 'Trop court') 'message trop court'; Doit (-not (Test-Path $pfx)) 'pas de clé créée' }
  'gh-absent' {
    Doit ($sortie -match 'GitHub CLI absent') 'gh vu absent'
    Doit (Test-Path $pfx) 'clé créée'
    Doit ($global:Ouvertures -eq 2) 'page GitHub ouverte 2 fois'
    Doit ($global:Presse.Count -eq 2 -and $global:Presse[0] -eq [Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx))) 'clé copiée en base64'
    Doit ($global:Presse.Count -eq 2 -and $global:Presse[1] -eq ' ') 'presse-papiers vidé'
    Doit (Test-Path (Join-Path $dossier 'empreinte-sha256.txt')) 'empreinte écrite'
    Doit ($sortie -match 'Clé Android posée') 'consignes de fin'
  }
  'cle-deja-la-non'  { Doit ($sortie -match "existe déjà") 'clé existante vue'; Doit ($avant -ne '' -and $avant -eq $apres) 'clé inchangée' }
  'reprise-faux-mdp' { Doit ($sortie -match "n'ouvre pas") 'mauvais mot de passe refusé'; Doit ($avant -eq $apres) 'clé inchangée' }
  'gh-pas-connecte' {
    Doit ($sortie -match 'pas connecté') 'gh vu non connecté'
    Doit ($global:Presse.Count -eq 2 -and $global:Ouvertures -eq 2) 'passage par la page GitHub'
    Doit (Test-Path $pfx) 'clé créée'
  }
  'gh-refus' {
    Doit ($sortie -match 'refusé le premier secret') 'refus annoncé'
    Doit (Test-Path $pfx) 'clé gardée'
    Doit (-not (Test-Path (Join-Path $capt 'ANDROID_UPLOAD_KEYSTORE_PASSWORD'))) 'mot de passe pas envoyé'
  }
  'gh-reprise' {
    Doit ($sortie -match 'ouvre la clé') 'mot de passe accepté'
    Doit ($sortie -match 'secrets sont rangés') 'secrets rangés'
    Doit ($avant -ne '' -and $avant -eq $apres) 'aucune deuxième clé'
    $b = Join-Path $capt 'ANDROID_UPLOAD_KEYSTORE_BASE64'; $p = Join-Path $capt 'ANDROID_UPLOAD_KEYSTORE_PASSWORD'
    Doit ((Test-Path $b) -and (Test-Path $p)) 'deux secrets reçus par le faux gh'
    foreach ($f in $b, $p) {
      if (Test-Path $f) {
        $o = [IO.File]::ReadAllBytes($f)
        $bom = ($o.Length -ge 3 -and $o[0] -eq 0xEF -and $o[1] -eq 0xBB -and $o[2] -eq 0xBF)
        Write-Host ("[essai] " + (Split-Path $f -Leaf) + " : " + $o.Length + " octets, BOM devant : " + $bom)
      }
    }
    if (Test-Path $p) { Doit (([IO.File]::ReadAllText($p)).TrimStart([char]0xFEFF).TrimEnd("`r", "`n") -ceq $pw) 'mot de passe reçu, à part un BOM et un retour à la ligne' }
    if (Test-Path $b) {
      $recu = ([IO.File]::ReadAllText($b)).Trim()
      Doit ([Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx)) -eq $recu) 'secret = la clé du dossier'
    }
  }
}
if ($erreurs.Count) { Write-Host ("[essai] ÉCHEC $Cas : " + ($erreurs -join ' ; ')); exit 1 }
Write-Host "[essai] RÉUSSI $Cas"
