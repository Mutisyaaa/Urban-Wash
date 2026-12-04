-- Update pricing_unit check constraint to include 'seat' for couch/sofa cleaning,
-- update Shoe Cleaning to KSh 250 per pair, and add Couch Cleaning at KSh 700 per seat.

alter table public.services
  drop constraint if exists services_pricing_unit_check;

alter table public.services
  add constraint services_pricing_unit_check
  check (pricing_unit in ('kg', 'item', 'set', 'pair', 'seat', 'flat'));

update public.services
set
  unit_price = 250.00,
  price_label = 'KSh 250/pair',
  subtitle = 'per pair',
  pricing_unit = 'pair'
where slug = 'shoe-cleaning';

insert into public.services (
  slug,
  name,
  description,
  subtitle,
  pricing_unit,
  unit_price,
  bulk_threshold,
  bulk_unit_price,
  price_label,
  icon_key,
  is_active,
  sort_order
)
values (
  'couch-cleaning',
  'Couch Cleaning',
  'Deep upholstery steam cleaning, stain lift, and fabric refresh for fabric and leather sofas.',
  'per seat',
  'seat',
  700.00,
  null,
  null,
  'KSh 700/seat',
  'sofa',
  true,
  6
)
on conflict (slug) do update
  set name = excluded.name,
      description = excluded.description,
      subtitle = excluded.subtitle,
      pricing_unit = excluded.pricing_unit,
      unit_price = excluded.unit_price,
      bulk_threshold = excluded.bulk_threshold,
      bulk_unit_price = excluded.bulk_unit_price,
      price_label = excluded.price_label,
      icon_key = excluded.icon_key,
      is_active = excluded.is_active,
      sort_order = excluded.sort_order;

update public.services
set sort_order = 7
where slug = 'stain-removal';
