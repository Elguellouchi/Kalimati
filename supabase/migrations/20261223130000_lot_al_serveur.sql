-- ============================================================================
-- Kalimati — Lot AL (groupe OUT) : protections du serveur, à lancer EN DERNIER
-- ----------------------------------------------------------------------------
-- À LANCER PAR AZIZ SEULEMENT, dans Supabase → SQL Editor. Aucun agent ne le lance.
-- L'application marche avant comme après : rien n'oblige à se presser.
--
-- CE QUE FAIT CE FICHIER
--   1. Serveur gratuit protégé : quand les copies chiffrées prennent plus de 300 Mo, ou la base entière plus de 450 Mo
--      (limite annoncée du plan gratuit : 500), aucune NOUVELLE famille n'est acceptée. Les familles déjà présentes
--      continuent, et peuvent toujours effacer leur copie. (A22-05)
--   2. Effacement clair : avec une mauvaise clé, le serveur répond « jeton refusé ». Avant, il disait « non », et
--      l'application comprenait « rien à effacer » alors que la copie existait encore. (A22-23)
--   3. Fiches des professionnels contrôlées sur la table elle-même : type, version, code du dossier, jour identique,
--      jamais plus d'un jour dans le futur. (A22-18)
--   4. La liste des fiches rend les dossiers actifs, les plus récentes d'abord : au-delà de 1 000 lignes, ce sont
--      les plus anciennes qui manquent, plus les nouvelles. (A22-19)
--   5. Purge d'un praticien suspendu depuis 12 mois : son e-mail et son numéro partent aussi. (A22-04)
--   6. Tableau administrateur : dit si l'e-mail est confirmé et si le numéro professionnel sert à deux comptes ;
--      moyenne et médiane sur les praticiens actifs seulement. (A22-26, A05-36)
--   7. Compteur d'installations plafonné à 5 000 par jour et par type. (A22-22)
--   8. Psychologues inscrits avant le fichier du Lot AA : leur vrai rôle est remis. (A22-25)
--
-- CE QU'IL NE FAIT PAS
--   Il n'efface aucune ligne : ni famille, ni compte, ni dossier, ni fiche. Deux fonctions de ménage sont fournies
--   (purges), mais elles ne partent jamais seules : voir la fin du fichier.
--
-- ORDRE
--   Obligatoires avant : supabase-cloud-sync.sql, supabase-v10.5-effacement.sql, 20261205…, 20261223120000… (sinon ce
--   fichier s'arrête sans rien changer, et dit lequel manque).
--   20261213, 20261217, 20261219 et 20261220 : avant de préférence. Si l'un d'eux est lancé plus tard, relancer
--   simplement ce fichier : les parties 7 et 8 ont besoin de 20261217 et de 20261220.
--   On peut le lancer plusieurs fois sans dégât. Tout passe d'un coup, ou rien ne change.
--
-- POUR VÉRIFIER : la dernière commande affiche un petit tableau, une ligne par protection, « oui » ou « non ».
-- ============================================================================

begin;

do $$
begin
  if to_regprocedure('public.kalimati_relay_put(text, jsonb, text, text)') is null then
    raise exception 'Lancez d''abord supabase/supabase-cloud-sync.sql';
  end if;
  if to_regprocedure('public.kalimati_relay_delete(text, text)') is null then
    raise exception 'Lancez d''abord supabase/supabase-v10.5-effacement.sql';
  end if;
  if to_regprocedure('public.kalimati_pro_followup_put_many(jsonb)') is null then
    raise exception 'Lancez d''abord 20261205090000_lot_pro_backend.sql';
  end if;
  if to_regprocedure('public.kalimati_pro_require_active()') is null then
    raise exception 'Lancez d''abord 20261223120000_lot_al_comptes_pro.sql';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Place sur le serveur gratuit (A22-05)
--    Gardes posées sur les tables : kalimati_relay_put et kalimati_cohort_put, que toutes les familles utilisent,
--    ne sont pas recopiées. Une ligne qui existe déjà passe toujours.
--    pg_column_size compte la place vraiment utile : l'espace laissé par d'anciennes versions ne bloque personne.
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_server_full()
returns boolean
language sql
security definer
set search_path = public
as $$
  select coalesce((select sum(pg_column_size(r.cipher_bundle)) from public.kalimati_encrypted_relay r), 0)
           > 300::bigint * 1024 * 1024
      or pg_database_size(current_database()) > 450::bigint * 1024 * 1024;
$$;

create or replace function public.kalimati_relay_guard_new()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.kalimati_encrypted_relay r where r.room_hash = new.room_hash) then
    return new;
  end if;
  if new.room_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'room_hash invalide';
  end if;
  if public.kalimati_server_full() then
    raise exception 'serveur plein : aucune nouvelle famille pour le moment' using errcode = '53100';
  end if;
  return new;
