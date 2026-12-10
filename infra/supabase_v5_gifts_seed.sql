-- Seed Indigo Gift Catalog rows matching backend/src/main.ts & mobile/src/data/catalog.ts
ALTER TABLE public.gifts
  ADD COLUMN IF NOT EXISTS animation_type text DEFAULT 'svg3d',
  ADD COLUMN IF NOT EXISTS animation_url text,
  ADD COLUMN IF NOT EXISTS is_fullscreen boolean DEFAULT false;

INSERT INTO public.gifts (id, name, coin_cost, is_lucky, max_multiplier, animation_type, animation_url, is_fullscreen)
VALUES
  (1, 'Rose', 10, false, 1, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/rose.svga', false),
  (2, 'Chai Cup', 25, false, 1, 'lottie', 'https://raw.githubusercontent.com/airbnb/lottie-web/master/demo/gatin/data.json', false),
  (3, 'Heart Mic', 99, false, 1, 'lottie', 'https://raw.githubusercontent.com/airbnb/lottie-web/master/demo/happy2016/data.json', false),
  (4, 'Lucky Crown', 100, true, 50, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/kingset.svga', true),
  (5, 'Lucky Diya', 250, true, 25, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/halloween.svga', true),
  (6, 'Sports Car', 2000, false, 1, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/posche.svga', true),
  (7, 'Royal Castle', 10000, false, 1, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/angel.svga', true),
  (8, 'Golden Jet', 25000, false, 1, 'svga', 'https://github.com/yyued/SVGA-Samples/raw/master/Rocket.svga', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  coin_cost = EXCLUDED.coin_cost,
  is_lucky = EXCLUDED.is_lucky,
  max_multiplier = EXCLUDED.max_multiplier,
  animation_type = EXCLUDED.animation_type,
  animation_url = EXCLUDED.animation_url,
  is_fullscreen = EXCLUDED.is_fullscreen;

SELECT setval(
  pg_get_serial_sequence('public.gifts', 'id'),
  COALESCE((SELECT MAX(id) FROM public.gifts), 1),
  true
);
