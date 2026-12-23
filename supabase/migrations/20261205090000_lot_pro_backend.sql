-- ============================================================================
-- Kalimati — Lot « Espace Pro » (comptes professionnels de santé) + Super-Admin
-- ----------------------------------------------------------------------------
-- À exécuter dans Supabase → SQL Editor, UNE SEULE FOIS, sur un projet neuf.
-- NE PAS LE RELANCER (Lot AL, A22-06) : il n'efface aucune ligne, mais il remet les anciennes fonctions et annule
-- ce que les fichiers suivants ont corrigé (surnom de nouveau gardé sur le serveur, résumé 60 secondes refusé,
-- psychologue rangé en orthophoniste, compte suspendu qui lit encore). La garde ci-dessous l'arrête s'il est déjà passé.
-- Pour vraiment le rejouer : retirer la garde, puis relancer TOUS les fichiers suivants dans l'ordre de leur date.
-- Il ne touche pas aux tables de la v10.3 / v10.5 (kalimati_encrypted_relay, kalimati_clinical_cohort).
--
-- Modèle de sécurité (loi 09-08 CNDP, données de santé pseudonymisées) :
--   1. Les trois tables sont fermées : RLS activée, AUCUNE politique, et tous les
--      droits sont retirés à `anon` et `authenticated`. Personne ne lit ni n'écrit
--      une table directement, même avec un JWT valide.
--   2. Tout passe par des fonctions RPC `security definer` qui vérifient
--      `auth.uid()` et l'appartenance (`pro_id = auth.uid()`). Aucune fonction ne
--      fait confiance à un identifiant fourni par le client.
--   3. `anon` ne peut exécuter AUCUNE fonction de ce lot. Seul `authenticated`
--      y a accès (comptes professionnels connectés).
--   4. Aucune donnée nominative côté serveur : pas d'email dans les tables métier
--      (l'email reste dans `auth.users`), pas de prénom d'enfant, pas de photo,
--      pas de voix, pas de phrase libre. `alias_label` est un surnom local choisi
--      par le praticien, jamais exposé par la RPC d'administration.
--
-- Amorçage du tout premier administrateur (à faire une fois, à la main) :
--   1) créer le compte dans Supabase → Authentication → Users (sans métadonnée
--      « role » : l'application ne crée JAMAIS d'admin) ;
--   2) puis, dans le SQL Editor, remplacer <votre-email> et exécuter :
--        insert into public.kalimati_pro_accounts (id, role, status)
--        select id, 'admin', 'active' from auth.users where email = '<votre-email>'
--        on conflict (id) do update
--          set role = 'admin', status = 'active', suspended_at = null;
--   Aucun UUID ni e-mail n'est écrit dans ce dépôt : la valeur reste locale.
--   Un praticien « pending » ne peut pas encore gérer de dossier : un admin doit
--   passer son statut à « active » (impossible sans numéro RPPS/INPE).
-- ============================================================================

-- Garde (Lot AL, A22-06) : si l'Espace Pro est déjà installé, tout s'arrête ici, rien ne change.
do $$
begin
  if to_regprocedure('public.kalimati_pro_child_create(text, text, text, text)') is not null then
    raise exception 'Déjà installé : ne pas relancer ce fichier, il annulerait les corrections suivantes.';
  end if;
end;
$$;

-- sha256() fait partie de PostgreSQL. pgcrypto (digest) est déjà actif chez Supabase et ne sert pas ici ; sans effet.
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

-- Compte professionnel de santé. La clé primaire EST l'identifiant auth.users :
-- aucun doublon possible, aucune donnée d'identité dupliquée ici.
create table if not exists public.kalimati_pro_accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'orthophoniste'
    check (role in ('orthophoniste', 'pedopsychiatre', 'admin')),
  specialty text check (specialty is null or char_length(specialty) <= 60),
  -- Numéro d'identification professionnelle (RPPS, n° d'ordre ou INPE).
  -- Obligatoire pour toute inscription depuis l'application (contrôlé par le trigger
  -- auth.users) ; nullable uniquement pour le compte admin créé à la main en console.
  rpps_or_license text check (rpps_or_license is null or rpps_or_license ~ '^[0-9]{8,20}$'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  suspended_at timestamptz
);

-- Migration idempotente : ajoute les colonnes de rétention si la table existait déjà.
alter table public.kalimati_pro_accounts add column if not exists suspended_at timestamptz;

comment on table public.kalimati_pro_accounts is
  'Comptes professionnels de santé. Email uniquement dans auth.users ; jamais copié ici.';

