-- Lot M (v10.83) — le surnom d'un dossier pro reste dans le téléphone.
--
-- Accord écrit d'Aziz le 13/12/2026 : ce fichier peut être exécuté, mais uniquement par lui,
-- dans le SQL Editor de Supabase. Qoder ne l'exécute jamais.
--
-- Ordre décidé :
--   1. publier v10.83 sur essai, puis sur main au moins 48 h après.
--      main a été mis à jour le 12/12/2026 : pas de nouvelle mise à jour de main avant le 19/12/2026.
--   2. compter les surnoms encore présents avec la requête ci-dessous :
--      - zéro : lancer ce fichier après la publication sur main ;
--      - un ou plus : prévenir chaque soignant, attendre une semaine, puis relancer.
--   3. un ancien téléphone peut encore envoyer un surnom : le serveur l'accepte et ne le garde pas.
--
-- Réexécutable : aucune ligne n'est supprimée. Seule la colonne alias_label est vidée.
-- Avant de lancer, on peut compter les surnoms encore présents :
--   select count(*) from public.kalimati_pro_children where alias_label <> '';

-- 1. Les anciens surnoms déjà reçus sont effacés. Les codes, les fiches et les liens restent.
update public.kalimati_pro_children
set alias_label = ''
where alias_label is not null and alias_label <> '';

-- 2. La création d'un dossier ignore p_alias_label. La signature ne change pas : un ancien
--    téléphone qui envoie encore un surnom est accepté, mais le serveur ne le garde pas.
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
  -- p_alias_label est reçu pour ne pas casser les anciens téléphones, puis volontairement ignoré.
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

  -- Le surnom n'est plus jamais enregistré : la colonne reste vide pour tous les nouveaux dossiers.
  insert into public.kalimati_pro_children as c
    (pro_id, patient_code, alias_label, room_hash, write_token_hash, status)
  values (
    v_uid,
    v_code,
    '',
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

-- 3. Les droits ne changent pas : le client connecté garde l'exécution, le public non.
revoke all on function public.kalimati_pro_child_create(text, text, text, text) from public;
grant execute on function public.kalimati_pro_child_create(text, text, text, text) to authenticated;
