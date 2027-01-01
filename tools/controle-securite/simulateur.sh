#!/bin/sh
# L'iPhone simulé d'Apple, sur plusieurs iOS, face à l'ancien code puis au nouveau. Un appareil neuf pour chaque essai : jamais l'onglet d'un autre code devant.
# 4173/4174 = les serveurs nus, ce que verrait une famille ; 4183/4184 = les mêmes, derrière un témoin qui écrit les erreurs de la page.
mkdir -p /tmp/out; sw_vers; uname -m; xcodebuild -version
MOI=$(dirname "$0")
appareil() { U=$(xcrun simctl create "essai" "$1" "$2") || return 1; xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b | tail -1; sleep 15; }
photo() { xcrun simctl io "$U" screenshot "/tmp/out/$1.png" 2>/dev/null; }
essayer() { # iOS, modèle
  ID=$(xcrun simctl list runtimes -j | python3 -c "import json,sys; r=[x for x in json.load(sys.stdin)['runtimes'] if x['version'].startswith('$1') and x['name'].startswith('iOS') and x.get('isAvailable')]; print(r[0]['identifier'] if r else '')")
  [ -n "$ID" ] || { echo "iOS $1 : pas là"; return; }
  echo "--- iOS $1 : $ID"
  for v in avant:4173:4183 apres:4174:4184; do
    N=$(echo $v | cut -d: -f1); P=$(echo $v | cut -d: -f2); J=$(echo $v | cut -d: -f3)
    appareil "$2" "$ID" || return
    node "$MOI/serveur-journal.mjs" $P $J "/tmp/out/journal-ios$1-$N.txt" & S=$!
    sleep 1; xcrun simctl openurl "$U" "http://127.0.0.1:$J/"; sleep 110; photo "simulateur-ios$1-$N-temoin"
    kill $S; xcrun simctl shutdown "$U"; xcrun simctl delete "$U"
    appareil "$2" "$ID" || return
    xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 30; photo "simulateur-ios$1-$N-30s"; sleep 60; photo "simulateur-ios$1-$N-90s"
    xcrun simctl terminate "$U" com.apple.mobilesafari; sleep 2; xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 25; photo "simulateur-ios$1-$N-rouvert"
    xcrun simctl shutdown "$U"; xcrun simctl delete "$U"
  done
}
telecharger() { echo "--- demander iOS $1 à Apple"; (time xcodebuild -downloadPlatform iOS -buildVersion "$1") 2>&1 | tail -c 400; }
essayer 18.5 "iPhone 16"
telecharger 16.0; essayer 16.0 "iPhone 8"
telecharger 16.4; essayer 16.4 "iPhone 8"
echo "--- demander iOS 15.5"; (time sudo xcodes runtimes install "iOS 15.5") 2>&1 | tail -8; xcrun simctl list runtimes | grep iOS; df -h / | tail -1; essayer 15.5 "iPhone 8"
exit 0
