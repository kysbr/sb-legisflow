-- SB LegisFlow 360: reference lists from the plan. The SB Secretary should
-- confirm these before launch; they can be edited later in Settings.
-- Barangay codes are left for the Secretary to enter (only BO matters need one).

insert into public.matter_types (code, name, requires_origin) values
  ('ORD', 'Proposed ordinance', false),
  ('RES', 'Proposed resolution', false),
  ('BO',  'Barangay ordinance', true),
  ('COM', 'Committee matter', false),
  ('COR', 'Correspondence', false),
  ('REQ', 'Request', false),
  ('REF', 'Referral', false);

insert into public.subject_categories (code, name, sort_order) values
  ('environment', 'Environment', 1),
  ('public_utilities', 'Public Utilities', 2),
  ('health', 'Health', 3),
  ('agriculture', 'Agriculture', 4),
  ('tourism', 'Tourism', 5),
  ('peace_and_order', 'Peace and Order', 6),
  ('market', 'Market', 7),
  ('trade_and_industry', 'Trade and Industry', 8),
  ('social_services', 'Social Services', 9),
  ('infrastructure', 'Infrastructure', 10),
  ('revenue', 'Revenue', 11),
  ('transportation', 'Transportation', 12),
  ('drrm', 'DRRM', 13),
  ('gender_and_development', 'Gender and Development', 14),
  ('education', 'Education', 15),
  ('senior_citizens_pwd', 'Senior Citizens/PWD', 16),
  ('other', 'Other', 99);