end;
$$;
drop trigger if exists kalimati_relay_guard_new on public.kalimati_encrypted_relay;
create trigger kalimati_relay_guard_new
  before insert on public.kalimati_encrypted_relay
  for each row execute function public.kalimati_relay_guard_new();

create or replace function public.kalimati_cohort_guard_new()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.kalimati_clinical_cohort c where c.cohort_id = new.cohort_id) then
    return new;
  end if;
  if public.kalimati_server_full() then
    raise exception 'serveur plein : aucune nouvelle participation pour le moment' using errcode = '53100';
  end if;
  return new;
end;
$$;
drop trigger if exists kalimati_cohort_guard_new on public.kalimati_clinical_cohort;
create trigger kalimati_cohort_guard_new
  before insert on public.kalimati_clinical_cohort
  for each row execute function public.kalimati_cohort_guard_new();

-- Copies abandonnées : SANS argument, la fonction COMPTE et n'efface rien. Voir la fin du fichier.
create or replace function public.kalimati_relay_purge_old(p_effacer boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old int;
  v_gone int := 0;
begin
  select count(*) into v_old from public.kalimati_encrypted_relay
    where updated_at < now() - interval '12 months';
  if p_effacer is true then
    delete from public.kalimati_encrypted_relay where updated_at < now() - interval '12 months';
    get diagnostics v_gone = row_count;
  end if;
  return jsonb_build_object('copies_sans_nouvelle_depuis_12_mois', v_old, 'copies_effacees', v_gone);
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Effacer avec une mauvaise clé : un refus clair, plus un « non » ambigu (A22-23)
--    Vrai = effacé. Faux = il n'y avait rien. Refus = la copie existe encore, la clé n'est pas la bonne.
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_relay_delete(p_room_hash text, p_write_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if char_length(coalesce(p_room_hash, '')) <> 64 then raise exception 'room_hash invalide'; end if;
  if char_length(coalesce(p_write_token, '')) < 32 then raise exception 'jeton invalide'; end if;
  delete from public.kalimati_encrypted_relay
  where room_hash = p_room_hash
    and write_hash is not null
    and write_hash = encode(sha256(convert_to(p_write_token, 'UTF8')), 'hex');
  get diagnostics v_count = row_count;
  if v_count = 0 and exists (select 1 from public.kalimati_encrypted_relay r where r.room_hash = p_room_hash) then
    raise exception 'jeton refusé' using errcode = '42501';
  end if;
  return v_count > 0;
end;
$$;

create or replace function public.kalimati_cohort_delete(p_cohort_id text, p_write_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if char_length(coalesce(p_cohort_id, '')) not between 10 and 40 then raise exception 'cohort_id invalide'; end if;
  if char_length(coalesce(p_write_token, '')) < 32 then raise exception 'jeton invalide'; end if;
  delete from public.kalimati_clinical_cohort
  where cohort_id = p_cohort_id
    and write_hash is not null
    and write_hash = encode(sha256(convert_to(p_write_token, 'UTF8')), 'hex');
  get diagnostics v_count = row_count;
  if v_count = 0 and exists (select 1 from public.kalimati_clinical_cohort c where c.cohort_id = p_cohort_id) then
    raise exception 'jeton refusé' using errcode = '42501';
  end if;
  return v_count > 0;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Contrôle d'une fiche, posé sur la table (A22-18)
--    Valable quelle que soit la version de kalimati_pro_followup_put_many (Lot Pro ou Lot X). « is distinct from »
--    refuse aussi une valeur absente, que « <> » laissait passer. Le contenu des blocs (goals, abc…) n'est pas relu
--    ici : c'est l'application qui le nettoie (modules/followup-schema.js), à l'envoi et à la lecture.
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_pro_followups_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if tg_op = 'UPDATE' and new.snapshot is not distinct from old.snapshot
     and new.day = old.day and new.child_id = old.child_id then
    return new; -- rien de neuf dans la fiche : une vieille ligne reste modifiable
  end if;
  if (new.snapshot->>'kind') is distinct from 'kalimati-followup' or (new.snapshot->>'v') is distinct from '1' then
    raise exception 'schéma de fiche non pris en charge';
  end if;
  select c.patient_code into v_code from public.kalimati_pro_children c where c.id = new.child_id;
  if (new.snapshot->>'code') is distinct from v_code then
    raise exception 'code de fiche incohérent avec le dossier';
  end if;
  if (new.snapshot->>'day') is distinct from to_char(new.day, 'YYYY-MM-DD') or new.day > current_date + 1 then
    raise exception 'date de fiche invalide';
  end if;
  return new;
end;
$$;
drop trigger if exists kalimati_pro_followups_check on public.kalimati_pro_followups;
create trigger kalimati_pro_followups_check
  before insert or update on public.kalimati_pro_followups
  for each row execute function public.kalimati_pro_followups_check();

-- ----------------------------------------------------------------------------
-- 4. Mes fiches : dossiers actifs, les plus récentes d'abord (A22-19). 50 dossiers × 12 fiches = 600 lignes au plus.
--    Même forme et même garde que dans 20261223120000 (compte actif exigé).
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_pro_followup_list()
returns table (
  child_id uuid, patient_code text, alias_label text, day date,
  snapshot jsonb, updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.kalimati_pro_require_active();
  return query
    select f.child_id, c.patient_code, c.alias_label, f.day, f.snapshot, f.updated_at
    from public.kalimati_pro_followups f
    join public.kalimati_pro_children c on c.id = f.child_id
    where c.pro_id = auth.uid() and c.status = 'active' and f.snapshot is not null
    order by f.day desc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Purge de rétention, toujours MANUELLE (A22-04)
--    Avant, la ligne du compte partait mais l'e-mail et le numéro restaient dans auth.users. Effacer auth.users retire
--    en cascade le profil, ses dossiers et ses fiches. Un administrateur n'est jamais effacé ici.
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_pro_purge_retention()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archived_children int;
  v_suspended_accounts int;
begin
  with gone as (
    delete from public.kalimati_pro_children c
    where c.status = 'archived'
      and c.archived_at is not null
      and c.archived_at < now() - interval '12 months'
    returning c.id
  )
  select count(*) into v_archived_children from gone;

  with gone as (
    delete from auth.users u
    using public.kalimati_pro_accounts a
    where u.id = a.id
      and a.status = 'suspended'
      and a.role <> 'admin'
      and a.suspended_at is not null
      and a.suspended_at < now() - interval '12 months'
    returning u.id
  )
  select count(*) into v_suspended_accounts from gone;

  return jsonb_build_object(
    'ran_at', now(),
    'archived_children_deleted', v_archived_children,
    'suspended_accounts_deleted', v_suspended_accounts
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Tableau administrateur (A22-26, A05-36). Mêmes champs qu'avant, plus « email_confirmed » et « rpps_double »
--    (oui ou non seulement : l'adresse elle-même ne sort jamais).
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
  v_payload jsonb;
begin
  select exists (
    select 1 from public.kalimati_pro_accounts a
    where a.id = auth.uid() and a.role = 'admin' and a.status = 'active'
  ) into v_is_admin;
  if v_is_admin is not true then
    raise exception 'accès administrateur requis' using errcode = '42501';
  end if;

  with per_pro as (
    select
      a.id as pro_id,
      a.role,
      coalesce(nullif(btrim(a.specialty), ''), a.role) as specialty,
      a.rpps_or_license,
      a.status,
      a.created_at,
      exists (select 1 from auth.users u where u.id = a.id and u.email_confirmed_at is not null) as email_confirmed,
      exists (
        select 1 from public.kalimati_pro_accounts b
        where b.id <> a.id and b.rpps_or_license = a.rpps_or_license
      ) as rpps_double,
      count(c.id) filter (where c.status = 'active') as children_count,
      count(c.id) filter (
        where c.status = 'active' and c.last_sync_at >= now() - interval '30 days'
      ) as active_children_30d,
      max(c.last_sync_at) as last_activity_at
    from public.kalimati_pro_accounts a
    left join public.kalimati_pro_children c on c.pro_id = a.id
    group by a.id, a.role, a.specialty, a.rpps_or_license, a.status, a.created_at
  ),
  praticiens as (
    select children_count from per_pro where role <> 'admin' and status = 'active'
  )
  select jsonb_build_object(
    'generated_at', now(),
    'accounts', jsonb_build_object(
      'total', (select count(*) from public.kalimati_pro_accounts),
      'by_specialty', coalesce((
        select jsonb_object_agg(specialty_key, n) from (
          select coalesce(nullif(btrim(specialty), ''), role) as specialty_key, count(*) as n
          from public.kalimati_pro_accounts
          group by 1
        ) s
      ), '{}'::jsonb),
      'by_status', coalesce((
        select jsonb_object_agg(status, n) from (
          select status, count(*) as n
          from public.kalimati_pro_accounts
          group by 1
        ) s
      ), '{}'::jsonb)
    ),
    'children', jsonb_build_object(
      'total', (select count(*) from public.kalimati_pro_children where status = 'active'),
      'archived', (select count(*) from public.kalimati_pro_children where status = 'archived'),
      'active_30d', (select count(*) from public.kalimati_pro_children
                     where status = 'active' and last_sync_at >= now() - interval '30 days')
    ),
    'pros', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pro_id', pro_id,
        'role', role,
        'specialty', specialty,
        'rpps_or_license', rpps_or_license,
        'status', status,
        'created_at', created_at,
        'email_confirmed', email_confirmed,
        'rpps_double', rpps_double,
        'children_count', children_count,
        'active_children_30d', active_children_30d,
        'last_activity_at', last_activity_at
      ) order by created_at)
      from per_pro
    ), '[]'::jsonb),
    'children_per_pro', jsonb_build_object(
      'average', coalesce((select round(avg(children_count)::numeric, 2) from praticiens), 0),
      'median', (select percentile_cont(0.5) within group (order by children_count) from praticiens)
    )
  ) into v_payload;

  return v_payload;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Compteur d'installations : 5 000 par jour, par type, par appareil et par adresse (A22-22)
--    Le compteur n'a volontairement aucun identifiant : n'importe qui peut donc envoyer des « +1 ». Le plafond rend un
--    abus visible (un total bloqué à 5 000) sans fausser les autres jours. Sauté si le fichier du Lot T n'est pas passé.
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_install_counts_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.total > 5000 and new.total > old.total then
    return null; -- le « +1 » est ignoré, sans erreur : le téléphone ne réessaie pas
  end if;
  return new;
end;
$$;
do $$
begin
  if to_regclass('public.kalimati_install_counts') is not null then
    drop trigger if exists kalimati_install_counts_cap on public.kalimati_install_counts;
    create trigger kalimati_install_counts_cap
      before update on public.kalimati_install_counts
      for each row execute function public.kalimati_install_counts_cap();
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Psychologues inscrits avant 20261220 (A22-25) : seul le rôle change, d'après leur propre inscription.
--    Sauté tant que le rôle « psychologue » n'est pas accepté par la table.
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.kalimati_pro_accounts'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%psychologue%'
  ) then
    update public.kalimati_pro_accounts a
      set role = 'psychologue'
      from auth.users u
      where u.id = a.id
        and a.role = 'orthophoniste'
        and lower(btrim(u.raw_user_meta_data->>'role')) = 'psychologue';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 9. Droits. Portes des familles : inchangées. Tout le reste est fermé aux visiteurs.
-- ----------------------------------------------------------------------------
do $$
declare
  v_name text;
begin
  foreach v_name in array array[
    'public.kalimati_pro_followup_list()',
    'public.kalimati_admin_stats()',
    'public.kalimati_admin_install_stats()'
  ] loop
    if to_regprocedure(v_name) is not null then
      execute format('revoke all on function %s from public, anon', to_regprocedure(v_name));
      execute format('grant execute on function %s to authenticated', to_regprocedure(v_name));
    end if;
  end loop;
end;
$$;
revoke all on function public.kalimati_relay_delete(text, text) from public;
revoke all on function public.kalimati_cohort_delete(text, text) from public;
grant execute on function public.kalimati_relay_delete(text, text) to anon, authenticated;
grant execute on function public.kalimati_cohort_delete(text, text) to anon, authenticated;

revoke all on function public.kalimati_server_full() from public, anon, authenticated;
revoke all on function public.kalimati_relay_guard_new() from public, anon, authenticated;
revoke all on function public.kalimati_cohort_guard_new() from public, anon, authenticated;
revoke all on function public.kalimati_pro_followups_check() from public, anon, authenticated;
revoke all on function public.kalimati_install_counts_cap() from public, anon, authenticated;
revoke all on function public.kalimati_relay_purge_old(boolean) from public, anon, authenticated;
revoke all on function public.kalimati_pro_purge_retention() from public, anon, authenticated;

commit;

-- ----------------------------------------------------------------------------
-- MÉNAGE, À LA MAIN, SEULEMENT SI AZIZ LE VEUT (rien ci-dessous ne part tout seul)
--   Compter les copies de familles sans nouvelle depuis 12 mois (n'efface rien) :
--     select public.kalimati_relay_purge_old();
--   Les effacer. ATTENTION : si le téléphone d'une de ces familles est perdu, c'était peut-être sa seule copie.
--   À annoncer aux familles avant :
--     select public.kalimati_relay_purge_old(true);
--   Après un grand ménage, rendre la place au serveur (à lancer seul, la synchro attend quelques secondes) :
--     vacuum full public.kalimati_encrypted_relay;
--   Dossiers archivés et praticiens suspendus depuis 12 mois (EFFACE tout de suite, compte et e-mail compris) :
--     select public.kalimati_pro_purge_retention();
--   Comptes restés sans profil après une ancienne purge, à regarder un par un avant toute suppression :
--     select u.id, u.created_at from auth.users u
--     left join public.kalimati_pro_accounts a on a.id = u.id where a.id is null;
-- ----------------------------------------------------------------------------

notify pgrst, 'reload schema';

-- Résultat affiché : tout doit dire « oui ». Lignes 7 et 8 : « non » veut dire que 20261217 ou 20261220 n'est pas encore
-- passé ; le lancer, puis relancer ce fichier.
select * from (values
  ('1. Serveur plein : nouvelles familles refusées', case when exists (select 1 from pg_trigger where tgname = 'kalimati_relay_guard_new') then 'oui' else 'non' end),
  ('2. Effacement : « jeton refusé » avec une mauvaise clé', case when pg_get_functiondef('public.kalimati_relay_delete(text, text)'::regprocedure) like '%jeton refusé%' then 'oui' else 'non' end),
  ('3. Fiches contrôlées', case when exists (select 1 from pg_trigger where tgname = 'kalimati_pro_followups_check') then 'oui' else 'non' end),
  ('4. Fiches récentes d''abord', case when pg_get_functiondef('public.kalimati_pro_followup_list()'::regprocedure) like '%f.day desc%' then 'oui' else 'non' end),
  ('5. Purge avec l''e-mail', case when pg_get_functiondef('public.kalimati_pro_purge_retention()'::regprocedure) like '%delete from auth.users%' then 'oui' else 'non' end),
  ('6. Tableau : e-mail confirmé, numéro en double', case when pg_get_functiondef('public.kalimati_admin_stats()'::regprocedure) like '%rpps_double%' then 'oui' else 'non' end),
  ('7. Compteur plafonné', case when exists (select 1 from pg_trigger where tgname = 'kalimati_install_counts_cap') then 'oui' else 'non' end),
  ('8. Rôle « psychologue » accepté', case when exists (select 1 from pg_constraint where contype = 'c' and conrelid = 'public.kalimati_pro_accounts'::regclass and pg_get_constraintdef(oid) like '%psychologue%') then 'oui' else 'non' end)
) as verification(protection, en_place);
