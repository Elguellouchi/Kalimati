-- ============================================================================
-- Kalimati — Lot AL (groupe A05) : comptes des professionnels, quatre corrections
-- ----------------------------------------------------------------------------
-- À LANCER PAR AZIZ SEULEMENT, dans Supabase → SQL Editor. Aucun agent ne le lance.
-- L'application marche avant comme après : rien n'oblige à se presser.
--
-- CE QUE FAIT CE FICHIER
--   1. « Révoquer le lien » coupe vraiment. Le salon de ce lien est fermé : même quelqu'un qui a gardé
--      le lien ne peut plus lire ni écrire la copie chiffrée de la famille. (A05-04)
--   2. « Suspendre » coupe vraiment. Un compte suspendu, ou pas encore activé, ne peut plus lire,
--      envoyer, archiver ni révoquer. Avant, seule la création de dossier était bloquée. (A05-20)
--   3. Un dossier archivé par erreur peut être remis : nouveau bouton « Remettre ». (A05-10)
--   4. Les visiteurs non connectés ne peuvent plus appeler les fonctions réservées aux comptes. Aucune
--      fuite n'a été trouvée, chaque fonction vérifiait déjà le compte : c'est une deuxième serrure. (A05-52)
--
-- CE QU'IL NE FAIT PAS
--   Il n'efface aucune ligne : ni compte, ni dossier, ni fiche, ni copie de famille.
--   Les liens déjà donnés aux familles continuent de marcher tant que personne ne touche « Révoquer ».
--
-- ORDRE
--   Il faut que supabase-cloud-sync.sql, supabase-v10.5-effacement.sql et 20261205…_lot_pro_backend.sql soient déjà
--   passés (ils le sont, l'Espace Pro s'en sert). Les autres fichiers (20261213, 20261217, 20261219, 20261220)
--   peuvent être lancés avant ou après celui-ci.
--   Ne pas relancer ensuite supabase-cloud-sync.sql ni 20261205… : ils remettraient les anciennes
--   fonctions (une garde les en empêche maintenant). Si cela arrive, relancer simplement ce fichier.
--   Lancer ensuite 20261223130000_lot_al_serveur.sql. Si ce fichier-ci est relancé, relancer aussi le suivant.
--   On peut le lancer plusieurs fois sans dégât. Tout passe d'un coup, ou rien ne change.
--
-- COMMENT VÉRIFIER, juste après (copier dans le SQL Editor) :
--   a) La liste des salons fermés existe et elle est vide :
--        select count(*) from public.kalimati_revoked_rooms;                          → 0
--   b) « anon » (visiteur) n'apparaît que pour relay_get, relay_put, relay_delete, cohort_put,
--      cohort_delete, install_ping, et pro_on_auth_user_created (celle-ci se déclenche seule à l'inscription,
--      personne ne peut l'appeler) :
--        select p.proname from pg_proc p
--        where p.proname like 'kalimati%' and p.pronamespace = 'public'::regnamespace
--          and has_function_privilege('anon', p.oid, 'execute') order by 1;
--   c) Dans l'application : archiver un dossier d'essai, puis toucher « Remettre ».
--
-- POUR ROUVRIR un salon fermé par erreur (l'empreinte est dans la table) :
--   delete from public.kalimati_revoked_rooms where room_hash = '…';
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Salons fermés : une empreinte et une date, rien d'autre
-- ----------------------------------------------------------------------------
create table if not exists public.kalimati_revoked_rooms (
  room_hash text primary key check (char_length(room_hash) = 64),
  revoked_at timestamptz not null default now()
);
comment on table public.kalimati_revoked_rooms is
  'Salons dont le lien d''appairage a été révoqué par le praticien. Empreinte seulement : aucune clé, aucun code de dossier.';
alter table public.kalimati_revoked_rooms enable row level security;
revoke all on public.kalimati_revoked_rooms from public, anon, authenticated;

-- Lire la copie d'une famille : même fonction qu'avant, un salon fermé ne rend plus rien.
create or replace function public.kalimati_relay_get(p_room_hash text)
returns table (cipher_bundle jsonb, author_role text, updated_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select r.cipher_bundle, r.author_role, r.updated_at
  from public.kalimati_encrypted_relay r
  where char_length(p_room_hash) = 64
    and r.room_hash = p_room_hash
    and not exists (select 1 from public.kalimati_revoked_rooms x where x.room_hash = p_room_hash);
$$;

-- Écrire : la garde est posée sur la table, pour ne pas toucher à kalimati_relay_put, que toutes les familles utilisent.
-- L'effacement (kalimati_relay_delete) reste ouvert à qui a la clé.
create or replace function public.kalimati_relay_refuse_revoked()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.kalimati_revoked_rooms x where x.room_hash = new.room_hash) then
    raise exception 'Lien révoqué : créez une nouvelle clé familiale, puis partagez-la.';
  end if;
  return new;
end;
$$;
drop trigger if exists kalimati_relay_refuse_revoked on public.kalimati_encrypted_relay;
create trigger kalimati_relay_refuse_revoked
  before insert or update on public.kalimati_encrypted_relay
  for each row execute function public.kalimati_relay_refuse_revoked();

-- ----------------------------------------------------------------------------
-- 2. Compte actif : exigé partout, plus seulement à la création d'un dossier
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_pro_is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.kalimati_pro_accounts a
    where a.id = auth.uid() and a.status = 'active'
  );
$$;

create or replace function public.kalimati_pro_require_active()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'authentification requise' using errcode = '42501';
  end if;
  if not public.kalimati_pro_is_active() then
    raise exception 'compte professionnel non activé' using errcode = '42501';
  end if;
