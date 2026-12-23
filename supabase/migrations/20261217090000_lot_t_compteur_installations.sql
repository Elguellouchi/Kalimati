-- Lot T (v10.90) — compteur anonyme des installations de Kalimati.
--
-- À lancer UNE fois, par Aziz seulement, dans le SQL Editor de Supabase (projet « Kalimati »).
-- Qoder ne l'exécute jamais. Claude ne l'exécute qu'après un « oui » écrit d'Aziz.
-- À lancer AVANT de publier la v10.90 : sinon les téléphones gardent leur « +1 » en attente
-- et le renvoient plus tard (rien n'est perdu, rien ne casse).
--
-- Ce que le serveur garde : UNE ligne par jour × type × plateforme × adresse, avec un total.
-- Pas de ligne par téléphone. Pas d'identifiant d'appareil, pas de prénom, pas de donnée enfant,
-- pas d'adresse IP, pas d'heure précise, pas de navigateur exact.
--
-- Réexécutable : rien n'est effacé. S'il est lancé après 20261223130000_lot_al_serveur.sql, relancer celui-ci ensuite
-- (il pose le plafond de 5 000 par jour).
--
-- Limite connue (Lot AL, A22-22) : sans identifiant de téléphone, n'importe qui peut envoyer des « +1 ». C'est le prix d'un
-- compteur anonyme. Aucune donnée d'enfant n'est en jeu.

-- 1. La table des totaux ------------------------------------------------------------
create table if not exists public.kalimati_install_counts (
  day       date    not null,
  kind      text    not null check (kind in ('ouverture', 'ecran_accueil')),
  platform  text    not null check (platform in ('ios', 'android', 'ordinateur', 'autre')),
  origin    text    not null check (origin in ('kalimati_ma', 'github', 'apercu')),
  total     integer not null default 0 check (total >= 0),
  primary key (day, kind, platform, origin)
);

comment on table public.kalimati_install_counts is
  'Totaux anonymes par jour : premières ouvertures et ajouts à l''écran d''accueil. Aucune ligne par appareil, aucune donnée personnelle.';

-- Personne ne lit ni n'écrit la table directement depuis l'appli.
alter table public.kalimati_install_counts enable row level security;
revoke all on public.kalimati_install_counts from public, anon, authenticated;

-- 2. La seule porte d'entrée : un « +1 » ------------------------------------------
-- Le jour envoyé par le téléphone est accepté s'il date de 31 jours au plus (envoi hors ligne
-- retardé). Sinon, le serveur prend le jour d'aujourd'hui.
create or replace function public.kalimati_install_ping(
  p_kind text,
  p_platform text,
  p_origin text,
  p_day date default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := coalesce(p_day, current_date);
begin
  if p_kind not in ('ouverture', 'ecran_accueil')
     or p_platform not in ('ios', 'android', 'ordinateur', 'autre')
     or p_origin not in ('kalimati_ma', 'github', 'apercu') then
    raise exception 'valeur refusee' using errcode = '22023';
  end if;
  if v_day > current_date + 1 or v_day < current_date - 31 then
    v_day := current_date;
  end if;

  insert into public.kalimati_install_counts as c (day, kind, platform, origin, total)
  values (v_day, p_kind, p_platform, p_origin, 1)
  on conflict (day, kind, platform, origin)
  do update set total = c.total + 1;
end;
$$;

revoke all on function public.kalimati_install_ping(text, text, text, date) from public;
grant execute on function public.kalimati_install_ping(text, text, text, date) to anon, authenticated;

-- 3. La vue « installations par jour » (lecture dans Supabase seulement) --------------
create or replace view public.kalimati_installs_by_day
with (security_invoker = true) as
select
  day,
  coalesce(sum(total) filter (where kind = 'ouverture'), 0)                            as premieres_ouvertures,
  coalesce(sum(total) filter (where kind = 'ecran_accueil'), 0)                        as ajouts_ecran_accueil,
  coalesce(sum(total) filter (where kind = 'ouverture' and platform = 'ios'), 0)       as ouvertures_iphone,
  coalesce(sum(total) filter (where kind = 'ouverture' and platform = 'android'), 0)   as ouvertures_android,
  coalesce(sum(total) filter (where kind = 'ouverture' and platform = 'ordinateur'), 0) as ouvertures_ordinateur,
  coalesce(sum(total) filter (where kind = 'ouverture' and origin = 'kalimati_ma'), 0) as ouvertures_app_kalimati_ma,
  coalesce(sum(total) filter (where kind = 'ouverture' and origin = 'github'), 0)      as ouvertures_ancienne_adresse
from public.kalimati_install_counts
group by day
order by day desc;

revoke all on public.kalimati_installs_by_day from public, anon, authenticated;

-- 4. Lecture réservée au compte administrateur de l'Espace Pro -------
--    Prévue pour l'appli, PAS ENCORE AFFICHÉE (Lot AL, A22-21) : aucun écran ne l'appelle. En attendant, lire les chiffres
--    dans Supabase avec la requête en bas de ce fichier.
create or replace function public.kalimati_admin_install_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
begin
  select exists (
    select 1 from public.kalimati_pro_accounts a
    where a.id = auth.uid() and a.role = 'admin' and a.status = 'active'
  ) into v_is_admin;
  if v_is_admin is not true then
    raise exception 'accès administrateur requis' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'generated_at', now(),
    'total_ouvertures', (select coalesce(sum(total), 0) from public.kalimati_install_counts where kind = 'ouverture'),
    'total_ecran_accueil', (select coalesce(sum(total), 0) from public.kalimati_install_counts where kind = 'ecran_accueil'),
    'par_jour', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.day desc)
      from (select * from public.kalimati_installs_by_day where day >= current_date - 90) v
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.kalimati_admin_install_stats() from public;
grant execute on function public.kalimati_admin_install_stats() to authenticated;

-- ---------------------------------------------------------------------------------
-- Pour lire les chiffres (SQL Editor) :
--   select * from public.kalimati_installs_by_day;
--
-- Pour tout arrêter côté serveur (les téléphones gardent alors leur « +1 » en attente,
-- puis abandonnent après 30 jours) — NE PAS lancer sans le vouloir :
--   revoke execute on function public.kalimati_install_ping(text, text, text, date) from anon, authenticated;
--
-- Pour tout effacer — NE PAS lancer sans le vouloir :
--   truncate public.kalimati_install_counts;
