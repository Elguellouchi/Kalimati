// test-lot-al-a19.mjs — Lot AL, groupe A19 : accords, mot montré et dit dans la langue, mot de la semaine, textes des écrans, passage à l'arabe.
// Node seul : une petite page et une petite mémoire factices. Chaque essai porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ok = (m) => console.log(`✅ ${m}`);
const dodo = (ms = 15) => new Promise((r) => { setTimeout(r, ms); });
const ARABE = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/;

// ---------- La page factice ----------
const veilleurs = new Set();
const dire = (genre, cible, plus = {}) => { for (const v of veilleurs) if (v.cible === cible || v.cible?.contains?.(cible)) v.recus.push({ type: genre, target: cible, addedNodes: [], attributeName: null, ...plus }); };
class Noeud {
  constructor(type) { this.nodeType = type; this.childNodes = []; this.parentNode = null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === document.body; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  contains(n) { let x = n; while (x) { if (x === this) return true; x = x.parentNode; } return false; }
  append(...l) { for (const brut of l.flat(9)) { if (brut === null || brut === undefined || brut === false) continue; const n = brut instanceof Noeud ? brut : new Texte(brut); n.remove(); n.parentNode = this; this.childNodes.push(n); dire('childList', this, { addedNodes: [n] }); } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...l) { for (const n of [...this.childNodes]) n.remove(); this.append(...l); }
  remove() { if (!this.parentNode) return; this.parentNode.childNodes = this.parentNode.childNodes.filter((n) => n !== this); this.parentNode = null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(t) { this.replaceChildren(new Texte(t)); }
}
class Texte extends Noeud {
  constructor(t) { super(3); this.valeur = String(t); }
  get textContent() { return this.valeur; }
  get nodeValue() { return this.valeur; }
  set nodeValue(t) { this.valeur = String(t); dire('characterData', this); }
  get data() { return this.valeur; }
  set data(t) { this.nodeValue = t; }
}
class Element extends Noeud {
  constructor(tag) {
    super(1);
    this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.attrs = {}; this.className = ''; this.dataset = {}; this.value = '';
    this.style = { setProperty() {} };
    const mots = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = { contains: (c) => mots().includes(c), add: (...c) => { this.className = [...new Set([...mots(), ...c])].join(' '); }, remove: (...c) => { this.className = mots().filter((x) => !c.includes(x)).join(' '); }, toggle: (c, on = !mots().includes(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; } };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v); if (['type', 'value', 'id', 'title'].includes(k)) this[k] = String(v); if (k === 'hidden') this.hidden = true; if (k === 'checked') this.checked = true; dire('attributes', this, { attributeName: k }); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {} removeEventListener() {} scrollIntoView() {}
  focus() { document.activeElement = this; }
  closest(sel) { let n = this; while (n) { if (n.nodeType === 1 && sel.split(',').some((s) => egal(n, s.trim()))) return n; n = n.parentNode; } return null; }
  querySelectorAll(sel) { return tous(this).filter((n) => sel.split(',').some((s) => egal(n, s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  click(cible = this) { return this.onclick?.({ target: cible, stopPropagation() {}, preventDefault() {} }); }
}
const tous = (n) => n.childNodes.flatMap((c) => (c.nodeType === 1 ? [c, ...tous(c)] : []));
const egal = (n, sel) => {
  const s = sel.split(' ').at(-1);
  const tag = /^[a-z][\w-]*/i.exec(s)?.[0];
  return (!tag || n.tagName === tag.toUpperCase()) && [...s.matchAll(/\.([\w-]+)/g)].every((m) => n.classList.contains(m[1]))
    && [...s.matchAll(/#([\w-]+)/g)].every((m) => n.attrs.id === m[1])
    && [...s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every((m) => (m[2] === undefined ? n.hasAttribute(m[1]) : n.getAttribute(m[1]) === m[2]));
};
const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
const touches = {};
poser('Node', Noeud); poser('Element', Element); poser('HTMLElement', Element);
poser('NodeFilter', { SHOW_TEXT: 4, SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 });
poser('document', {
  body: new Element('body'), head: new Element('head'), documentElement: new Element('html'), hidden: false, visibilityState: 'visible', activeElement: null,
  createElement: (t) => new Element(t), createTextNode: (t) => new Texte(t), createElementNS: (_, t) => new Element(t), importNode: (n) => n,
  createDocumentFragment: () => new Noeud(11),
  createTreeWalker(racine, quoi = 5) { const l = []; const voir = (n) => { for (const c of n.childNodes) { if ((c.nodeType === 3 && quoi & 4) || (c.nodeType === 1 && quoi & 1)) l.push(c); voir(c); } }; voir(racine); let i = -1; return { currentNode: racine, nextNode() { i += 1; this.currentNode = l[i] || this.currentNode; return l[i] || null; } }; },
  getElementById: (id) => tous(document.body).find((n) => n.attrs.id === id) || null,
  querySelector: (s) => document.body.querySelector(s), querySelectorAll: (s) => document.body.querySelectorAll(s),
  addEventListener(t, f) { (touches[t] ||= new Set()).add(f); }, removeEventListener(t, f) { touches[t]?.delete(f); }, dispatchEvent() {},
});
poser('MutationObserver', class { constructor(f) { this.f = f; this.recus = []; } observe(cible) { this.cible = cible; veilleurs.add(this); } disconnect() { veilleurs.delete(this); this.recus = []; } takeRecords() { return this.recus.splice(0); } });
const livrer = async () => { for (let i = 0; i < 5; i += 1) { for (const v of [...veilleurs]) { const r = v.recus.splice(0); if (r.length) v.f(r, v); } await dodo(2); } };
poser('DOMParser', class { parseFromString() { const svg = new Element('svg'); svg.nodeName = 'svg'; return { documentElement: svg, querySelector: () => null }; } });
poser('requestAnimationFrame', (f) => setTimeout(f, 0)); poser('cancelAnimationFrame', clearTimeout);
poser('CSS', { escape: String }); poser('matchMedia', () => ({ matches: false, addEventListener() {} }));
poser('window', globalThis); poser('addEventListener', () => {}); poser('removeEventListener', () => {}); poser('dispatchEvent', () => {});
poser('navigator', { userAgent: 'essai', onLine: false });
poser('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
URL.createObjectURL = () => 'blob:essai'; URL.revokeObjectURL = () => {};

// ---------- La mémoire factice du téléphone ----------
const magasins = {}; let pleine = false;
class DemandeBase {}
poser('IDBRequest', DemandeBase);
const demande = (tx, action) => { const r = new DemandeBase(); tx.attente += 1; setTimeout(() => { r.result = action(); r.onsuccess?.({ target: r }); tx.attente -= 1; if (!tx.attente) setTimeout(() => tx.oncomplete?.(), 0); }, 0); return r; };
const magasin = (nom, tx) => {
  const m = magasins[nom] ||= new Map();
  const lu = { get: (k) => demande(tx, () => m.get(k)), getAll: () => demande(tx, () => [...m.values()]), count: () => demande(tx, () => m.size) };
  return { ...lu, index: () => lu, createIndex() {}, indexNames: { contains: () => true }, delete: (k) => demande(tx, () => { m.delete(k); }),
    put: (v, k) => { if (pleine) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); return demande(tx, () => { m.set(k ?? v.key ?? v.id, v); return k; }); } };
};
poser('indexedDB', { open: () => { const r = {}; r.result = { objectStoreNames: { contains: () => true }, close() {}, transaction: () => { const tx = { attente: 0, objectStore: (nom) => magasin(nom, tx) }; return tx; } }; setTimeout(() => r.onsuccess?.(), 0); return r; } });

const M = (f) => import(`../modules/${f}.js`);

// ---------- 1. Accords (morphology.js, conjugaison.js) ----------
const { defaultCards } = await import('../data.js');
const morpho = await M('morphology');
{
  const cartes = defaultCards();
  const g = (id) => { const c = cartes.find((x) => x.id === `c-${id}`); assert.ok(c, `carte ${id}`); return c; };
  const phrase = (mots, tense = 'present', lang = 'fr') => morpho.inflectStrip(mots.map((x) => ({ card: typeof x === 'string' ? g(x) : x, lang })), { tense });
  const fr = (mots, t) => phrase(mots, t).sentenceFr;
  const ar = (mots, t) => phrase(mots, t).sentenceAr;
  const verbe = (mot, dr = 'x', arabe = 'س') => ({ id: 'u-1', cat: 'actions', fr: mot, dr, ar: arabe, gram: 'verb' });
  const personne = (mot, arabe) => ({ id: 'u-2', cat: 'personnes', fr: mot, dr: '', ar: arabe, gram: 'person' });

  const oreo = { ...g('manger-biscuit'), fr: 'Oreo', ar: 'أوريو', dr: 'Oreo' };
  assert.equal(fr(['base-je-veux', oreo]), 'Je veux manger Oreo');
  assert.equal(ar(['base-je-veux', oreo]), 'بغيت ناكل أوريو');
  assert.equal(fr([{ ...g('lieux-parc'), fr: 'Mer', ar: 'البحر', dr: 'Lb7er' }]), 'mer');
  ok('A19-01 — une carte renommée garde son nouveau mot, en français et en darija');

  for (const [mot, present, passe] of [['Prendre', 'Je prends', 'J\'ai pris'], ['Acheter', 'J\'achète', 'J\'ai acheté'], ['Finir', 'Je finis', 'J\'ai fini'], ['Se laver', 'Je me lave', 'Je me suis lavée'],
    ['Appeler', 'J\'appelle', 'J\'ai appelé'], ['Tomber', 'Je tombe', 'Je suis tombée'], ['Venir', 'Je viens', 'Je suis venue'], ['Écouter', 'J\'écoute', 'J\'ai écouté']]) {
    assert.equal(fr([verbe(mot)]), present); assert.equal(fr([verbe(mot)], 'past'), passe);
  }
  ok('A19-06, A19-16 — verbes ajoutés par le parent : « Je prends », « J\'achète », « Je suis tombée », jamais « Je achète »');

  const aller = { id: 'w-actions-aller', cat: 'actions', fr: 'Aller', dr: 'Nmchi', ar: 'نمشي', gram: 'verb' };
  assert.equal(ar([aller, 'lieux-ecole'], 'past'), 'مشيت للمدرسة');
  assert.equal(ar([aller, 'lieux-ecole'], 'future'), 'غادي نمشي للمدرسة');
  assert.equal(ar(['personnes-papa', verbe('Tomber', 'Nti7', 'نطيح')]), 'بابا كيطيح');
  assert.equal(ar(['personnes-maman', verbe('Tomber', 'Nti7', 'نطيح')], 'future'), 'ماما غادة تطيح');
  ok('A19-07, A19-08 — en darija, le verbe suit la personne et le temps');

  assert.equal(ar(['personnes-moi', 'emotions-peur'], 'past'), 'أنا كنت خايفة');
  assert.equal(fr(['personnes-moi', 'emotions-peur'], 'past'), 'J\'avais peur');
  assert.equal(fr(['personnes-moi', 'actions-jouer', 'jouer-ballon', 'emotions-content']), 'Je joue au ballon et je suis contente');
  assert.equal(fr(['base-je-veux', 'decrire-petit', 'manger-gateau']), 'Je veux manger un petit gâteau');
  assert.equal(fr(['base-je-veux', 'jouer-musique', 'jouer-ballon']), 'Je veux écouter de la musique et jouer au ballon');
  assert.equal(fr(['personnes-papa', 'base-je-veux', 'besoins-changer']), 'Papa veut se changer');
  assert.equal(fr([personne('Mon frère', 'خويا'), 'emotions-content']), 'Mon frère est content');
  assert.equal(ar([personne('Mon frère', 'خويا'), 'emotions-content']), 'خويا فرحان');
  ok('A19-10, A19-11, A19-12, A19-18, A19-19, A19-20 — émotions, adjectifs, verbe sous-entendu, « Mon frère »');

  // Aucune phrase de deux cartes ne sort vide, avec « Je » mal coupé ou en français du côté darija.
  let vues = 0;
  for (const a of cartes) for (const b of cartes) {
    const r = phrase([a, b]); vues += 1;
    assert.ok(r.sentenceFr && !/\bJe [aeiouhéèêà]/i.test(r.sentenceFr.replace(/\bJe hurle/, '')), r.sentenceFr);
    if (a.ar && b.ar) assert.ok(!LATIN.test(r.sentenceAr), `${r.sentenceFr} → ${r.sentenceAr}`);
  }
  ok(`A19-16, A19-21 — ${vues} phrases de deux cartes : pas de « Je ai », pas de français en darija`);
}

// ---------- 2. Fille ou garçon (A19-14) ----------
{
  const { questionGenre } = await M('genre-enfant');
  for (const lang of ['fr', 'dr', 'ar']) {
    const bloc = questionGenre(lang);
    assert.ok(bloc && bloc.querySelectorAll('button').length === 2, `question en ${lang}`);
    if (lang !== 'fr') assert.ok(!LATIN.test(bloc.textContent), bloc.textContent);
  }
  const bloc = questionGenre('fr');
  const [fille, garcon] = bloc.querySelectorAll('button');
  pleine = true; await garcon.click();
  assert.match(bloc.textContent, /Pas enregistré/);
  pleine = false; await garcon.click();
  assert.equal(morpho.getChildGender(), 'boy');
  assert.deepEqual([fille.getAttribute('aria-pressed'), garcon.getAttribute('aria-pressed')], ['false', 'true']);
  assert.equal(questionGenre('fr'), null, 'une fois la réponse donnée, la question ne revient pas');
  assert.match(morpho.inflectStrip([{ card: defaultCards().find((c) => c.id === 'c-emotions-content'), lang: 'fr' }]).sentenceFr, /content$/);
  await fille.click();
  ok('A19-14 — la question est posée une fois, dans la langue ; un téléphone plein le dit');
}

// ---------- 3. Le filet arabe (texte-arabe.js) ----------
const { loadArabicTexts, toArabic, hasFrench } = await M('texte-arabe');
await loadArabicTexts();
const { setNomsProfil } = await M('morceaux-darija');
{
  setNomsProfil(() => ['Pierre', 'Rose', 'Papa']);
  for (const lang of ['dr', 'ar']) {
    assert.match(toArabic('🎮 Les jeux pour Pierre', lang), /Pierre/);
    assert.match(toArabic('Bonjour Rose !', lang), /Rose/);
    assert.equal(toArabic('Rose', lang), 'Rose');
    assert.ok(!hasFrench(toArabic('Papa', lang)), 'Papa reste traduit');
    assert.match(toArabic('⚠️ Connexion impossible (code 400).', lang), ARABE);
    assert.ok(!/عدد الأطفال/.test(toArabic('Mon enfant mange', lang)), 'compter demande un nombre');
    assert.match(toArabic('3 enfants sur ce téléphone', lang), /عدد الأطفال.*3/);
    assert.match(toArabic('Y.3 — Équilibre sur un pied 3 secondes', lang), /^Y\.3 — [^A-Za-zÀ-ÿ]+$/);
    assert.equal(toArabic('3 × 2', lang), '3 × 2');
  }
  setNomsProfil(() => []);
  assert.ok(ARABE.test(toArabic('Son', 'dr')) && toArabic('Son', 'dr') === 'الصوت');
  ok('A19-04, A19-35, A19-40, A04-46, A14-75, A16-50 — prénoms gardés, codes, nombres, « Son » = الصوت');

  const note = 'Il a mangé, dormi et joué ; ensuite il a pleuré. '.repeat(100);
  const avant = performance.now();
  toArabic(note, 'dr');
  const ms = Math.round(performance.now() - avant);
  assert.ok(ms < 1500, `une note de ${note.length} signes a pris ${ms} ms`);
  ok(`A19-05 — une note de ${note.length} signes ne bloque plus l'écran`);
}

// ---------- 4. Toilettes, chiffres, « content », « gagné » (A19-25, A19-44, A19-03, A03-29) ----------
const DRA = await M('section-i18n-dr-ar'); const AR = await M('section-i18n-ar'); const DR = await M('section-i18n-dr');
{
  const valeurs = (mod) => Object.values(mod).filter((t) => t && typeof t === 'object').flatMap((t) => Object.values(t)).filter((x) => typeof x === 'string');
  for (const texte of valeurs(DRA)) assert.ok(!/بيت الما|الحمام|المرحاض/.test(texte), texte);
  for (const texte of [...valeurs(DRA), ...valeurs(AR)]) assert.ok(!/[٠-٩]/.test(texte), texte);
  let toilettes = 0;
  for (let i = 1; i <= 11; i += 1) for (const [fr] of (await M(`textes-ar-${i}`)).TEXTES) if (/toilette/i.test(fr) && !/\{\d\}/.test(fr)) {
    toilettes += 1; assert.ok(!/بيت الما|المرحاض|دورة المياه/.test(toArabic(fr, 'dr')), `${fr} → ${toArabic(fr, 'dr')}`);
  }
  assert.equal(AR.EMOTION_AR.content, 'سعادة'); // 11.07 (réponse 28) : le secours arabe est neutre ; à l'écran, le mot est celui de la carte, accordé
  const sons = new Set(Object.values(JSON.parse(lire('voix/index.json')).dr));
  assert.ok(DRA.TX_DRA.won.replace(/[!.]/g, '').split('، ').every((mot) => sons.has(mot)), 'les deux mots de « gagné » sont enregistrés');
  for (const texte of valeurs(DR)) assert.ok(!/planning|sablier|autocollant|week-end|consigne|kanchargi/i.test(texte), texte);
  ok(`A19-03, A19-25, A19-44, A19-45, A03-29 — ${toilettes} textes « toilettes » vérifiés, chiffres 0-9, darija latine sans ces mots français`);
}

// ---------- 5. Textes des écrans (section-i18n.js, session-plan.js) ----------
const S = await M('section-i18n'); const { setDarijaScript } = await M('languages'); const { noteDe } = await M('texte-dit');
const MONDE = ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];
{
  const ville = { id: 'weekend', title: 'Week-end à Rabat' };
  for (const l of MONDE) assert.ok(S.routineLabel(ville, l).endsWith('· Rabat') && !ARABE.test(S.routineLabel(ville, l)), l);
  assert.equal(S.routineLabel(ville, 'dr'), 'آخر السيمانة ف Rabat');
  assert.equal(S.routineLabel(ville, 'ar'), 'عطلة نهاية الأسبوع في Rabat');
  assert.equal(S.routineLabel(ville, 'fr'), 'Week-end à Rabat');
  ok('A19-24 — « Week-end à Rabat » dans chaque langue');

  const { remainingText } = await M('session-plan');
  assert.equal(remainingText(1, 'fr'), 'Encore un essai et on s’arrête');
  assert.equal(remainingText(2, 'fr'), 'Encore 2 essais et on s’arrête');
  assert.equal(remainingText(1, 'dr'), 'باقي محاولة وحدة ونوقفو');
  assert.equal(remainingText(2, 'ar'), 'بقيت محاولتان ثم نتوقف');
  for (const l of MONDE) assert.ok(!/1|\{/.test(remainingText(1, l)) && /2/.test(remainingText(2, l)), l);
  assert.equal(S.tx('exTwoGestures', 'ar'), 'إشارتان');
  ok('A19-43, A18-34 — « Encore un essai », jamais « Encore 1 essais »');

  const source = lire('modules/section-i18n.js');
  const bloc = source.slice(source.indexOf('const EX_UI_FR = {'), source.indexOf('};', source.indexOf('const EX_UI_FR = {')));
  const cles = [...bloc.matchAll(/^ {2}(\w+): '/gm)].map((m) => m[1]);
  const { exMonde } = await M('section-i18n-monde');
  const trous = (t) => [...t.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  assert.ok(cles.length > 40);
  for (const l of MONDE) for (const cle of cles) {
    const t = exMonde(l)[cle];
    assert.ok(t, `${cle} manque en ${l}`);
    assert.equal(trous(t), trous(S.tx(cle, 'fr')), `${cle} ${l}`);
    assert.ok(!ARABE.test(t) && (l !== 'zh' || /[\u4E00-\u9FFF]/.test(t)), `${cle} ${l} : ${t}`);
    assert.ok(S.hasTxTranslation(cle, l));
  }
  S.tx('exHowMany', 'es');
  assert.equal(noteDe('¿Cuántos hay?').lang, 'es', 'la voix espagnole lit le texte espagnol');
  ok(`A14-11 — ${cles.length} consignes d'exercice et de séance dans les 8 langues du monde, avec leurs trous`);

  setDarijaScript('latin');
  const latin = S.phrasesTraduites();
  assert.ok(latin.some(([fr, dr]) => fr === S.tx('won', 'fr') && dr === DRA.TX_DRA.won), 'la darija du filet reste en lettres arabes');
  setDarijaScript('arabe');
  assert.deepEqual(latin, S.phrasesTraduites(), 'même filet, quelle que soit l’écriture choisie');
  ok('A19-47 — le filet garde la darija, même chargé pendant l’écriture latine');
}

// ---------- 6. Mot montré et dit (word-lang.js, arabe-repli.js, contenu-arabe.js) ----------
{
  const { stepWord, STEPS_AR } = await M('arabe-repli');
  for (const pas of Object.keys(STEPS_AR)) { assert.ok(!ARABE.test(stepWord(pas, null, 'dr', 'latin')), pas); assert.match(stepWord(pas, null, 'dr', 'arabe'), ARABE); }
  ok('A19-38 — darija en lettres latines : jamais une étape en lettres arabes');

  const { nounVerb } = await M('contenu-arabe'); const { VERBS } = await M('content');
  const { syncArabicScreen } = await M('ecran-arabe');
  const mange = VERBS.find((v) => v.id === 'mange');
  S.setActiveLang('ar'); await syncArabicScreen('ar');
  assert.match(nounVerb('étoile de mer', mange), / تأكل$/);
  assert.match(nounVerb('chien', mange), / يأكل$/);
  S.setActiveLang('fr'); await syncArabicScreen('fr');
  ok('A19-39 — « نجمة البحر تأكل », « الكلب يأكل »');
}

// ---------- 7. Passage à l'arabe (ecran-arabe.js) ----------
{
  const { syncArabicScreen } = await M('ecran-arabe'); const { h } = await M('util');
  const p = h('p', {}, 'Fermer'); const prive = h('p', { translate: 'no' }, 'Fermer');
  document.body.append(p, prive);
  await syncArabicScreen('dr'); await livrer();
  assert.match(p.textContent, ARABE); assert.equal(prive.textContent, 'Fermer', 'un texte du parent n’est pas traduit');
  p.remove(); await syncArabicScreen('fr'); document.body.append(p); await livrer();
  assert.equal(p.textContent, 'Fermer');
  ok('A19-37, A19-04 — une fenêtre gardée hors de la page revient en français ; « translate=no » respecté');
  for (const [f, combien] of [['about-me', 1], ['cahier-de-vie', 1], ['carnet-ui', 1], ['stories', 1], ['talk-tools', 2], ['cabinet', 1]]) {
    assert.ok((lire(`modules/${f}.js`).match(/translate: ?[^,}]*'no'|surnomTape =/g) || []).length >= combien, `${f}.js : texte du parent protégé`);
  }
  document.body.replaceChildren();
}

// ---------- 8. Filtre de lecture (A19-41) ----------
{
  const R = await M('reading-filter');
  document.documentElement.dataset.theme = 'doux'; assert.equal(R.readingFilterVisible(), true);
  document.documentElement.dataset.theme = 'clair'; assert.equal(R.readingFilterVisible(), false);
  assert.match(lire('modules/about.js'), /readingFilterVisible\(\)/);
  ok('A19-41 — le filtre de lecture dit quand il ne se voit pas');
}

// ---------- 9. Mot de la semaine (A19-26 à A19-33) ----------
{
  const db = await import('../db.js');
  const { createWordWeekScreen } = await M('word-week-screen');
  const { createParentLock } = await M('parent-lock');
  const contenu = JSON.parse(lire('contenu/mot-semaine.json')).map((fiche) => ({ ...fiche, relecteur: 'Relecteur' })); // 11.07 (réponse 69) : sans fiche relue, l'encart est caché
  poser('fetch', async () => ({ ok: true, status: 200, json: async () => contenu }));
  await db.setSetting('showUnreviewedContent', true);
  const { dayKey } = await M('util');
  const ordre = [];
  const app = {
    state: { cards: [{ id: 'u-9', cat: 'base', fr: 'Encore' }], lang: 'fr', parent: true, modeling: false, model: [] },
    cardVisual: () => document.createElement('i'), label: (c) => c.fr, nav: {},
    renderAll: () => ordre.push(`rendu, cadenas ${app.state.parent ? 'ouvert' : 'fermé'}`), resetTalkFilters: () => ordre.push('filtres'), openSpace: (x) => ordre.push(x),
  };
  magasins.utteranceLogs = new Map();
  const encart = async () => { const b = createWordWeekScreen(app).wordOfWeekBox(); document.body.replaceChildren(b); for (let i = 0; i < 100 && /Chargement/.test(b.textContent); i += 1) await dodo(30); await dodo(80); return b; };
  let boite = await encart();
  const bouton = (re) => boite.querySelectorAll('button').find((b) => re.test(b.textContent));
  assert.match(boite.textContent, /Un mot court et très utile/);
  assert.ok(!bouton(/Mot suivant/) && !boite.querySelector('select') && !/null|undefined/.test(boite.textContent));
  contenu.push({ ...contenu[0], wordId: 'c-deux', titre: 'Eau' });
  boite = await encart();
  const champ = boite.querySelector('input[type="file"]'); const etat = boite.querySelector('.wow-video').querySelectorAll('p').at(-1);
  assert.equal(champ.hasAttribute('capture'), false);
  const choisir = async (nom) => { champ.files = [{ name: nom, size: 9, type: 'video/mp4' }]; await champ.onchange(); };
  const gardee = async () => (await db.getSetting('wordOfWeekVideo'))?.blob?.name ?? null;
  await choisir('un.mp4'); assert.equal(await gardee(), 'un.mp4', 'gardée dès qu’elle est choisie');
  await choisir('deux.mp4'); assert.equal(await gardee(), 'un.mp4', 'jamais remplacée sans le bouton'); assert.match(etat.textContent, /déjà gardée/);
  bouton(/Mot suivant/).click(); await dodo(200);
  assert.equal(boite.querySelector('.wow-word').textContent, 'Eau');
  assert.equal(boite.querySelector('input[type="file"]'), champ, 'l’encart vidéo n’est pas refait');
  await bouton(/Enregistrer la vidéo/).click(); assert.equal(await gardee(), 'deux.mp4');
  ok('A19-29, A19-31 — vidéo gardée tout de suite, jamais remplacée sans demander ; raison du mot montrée');

  const fenetre = () => document.body.querySelector('.video-overlay');
  const lireVideo = async () => { await bouton(/Lire la vidéo/).click(); return fenetre(); };
  const ecoutes = touches.keydown?.size || 0;
  const f = await lireVideo();
  f.click(f.querySelector('video')); assert.ok(fenetre(), 'toucher la vidéo ne la ferme pas');
  for (const g of [...touches.keydown]) g({ key: 'Escape', preventDefault() {} });
  assert.equal(fenetre(), null); assert.equal(touches.keydown.size, ecoutes, 'l’écoute du clavier est retirée');
  (await lireVideo()).click(); assert.equal(fenetre(), null, 'le fond ferme');
  const sup = bouton(/Supprimer/);
  await sup.click(); await sup.click(); assert.equal(await gardee(), 'deux.mp4', 'un double toucher n’efface rien');
  await dodo(650); await sup.click(); assert.equal(await gardee(), null); assert.match(sup.textContent, /Supprimer/);
  ok('A19-28, A19-30, A08-37 — lecture, fermeture et suppression de la vidéo');

  contenu.pop(); boite = await encart();
  bouton(/Je montre ce mot/).click();
  assert.deepEqual(ordre, ['rendu, cadenas fermé', 'filtres', 'talk']);
  assert.deepEqual([app.state.parent, app.state.modeling, app.state.wordLit, app.state.cat], [false, true, 'u-9', 'base']);
  const { countWeek } = await M('word-of-week');
  assert.deepEqual(countWeek([{ wordIds: ['u-9'], day: dayKey(), source: 'modele' }], 'u-9'), { shown: 1, said: 0 });
  assert.match(lire('modules/word-week-screen.js'), /fillWeekCounter\(counter, card \? \(card\.wordId \|\| card\.id\) : sheet\.wordId\)/);
  // Le cadenas refermé éteint « Je montre ».
  const cadenas = document.createElement('button'); cadenas.setAttribute('id', 'lock'); const ecoute = {}; cadenas.addEventListener = (t, g) => { ecoute[t] = g; };
  document.body.replaceChildren(cadenas);
  Object.assign(app.state, { parent: true, modeling: true, model: [1], wordLit: 'u-9' });
  createParentLock({ state: app.state, renderAll() {} }).setupLock();
  ecoute.click();
  assert.deepEqual([app.state.parent, app.state.modeling, app.state.model, app.state.wordLit], [false, false, [], null]);
  ok('A19-26, A19-27, A19-32 — « Je montre ce mot » dit le mot ; refermer le cadenas éteint « Je montre »');
}
console.log('✅ Lot AL — A19 : tous les essais passent.');
process.exit(0);
