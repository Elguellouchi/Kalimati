#!/usr/bin/env bash
# Signe un fichier .aab avec une clé d'envoi PKCS12 (.pfx), efface la clé, puis vérifie le fichier.
# Utilisé par « Android signé pour Google Play » et par l'essai du bloc Windows : mêmes étapes partout.
# Entrées (variables) :
#   KS_FILE      chemin de la clé .pfx (effacée par ce script dès la signature faite)
#   KS_PW_FILE   chemin d'un fichier qui contient le mot de passe (effacé lui aussi)
#   AAB          chemin du fichier .aab à signer
#   ATTENDU_PAQUET  nom attendu (ma.kalimati.app)
# Sorties : lignes empreinte=, paquet=, numero=, version=, cible= dans $GITHUB_OUTPUT s'il existe.
set -euo pipefail
: "${KS_FILE:?}" "${KS_PW_FILE:?}" "${AAB:?}" "${ATTENDU_PAQUET:?}"
BUNDLETOOL_VERSION="1.18.1"
BUNDLETOOL_SHA256="675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c"
TMPD="${RUNNER_TEMP:-$(mktemp -d)}"
# Sous Windows (Git Bash), chemins en D:/… : lisibles par bash et par Java.
if command -v cygpath > /dev/null 2>&1; then
  TMPD="$(cygpath -m "$TMPD")"; KS_FILE="$(cygpath -m "$KS_FILE")"
  KS_PW_FILE="$(cygpath -m "$KS_PW_FILE")"; AAB="$(cygpath -m "$AAB")"
fi
SORTIE="${GITHUB_OUTPUT:-/dev/null}"

effacer_cle() {
  for f in "$KS_FILE" "$KS_PW_FILE"; do
    if [ -e "$f" ]; then shred -u "$f" 2>/dev/null || rm -f "$f"; fi
  done
  unset KS_PW || true
}
trap effacer_cle EXIT

export KS_PW="$(tr -d '\r\n' < "$KS_PW_FILE")"
[ -n "${GITHUB_ACTIONS:-}" ] && echo "::add-mask::$KS_PW"
if ! keytool -list -keystore "$KS_FILE" -storetype PKCS12 -storepass:env KS_PW > /dev/null 2>&1; then
  echo "::error::La clé ne s'ouvre pas : mot de passe faux, ou fichier abîmé en le copiant dans GitHub."
  exit 1
fi
# Le nom de l'entrée est lu dans le fichier : rien à recopier à la main.
ALIAS="$(keytool -list -v -keystore "$KS_FILE" -storetype PKCS12 -storepass:env KS_PW 2>/dev/null \
         | tr -d '\r' | awk -F': ' '/^Alias name:/{a=$2} /^Entry type: PrivateKeyEntry/{if(!d){print a; d=1}}')"
[ -n "$ALIAS" ] || { echo "::error::Aucune clé privée dans le fichier."; exit 1; }
echo "Entrée trouvée dans la clé : $ALIAS"
test -s "$AAB"
jarsigner -keystore "$KS_FILE" -storetype PKCS12 -storepass:env KS_PW \
  -sigalg SHA256withRSA -digestalg SHA-256 "$AAB" "$ALIAS" > /dev/null
EMPREINTE="$(keytool -list -v -keystore "$KS_FILE" -storetype PKCS12 -storepass:env KS_PW -alias "$ALIAS" 2>/dev/null \
             | tr -d '\r' | awk '/SHA256:/{if(!d){print $2; d=1}}')"
[ -n "$EMPREINTE" ]
# La clé ne sert plus : elle est effacée AVANT tout téléchargement.
effacer_cle
echo "Clé et mot de passe effacés de la machine."
echo "empreinte=$EMPREINTE" >> "$SORTIE"
echo "Empreinte SHA-256 du certificat d'envoi : $EMPREINTE"

# Sans « -strict » : un certificat fait maison (auto-signé, sans horodatage) est normal pour Google Play.
jarsigner -verify "$AAB" > "$TMPD/verif.txt" 2>&1 || { cat "$TMPD/verif.txt"; exit 1; }
tr -d '\r' < "$TMPD/verif.txt" > "$TMPD/verif2.txt" && mv "$TMPD/verif2.txt" "$TMPD/verif.txt"
grep -q "^jar verified" "$TMPD/verif.txt" || { cat "$TMPD/verif.txt"; echo "::error::Signature non reconnue."; exit 1; }
if grep -qi "unsigned entries" "$TMPD/verif.txt"; then echo "::error::Des parties du fichier ne sont pas signées."; exit 1; fi
echo "jar verified."
CERT_FP="$(keytool -printcert -jarfile "$AAB" | tr -d '\r' | awk '/SHA256:/{if(!d){print $2; d=1}}')"
echo "Certificat lu dans le fichier : $CERT_FP"
[ "$CERT_FP" = "$EMPREINTE" ] || { echo "::error::Le fichier n'est pas signé par la clé posée."; exit 1; }

BT="$TMPD/bundletool.jar"
curl -fsSL -o "$BT" "https://github.com/google/bundletool/releases/download/${BUNDLETOOL_VERSION}/bundletool-all-${BUNDLETOOL_VERSION}.jar"
echo "${BUNDLETOOL_SHA256}  $BT" | sha256sum -c - > /dev/null || { echo "::error::bundletool n'a pas l'empreinte attendue."; exit 1; }
java -jar "$BT" validate --bundle="$AAB" > /dev/null
M="$(java -jar "$BT" dump manifest --bundle="$AAB" | tr -d '\r')"
PAQ="$(printf '%s' "$M" | grep -o 'package="[^"]*"' | sed -n 1p | cut -d'"' -f2)"
VC="$(printf '%s' "$M" | grep -o 'android:versionCode="[^"]*"' | sed -n 1p | cut -d'"' -f2)"
VN="$(printf '%s' "$M" | grep -o 'android:versionName="[^"]*"' | sed -n 1p | cut -d'"' -f2)"
TS="$(printf '%s' "$M" | grep -o 'android:targetSdkVersion="[^"]*"' | sed -n 1p | cut -d'"' -f2)"
echo "Nom : $PAQ · numéro : $VC · version : $VN · Android visé : $TS"
[ "$PAQ" = "$ATTENDU_PAQUET" ] || { echo "::error::Nom inattendu : $PAQ"; exit 1; }
[ -n "$VC" ] && [ -n "$VN" ]
if printf '%s' "$M" | grep -q 'com.google.android.gms.permission.AD_ID'; then
  echo "::error::Le fichier demande l'identifiant publicitaire (AD_ID)."; exit 1
fi
PERMS="$(printf '%s\n' "$M" | grep -o 'android:name="android.permission[^"]*"' | cut -d'"' -f2 | sed 's/^android.permission.//' | sort -u | paste -sd, -)"
echo "Permissions : $PERMS"
{ echo "permissions=$PERMS"; echo "paquet=$PAQ"; echo "numero=$VC"; echo "version=$VN"; echo "cible=$TS"; } >> "$SORTIE"
rm -f "$BT"
ls -l "$AAB"
