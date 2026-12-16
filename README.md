# Kalkulasi Listrik — Web & PWA

Aplikasi web responsif dan Progressive Web App (PWA) berbasis React, TypeScript, Vite, Tailwind CSS, dan Supabase PostgreSQL + RLS sesuai **PRD Kalkulasi Listrik v1.0**.

## Fitur Utama
- **Autentikasi & Otorisasi**: Registrasi (email, username, password), verifikasi email, persetujuan Admin, login email/username dengan proteksi brute-force, reset password, MFA/2FA, manajemen sesi perangkat, serta isolasi data ketat.
- **Dashboard Pengguna**: KPI konsumsi aktual vs estimasi, filter periode, pemilihan rumah aktif, grafik tren pemakaian, histori terbaru, dan deteksi pemakaian tidak wajar.
- **Manajemen Multi-Rumah & Meter**: CRUD rumah & meter (prabayar/pascabayar), pencatatan angka meter dengan validasi kronologis, prosedur rollover, audit koreksi, dan scan OCR kamera/foto di browser (dengan konfirmasi wajib).
- **Manajemen Peralatan & Mesin Kalkulasi**: Katalog bawaan + perangkat custom, kalkulator Meter kWh, Perangkat Watt, Multi Peralatan, dan Token PLN (berlabel estimasi), lengkap dengan **Snapshot Tarif Historis** dan dukungan tarif khusus pribadi.
- **Laporan, Backup & Trash**: Ekspor laporan PDF & Excel (.xlsx), Backup & Restore JSON dengan validasi pemilik dan preview perubahan, Pengingat jadwal catat meter, serta Tempat Sampah dengan retensi 30 hari.
- **Panel Admin (Terisolasi dari Data Privat)**: Statistik agregat sistem, persetujuan registrasi, penonaktifan akun teraudit, manajemen golongan daya & versi tarif resmi, konfigurasi global, dan audit log append-only.

## Menjalankan Secara Lokal
```bash
npm install
npm run dev
```

Aplikasi berjalan langsung dengan **Mode Demo Lokal** (sandbox interaktif dengan data simulasi) bila `.env` Supabase belum diisi.

Untuk menghubungkan ke Supabase:
1. Salin `.env.example` menjadi `.env` dan isi `VITE_SUPABASE_URL` serta `VITE_SUPABASE_ANON_KEY`.
2. Ikuti panduan migrasi & Edge Functions di [supabase/README.md](./supabase/README.md).

## Pengujian & Build
```bash
npm run lint
npm test
npm run build
```
