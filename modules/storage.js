// Lot 0, L0-10 : point unique des clés localStorage, isolées sous le chemin /essai/.
// storage.js — point unique des clés localStorage, préfixées « essai- » dans la version d'essai.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : aucune.
// API exportée : aucune (expose globalThis.KalimatiStorage : storageKey, isTrial, getItem, hasInstallationKey, setItem, removeItem, keysOf).
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-storage.mjs, tools/test-children.mjs, tools/test-children-trial.mjs.
(function (global) {
  'use strict';
  if (global.KalimatiStorage) return;

  const pathname = global.location && global.location.pathname || '';
  const essai = /(^|\/)essai(?:\/|$)/.test(pathname);
  const store = () => { try { return global.localStorage || null; } catch { return null; } };

  function storageKey(nom) {
    const key = String(nom);
    return essai && !key.startsWith('essai-') ? `essai-${key}` : key;
  }

  global.KalimatiStorage = Object.freeze({
    storageKey,
    isTrial() { return essai; },
    getItem(nom) {
      try { const s = store(); return s ? s.getItem(storageKey(nom)) : null; } catch { return null; }
    },
    hasInstallationKey() {
      try {
        const s = store();
        if (!s || typeof s.key !== 'function') return false;
        for (let index = 0; index < s.length; index += 1) {
          const key = s.key(index);
          if (/^(?:essai-)?kalimati-/.test(key || '') && key !== 'kalimati-theme' && key !== 'essai-kalimati-theme') return true;
        }
        return false;
      } catch { return false; }
    },
    setItem(nom, valeur) {
      try { const s = store(); if (!s) return false; s.setItem(storageKey(nom), String(valeur)); return true; } catch { return false; }
    },
    // Lot AL (A02-28) : effacer une clé, et lister celles d'un enfant (« …:<enfant> »), pour tout effacer avec lui.
    removeItem(nom) {
      try { const s = store(); if (!s) return false; s.removeItem(storageKey(nom)); return true; } catch { return false; }
    },
    keysOf(suffixe) {
      const out = [];
      try {
        const s = store();
        if (!s) return out;
        for (let index = 0; index < s.length; index += 1) {
          const key = String(s.key(index) || '');
          if (key.endsWith(suffixe) && key.startsWith('essai-') === essai) out.push(key);
        }
      } catch { return out; /* stockage refusé : rien de plus à lister */ }
      return out;
    },
  });
})(globalThis);
