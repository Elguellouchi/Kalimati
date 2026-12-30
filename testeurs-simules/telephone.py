"""TESTEURS SIMULÉS de Kalimati. Ni de vrais enfants, ni de vrais parents, ni de vrais professionnels.

Joue une liste de gestes sur un téléphone simulé et garde une image après chaque geste.
Surcouche de l'outil mobile-agent-testers (dossier outil/, licence MIT) : sa classe Browser fait les touchers,
les glissements et la liste des boutons. Ici, ce qui lui manquait pour Kalimati : tenir le doigt 3,5 secondes sur
le cadenas, couper internet, donner un fichier, dire quel son démarre, flouter les mots pour le testeur qui ne lit pas.

  python3 telephone.py <profil> <fichier de gestes> <dossier de sortie>
"""
import json
import os
import re
import sys
import time
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI / "outil"))
from browser import Browser  # noqa: E402
from page_js import ELEMENTS_JS, PAN_JS  # noqa: E402
import a11y  # noqa: E402
import color_filter  # noqa: E402

URL = os.environ.get("KALIMATI_URL", "http://127.0.0.1:4173/")
RACINE = ICI.parent

# Posé avant la page. Il note ce qu'une vraie personne entendrait ou verrait en dehors de la page. Rien n'est envoyé.
TEMOINS_JS = r"""(() => {
  if (window.__temoins) return; window.__temoins = true;
  const dire = (quoi, valeur) => { try { window.__noter(quoi, String(valeur).slice(0, 400)); } catch { /* page fermée */ } };
  const nom = (u) => { try { return decodeURIComponent(new URL(u, location.href).pathname.split('/').slice(-3).join('/')); } catch { return String(u).slice(0, 80); } };
  const origine = new WeakMap(); const tampons = new WeakMap(); const adresses = new Map();
  const jouer = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    const u = this.currentSrc || this.src || '';
    if (!this.muted && this.volume > 0) dire('son', adresses.get(u) || (u.startsWith('blob:') ? 'enregistrement gardé dans le téléphone' : nom(u)));
    return jouer.apply(this, a);
  };
  const lire = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () { const b = await lire.call(this); if (this.url) origine.set(b, nom(this.url)); return b; };
  for (const Nom of ['AudioContext', 'webkitAudioContext']) {
    const C = window[Nom]; if (!C) continue; const P = (window.BaseAudioContext || C).prototype; const decoder = P.decodeAudioData;
    if (P.__vu) continue; P.__vu = true;
    P.decodeAudioData = function (b, ok, ko) {
      const de = origine.get(b);
      const p = decoder.call(this, b, ok ? (t) => { if (de) tampons.set(t, de); ok(t); } : undefined, ko);
      return p && p.then ? p.then((t) => { if (de) tampons.set(t, de); return t; }) : p;
    };
  }
  if (window.AudioBufferSourceNode) {
    const partir = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer && this.buffer.duration > 0.12) dire('son', tampons.get(this.buffer) || `durée ${this.buffer.duration.toFixed(1)} s`);
      return partir.apply(this, a);
    };
  }
  if ('speechSynthesis' in window) {
    const parler = window.speechSynthesis.speak;
    try { SpeechSynthesis.prototype.speak = function (u) { if (u && u.text && u.text.trim() && u.volume !== 0) dire('voix du téléphone', `${u.lang || '?'} : ${u.text}`); return parler.call(this, u); }; } catch { /* absent */ }
  }
  window.print = () => dire('imprimer', document.title);
  // La fenêtre « Partager » et le presse-papiers des vrais téléphones n'existent pas ici : ils sont imités.
  const android = /Android/.test(navigator.userAgent);
  const permis = (f) => !android || /^(image|audio|video|text)\//.test(f.type) || f.type === 'application/pdf';
  const enTexte = (f) => new Promise((r) => { const l = new FileReader(); l.onload = () => r(String(l.result).split(',')[1] || ''); l.readAsDataURL(f); });
  const poser = (objet, cle, valeur) => { try { Object.defineProperty(objet, cle, { configurable: true, value: valeur }); } catch { /* refusé */ } };
  poser(Navigator.prototype, 'canShare', (d = {}) => (d.files ? d.files.length > 0 && Array.from(d.files).every(permis) : Boolean(d.text || d.url || d.title)));
  poser(Navigator.prototype, 'share', async (d = {}) => {
    for (const f of d.files || []) { if (!permis(f)) throw new DOMException('refusé', 'NotAllowedError'); await window.__recevoir(f.name, await enTexte(f)); }
    dire('fenêtre Partager', [d.title, d.text, d.url, ...Array.from(d.files || []).map((f) => `fichier ${f.name}`)].filter(Boolean).join(' · '));
  });
  const presse = { writeText: async (t) => { await window.__copier(String(t)); }, readText: async () => window.__coller() };
  try { Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: () => presse }); } catch { /* refusé */ }
})();"""

