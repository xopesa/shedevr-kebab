-- Начальные данные. Запуск:
--   npm run db:seed:local    (или :remote для прода)
-- Идемпотентно: повторный запуск ничего не ломает.

INSERT INTO locations (id, slug, name, address, phone, pickup_eta_minutes, min_order_amount)
VALUES (1, 'markaz', '{"uz":"Shedevr Kebab","ru":"Shedevr Kebab"}', 'Toshkent sh., ...', '+998900000000', 20, 30000)
ON CONFLICT(id) DO NOTHING;

-- График: ежедневно 10:00–02:00 (closes_at < opens_at = работа через полночь)
INSERT INTO working_hours (location_id, weekday, opens_at, closes_at)
SELECT 1, d.value, '10:00', '02:00'
FROM json_each('[0,1,2,3,4,5,6]') AS d
WHERE NOT EXISTS (SELECT 1 FROM working_hours WHERE location_id = 1);

INSERT INTO delivery_zones (location_id, name, type, radius_meters, delivery_fee, free_delivery_from, eta_minutes)
SELECT 1, 'Shahar markazi (5 km)', 'radius', 5000, 10000, 150000, 45
WHERE NOT EXISTS (SELECT 1 FROM delivery_zones WHERE location_id = 1);

INSERT INTO settings (key, value) VALUES
  ('cafe.name', '"Shedevr Kebab"'),
  ('payment.methods', '["cash","card_transfer"]'),
  ('payment.card', '{"number":"8600 0000 0000 0000","holder":"FAMILIYA ISM","bank":"Uzcard"}')
ON CONFLICT(key) DO NOTHING;
