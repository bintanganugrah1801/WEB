-- Seed Golongan Daya (master struktur golongan PLN — tarif diisi dan diverifikasi Admin beserta sumber resmi)
INSERT INTO public.power_groups (code, name, va_capacity, description)
VALUES
  ('R-1/TR-900', 'Rumah Tangga 900 VA (R-1/TR)', 900, 'Golongan rumah tangga kecil 900 VA'),
  ('R-1/TR-1300', 'Rumah Tangga 1.300 VA (R-1/TR)', 1300, 'Golongan rumah tangga 1.300 VA'),
  ('R-1/TR-2200', 'Rumah Tangga 2.200 VA (R-1/TR)', 2200, 'Golongan rumah tangga 2.200 VA'),
  ('R-2/TR-3500', 'Rumah Tangga 3.500 - 5.500 VA (R-2/TR)', 3500, 'Golongan rumah tangga menengah'),
  ('R-3/TR-6600', 'Rumah Tangga >= 6.600 VA (R-3/TR)', 6600, 'Golongan rumah tangga besar'),
  ('B-1/TR-1300', 'Bisnis Kecil 1.300 VA (B-1/TR)', 1300, 'Golongan bisnis kecil'),
  ('B-2/TR-6600', 'Bisnis Menengah 6.600 VA - 200 kVA (B-2/TR)', 6600, 'Golongan bisnis menengah')
ON CONFLICT (code) DO NOTHING;

-- Seed Katalog Peralatan Bawaan (FR-APP-01)
INSERT INTO public.appliance_catalog (name, category, default_wattage, default_hours_per_day, notes)
VALUES
  ('Lampu LED 10W', 'Pencahayaan', 10, 6, 'Lampu ruangan standar'),
  ('Lampu LED 18W', 'Pencahayaan', 18, 6, 'Lampu ruang tamu / teras'),
  ('Kipas Angin Berdiri', 'Pendingin', 55, 8, 'Konsumsi bervariasi sesuai level kecepatan'),
  ('AC 0.5 PK (Non-Inverter)', 'Pendingin', 400, 8, 'Daya nominal; kompresor menyala/mati sesuai termostat'),
  ('AC 1 PK (Inverter)', 'Pendingin', 750, 8, 'Daya rata-rata bervariasi tergantung suhu ruangan'),
  ('Kulkas 2 Pintu', 'Dapur', 130, 24, 'Kompresor bekerja siklikal (duty cycle ~40-60%)'),
  ('Rice Cooker (Memasak)', 'Dapur', 380, 1.5, 'Mode menghangatkan sekitar 45-60W'),
  ('Dispenser Air Panas/Dingin', 'Dapur', 350, 4, 'Pemanas/pendingin aktif berkala'),
  ('Televisi LED 43 Inch', 'Hiburan', 75, 5, 'Tergantung tingkat kecerahan layar'),
  ('Komputer Desktop + Monitor', 'Kerja', 250, 6, 'Beban bervariasi tergantung aktivitas CPU/GPU'),
  ('Laptop / Charger', 'Kerja', 65, 6, 'Daya puncak saat pengisian baterai'),
  ('Mesin Cuci 1 Tabung', 'Rumah Tangga', 350, 1, 'Motor aktif selama siklus pencucian & pengeringan'),
  ('Setrika Listrik', 'Rumah Tangga', 350, 0.75, 'Elemen pemanas aktif berkala sesuai termostat'),
  ('Pompa Air Rumah Tangga', 'Utilitas', 200, 1.5, 'Tergantung kedalaman sumur dan kapasitas tandon'),
  ('Router Wi-Fi', 'Jaringan', 12, 24, 'Beroperasi terus menerus')
ON CONFLICT DO NOTHING;

-- Default App Configuration (FR-ADM-11)
INSERT INTO public.app_config (key, value, description)
VALUES
  ('trash_retention_days', '30'::jsonb, 'Lama penyimpanan item di Tempat Sampah sebelum penghapusan permanen'),
  ('allow_custom_user_tariffs', 'true'::jsonb, 'Mengizinkan pengguna membuat tarif khusus untuk simulasi pribadi'),
  ('default_anomaly_threshold_pct', '25'::jsonb, 'Ambang rekomendasi (%) untuk deteksi pemakaian tidak wajar'),
  ('max_login_attempts', '5'::jsonb, 'Batas percobaan login berturut-turut sebelum cooldown proteksi brute force'),
  ('registration_requires_admin_approval', 'true'::jsonb, 'Semua akun baru harus disetujui Admin setelah verifikasi email')
ON CONFLICT (key) DO NOTHING;
