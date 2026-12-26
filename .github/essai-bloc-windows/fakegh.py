# Faux « gh » pour l'essai du bloc Windows : garde ce qu'il reçoit, ne parle jamais à GitHub.
import os, sys
mode = os.environ.get("FAKEGH_MODE", "ok")
dossier = os.environ["FAKEGH_DIR"]
args = sys.argv[1:]
with open(os.path.join(dossier, "appels.txt"), "a", encoding="utf-8") as f:
    f.write(" ".join(a for a in args) + "\n")
if args[:2] == ["auth", "status"]:
    if mode == "notauth":
        sys.stderr.write("You are not logged into any GitHub hosts. To log in, run: gh auth login\n")
        sys.exit(1)
    sys.stderr.write("github.com\n  Logged in to github.com account essai (keyring)\n")
    sys.exit(0)
if args[:2] == ["secret", "set"]:
    if mode == "refuse":
        sys.stderr.write("failed to fetch public key: HTTP 403: Resource not accessible\n")
        sys.exit(1)
    nom = args[2]
    donnees = sys.stdin.buffer.read()
    with open(os.path.join(dossier, nom), "wb") as f:
        f.write(donnees)
    sys.stderr.write("\u2713 Set Actions secret %s for Elguellouchi/Kalimati\n" % nom)
    sys.exit(0)
sys.stderr.write("fake gh: commande inconnue\n")
sys.exit(2)
