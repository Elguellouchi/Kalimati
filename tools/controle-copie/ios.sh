#!/bin/bash
# Contrôle seulement : la vraie application sur un iPhone simulé d'Apple. $1 = l'application construite. Sa mémoire n'est pas limitée comme celle d'un vrai iPhone.
set -u; APP="$1"; SORTIE=/tmp/out; mkdir -p "$SORTIE"
UDID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; l=[x for k in sorted(d) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')]
print(l[-1]['udid']); print(l[-1]['name'], file=sys.stderr)")
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b | tail -1; xcrun simctl list runtimes | grep iOS | tail -1 | tee "$SORTIE/appareil.txt"
for code in avant apres; do
  rm -rf "$APP/public"; cp -R "/tmp/www-$code" "$APP/public"; xcrun simctl uninstall "$UDID" ma.kalimati.app 2>/dev/null; xcrun simctl install "$UDID" "$APP"
  xcrun simctl launch "$UDID" ma.kalimati.app; debut=$SECONDS; vus=""; DATA="$(xcrun simctl get_app_container "$UDID" ma.kalimati.app data)"
  while [ $((SECONDS-debut)) -lt 480 ]; do
    for f in "$DATA"/Documents/essai-*.json; do [ -e "$f" ] || continue; q=$(basename "$f" .json); q=${q#essai-}; case " $vus " in *" $q "*) continue;; esac
      vus="$vus $q"; cp "$f" "$SORTIE/$code-$q.json"; echo "$code $q à $((SECONDS-debut)) s : $(cat "$f")"
      case "$q" in *-fin) for s in "$DATA"/Library/Caches/kalimati-*.json "$DATA"/Library/Caches/envoi-*/kalimati-*.json; do [ -e "$s" ] && { echo "$code fichier gardé : $(stat -f %z "$s") octets"; rm -f "$s"; }; done;; esac; done
    case " $vus " in *" FIN "*) break;; esac
    xcrun simctl spawn "$UDID" launchctl list 2>/dev/null | grep -q ma.kalimati.app || { echo "$code : l'application s'est fermée à $((SECONDS-debut)) s, rouverte"; xcrun simctl launch "$UDID" ma.kalimati.app; sleep 5; }
    sleep 1
  done
  xcrun simctl io "$UDID" screenshot "$SORTIE/$code-fin.png" >/dev/null 2>&1; xcrun simctl terminate "$UDID" ma.kalimati.app 2>/dev/null
done
xcrun simctl shutdown "$UDID"
