-- Seed Indigo Gift Catalog rows matching backend/src/main.ts & mobile/src/data/catalog.ts
INSERT INTO public.gifts (id, name, coin_cost, is_lucky, max_multiplier)
VALUES
  (1, 'Rose', 10, false, 1),
  (2, 'Chai Cup', 25, false, 1),
  (3, 'Heart Mic', 99, false, 1),
  (4, 'Lucky Crown', 100, true, 50),
  (5, 'Lucky Diya', 250, true, 25),
  (6, 'Sports Car', 2000, false, 1),
  (7, 'Royal Castle', 10000, false, 1),
  (8, 'Golden Jet', 25000, false, 1)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  coin_cost = EXCLUDED.coin_cost,
  is_lucky = EXCLUDED.is_lucky,
  max_multiplier = EXCLUDED.max_multiplier;

SELECT setval(
  pg_get_serial_sequence('public.gifts', 'id'),
  COALESCE((SELECT MAX(id) FROM public.gifts), 1),
  true
);