# Pour les profils de contrôle : quel bouton reçoit vraiment le toucher.
CLICS_JS = r"""(() => {
  const nom = (e) => e ? `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} « ${(e.getAttribute?.('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)} »` : 'rien';
  for (const t of ['contextmenu', 'click']) window.addEventListener(t, (ev) => { try { window.__noter(t === 'click' ? 'toucher reçu par' : 'appui long vu par', nom(ev.target.closest?.('button,a,summary,label,li,input') || ev.target)); } catch { /* page fermée */ } }, true);
})();"""

# Les rectangles des lettres et des chiffres visibles (pas les dessins), pour les flouter.
LETTRES_JS = r"""() => {
  const v = window.visualViewport; const out = []; const rg = document.createRange();
  const S = v ? v.scale : 1, ox = v ? v.offsetLeft : 0, oy = v ? v.offsetTop : 0;
  const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = marche.nextNode())) {
    const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(p.tagName)) continue;
    for (const m of n.data.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\p{P}\p{Zs}]*/gu)) {
      rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].trimEnd().length);
      for (const r of rg.getClientRects()) {
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (r.width < 2 || cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
        const haut = document.elementFromPoint(cx, cy);
        if (haut && !(haut === p || haut.contains(p) || p.contains(haut)) && getComputedStyle(p).pointerEvents !== 'none') continue;
        out.push([(r.left - ox) * S, (r.top - oy) * S, (r.right - ox) * S, (r.bottom - oy) * S]);
      }
    }
  }
  for (const c of document.querySelectorAll('input,textarea,select')) { const r = c.getBoundingClientRect(); if (r.width > 40 && r.bottom > 0 && r.top < innerHeight) out.push([r.left, r.top, r.right, r.bottom]); }
  return out;
}"""

# Où en sont toutes les zones qui défilent.
PLACES_JS = "() => [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 2 && e.scrollTop > 0).map((e) => Math.round(e.scrollTop)).join()"

net = lambda s: re.sub(r"\s+", " ", str(s or "")).strip()  # noqa: E731
cle = lambda s: re.sub(r"[^\w]+", " ", net(s).lower()).strip()  # noqa: E731


class Echec(Exception):
    """Un geste impossible à l'écran : le parcours s'arrête là, avec l'image."""


