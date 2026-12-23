-- OBSOLÈTE — NE PAS LANCER (Lot AL, A22-24).
-- Remplacé par supabase/supabase-cloud-sync.sql, puis les fichiers de supabase/migrations/. Gardé pour l'histoire du projet.
-- Pourquoi : les familles n'ont pas de compte (auth.uid() est vide), la colonne family_id n'a jamais été créée, et un
-- room_hash de 64 caractères ne peut pas devenir un uuid. La vraie protection : tables fermées, portes à jeton secret.
do $$ begin raise exception 'Fichier obsolète : ne pas lancer.'; end; $$;

-- Lot 11 (L11-04, annexe A1 LSec-16) — Sécurité RLS Supabase
-- =============================================================================
-- ATTENTION : ce fichier n'est PAS exécuté par Qoder.
-- Aziz l'exécute lui-même dans Supabase : Table Editor / SQL Editor, une fois.
-- Il ne contient aucun secret (ni clé anon, ni service_role).
-- =============================================================================
-- But : chaque famille ne voit que ses propres lignes. Le serveur ne peut pas
-- lire le contenu : il stocke seulement un paquet chiffré (cipher_bundle) et un
-- identifiant de salon (room_hash), qui sert aussi de family_id côté authentifié.
--
-- Rappel : l'application n'embarque JAMAIS la clé service_role. Elle utilise la
-- clé publique (publishable) et les fonctions RPC. Le rôle service_role du
-- tableau de bord Supabase contourne volontairement la RLS (administration).
-- =============================================================================

-- 1) Activer la RLS sur les deux tables sensibles.
alter table public.kalimati_encrypted_relay enable row level security;
alter table public.kalimati_clinical_cohort enable row level security;

-- 2) Politique « Famille isolée » : une ligne n'est visible et modifiable que
--    par la famille authentifiée à laquelle elle appartient.
drop policy if exists "Famille isolee" on public.kalimati_encrypted_relay;
create policy "Famille isolee"
  on public.kalimati_encrypted_relay
  for all
  to authenticated
  using (auth.uid() = family_id)
  with check (auth.uid() = family_id);

drop policy if exists "Famille isolee" on public.kalimati_clinical_cohort;
create policy "Famille isolee"
  on public.kalimati_clinical_cohort
  for all
  to authenticated
  using (auth.uid() = family_id)
  with check (auth.uid() = family_id);

-- 3) Les visiteurs non connectés (rôle anon) n'accèdent à aucune ligne.
--    L'application utilise les fonctions RPC (kalimati_relay_get/put/delete,
--    kalimati_cohort_put/delete) qui vérifient le write_token ; elles restent
--    le seul chemin d'accès direct, sans lecture globale.
revoke all on public.kalimati_encrypted_relay from anon;
revoke all on public.kalimati_clinical_cohort from anon;

-- =============================================================================
-- Prérequis si la colonne family_id n'existe pas encore dans votre projet :
--   alter table public.kalimati_encrypted_relay
--     add column if not exists family_id uuid;
--   alter table public.kalimati_clinical_cohort
--     add column if not exists family_id uuid;
-- La colonne est renseignée par la session authentifiée de la famille
-- (elle peut reprendre la valeur de room_hash une fois convertie en uuid).
-- Ne pas mettre de valeur par défaut : une ligne sans family_id reste invisible.
-- =============================================================================