-- Dossier enfant rattaché à UN praticien. Le code KALI-XXXX est unique PAR praticien
-- (deux praticiens peuvent suivre un enfant avec le même code, sans jamais se voir).
create table if not exists public.kalimati_pro_children (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null references public.kalimati_pro_accounts (id) on delete cascade,
  patient_code text not null check (patient_code ~ '^KALI-[A-HJ-NP-Z2-9]{4}$'),
  alias_label text not null default '' check (char_length(alias_label) <= 40),
  room_hash text check (room_hash is null or char_length(room_hash) = 64),
  write_token_hash text check (write_token_hash is null or char_length(write_token_hash) = 64),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  last_sync_at timestamptz,
  archived_at timestamptz,
  constraint kalimati_pro_children_code_unique unique (pro_id, patient_code)
);

alter table public.kalimati_pro_children add column if not exists archived_at timestamptz;

comment on table public.kalimati_pro_children is
  'Dossiers enfants par praticien. room_hash relie le relais chiffré v10.3 ; alias_label reste un surnom local.';
-- (Lot AL, A22-35 : c'était faux ici. Avec ce fichier seul, le surnom est gardé sur le serveur ; il ne l'est plus depuis
--  20261213090000_lot_m_surnom_local.sql.)

-- Index : listes par praticien (filtre pro_id + statut), recherche de relais par room_hash.
create index if not exists kalimati_pro_children_pro_status_idx
  on public.kalimati_pro_children (pro_id, status);
create index if not exists kalimati_pro_children_room_idx
  on public.kalimati_pro_children (room_hash);

-- Instantanés cliniques pseudonymisés (schéma followup-schema.js v1) uniquement.
-- Décision Aziz : le chiffrement de bout en bout n'est PAS activé ; aucune colonne
-- ni fonction de paquet chiffré n'existe, tout passe par le pseudonymisé contrôlé.
create table if not exists public.kalimati_pro_followups (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.kalimati_pro_children (id) on delete cascade,
  day date not null,
  snapshot jsonb not null,
  updated_at timestamptz not null default now(),
  constraint kalimati_pro_followups_snapshot_shape check (
    jsonb_typeof(snapshot) = 'object'
    and snapshot ? 'kind'
    and snapshot ? 'code'
    and snapshot ? 'day'
  ),
  constraint kalimati_pro_followups_day_unique unique (child_id, day)
);

-- Migration idempotente : retire un éventuel paquet chiffré d'une version antérieure.
drop function if exists public.kalimati_pro_followup_put_cipher(uuid, date, jsonb);
alter table public.kalimati_pro_followups drop column if exists cipher_bundle;

comment on table public.kalimati_pro_followups is
  'Instantanés de fiche pseudonymisés (scores, jamais de prénom/photo/voix). Maximum 12 par dossier, les plus anciens supprimés à l’écriture.';

create index if not exists kalimati_pro_followups_child_day_idx
  on public.kalimati_pro_followups (child_id, day desc);

-- ----------------------------------------------------------------------------
-- 2. Fermeture totale : RLS sans politique + retrait des droits directs
--    (on n'utilise PAS « force row level security » : les fonctions security
--    definer doivent rester capables de lire la table en tant que propriétaire.)
-- ----------------------------------------------------------------------------
alter table public.kalimati_pro_accounts enable row level security;
alter table public.kalimati_pro_children enable row level security;
alter table public.kalimati_pro_followups enable row level security;

-- Purge d'éventuelles politiques ouvertes d'une version antérieure.
drop policy if exists "Kalimati Pro Accounts Access" on public.kalimati_pro_accounts;
drop policy if exists "Kalimati Pro Children Access" on public.kalimati_pro_children;
drop policy if exists "Kalimati Pro Followups Access" on public.kalimati_pro_followups;

revoke all on public.kalimati_pro_accounts from anon, authenticated;
revoke all on public.kalimati_pro_children from anon, authenticated;
revoke all on public.kalimati_pro_followups from anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Fonctions RPC (security definer, search_path figé)
-- ----------------------------------------------------------------------------

-- 3.1 Création du profil praticien par trigger sur auth.users.
--     Décision Aziz : la confirmation d'email est obligatoire et le profil est créé
--     côté serveur, jamais par le client. Le rôle vient des métadonnées d'inscription,
--     limité à orthophoniste/pedopsychiatre : `admin` est REFUSÉ (jamais attribué ici).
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
  if v_role not in ('orthophoniste', 'pedopsychiatre') then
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

