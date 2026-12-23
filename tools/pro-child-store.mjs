// pro-child-store.mjs — petit magasin en mémoire qui reproduit le contrat du serveur (isolation par pro_id).
// Utilisé UNIQUEMENT par les tests : il vivait dans modules/pro-backend.js et partait chez les familles pour rien (A05-48).
import { CODE_RE } from '../modules/followup-schema.js';
import { PRO_LIMITS } from '../modules/pro-backend.js';

export function createProChildStore(seed = {}) {
  const accounts = (seed.accounts || []).map((a) => ({ status: 'active', ...a }));
  const children = (seed.children || []).map((c) => ({ status: 'active', ...c }));
  const active = (proId) => accounts.some((a) => a.id === proId && a.status === 'active');
  return {
    accounts,
    children,
    list(proId) {
      if (!proId) throw Object.assign(new Error('authentification requise'), { code: 42501 });
      return children.filter((c) => c.pro_id === proId);
    },
    create(proId, { patientCode, aliasLabel = '', roomHash = '', writeTokenHash = '' } = {}) {
      if (!active(proId)) throw Object.assign(new Error('compte professionnel non activé'), { code: 42501 });
      const code = String(patientCode || '').trim().toUpperCase();
      if (!CODE_RE.test(code)) throw new Error('code dossier invalide (attendu : KALI-XXXX)');
      if (children.some((c) => c.pro_id === proId && c.patient_code === code)) {
        throw Object.assign(new Error('code déjà utilisé'), { code: 409 });
      }
      const activeCount = children.filter((c) => c.pro_id === proId && c.status === 'active').length;
      if (activeCount >= PRO_LIMITS.activeChildren) {
        throw Object.assign(new Error('quota_dossiers_50'), { code: 400 });
      }
      const row = {
        id: `child-${children.length + 1}`,
        pro_id: proId,
        patient_code: code,
        alias_label: String(aliasLabel || '').slice(0, 40),
        room_hash: roomHash || null,
        write_token_hash: writeTokenHash || null,
        status: 'active',
        created_at: new Date().toISOString(),
        last_sync_at: null,
      };
      children.push(row);
      return row;
    },
    archive(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      row.status = 'archived';
      return true;
    },
    revoke(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      row.room_hash = null;
      row.write_token_hash = null;
      return true;
    },
    followupsOf(proId, childId) {
      const row = children.find((c) => c.id === childId && c.pro_id === proId);
      if (!row) throw Object.assign(new Error('dossier introuvable ou non autorisé'), { code: 42501 });
      return row.followups || [];
    },
  };
}
