#!/bin/bash
# Contrôle seulement : la vraie application, construite pour l'iPhone et l'iPad simulés d'Apple. $1 = dossier de l'application construite.
set -u; APP="$1"; SORTIE=/tmp/tout; mkdir -p "$SORTIE"
choisir() { xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']; noms=sys.argv[1].split('|')
l=[(k,x) for k in sorted(d) if 'iOS' in k for x in d[k]]
for n in noms:
  t=[x for k,x in l if x['name']==n]
  if t: print(t[-1]['udid']+' '+n); break
" "$1"; }
for groupe in "iPhone 17|iPhone 16 Pro|iPhone 17 Pro" "iPad (A16)|iPad Air 11-inch (M3)|iPad Air 11-inch (M4)|iPad (10th generation)"; do
  read -r UDID NOM <<< "$(choisir "$groupe")"; [ -n "${UDID:-}" ] || { echo "aucun appareil : $groupe"; xcrun simctl list devices available | head -40; continue; }
  COURT=$(echo "$NOM" | tr -c 'A-Za-z0-9\n' '-'); echo "=== $NOM $UDID"
  xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b | tail -1
  for code in avant apres; do
    rm -rf "$APP/public"; cp -R "/tmp/www-$code" "$APP/public"
    xcrun simctl uninstall "$UDID" ma.kalimati.app 2>/dev/null; xcrun simctl install "$UDID" "$APP"
    xcrun simctl launch "$UDID" ma.kalimati.app; debut=$SECONDS; vus=""
    DOC="$(xcrun simctl get_app_container "$UDID" ma.kalimati.app data)/Documents"; echo "dossier $DOC"
    while [ $((SECONDS-debut)) -lt 150 ]; do
      for f in "$DOC"/essai-*.json; do [ -e "$f" ] || continue; q=$(basename "$f" .json); q=${q#essai-}; case " $vus " in *" $q "*) continue;; esac
        vus="$vus $q"; [ "$q" = FIN ] || xcrun simctl io "$UDID" screenshot "$SORTIE/$code-$COURT-$q.png" >/dev/null 2>&1; cp "$f" "$SORTIE/$code-$COURT-$q.json"; echo "$code $NOM $q à $((SECONDS-debut)) s : $(cat "$f")"; done
      case " $vus " in *" FIN "*) break;; esac; sleep 1
    done
    [ -n "$vus" ] || xcrun simctl io "$UDID" screenshot "$SORTIE/$code-$COURT-aucun-signal.png"
    xcrun simctl terminate "$UDID" ma.kalimati.app 2>/dev/null
  done
  xcrun simctl shutdown "$UDID"
done
