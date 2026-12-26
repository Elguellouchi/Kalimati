# Kalimati : créer la clé d'envoi Google Play et la ranger dans GitHub.
# À coller dans Windows PowerShell, sur le PC d'Aziz. Rien à installer : Windows sait faire la clé.
# Le mot de passe est tapé par Aziz, caché. Il n'est écrit dans aucun fichier, journal ou message.
& {
  $ErrorActionPreference = 'Stop'
  $depot   = 'Elguellouchi/Kalimati'
  $dossier = Join-Path $HOME 'Kalimati-cle-android'
  $pfx     = Join-Path $dossier 'kalimati-cle-envoi.pfx'

  # Appelle GitHub CLI directement, sans le tuyau de PowerShell : ses messages n'arrêtent pas le bloc,
  # et le texte envoyé arrive tel quel (le tuyau de Windows PowerShell peut ajouter un BOM invisible).
  function Appel-Gh {
    param([string[]]$Arguments, [string]$Entree)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = (Get-Command gh | Select-Object -First 1).Source
    $psi.Arguments = ($Arguments | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' '
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    # Windows écrit un BOM au démarrage si la console est en UTF-8 : on la met en UTF-8 sans BOM le temps de l'appel.
    $consoleAvant = $null
    try { $consoleAvant = [Console]::InputEncoding; [Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
    try { $proc = [Diagnostics.Process]::Start($psi) } catch { return @{ Code = -1; Texte = "$_" } }
    finally { if ($consoleAvant) { try { [Console]::InputEncoding = $consoleAvant } catch { } } }
    $tOut = $proc.StandardOutput.ReadToEndAsync()
    $tErr = $proc.StandardError.ReadToEndAsync()
    $flux = $proc.StandardInput.BaseStream
    # Si GitHub CLI s'arrête sans lire (refus), l'écriture échoue : on garde seulement sa réponse.
    if ($PSBoundParameters.ContainsKey('Entree')) {
      $octets = [Text.Encoding]::ASCII.GetBytes($Entree)
      try { $flux.Write($octets, 0, $octets.Length); $flux.Flush() } catch { }
    }
    try { $flux.Close() } catch { }
    $proc.WaitForExit()
    return @{ Code = $proc.ExitCode; Texte = ($tOut.Result + $tErr.Result) }
  }
  function Texte-Clair([Security.SecureString]$s) {
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
  }
  function Empreinte-Sha256([byte[]]$octets) {
    ((([Security.Cryptography.SHA256]::Create()).ComputeHash($octets)) | ForEach-Object { $_.ToString('X2') }) -join ':'
  }

  Write-Host ''
  Write-Host '=== 1. Ce que le PC a déjà ===' -ForegroundColor Cyan
  if (-not (Get-Command New-SelfSignedCertificate -ErrorAction SilentlyContinue)) {
    Write-Host "Windows ne propose pas la commande pour créer la clé. Rien n'est fait. Dis-le à Claude." -ForegroundColor Red
    return
  }
  Write-Host 'OK : Windows sait créer la clé.'
  $avecGh = $false
  if (Get-Command gh -ErrorAction SilentlyContinue) {
    if ((Appel-Gh -Arguments @('auth', 'status')).Code -eq 0) {
      $avecGh = $true
      Write-Host 'OK : GitHub CLI est là et connecté. Les secrets seront rangés tout seuls.'
    } else {
      Write-Host 'GitHub CLI est là mais pas connecté : on passera par la page GitHub.'
    }
  } else {
    Write-Host 'GitHub CLI absent : on passera par la page GitHub (rien à installer).'
  }

  $reprise = $false
  if (Test-Path $pfx) {
    Write-Host ''
    Write-Host "Une clé existe déjà : $pfx" -ForegroundColor Yellow
    $r = Read-Host "La ranger dans GitHub, sans en créer une autre ? Tape O pour oui, N pour arrêter"
    if ($r -notmatch '^\s*[oOyY]') { Write-Host "Rien n'est fait." -ForegroundColor Yellow; return }
    $reprise = $true
  }

  Write-Host ''
  Write-Host "=== 2. Ton mot de passe (rien ne s'affiche quand tu tapes) ===" -ForegroundColor Cyan
  if ($reprise) {
    $s1 = Read-Host 'Mot de passe de cette clé' -AsSecureString
    $p1 = Texte-Clair $s1
    $ouvre = $false
    try {
      try { $flags = [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet }
      catch { $flags = [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::UserKeySet }
      $c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 -ArgumentList $pfx, $s1, $flags
      $ouvre = $c.HasPrivateKey
      $empreinte = Empreinte-Sha256 $c.RawData
      $c.Dispose()
    } catch { $ouvre = $false }
    if (-not $ouvre) { Write-Host "Ce mot de passe n'ouvre pas la clé. Rien n'est fait. Recolle le bloc." -ForegroundColor Red; return }
    Write-Host 'OK : le mot de passe ouvre la clé. Aucune nouvelle clé ne sera créée.'
    Write-Host "Empreinte (publique, pas secrète) : $empreinte"
  } else {
    Write-Host 'Au moins 12 signes. Lettres sans accent, chiffres et - _ . seulement. Note-le sur papier.'
    $s1 = Read-Host 'Mot de passe' -AsSecureString
    $s2 = Read-Host 'Le même, encore une fois' -AsSecureString
    $p1 = Texte-Clair $s1
    $p2 = Texte-Clair $s2
    if ($p1 -cne $p2) { Write-Host "Les deux ne sont pas pareils. Rien n'est fait. Recolle le bloc." -ForegroundColor Red; return }
    Remove-Variable p2, s2
    if ($p1.Length -lt 12 -or $p1 -notmatch '^[A-Za-z0-9._-]+$') {
      Write-Host "Trop court, ou un signe non permis. Rien n'est fait. Recolle le bloc." -ForegroundColor Red; return
    }

    Write-Host ''
    Write-Host '=== 3. Création de la clé ===' -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $dossier | Out-Null
    $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Kalimati, O=Kalimati, C=MA' `
      -KeyAlgorithm RSA -KeyLength 4096 -HashAlgorithm SHA256 -KeyUsage DigitalSignature `
      -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(30) `
      -FriendlyName 'kalimati-upload' -CertStoreLocation 'Cert:\CurrentUser\My'
    try {
      try {
        Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $s1 -CryptoAlgorithmOption AES256_SHA256 | Out-Null
      } catch {
        Export-PfxCertificate -Cert $cert -FilePath $pfx -Password $s1 | Out-Null
      }
      Export-Certificate -Cert $cert -FilePath (Join-Path $dossier 'certificat-public.cer') | Out-Null
      $empreinte = Empreinte-Sha256 $cert.RawData
      Set-Content -Path (Join-Path $dossier 'empreinte-sha256.txt') -Value $empreinte -Encoding ASCII
    } finally {
      # La clé ne reste pas dans le magasin de Windows : seul le fichier .pfx la garde.
      Remove-Item -Path ('Cert:\CurrentUser\My\' + $cert.Thumbprint) -DeleteKey -ErrorAction SilentlyContinue
    }
    Write-Host "OK : clé créée dans $dossier"
    Write-Host "Empreinte (publique, pas secrète) : $empreinte"
  }

  Write-Host ''
  Write-Host '=== 4. Ranger les deux secrets dans GitHub ===' -ForegroundColor Cyan
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($pfx))
  if ($avecGh) {
    $r1 = Appel-Gh -Arguments @('secret', 'set', 'ANDROID_UPLOAD_KEYSTORE_BASE64', '--repo', $depot) -Entree $b64
    if ($r1.Code -ne 0) {
      Write-Host "GitHub a refusé le premier secret. La clé est gardée. Recolle le même bloc, puis tape O." -ForegroundColor Red
      return
    }
    $r2 = Appel-Gh -Arguments @('secret', 'set', 'ANDROID_UPLOAD_KEYSTORE_PASSWORD', '--repo', $depot) -Entree $p1
    if ($r2.Code -ne 0) {
      Write-Host "GitHub a refusé le deuxième secret. La clé est gardée. Recolle le même bloc, puis tape O." -ForegroundColor Red
      return
    }
    Write-Host 'OK : les deux secrets sont rangés dans GitHub.'
  } else {
    Set-Clipboard -Value $b64
    Start-Process "https://github.com/$depot/settings/secrets/actions/new"
    Write-Host "La page GitHub s'ouvre dans le navigateur. La clé est copiée."
    Write-Host '  Name   : ANDROID_UPLOAD_KEYSTORE_BASE64'
    Write-Host '  Secret : Ctrl+V'
    Write-Host '  Puis le bouton vert « Add secret ».'
    Read-Host "Appuie sur Entrée ici quand c'est fait" | Out-Null
    Set-Clipboard -Value ' '
    Start-Process "https://github.com/$depot/settings/secrets/actions/new"
    Write-Host 'Deuxième secret, sur la nouvelle page :'
    Write-Host '  Name   : ANDROID_UPLOAD_KEYSTORE_PASSWORD'
    Write-Host '  Secret : tape toi-même ton mot de passe'
    Write-Host '  Puis « Add secret ».'
    Read-Host "Appuie sur Entrée ici quand c'est fait" | Out-Null
  }
  Remove-Variable p1, s1, b64

  Write-Host ''
  Write-Host '=== 5. À faire maintenant ===' -ForegroundColor Green
  Write-Host "1. Copie le dossier $dossier sur une clé USB, et dans un deuxième endroit à toi."
  Write-Host '2. Garde le mot de passe sur papier, rangé. Sans lui, la clé ne sert à rien.'
  Write-Host "3. N'envoie jamais le fichier .pfx ni le mot de passe, même à Claude."
  Write-Host '4. Écris à Claude : « Clé Android posée ».'
}
