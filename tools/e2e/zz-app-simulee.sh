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
    J="$SORTIE/$code-$COURT.log"; : > "$J"; xcrun simctl launch --console-pty "$UDID" ma.kalimati.app > "$J" 2>&1 &
    P=$!; vus=0
    for i in $(seq 1 240); do
      n=$(grep -ac 'ESSAI ' "$J"); if [ "$n" -gt "$vus" ]; then vus=$((vus+1)); q=$(grep -a 'ESSAI ' "$J" | sed -n "${vus}p" | sed -E 's/.*ESSAI ([A-Za-z-]+).*/\1/'); [ "$q" = FIN ] && break; xcrun simctl io "$UDID" screenshot "$SORTIE/$code-$COURT-$q.png" >/dev/null 2>&1; fi
      [ "$i" = 60 ] && [ "$vus" = 0 ] && { xcrun simctl io "$UDID" screenshot "$SORTIE/$code-$COURT-sans-journal.png"; }
      sleep 0.5
    done
    kill $P 2>/dev/null; xcrun simctl terminate "$UDID" ma.kalimati.app 2>/dev/null; grep -a 'ESSAI ' "$J" | cut -c1-700 | sed "s/^/$code $NOM /"
  done
  xcrun simctl shutdown "$UDID"
done