end;
$$;

-- Envoi de fiches : garde posée sur la table, pour ne pas recopier kalimati_pro_followup_put_many (le fichier du
-- résumé, 20261219…, peut donc être lancé avant ou après). Le SQL Editor (sans compte connecté) n'est pas concerné.
create or replace function public.kalimati_pro_followups_require_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.kalimati_pro_is_active() then
    raise exception 'compte professionnel non activé' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists kalimati_pro_followups_require_active on public.kalimati_pro_followups;
create trigger kalimati_pro_followups_require_active
  before insert or update on public.kalimati_pro_followups
  for each row execute function public.kalimati_pro_followups_require_active();

-- Les deux listes : même contenu et même forme. Un compte inactif reçoit un refus clair, pas une liste vide
-- qui ferait croire que ses dossiers ont disparu.
create or replace function public.kalimati_pro_children_list()
returns table (
  id uuid, patient_code text, alias_label text, room_hash text,
  status text, created_at timestamptz, last_sync_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.kalimati_pro_require_active();
  return query
    select c.id, c.patient_code, c.alias_label, c.room_hash, c.status, c.created_at, c.last_sync_at
    from public.kalimati_pro_children c
    where c.pro_id = auth.uid()
    order by c.created_at desc;
end;
$$;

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
    where c.pro_id = auth.uid() and f.snapshot is not null
    order by f.day asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Archiver, remettre, révoquer
-- ----------------------------------------------------------------------------
create or replace function public.kalimati_pro_child_archive(p_child_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  perform public.kalimati_pro_require_active();
  update public.kalimati_pro_children
    set status = 'archived', archived_at = now()
    where id = p_child_id and pro_id = auth.uid() and status = 'active';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'dossier introuvable ou non autorisé' using errcode = '42501';
  end if;
  return true;
end;
$$;

-- Nouveau : remettre un dossier archivé dans la liste active (limite de 50 dossiers actifs, comme à la création).
create or replace function public.kalimati_pro_child_unarchive(p_child_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_children int;
  v_count int;
begin
  perform public.kalimati_pro_require_active();
  select count(*) into v_active_children
    from public.kalimati_pro_children c
    where c.pro_id = auth.uid() and c.status = 'active';
  if v_active_children >= 50 then
    raise exception 'quota_dossiers_50' using errcode = '23514';
  end if;
  update public.kalimati_pro_children
    set status = 'active', archived_at = null
    where id = p_child_id and pro_id = auth.uid() and status = 'archived';
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'dossier introuvable ou non autorisé' using errcode = '42501';
  end if;
  return true;
end;
$$;

-- Révoquer : détache le dossier (comme avant) ET ferme le salon.
-- Si une copie de famille existe sous cette empreinte avec un AUTRE jeton, ce salon n'est pas celui du dossier :
-- on ne le ferme pas. Personne ne peut donc fermer le salon d'une famille dont il n'a pas la clé.
create or replace function public.kalimati_pro_child_revoke(p_child_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room text;
  v_token text;
begin
  perform public.kalimati_pro_require_active();
  select c.room_hash, c.write_token_hash into v_room, v_token
    from public.kalimati_pro_children c
    where c.id = p_child_id and c.pro_id = auth.uid()
    for update;
  if not found then
    raise exception 'dossier introuvable ou non autorisé' using errcode = '42501';
  end if;
  if v_room is not null and not exists (
    select 1 from public.kalimati_encrypted_relay r
    where r.room_hash = v_room and r.write_hash is distinct from v_token
  ) then
    insert into public.kalimati_revoked_rooms (room_hash) values (v_room)
    on conflict (room_hash) do nothing;
  end if;
  update public.kalimati_pro_children
    set room_hash = null, write_token_hash = null
    where id = p_child_id and pro_id = auth.uid();
  return true;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Droits : les fonctions des comptes sont fermées aux visiteurs, une par une.
--    Une fonction d'un fichier pas encore lancé est simplement sautée.
-- ----------------------------------------------------------------------------
do $$
declare
  v_name text;
begin
  foreach v_name in array array[
    'public.kalimati_pro_me()',
    'public.kalimati_pro_child_create(text, text, text, text)',
    'public.kalimati_pro_children_list()',
    'public.kalimati_pro_child_archive(uuid)',
    'public.kalimati_pro_child_unarchive(uuid)',
    'public.kalimati_pro_child_revoke(uuid)',
    'public.kalimati_pro_followup_put_many(jsonb)',
    'public.kalimati_pro_followup_list()',
    'public.kalimati_admin_stats()',
    'public.kalimati_admin_set_account_status(uuid, text)',
    'public.kalimati_admin_install_stats()'
  ] loop
    if to_regprocedure(v_name) is not null then
      execute format('revoke all on function %s from public, anon', to_regprocedure(v_name));
      execute format('grant execute on function %s to authenticated', to_regprocedure(v_name));
    end if;
  end loop;
end;
$$;

-- Fonctions internes : appelées seulement par celles d'au-dessus, jamais depuis l'application.
revoke all on function public.kalimati_pro_is_active() from public, anon, authenticated;
revoke all on function public.kalimati_pro_require_active() from public, anon, authenticated;
revoke all on function public.kalimati_pro_followups_require_active() from public, anon, authenticated;
revoke all on function public.kalimati_relay_refuse_revoked() from public, anon, authenticated;

commit;

-- L'application voit la nouvelle fonction tout de suite.
notify pgrst, 'reload schema';
