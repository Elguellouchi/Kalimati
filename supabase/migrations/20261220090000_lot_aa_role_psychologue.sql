-- ============================================================================
-- Kalimati — Lot AA (v10.95) : rôle « psychologue » dans l'Espace Pro
-- ----------------------------------------------------------------------------
-- À exécuter par Aziz dans Supabase → SQL Editor, une seule fois.
-- Ce fichier n'est JAMAIS lancé par l'agent : aucune requête Supabase pendant le lot.
-- Il ne supprime aucune donnée : seules la contrainte de rôle et la liste de rôles
-- du trigger d'inscription changent par rapport à 20261205090000_lot_pro_backend.sql.
-- « admin » reste refusé à l'inscription (ramené à un praticien ordinaire).
-- Les psychologues inscrits AVANT ce fichier gardent « orthophoniste » : lancer ensuite 20261223130000_lot_al_serveur.sql,
-- qui remet leur vrai rôle (Lot AL, A22-25).
--
-- Avant de lancer, vérifier le nom de la contrainte :
--   select conname from pg_constraint
--   where conrelid = 'public.kalimati_pro_accounts'::regclass and contype = 'c';
-- Il doit s'appeler kalimati_pro_accounts_role_check. Sinon, adapter les deux lignes
-- « constraint » ci-dessous avant d'exécuter.
-- ============================================================================

alter table public.kalimati_pro_accounts
  drop constraint if exists kalimati_pro_accounts_role_check;
alter table public.kalimati_pro_accounts
  add constraint kalimati_pro_accounts_role_check
  check (role in ('orthophoniste', 'pedopsychiatre', 'psychologue', 'admin'));

-- 3.1 Création du profil praticien par trigger sur auth.users (recopie fidèle de
--     20261205090000_lot_pro_backend.sql ; seule la liste des rôles acceptés change).
--     Décision Aziz : la confirmation d'email est obligatoire et le profil est créé
--     côté serveur, jamais par le client. Le rôle vient des métadonnées d'inscription,
--     limité à orthophoniste/pedopsychiatre/psychologue : `admin` est REFUSÉ.
--     Le numéro RPPS/INPE est obligatoire pour une inscription depuis l'application.
create or replace function public.kalimati_pro_on_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role text := lower(btrim(coalesce(v_meta ->> 'role', '')));
  v_specialty text := nullif(left(btrim(coalesce(v_meta ->> 'specialty', '')), 60), '');
  v_rpps text := regexp_replace(coalesce(v_meta ->> 'rpps', ''), '\s', '', 'g');
  -- Une inscription passant par l'application porte au moins « role » ou « rpps ».
  v_app_signup boolean := (v_meta ? 'role') or (v_meta ? 'rpps');
begin
  -- Élévation refusée : un « admin » dans les métadonnées devient un praticien ordinaire.
  if v_role = 'admin' then
    v_role := 'orthophoniste';
  end if;
  if v_role not in ('orthophoniste', 'pedopsychiatre', 'psychologue') then
    v_role := 'orthophoniste';
  end if;

  if v_rpps = '' then
    -- Compte créé à la main en console (sans métadonnée) : profil « pending » sans
    -- numéro, mais l'activation par l'admin sera refusée tant qu'il manque.
    if v_app_signup then
      raise exception 'rpps_invalide' using errcode = '23514';
    end if;
    v_rpps := null;
  elsif v_rpps !~ '^[0-9]{8,20}$' then
    raise exception 'rpps_invalide' using errcode = '23514';
  end if;

  insert into public.kalimati_pro_accounts as a (id, role, specialty, rpps_or_license, status)
  values (new.id, v_role, v_specialty, v_rpps, 'pending')
  on conflict (id) do nothing;

  return new;
end;
$$;
