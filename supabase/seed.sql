-- Catalogue v1 and plans. Reference data only: no sample trades here.
-- Sample business data for demos lives in supabase/sample_data.sql and is labelled "(sample)".

insert into public.materials (code, name_en, name_hi, status, unit, value_sign, allowed_modes) values
  ('paper',   'Paper & cardboard', 'कागज़ और गत्ता', 'active', 'kg', 'positive', '{ledger,pool,market,household}'),
  ('plastic', 'Plastic',           'प्लास्टिक',      'active', 'kg', 'positive', '{ledger,pool,market,household}'),
  ('metal',   'Metals',            'धातु',          'active', 'kg', 'positive', '{ledger,pool,market,household}'),
  ('glass',   'Glass',             'कांच',          'active', 'kg', 'zero',     '{ledger,pool,market,household}'),
  -- present but disabled
  ('textiles',     'Textiles',             'कपड़ा',          'disabled', 'kg', 'positive', '{}'),
  ('wood',         'Wood',                 'लकड़ी',          'disabled', 'kg', 'zero',     '{}'),
  ('rubber',       'Rubber',               'रबर',           'disabled', 'kg', 'positive', '{}'),
  ('organic',      'Organic',              'जैविक',         'disabled', 'kg', 'negative', '{}'),
  ('construction', 'Construction debris',  'मलबा',          'disabled', 'tonne', 'negative', '{}'),
  -- restricted: never in an open marketplace
  ('e_waste',    'E-waste',          'ई-कचरा',          'restricted', 'kg', 'positive', '{}'),
  ('batteries',  'Batteries',        'बैटरी',           'restricted', 'kg', 'positive', '{}'),
  ('hazardous',  'Hazardous waste',  'खतरनाक कचरा',     'restricted', 'kg', 'negative', '{}'),
  ('biomedical', 'Biomedical waste', 'मेडिकल कचरा',     'restricted', 'kg', 'negative', '{}')
on conflict (code) do nothing;
-- i18n-review: Hindi catalogue names

insert into public.material_grades (material_id, code, name_en, name_hi, pooling_group)
select m.id, g.code, g.name_en, g.name_hi, g.pool
from (values
  ('paper',   'akhbaar',     'Newspaper (akhbaar)',  'अख़बार',          'paper_news'),
  ('paper',   'gatta',       'Cardboard (gatta)',    'गत्ता',           'paper_occ'),
  ('paper',   'mixed_paper', 'Mixed paper',          'मिक्स कागज़',      'paper_mixed'),
  ('plastic', 'pet_clear',   'PET bottles, clear',   'PET बोतल, साफ़',   'pet_clear'),
  ('plastic', 'hdpe_mixed',  'HDPE, mixed colour',   'HDPE, मिक्स रंग',  'hdpe'),
  ('plastic', 'pp_mixed',    'PP, mixed',            'PP, मिक्स',        'pp'),
  ('metal',   'iron',        'Iron (loha)',          'लोहा',            'ferrous'),
  ('metal',   'aluminium',   'Aluminium',            'एल्युमिनियम',      'aluminium'),
  ('metal',   'copper',      'Copper (taamba)',      'तांबा',           'copper'),
  ('metal',   'brass',       'Brass (peetal)',       'पीतल',            'brass'),
  ('glass',   'glass_mixed', 'Glass, mixed',         'कांच, मिक्स',      'glass')
) as g(material, code, name_en, name_hi, pool)
join public.materials m on m.code = g.material
on conflict (code) do nothing;

insert into public.eligibility_rules (material_id, rule)
select id, jsonb_build_object('household_allowed', code in ('paper','plastic','metal','glass'),
                              'open_market', status = 'active')
from public.materials;

insert into public.plans (code, name, price_paise, billing_interval, duration_days, modules, max_users, max_warehouses) values
  ('trader_pilot', 'Trader pilot (30 days)', 29900,  'one_time', 30,   '{trader}',             1,  1),
  ('trader',       'Trader',                 149900, 'month',    null, '{trader}',             1,  1),
  ('trader_plus',  'Trader Plus',            299900, 'month',    null, '{trader,trader_plus}', 10, 5)
on conflict (code) do nothing;