drop trigger if exists kalimati_pro_on_auth_user_created on auth.users;
create trigger kalimati_pro_on_auth_user_created
  after insert on auth.users
  for each row execute function public.kalimati_pro_on_auth_user_created();

-- 3.2 Mon profil praticien (aucune donnée d'un autre compte, jamais d'email).
create or replace function public.kalimati_pro_me()
returns table (role text, specialty text, rpps_or_license text, status text, created_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select a.role, a.specialty, a.rpps_or_license, a.status, a.created_at
  from public.kalimati_pro_accounts a
  where a.id = auth.uid();
$$;

-- 3.3 Créer un dossier enfant. Le jeton d'écriture arrive en clair une seule fois :
--     le serveur n'en garde que l'empreinte SHA-256 (comme le relais v10.3).
create or replace function public.kalimati_pro_child_create(
  p_patient_code text,
  p_alias_label text,
  p_room_hash text,
  p_write_token text
)
returns table (
  id uuid, patient_code text, alias_label text, room_hash text,
  status text, created_at timestamptz, last_sync_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_patient_code, '')));
  v_hash text;
  v_room text := lower(btrim(coalesce(p_room_hash, '')));
  v_active boolean;
  v_active_children int;
begin
  if v_uid is null then
    raise exception 'authentification requise' using errcode = '42501';
  end if;

  select (a.status = 'active') into v_active
  from public.kalimati_pro_accounts a where a.id = v_uid;
  if v_active is not true then
    raise exception 'compte professionnel non activé' using errcode = '42501';
  end if;

  if v_code !~ '^KALI-[A-HJ-NP-Z2-9]{4}$' then
    raise exception 'code dossier invalide (attendu : KALI-XXXX)';
  end if;
  if not (v_room ~ '^[0-9a-f]{64}$') then
    raise exception 'room_hash invalide';
  end if;
  if char_length(coalesce(p_write_token, '')) < 32 then
    raise exception 'jeton d''écriture invalide';
  end if;

  -- Doublon d'abord (409), puis quota de 50 dossiers ACTIFS par praticien.
  if exists (
    select 1 from public.kalimati_pro_children c
    where c.pro_id = v_uid and c.patient_code = v_code
  ) then
    raise exception 'code déjà utilisé' using errcode = '23505';
  end if;
  select count(*) into v_active_children
    from public.kalimati_pro_children c
    where c.pro_id = v_uid and c.status = 'active';
  if v_active_children >= 50 then
    raise exception 'quota_dossiers_50' using errcode = '23514';
  end if;

  v_hash := encode(sha256(convert_to(p_write_token, 'UTF8')), 'hex');

  insert into public.kalimati_pro_children as c
    (pro_id, patient_code, alias_label, room_hash, write_token_hash, status)
  values (
    v_uid,
    v_code,
    left(regexp_replace(coalesce(p_alias_label, ''), '[[:cntrl:]]', ' ', 'g'), 40),
    v_room,
    v_hash,
    'active'
  );

  return query
    select c.id, c.patient_code, c.alias_label, c.room_hash, c.status, c.created_at, c.last_sync_at
    from public.kalimati_pro_children c
    where c.pro_id = v_uid and c.patient_code = v_code;
end;
$$;