class Telephone(Browser):
    def __init__(self, pw, profil, sortie):
        self.pw, self.profil, self.sortie = pw, profil, sortie
        self.device = dict(pw.devices[profil["telephone"]])
        self.engine = self.device.pop("default_browser_type")
        self.hosts, self.home, self.blocked_link = [], "127.0.0.1", False
        self.events, self.vie, self.dehors = {}, [], {}
        self.presse, self.choix, self.en_main, self.reponse = "", None, None, "annuler"
        self.a_ranger, self.telephones, self.numero, self.a_nous = [], {}, 0, False
        self.fichiers = sortie / "fichiers-du-telephone"
        self.fenetres, self.debit = {}, profil.get("reglages", {}).get("internet") == "lent"
        # « micro » : un faux micro et une fausse caméra existent, et le téléphone refuse de les prêter.
        faux = ["--use-fake-device-for-media-stream"] if self.engine == "chromium" and profil.get("reglages", {}).get("micro") else []
        self.browser = getattr(pw, self.engine).launch(headless=True, args=faux)
        self.prendre(1)

    # --- un ou deux téléphones ---
    def prendre(self, n):
        """Prend le téléphone n en main ; un numéro jamais vu est un téléphone vide."""
        if n not in self.telephones:
            r = self.profil.get("reglages", {})
            contexte = self.browser.new_context(**dict(
                self.device, locale=self.profil["locale"], timezone_id="Africa/Casablanca", color_scheme=r.get("THEME", "light"),
                reduced_motion="reduce" if r.get("REDUCE_MOTION") == "true" else "no-preference",
                contrast="more" if r.get("INCREASE_CONTRAST") == "true" else "no-preference", accept_downloads=True))
            contexte.expose_binding("__noter", lambda src, quoi, valeur: self.vie.append(self.lisible(quoi, valeur)))
            contexte.expose_binding("__copier", lambda src, t: self.copier(t))
            contexte.expose_binding("__coller", lambda src: self.presse)
            contexte.expose_binding("__recevoir", lambda src, nom, b64: self.recevoir(nom, b64))
            contexte.add_init_script(TEMOINS_JS)
            if r.get("clics"):
                contexte.add_init_script(CLICS_JS)
            contexte.on("request", self.guetter)
            contexte.on("page", self.onglet)
            self.telephones[n] = {"contexte": contexte, "pages": []}
        self.numero, t = n, self.telephones[n]
        self.context, self.pages = t["contexte"], t["pages"]
        if not self.pages:
            self.ouvrir()

    def surveiller(self, page):
        self._watch(page, opened=False)
        page.on("dialog", self.fenetre)
        page.on("download", lambda d: self.a_ranger.append(d))
        page.on("filechooser", self.demander_fichier)

    def onglet(self, page):
        if not self.a_nous:  # ouvert par Kalimati, pas par nous
            self.surveiller(page)
            self.vie.append("un nouvel onglet s'est ouvert (« retour » le ferme)")

    def nouvelle_page(self):
        self.a_nous = True
        page = self.context.new_page()
        self.a_nous = False
        return page

    def ouvrir(self):
        self.surveiller(self.nouvelle_page())
        if self.debit:
            self.ralentir()
        debut = time.time()
        try:
            self.page.goto(URL, wait_until="commit" if self.debit else "domcontentloaded", timeout=60000)
            if self.debit:
                self.page.screenshot(path=str(self.sortie / "ecran-au-debut.png"), scale="css")
                self.page.get_by_role("button").first.wait_for(state="visible", timeout=120000)
                self.vie.append(f"premier bouton visible après {time.time() - debut:.0f} secondes")
                self.page.get_by_text("Commencer maintenant").first.wait_for(state="visible", timeout=120000)
                self.vie.append(f"« Commencer maintenant » visible après {time.time() - debut:.0f} secondes")
        except Exception as e:  # hors ligne sans copie : c'est ce que la personne voit
            self.vie.append(f"la page ne s'ouvre pas : {str(e).splitlines()[0][:160]}")
        self.pump(3500)

    # --- ce que la personne entend, reçoit ou voit hors de la page ---
    def lisible(self, quoi, valeur):
        return {"son": f"un son enregistré démarre : {valeur}", "voix du téléphone": f"la voix du téléphone parle ({valeur})",
                "imprimer": "la fenêtre Imprimer du téléphone s'ouvre", "fenêtre Partager": f"la fenêtre Partager du téléphone s'ouvre (imitée) : {valeur}"}.get(quoi, f"{quoi} : {valeur}")

    def copier(self, t):
        self.presse = t
        self.vie.append(f"copié dans le téléphone : « {t[:300]} »")

    def recevoir(self, nom, b64):
        import base64
        self.fichiers.mkdir(parents=True, exist_ok=True)
        (self.fichiers / Path(nom).name).write_bytes(base64.b64decode(b64))

    def guetter(self, requete):
        m = re.match(r"(?:https?|wss?)://([^/:]+)", requete.url)
        if m and m.group(1) not in ("127.0.0.1", "localhost"):
            self.dehors[m.group(1)] = self.dehors.get(m.group(1), 0) + 1

    def fenetre(self, d):
        oui = d.type == "alert" or self.reponse == "ok"
        self.vie.append(f"le téléphone affiche une fenêtre : « {net(d.message)[:400]} ». " + (
            "Un seul bouton, OK : touché." if d.type == "alert" else f"Réponse donnée : {'OK' if oui else 'Annuler'}."))
        self.reponse = "annuler"
        d.accept() if oui else d.dismiss()

    def demander_fichier(self, c):
        self.choix = c
        self.vie.append("le téléphone demande une photo ou un fichier : le donner avec le geste « fichier »")
        if self.en_main:
            self.donner(self.en_main)

    def donner(self, nom):
        lieux = [self.fichiers / nom, ICI / "fichiers" / nom] + sorted(self.fichiers.glob(nom))
        chemin = next((p for p in lieux if p.is_file()), None)
        if not chemin:
            raise Echec(f"fichier « {nom} » introuvable dans ce téléphone")
        if not self.choix:
            self.en_main = nom
            return
        self.choix.set_files(str(chemin))
        self.choix, self.en_main = None, None
        self.vie.append(f"fichier donné : {chemin.name}")

    def ranger(self):
        while self.a_ranger:
            d = self.a_ranger.pop(0)
            self.fichiers.mkdir(parents=True, exist_ok=True)
            try:
                d.save_as(str(self.fichiers / Path(d.suggested_filename).name))
                self.vie.append(f"fichier rangé dans Téléchargements : {d.suggested_filename}")
            except Exception as e:
                self.vie.append(f"fichier non rangé : {str(e).splitlines()[0][:120]}")

    # --- trouver un bouton comme une personne : seulement s'il est visible ---
    def viser(self, g):
        if "x" in g and "y" in g:
            return float(g["x"]), float(g["y"]), None
        voulu, rang = g.get("texte", ""), int(g.get("n", 1)) - 1
        els = self.page.evaluate(ELEMENTS_JS)["elements"]
        for sorte in (("button", "field"), ("text",)):
            lot = [e for e in els if e["kind"] in sorte]
            for egal in (lambda e: net(e["name"]) == net(voulu), lambda e: cle(e["name"]) == cle(voulu),
                         lambda e: cle(e["name"]).startswith(cle(voulu)), lambda e: cle(voulu) in cle(e["name"])):
                bons = [e for e in lot if (cle(voulu) or net(voulu)) and egal(e)]
                if len(bons) > rang:
                    e = bons[rang]
                    return e["x"] + e["w"] / 2, e["y"] + e["h"] / 2, (e["name"], len(bons))
        raise Echec(f"« {voulu} » n'est pas visible sur cet écran")

    def cmd_scroll(self, a):
        """Un doigt qui fait monter la page d'environ 40 % de l'écran (l'outil faisait 60 % et sautait des morceaux)."""
        t = self.page.viewport_size
        dy = round(t["height"] * 0.4) * (-1 if a and a[0] == "up" else 1)
        if self.engine != "chromium":
            self.page.evaluate(PAN_JS, [t["width"] // 2, t["height"] // 2, 0, dy])
            return
        x, y = self.to_input(t["width"] // 2, t["height"] // 2)
        cdp = self.context.new_cdp_session(self.page)
        cdp.send("Input.synthesizeScrollGesture", {"x": x, "y": y, "yDistance": -dy, "gestureSourceType": "touch", "speed": 1200})
        cdp.detach()

    def ralentir(self):
        """Un internet lent (2 secondes d'attente, 50 Ko par seconde), possible seulement sur le type Android."""
        cdp = self.context.new_cdp_session(self.page)
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 2000, "downloadThroughput": 50000, "uploadThroughput": 20000})

    def bouger(self, haut):
        avant = self.page.evaluate(PLACES_JS)
        self.cmd_scroll(["up" if haut else "down"])
        self.pump(500)
        if self.page.evaluate(PLACES_JS) == avant:  # deuxième essai, avec le doigt : l'outil perd parfois le premier
            t = self.page.viewport_size
            y1, y2 = (t["height"] * 0.3, t["height"] * 0.8) if haut else (t["height"] * 0.8, t["height"] * 0.3)
            self.cmd_swipe([t["width"] * 0.5, y1, t["width"] * 0.5, y2])
            self.pump(500)
        return self.page.evaluate(PLACES_JS) != avant

    def geste(self, g):
        quoi = g["do"]
        if quoi in ("toucher", "tenir", "double"):
            x, y, qui = self.viser(g)
            if qui and qui[1] > 1 and "n" not in g:
                self.vie.append(f"{qui[1]} boutons portent ce nom, le premier est touché")
            if quoi == "tenir":
                s = min(8.0, float(g.get("s", 3.5)))
                (self.touch if self.engine == "chromium" else self.drag)([(x, y)], hold=s)
            else:
                self.cmd_tap([x, y])
                if quoi == "double":
                    self.pump(int(g.get("ms", 120)))
                    self.cmd_tap([x, y])
        elif quoi == "ecrire":
            r = self.cmd_type([str(g.get("texte", ""))])
            if not r.get("focused"):
                raise Echec("aucune case n'attend du texte : la toucher d'abord")
        elif quoi == "coller":
            if not self.cmd_type([self.presse]).get("focused"):
                raise Echec("aucune case n'attend du texte : la toucher d'abord")
        elif quoi == "defiler":
            if not self.bouger(g.get("sens") == "haut"):
                self.vie.append("la page n'a pas bougé : rien de plus dans ce sens")
        elif quoi == "glisser":
            self.cmd_swipe([g["x1"], g["y1"], g["x2"], g["y2"]])
        elif quoi == "choisir":
            x, y, _ = self.viser({k: v for k, v in g.items() if k != "option"})
            r = self.cmd_choose([x, y, g["option"]])
            if r.get("error"):
                raise Echec(r["error"])
        elif quoi == "retour":
            if (self.cmd_back([]) or {}).get("note"):
                self.vie.append("plus de page avant celle-ci : sur un vrai Android, ce geste sort de Kalimati")
        elif quoi == "entree":
            self.cmd_enter([])
        elif quoi == "quitter_revenir":  # Kalimati est fermée, puis rouverte plus tard
            for p in list(self.pages):
                p.close()
            self.pages.clear()
            self.ouvrir()
        elif quoi == "internet":
            self.context.set_offline(g.get("etat") == "coupe")
            self.vie.append("internet est coupé" if g.get("etat") == "coupe" else "internet est revenu")
        elif quoi == "fichier":
            self.donner(g["nom"])
        elif quoi == "repondre":  # la réponse à la PROCHAINE fenêtre OK / Annuler
            self.reponse = "ok" if g.get("avec") == "ok" else "annuler"
        elif quoi == "telephone":
            self.prendre(int(g["n"]))
        elif quoi == "tourner":
            t = self.page.viewport_size
            self.page.set_viewport_size({"width": t["height"], "height": t["width"]})
        elif quoi == "fenetre":  # une deuxième fenêtre de Kalimati dans le même téléphone
            self.fenetres.setdefault(1, self.pages[0])
            n = int(g["n"])
            if n not in self.fenetres:
                self.ouvrir()
                self.fenetres[n] = self.page
            else:
                self.pages.remove(self.fenetres[n])
                self.pages.append(self.fenetres[n])
                self.page.bring_to_front()
            self.vie.append(f"fenêtre {n} de Kalimati")
        elif quoi == "chercher":  # descend jusqu'à voir ces mots, et compte les défilements
            for n in range(40):
                try:
                    self.viser(g)
                    break
                except Echec:
                    if not self.bouger(g.get("sens") == "haut"):
                        raise Echec(f"« {g.get('texte')} » introuvable jusqu'en bas ({n} défilements)")
            self.vie.append(f"trouvé après {n} défilement(s)")
        elif quoi == "horloge":  # le téléphone change de jour ou d'heure
            self.context.clock.set_system_time(g["date"])
            self.vie.append(f"le téléphone est maintenant au {g['date']}")
        elif quoi == "mesurer":
            self.vie.append("mesure : " + json.dumps(self.page.evaluate("""() => ({ langue_du_telephone: navigator.language, en_ligne: navigator.onLine,
              page: document.documentElement.lang, sens: document.documentElement.dir, heure: new Date().toString().slice(0, 24),
              descendu: [...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => `${e.id || e.className} ${Math.round(e.scrollTop)}`).join(', '),
              au_milieu: [300, 600].map((y) => { const e = document.elementFromPoint(innerWidth / 2, y); return e ? `${e.tagName} ${e.id || e.className} ${getComputedStyle(e).touchAction}` : ''; }) })"""), ensure_ascii=False))
        elif quoi == "attendre":
            self.pump(int(min(20, float(g.get("s", 2))) * 1000))
        else:
            raise Echec(f"geste inconnu : {quoi}")
        self.settle()
        self.pump(1300)
        self.ranger()

    # --- l'image et ce qui est écrit à côté ---
    def image(self, nn, geste, garder, echec=None):
        etat = self.page.evaluate(ELEMENTS_JS)
        technique, vie = self.events_out(), self.vie[:]
        self.vie.clear()
        if not garder:
            return
        png = self.sortie / f"{nn:02d}.png"
        self.page.screenshot(path=str(png), scale="css", timeout=30000)
        aveugle = self.profil.get("reglages", {}).get("mots") is not None
        from PIL import Image, ImageFilter
        im = Image.open(png).convert("RGB")
        if aveugle:
            for x1, y1, x2, y2 in self.page.evaluate(LETTRES_JS):
                b = (max(0, int(x1) - 1), max(0, int(y1)), min(im.width, int(x2) + 2), min(im.height, int(y2) + 1))
                if b[2] - b[0] > 2 and b[3] - b[1] > 2:
                    im.paste(im.crop(b).filter(ImageFilter.GaussianBlur(7)), b)
        filtre = self.profil.get("reglages", {}).get("COLOR_FILTER")
        if filtre:
            im = color_filter.apply(im, filtre)
        im.quantize(256, dither=Image.Dither.NONE).save(png, optimize=True)
        lignes = [f"image {nn:02d} · {etat['w']}x{etat['h']} · téléphone {self.numero}"]
        if geste:
            lignes.append("geste : " + json.dumps(geste, ensure_ascii=False))
        if echec:
            lignes.append(f"GESTE IMPOSSIBLE : {echec}. Le parcours s'arrête ici.")
        lignes.append(f"page descendue de {etat['scroll']} sur {etat['max']} points" if etat["max"] else "la page elle-même ne défile pas (une partie peut défiler)")
        lignes += [f"À CÔTÉ : {v}" for v in vie]
        if not aveugle:
            vus = set()
            for e in etat["elements"]:
                nom, val = net(e["name"])[:110], net(e["value"])[:60]
                l = {"button": "bouton", "field": "case", "text": "texte"}[e["kind"]] + f" « {nom or val} »"
                if val and val != nom:
                    l += f" (valeur : {val})"
                if e.get("options"):
                    l += " (choix : " + " | ".join(e["options"][:25]) + ")"
                l += f" centre=({round(e['x'] + e['w'] / 2)},{round(e['y'] + e['h'] / 2)})"
                if l not in vus:
                    vus.add(l)
                    lignes.append(l)
            controle = a11y.web(etat["elements"], etat["w"], etat["h"])
            if controle:
                lignes.append("CONTRÔLE DE L'OUTIL : " + controle)
        (self.sortie / f"{nn:02d}.txt").write_text("\n".join(lignes) + "\n", encoding="utf-8")
        if technique:
            with open(self.sortie / "technique.txt", "a", encoding="utf-8") as f:
                f.writelines(f"{nn:02d} {net(t)}\n" for t in technique)

    # --- un téléphone déjà utilisé : le vrai premier démarrage, puis huit semaines d'un enfant inventé ---
    def preparer(self):
        if "déjà utilisé" not in self.profil.get("depart", ""):
            return
        p, langue = self.page, {"ar-MA": "dr", "ar-SA": "ar"}.get(self.profil["locale"], "fr")
        for sel in (".onboarding-start", f"[data-onb-lang={langue}]"):
            p.locator(sel).first.click(timeout=8000)
            self.pump(700)
        for i in range(3):
            p.locator("[data-onb-word]").nth(i).click(timeout=5000)
        p.locator("#onb-next").click(timeout=5000)
        self.pump(700)
        p.locator(".onboarding button").first.click(timeout=5000)
        self.pump(500)
        p.locator("#onb-finish").click(timeout=5000)
        self.pump(2500)
        code = (RACINE / "tools/e2e/graine-espaces.mjs").read_text(encoding="utf-8").replace("export async function", "async function", 1)
        p.evaluate("async () => { " + code + "\n return semerEspaces({ motDeLaFamille: 'Doudoublanc' }); }")
        self.geste({"do": "quitter_revenir"})
        self.vie.clear()
        self.events_out()

    def preuve(self):
        """Rien ne sort : une page à part essaie deux adresses du monde, dans ce navigateur."""
        out, p = {}, self.nouvelle_page()
        for u in ("https://example.com/", "https://api.arasaac.org/"):
            try:
                p.goto(u, timeout=8000)
                out[u] = "OUVERTE"
            except Exception as e:
                out[u] = "refusée : " + str(e).splitlines()[0][:120]
        p.close()
        for h in ("example.com", "api.arasaac.org"):
            self.dehors.pop(h, None)
        return out


def main():
    nom, chemin, sortie = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    profil = next(p for p in json.loads((ICI / "profils.json").read_text(encoding="utf-8"))["profils"] if p["id"] == nom)
    liste = json.loads(chemin.read_text(encoding="utf-8"))
    gestes, depuis = liste["gestes"], int(liste.get("depuis", 0))
    sortie.mkdir(parents=True, exist_ok=True)
    from playwright.sync_api import sync_playwright
    debut, fini = time.time(), None
    with sync_playwright() as pw:
        t = Telephone(pw, profil, sortie)
        preuve = t.preuve()
        assert all(v.startswith("refusée") for v in preuve.values()), f"une adresse extérieure s'est ouverte : {preuve}"
        t.preparer()
        t.image(0, None, depuis == 0)
        joues = 0
        for i, g in enumerate(gestes, 1):
            joues = i
            try:
                t.geste(g)
            except Exception as e:  # le testeur lit pourquoi, et change de geste
                fini = str(e).splitlines()[0][:300] if str(e) else e.__class__.__name__
                t.image(i, g, True, fini)
                break
            t.image(i, g, i >= depuis)
        version = t.page.evaluate("() => document.querySelector('meta[name=kalimati-version]')?.content || '?'")
        (sortie / "reseau.json").write_text(json.dumps({
            "testeur_simule": nom, "version": version, "navigateur": t.engine, "gestes_joues": joues, "arret": fini,
            "essai_de_sortie": preuve, "adresses_exterieures_demandees": t.dehors, "secondes": round(time.time() - debut)},
            ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        t.browser.close()


if __name__ == "__main__":
    main()
