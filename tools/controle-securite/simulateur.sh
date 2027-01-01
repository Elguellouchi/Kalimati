#!/bin/sh
# L'iPhone simulé d'Apple, avec un vieil iOS, face à l'ancien code puis au nouveau.
# 4173/4174 = les serveurs nus ; 4183/4184 = les mêmes, derrière un témoin qui écrit les erreurs de la page.
mkdir -p /tmp/out; sw_vers; uname -m; xcodebuild -version
MOI=$(dirname "$0")
essayer() { # iOS, modèle
  ID=$(xcrun simctl list runtimes -j | python3 -c "import json,sys; r=[x for x in json.load(sys.stdin)['runtimes'] if x['version'].startswith('$1') and x['name'].startswith('iOS') and x.get('isAvailable')]; print(r[0]['identifier'] if r else '')")
  [ -n "$ID" ] || { echo "iOS $1 : pas là"; return; }
  echo "--- iOS $1 : $ID"
  for v in avant:4173:4183 apres:4174:4184; do
    N=$(echo $v | cut -d: -f1); P=$(echo $v | cut -d: -f2); J=$(echo $v | cut -d: -f3)
    U=$(xcrun simctl create "vieux-$1-$N" "$2" "$ID") || return
    xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b | tail -1
    xcrun simctl openurl "$U" "http://127.0.0.1:$P/vide.txt"; sleep 40 # Safari fini de s'installer
    node "$MOI/serveur-journal.mjs" $P $J "/tmp/out/journal-ios$1-$N.txt" & S=$!
    sleep 1; xcrun simctl openurl "$U" "http://127.0.0.1:$J/"
    for s in 20 40 60 60; do sleep $s; T=$((${T:-0}+s)); xcrun simctl io "$U" screenshot "/tmp/out/simulateur-ios$1-$N-journal-$T.png" 2>/dev/null; done; T=0
    kill $S
    # Le code nu, sans témoin : ce que verrait une famille.
    xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 120; xcrun simctl io "$U" screenshot "/tmp/out/simulateur-ios$1-$N.png" 2>/dev/null
    xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 40; xcrun simctl io "$U" screenshot "/tmp/out/simulateur-ios$1-$N-2e-ouverture.png" 2>/dev/null
    xcrun simctl shutdown "$U"; xcrun simctl delete "$U"
  done
}
telecharger() { echo "--- demander iOS $1 à Apple"; (time xcodebuild -downloadPlatform iOS -buildVersion "$1") 2>&1 | tail -c 600; }
case "$IOS" in
  18.5) ;;
  15.5) echo "--- demander iOS 15.5"; (time sudo xcodes runtimes install "iOS 15.5") 2>&1 | tail -8 ;;
  *) telecharger "$IOS" ;;
esac
xcrun simctl list runtimes | grep iOS; df -h / | tail -1
essayer "$IOS" "iPhone 8"
[ "$IOS" = 18.5 ] && essayer 18.5 "iPhone 16"
exit 0