-- 3.4 Lister MES dossiers uniquement (jamais ceux d'un autre praticien).
create or replace function public.kalimati_pro_children_list()
returns table (
  id uuid, patient_code text, alias_label text, room_hash text,
  status text, created_at timestamptz, last_sync_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select c.id, c.patient_code, c.alias_label, c.room_hash, c.status, c.created_at, c.last_sync_at
  from public.kalimati_pro_children c
  where c.pro_id = auth.uid()
  order by c.created_at desc;
$$;

-- 3.5 Archiver un dossier (garde l'historique, sort de la file active).
create or replace function public.kalimati_pro_child_archive(p_child_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    raise exception 'authentification requise' using errcode = '42501';
  end if;
  update public.kalimati_pro_children
    set status = 'archived', archived_at = now()
    where id = p_child_id and pro_id = v_uid and status = 'active';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'dossier introuvable ou non autorisé' using errcode = '42501';
  end if;
  return true;
end;
$$;

-- 3.6 Révoquer le lien d'appairage (room_hash + jeton retirés, dossier conservé).
create or replace function public.kalimati_pro_child_revoke(p_child_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    raise exception 'authentification requise' using errcode = '42501';
  end if;
  update public.kalimati_pro_children
    set room_hash = null, write_token_hash = null
    where id = p_child_id and pro_id = v_uid;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'dossier introuvable ou non autorisé' using errcode = '42501';
  end if;
  return true;
end;
$$;

-- 3.7 Encaisser un lot de fiches (max 200) : une seule requête réseau, atomique.
--     Le serveur revérifie les clés du premier niveau et le code du dossier. Il ne relit pas le contenu des blocs
--     (goals, abc…). Version, type et date sont vraiment contrôlés depuis 20261223130000_lot_al_serveur.sql (A22-18).
create or replace function public.kalimati_pro_followup_put_many(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_snapshot jsonb;
  v_child record;
  v_key text;
  v_count int := 0;
  v_allowed text[] := array[
    'kind', 'v', 'code', 'day', 'ageBand', 'autonomy', 'totals', 'goals', 'days',
    'intervenants', 'environments', 'prompts', 'routines', 'abc', 'ortho', 'atec'
  ];
begin
  if v_uid is null then
    raise exception 'authentification requise' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'liste de fiches invalide';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'quota_batch_200' using errcode = '23514';
  end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'fiche invalide';
    end if;

    select c.id, c.patient_code into v_child
      from public.kalimati_pro_children c
      where c.id = nullif(v_item->>'child_id', '')::uuid
        and c.pro_id = v_uid;
    if v_child.id is null then
      raise exception 'dossier inconnu ou non autorisé' using errcode = '42501';
    end if;

    v_snapshot := v_item->'snapshot';
    if v_snapshot is null or jsonb_typeof(v_snapshot) <> 'object' then
      raise exception 'instantané de fiche invalide';
    end if;
    if v_snapshot->>'kind' <> 'kalimati-followup' or (v_snapshot->>'v') <> '1' then
      raise exception 'schéma de fiche non pris en charge';
    end if;
    if v_snapshot->>'code' <> v_child.patient_code then
      raise exception 'code de fiche incohérent avec le dossier';
    end if;
    if coalesce(v_item->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'date de fiche invalide';
    end if;

    for v_key in select jsonb_object_keys(v_snapshot) loop
      if not (v_key = any(v_allowed)) then
        raise exception 'champ de fiche non autorisé';
      end if;
    end loop;

    if octet_length(v_snapshot::text) > 65536 then
      raise exception 'quota_snapshot_64k' using errcode = '23514';
    end if;

    insert into public.kalimati_pro_followups as f (child_id, day, snapshot, updated_at)
    values (v_child.id, (v_item->>'day')::date, v_snapshot, now())
    on conflict (child_id, day) do update
      set snapshot = excluded.snapshot, updated_at = now();

    -- Rétention serveur : 12 instantanés maximum par dossier, les plus anciens partent.
    delete from public.kalimati_pro_followups f
      using (
        select old.id
        from public.kalimati_pro_followups old
        where old.child_id = v_child.id
        order by old.day desc
        offset 12
      ) excess
      where f.id = excess.id;

    v_count := v_count + 1;
  end loop;

  update public.kalimati_pro_children
    set last_sync_at = now()
    where pro_id = v_uid
      and id in (
        select distinct nullif(elem->>'child_id', '')::uuid
        from jsonb_array_elements(p_items) elem
      );

  return v_count;
end;
$$;

-- 3.8 Lire MES instantanés (jamais ceux d'un autre praticien, jamais d'email).
create or replace function public.kalimati_pro_followup_list()
returns table (
  child_id uuid, patient_code text, alias_label text, day date,
  snapshot jsonb, updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select f.child_id, c.patient_code, c.alias_label, f.day, f.snapshot, f.updated_at
  from public.kalimati_pro_followups f
  join public.kalimati_pro_children c on c.id = f.child_id
  where c.pro_id = auth.uid() and f.snapshot is not null
  order by f.day asc;
$$;

-- 3.9 Tableau de bord Super-Admin : agrégats SANS donnée nominative patient
--     (ni email, ni alias d'enfant, ni contenu de fiche). Le numéro RPPS/INPE,
--     donnée professionnelle, est visible pour permettre l'activation.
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
      count(c.id) filter (where c.status = 'active') as children_count,
      count(c.id) filter (
        where c.status = 'active' and c.last_sync_at >= now() - interval '30 days'
      ) as active_children_30d,
      max(c.last_sync_at) as last_activity_at
    from public.kalimati_pro_accounts a
    left join public.kalimati_pro_children c on c.pro_id = a.id
    group by a.id, a.role, a.specialty, a.rpps_or_license, a.status, a.created_at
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
        'children_count', children_count,
        'active_children_30d', active_children_30d,
        'last_activity_at', last_activity_at
      ) order by created_at)
      from per_pro
    ), '[]'::jsonb),
    'children_per_pro', jsonb_build_object(
      'average', coalesce((select round(avg(children_count)::numeric, 2) from per_pro), 0),
      'median', (select percentile_cont(0.5) within group (order by children_count) from per_pro)
    )
  ) into v_payload;

  return v_payload;
end;
$$;

-- 3.10 Action d'administration : activer ou suspendre un compte praticien.
--      Un admin ne peut pas se suspendre lui-même (verrouillage de sécurité).
create or replace function public.kalimati_admin_set_account_status(
  p_account_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
  v_next text := lower(btrim(coalesce(p_status, '')));
  v_count int;
begin
  select exists (
    select 1 from public.kalimati_pro_accounts a
    where a.id = auth.uid() and a.role = 'admin' and a.status = 'active'
  ) into v_is_admin;
  if v_is_admin is not true then
    raise exception 'accès administrateur requis' using errcode = '42501';
  end if;
  if v_next not in ('pending', 'active', 'suspended') then
    raise exception 'statut invalide';
  end if;
  if p_account_id = auth.uid() and v_next <> 'active' then
    raise exception 'un administrateur ne peut pas suspendre son propre compte';
  end if;
  if not exists (
    select 1 from public.kalimati_pro_accounts a where a.id = p_account_id
  ) then
    raise exception 'compte introuvable';
  end if;
  -- Un compte sans numéro RPPS/INPE ne peut jamais devenir actif.
  if v_next = 'active' and not exists (
    select 1 from public.kalimati_pro_accounts a
    where a.id = p_account_id and a.rpps_or_license ~ '^[0-9]{8,20}$'
  ) then
    raise exception 'rpps_requis_activation' using errcode = '23514';
  end if;

  update public.kalimati_pro_accounts
    set status = v_next,
        suspended_at = case when v_next = 'suspended' then now() else null end
    where id = p_account_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'compte introuvable';
  end if;
  return true;
end;
$$;

-- 3.11 Purge de rétention, à lancer MANUELLEMENT (aucune planification automatique).
--      - dossier archivé depuis plus de 12 mois : supprimé, fiches en cascade ;
--      - compte suspendu depuis plus de 12 mois : supprimé, dossiers et fiches en cascade.
--      Aucun droit n'est accordé à anon/authenticated : la fonction ne s'exécute que
--      depuis le SQL Editor (propriétaire), après sauvegarde.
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
    delete from public.kalimati_pro_accounts a
    where a.status = 'suspended'
      and a.suspended_at is not null
      and a.suspended_at < now() - interval '12 months'
    returning a.id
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
-- 4. Droits : uniquement les portes, jamais les tables, jamais `anon`.
-- ----------------------------------------------------------------------------
revoke all on function public.kalimati_pro_on_auth_user_created() from public;
revoke all on function public.kalimati_pro_me() from public;
revoke all on function public.kalimati_pro_child_create(text, text, text, text) from public;
revoke all on function public.kalimati_pro_children_list() from public;
revoke all on function public.kalimati_pro_child_archive(uuid) from public;
revoke all on function public.kalimati_pro_child_revoke(uuid) from public;
revoke all on function public.kalimati_pro_followup_put_many(jsonb) from public;
revoke all on function public.kalimati_pro_followup_list() from public;
revoke all on function public.kalimati_admin_stats() from public;
revoke all on function public.kalimati_admin_set_account_status(uuid, text) from public;
revoke all on function public.kalimati_pro_purge_retention() from public, anon, authenticated;

grant execute on function public.kalimati_pro_me() to authenticated;
grant execute on function public.kalimati_pro_child_create(text, text, text, text) to authenticated;
grant execute on function public.kalimati_pro_children_list() to authenticated;
grant execute on function public.kalimati_pro_child_archive(uuid) to authenticated;
grant execute on function public.kalimati_pro_child_revoke(uuid) to authenticated;
grant execute on function public.kalimati_pro_followup_put_many(jsonb) to authenticated;
grant execute on function public.kalimati_pro_followup_list() to authenticated;
grant execute on function public.kalimati_admin_stats() to authenticated;
grant execute on function public.kalimati_admin_set_account_status(uuid, text) to authenticated;
