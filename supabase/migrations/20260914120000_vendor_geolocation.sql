-- Vendor geolocation: coordinates, a delivery radius, and a proximity search
-- function so "what can reach me?" is answered by Postgres instead of by
-- fetching every approved vendor in the country and filtering in the browser.

-- cube + earthdistance give us great-circle distance and a GiST index without
-- pulling in the whole of PostGIS. Both ship with Supabase.
create extension if not exists cube with schema extensions;
create extension if not exists earthdistance with schema extensions;

alter table public.vendors
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists delivery_radius_km numeric(6, 2),
  add column if not exists geocoded_at timestamptz;

comment on column public.vendors.latitude is
  'WGS84 latitude, set by geocoding the vendor address on save.';
comment on column public.vendors.longitude is
  'WGS84 longitude, set by geocoding the vendor address on save.';
comment on column public.vendors.delivery_radius_km is
  'How far this vendor will deliver. NULL falls back to the per-type default in vendors_near().';

-- Guard against swapped lat/lng, which is the classic geocoding bug.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'vendors_latitude_range_check'
  ) then
    alter table public.vendors
      add constraint vendors_latitude_range_check
      check (latitude is null or latitude between -90 and 90);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'vendors_longitude_range_check'
  ) then
    alter table public.vendors
      add constraint vendors_longitude_range_check
      check (longitude is null or longitude between -180 and 180);
  end if;
end $$;

-- Spatial index over the earth point. Partial: only approved vendors that
-- actually have coordinates are ever searched.
create index if not exists vendors_earth_point_idx
  on public.vendors
  using gist (extensions.ll_to_earth(latitude, longitude))
  where latitude is not null and longitude is not null and status = 'approved';

/**
 * Approved vendors within `radius_km` of a point, nearest first.
 *
 * A vendor is returned when it is inside the *caller's* search radius AND the
 * caller is inside the vendor's own delivery radius — so a kitchen that only
 * serves its immediate area never shows up for someone across town.
 *
 * `p_type` optionally narrows to restaurant | chef | grocery.
 * `p_country` keeps the existing NG/UK market separation intact.
 */
create or replace function public.vendors_near(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 15,
  p_country text default null,
  p_type text default null,
  p_limit integer default 60
)
returns table (
  id uuid,
  distance_km double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    v.id,
    extensions.earth_distance(
      extensions.ll_to_earth(p_lat, p_lng),
      extensions.ll_to_earth(v.latitude, v.longitude)
    ) / 1000.0 as distance_km
  from public.vendors v
  where v.status = 'approved'
    and v.latitude is not null
    and v.longitude is not null
    and (p_country is null or v.country::text = p_country)
    and (p_type is null or v.type::text = p_type)
    -- Inside the customer's search radius.
    and extensions.earth_box(extensions.ll_to_earth(p_lat, p_lng), p_radius_km * 1000)
        @> extensions.ll_to_earth(v.latitude, v.longitude)
    and extensions.earth_distance(
          extensions.ll_to_earth(p_lat, p_lng),
          extensions.ll_to_earth(v.latitude, v.longitude)
        ) <= p_radius_km * 1000
    -- And inside the vendor's own delivery radius.
    and extensions.earth_distance(
          extensions.ll_to_earth(p_lat, p_lng),
          extensions.ll_to_earth(v.latitude, v.longitude)
        ) <= coalesce(
          v.delivery_radius_km,
          case v.type::text
            when 'grocery' then 12
            when 'chef' then 25
            else 10
          end
        ) * 1000
  order by distance_km asc
  limit greatest(1, least(p_limit, 200));
$$;

comment on function public.vendors_near is
  'Approved vendors near a point, nearest first. Respects each vendor''s own delivery radius.';

grant execute on function public.vendors_near(
  double precision, double precision, double precision, text, text, integer
) to anon, authenticated;

-- Customer addresses are geocoded too (the columns already existed but were
-- never populated); index them so "which of my addresses is this?" stays cheap.
create index if not exists addresses_user_default_idx
  on public.addresses (user_id, is_default desc);
