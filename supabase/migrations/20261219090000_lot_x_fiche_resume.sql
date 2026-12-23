-- Lot X (L X-14) : autoriser le champ facultatif « brief » (résumé 60 secondes) dans les fiches.
-- Fonction recopiée de 20261205090000_lot_pro_backend.sql, seule la liste v_allowed change.
-- À exécuter par Aziz uniquement ; jamais lancée par l'agent.
-- Lot AL (A22-18) : « <> » laisse passer une valeur absente. Le vrai contrôle (type, version, code, date) est posé sur la
-- table par 20261223130000_lot_al_serveur.sql ; il tient quel que soit l'ordre des deux fichiers.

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
    'intervenants', 'environments', 'prompts', 'routines', 'abc', 'ortho', 'atec', 'brief'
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
