#!/bin/sh
# L'iPhone simulé d'Apple, avec un vieil iOS, face à l'ancien code (4173) puis au nouveau (4174). Photos seulement.
mkdir -p /tmp/out; sw_vers; uname -m; xcodebuild -version; ls -d /Applications/Xcode*.app
echo "--- iOS déjà là"; xcrun simctl list runtimes
essayer() { # iOS, modèle
  ID=$(xcrun simctl list runtimes -j | python3 -c "import json,sys; r=[x for x in json.load(sys.stdin)['runtimes'] if x['version'].startswith('$1') and x['name'].startswith('iOS') and x.get('isAvailable')]; print(r[0]['identifier'] if r else '')")
  [ -n "$ID" ] || { echo "iOS $1 : pas là"; return; }
  echo "--- iOS $1 : $ID"; U=$(xcrun simctl create "vieux-$1" "$2" "$ID") || return
  xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b | tail -3
  for v in avant:4173 apres:4174; do
    N=${v%%:*}; P=${v##*:}; xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 45; xcrun simctl io "$U" screenshot "/tmp/out/simulateur-ios$1-$N.png"
    xcrun simctl openurl "$U" "http://127.0.0.1:$P/"; sleep 20; xcrun simctl io "$U" screenshot "/tmp/out/simulateur-ios$1-$N-2e-ouverture.png"
  done
  xcrun simctl shutdown "$U"; xcrun simctl delete "$U"
}
echo "--- demander iOS 16.0 à Apple"; (time xcodebuild -downloadPlatform iOS -buildVersion 16.0) 2>&1 | tail -8
which xcodes && { xcodes runtimes 2>/dev/null | grep -i "ios 1[56]" ; echo "--- demander iOS 15.5"; (time xcodes runtimes install "iOS 15.5") 2>&1 | tail -8; echo "--- demander iOS 16.0 (xcodes)"; (time xcodes runtimes install "iOS 16.0") 2>&1 | tail -8; }
xcrun simctl list runtimes; df -h / | tail -1
essayer 15.5 "iPhone 8"; essayer 16.0 "iPhone 8"; essayer 16.2 "iPhone 8"; essayer 16.4 "iPhone 8"
