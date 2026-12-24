# Panduan Deploy HRIS (Demo Gratis)

Panduan ini menjelaskan cara men-deploy demo HRIS dengan beberapa klik, tanpa menulis rahasia apa pun ke dalam repo.

Komponen yang dipakai:

| Komponen | Layanan | Catatan |
|---|---|---|
| Backend | [Render](https://render.com) (Docker, Blueprint `render.yaml`) | Free tier |
| Database | [Neon](https://neon.tech) (PostgreSQL) | Free tier |
| Frontend | [Vercel](https://vercel.com) (Vite / React) | Hobby (non-komersial) |
| Email | [Brevo](https://www.brevo.com) (HTTP API) | Port SMTP diblokir di Render |
| Chatbot | Google Gemini (`GEMINI_API_KEY`) | Opsional |

> ### ⚠️ Peringatan rahasia
> Semua nilai rahasia (password database, API key, JWT secret, dsb.) **hanya** diisi di dashboard Render/Vercel atau di file `.env` lokal.
> **Jangan pernah** men-commit `.env` ke repo, dan **jangan pernah** menempelkan rahasia ke chat, deskripsi issue, atau komentar PR — repo ini publik.
> File `render.yaml` dan `.env.example` di repo sengaja tidak memuat nilai rahasia apa pun.

Urutan langkah: **Neon → Brevo → Render → Vercel → isi CORS/FRONTEND_URL → seed data → cek**.

---

## a. Neon — buat database

1. Daftar / login di [neon.tech](https://neon.tech), lalu **New Project**.
2. Pilih region **AWS Asia Pacific (Singapore) — `ap-southeast-1`**, supaya dekat dengan Render `singapore` (latensi lebih rendah).
3. Buat database (mis. nama `hris`). Neon otomatis membuat role/user.
4. Buka **Connection Details**, lalu catat nilainya untuk mengisi env di Render nanti:

   | Nilai Neon | Nama env |
   |---|---|
   | Host | `DB_HOST` |
   | Database | `DB_DATABASE` |
   | User (role) | `DB_USERNAME` |
   | Password | `DB_PASSWORD` |

5. **Penting:** pakai **host koneksi langsung (non-pooled), tanpa akhiran `-pooler`**, baik untuk Render maupun untuk `npm run seed`. Contoh: `ep-xxxx-123456.ap-southeast-1.aws.neon.tech`.
   (Host `-pooler` boleh dipakai belakangan untuk runtime bila trafik demo ramai, tapi jangan untuk seed.)

Catatan: Neon mewajibkan SSL, jadi `DB_SSL=true` (Blueprint sudah mengisinya).

---

## b. Brevo — email lupa password

Render free tier **memblokir port SMTP**, sehingga backend mengirim email lewat **HTTP API Brevo** (`https://api.brevo.com/v3/smtp/email`).

1. Daftar / login di [brevo.com](https://www.brevo.com).
2. **Senders / Domains** → tambahkan dan **verifikasi alamat pengirim (sender)** yang akan dipakai. Alamat inilah yang nanti diisi di `MAIL_FROM`, misalnya:
   `HRIS Demo <no-reply@domainmu.com>`
   (Bisa berupa alamat Gmail/domain yang sudah diverifikasi Brevo.)
3. **SMTP & API** → buat **API key versi 3**. Key ini diawali **`xkeysib-`**.

> **⚠️ Perhatikan bedanya:** yang dipakai adalah **API key v3 (`xkeysib-`)**, **bukan SMTP key / kredensial SMTP (`xsmtpsib-`)**.
> Backend memanggil API Brevo dengan header `api-key`, jadi kalau yang diisi key SMTP, email akan gagal (`401`) dan pemanggil tetap menerima respons sukses — email lupa password gagal diam-diam. Cek log Render bila ragu.

Nilai itu nanti diisi ke `BREVO_API_KEY`.

---

## c. Render — deploy backend lewat Blueprint

1. Login ke [dashboard.render.com](https://dashboard.render.com).
2. **New → Blueprint** → pilih repo **HRIS-Backend** → Render membaca `render.yaml`.
3. Render akan membuat satu service web (`hris-backend`, Docker, plan Free, region Singapore, health check `/api/health`).
4. Saat diminta, isi semua env yang bertanda **`sync: false`**:

   | Env | Isi dengan |
   |---|---|
   | `DB_HOST` | host Neon (non-pooled, tanpa `-pooler`) |
   | `DB_USERNAME` | user Neon |
   | `DB_PASSWORD` | password Neon |
   | `DB_DATABASE` | nama database Neon |
   | `BREVO_API_KEY` | API key Brevo v3 (`xkeysib-...`) |
   | `MAIL_FROM` | sender yang sudah diverifikasi Brevo, mis. `HRIS Demo <no-reply@domainmu.com>` |
   | `DATA_ENCRYPTION_KEY` | kunci enkripsi, lihat [Kunci enkripsi](#kunci-enkripsi) |
   | `GEMINI_API_KEY` | API key dari [Google AI Studio](https://aistudio.google.com/app/apikey) |
   | `CORS_ORIGIN` | isi sementara `http://localhost:5173` (diperbarui di langkah d) |
   | `FRONTEND_URL` | isi sementara `http://localhost:5173` (diperbarui di langkah d) |

   Env berikut sudah terisi otomatis oleh Blueprint: `NODE_ENV`, `PORT`, `DB_TYPE`, `DB_PORT`, `DB_SSL`, `PHOTO_STORAGE`, `MAIL_DRIVER`, `COOKIE_SAMESITE`, `COOKIE_SECURE`, `GEMINI_MODEL`, dan `JWT_SECRET_KEY` (dibuat acak oleh Render).
5. Klik **Apply** / **Deploy** dan tunggu build Docker selesai.
6. Catat URL backend, bentuknya `https://<nama>.onrender.com`.
7. Cek health check:

   ```bash
   curl https://<nama>.onrender.com/api/health
   # -> {"status":"ok"}
   ```

### Perubahan database

Tabel dibuat dan diubah lewat **migrasi** di `src/database/migrations`. Setiap migrasi berjalan sekali, saat aplikasi pertama kali menyala dengan versi itu. Kalau gagal, perubahannya dibatalkan dan aplikasi tidak menyala.

- **Mengubah entity:** isi `DB_*` dengan database lokal, lalu jalankan `npm run migration:generate -- src/database/migrations/<nama>`, periksa hasilnya, dan tambahkan ke `migrations/index.ts`. TypeORM mengganti jenis kolom dengan menghapus kolom lama beserta isinya, jadi ganti bagian itu dengan `ALTER COLUMN ... TYPE ... USING ...`.
- **`DB_SYNCHRONIZE` tidak dibaca lagi.** Versi sebelum migrasi masih membacanya: jangan menjalankan versi lama dengan nilai `true` ke database yang dipakai, karena kolom yang sudah berubah bisa terhapus beserta isinya.
- **"This database is behind":** database itu belum pernah diselaraskan ke versi terakhir sebelum migrasi. Buat backup, lalu tambahkan tabel yang kurang lebih dulu.

### Kunci enkripsi

Gaji, slip gaji, kontak pribadi, foto dan lokasi absen, alasan dan catatan pengajuan, serta isi notifikasi disimpan terenkripsi (AES-256-GCM), dengan kunci di env `DATA_ENCRYPTION_KEY`. Aplikasi tidak menyala tanpa kunci, atau dengan kunci yang tidak cocok dengan data.

- **Membuat kunci:** `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
- **Simpan salinannya** di password manager, terpisah dari backup database. Kunci hilang berarti datanya tidak bisa dibaca lagi. Jangan simpan di repo.
- **Data lama** dienkripsi di latar belakang setelah aplikasi menyala. Log `All sensitive data uses the current key` menandakan semuanya selesai.
- **Mengganti kunci:** isi `DATA_ENCRYPTION_KEYS_OLD` dengan kunci lama dan `DATA_ENCRYPTION_KEY` dengan kunci baru, lalu redeploy. Hapus kunci lama dari env setelah log di atas muncul, tetapi simpan selama masih ada backup yang memakainya.
- **Membatalkan enkripsi:** hentikan aplikasi dan buat backup. Dari laptop, isi env `DB_*` dan `DATA_ENCRYPTION_KEY`, lalu jalankan `npm run migration:revert` sekali untuk setiap migrasi enkripsi. Setelah itu pasang versi aplikasi sebelum enkripsi.
- **Kolom terenkripsi baru:** pakai `encrypted` dari `src/encryption/encrypted.ts` di entity dan buat migrasi yang mengubah jenis kolomnya ke `text`.

> **Catatan:** `/api/health` sengaja tidak menyentuh database, jadi service bisa saja terlihat "live" walau kredensial Neon salah. Pastikan uji login sungguhan di langkah (g).

---

## d. Vercel — deploy frontend

1. Login ke [vercel.com](https://vercel.com) → **Add New Project** → import repo **HRIS-Frontend**.
2. Framework preset: **Vite**. Build command `npm run build`, output `dist` (default Vite; `vercel.json` sudah menangani rewrite SPA).
3. Tambahkan environment variable:

   ```
   VITE_API_URL=https://<nama>.onrender.com/api
   ```

   **Harus absolute URL** (diawali `https://`), bukan `/api`. Dengan begitu `src/api/config.js` membentuk `API_ORIGIN`, sehingga foto absensi `/assets/...` dan koneksi Socket.IO mengarah ke backend Render (bukan ke domain Vercel).
4. **Deploy**, lalu catat URL frontend, mis. `https://hris-frontend.vercel.app`.
5. Kembali ke **Render → service `hris-backend` → Environment**, lalu isi:
   - `CORS_ORIGIN` = URL Vercel (boleh beberapa origin dipisah koma, mis. `https://hris-frontend.vercel.app,http://localhost:5173`; spasi dan slash di akhir dipotong otomatis).
   - `FRONTEND_URL` = URL Vercel (dipakai untuk tautan reset password di email; jangan biarkan `localhost`).
6. **Manual Deploy / Redeploy** backend agar env baru terbaca.

---

## e. Isi data demo

Jalankan seed dari laptop, bukan dari Render, dengan `.env` yang menunjuk ke database Neon.

1. Buat file `HRIS-Backend/.env` (file ini sudah di-ignore git — **jangan di-commit**) berisi minimal:

   ```dotenv
   DB_TYPE=postgres
   DB_HOST=ep-xxxx.ap-southeast-1.aws.neon.tech   # host langsung, tanpa "-pooler"
   DB_PORT=5432
   DB_USERNAME=<user Neon>
   DB_PASSWORD=<password Neon>
   DB_DATABASE=hris
   DB_SSL=true
   DATA_ENCRYPTION_KEY=<kunci yang sama dengan di Render>
   SEED_PASSWORD=<password kuat pilihan Anda>
   ```

2. Jalankan:

   ```bash
   npm install
   npm run seed
   ```

3. Akun yang dibuat (semua **data fiktif**, bukan karyawan sungguhan):
   - `admin@hris.com` — role Admin
   - `john@hris.com` — role Employee (departemen IT)
   - `jane@hris.com` — role Employee (departemen HR)

   Password-nya adalah nilai `SEED_PASSWORD` yang Anda isi sendiri. **Jangan menuliskan password demo yang sebenarnya di dokumen, README, atau repo mana pun** — cukup sebut bahwa sumbernya `SEED_PASSWORD`.

> Isi data demo dengan data fiktif saja. Jangan mengunggah data karyawan sungguhan ke layanan gratis ini.
> Setelah selesai, hapus atau netralkan `SEED_PASSWORD` di `.env` lokal.

---

## f. Batasan free tier (yang perlu diketahui)

- **Render free:** service **tidur setelah 15 menit tanpa trafik** dan butuh **±1 menit** untuk bangun kembali. Permintaan pertama setelah tidur akan lambat.
- **Render free:** **filesystem tidak permanen** — file yang ditulis ke disk hilang saat redeploy/restart. Karena itu Blueprint memakai **`PHOTO_STORAGE=database`** (foto absensi disimpan sebagai data di PostgreSQL, bukan di `/app/assets`).
- **Render free:** **port SMTP diblokir** — karena itu email dikirim lewat **Brevo HTTP API** (`MAIL_DRIVER=brevo`), bukan SMTP.
- **Vercel Hobby:** hanya untuk **non-komersial**. Pindah ke paket berbayar sebelum produk dijual.
- **Cookie cross-site:** karena frontend (Vercel) dan backend (Render) beda domain, Blueprint memakai `COOKIE_SAMESITE=none` dan `COOKIE_SECURE=true`. Tanpa itu cookie `access_token` tidak terkirim lintas situs.

---

## g. Checklist setelah deploy

- [ ] `GET https://<backend>.onrender.com/api/health` → `{"status":"ok"}`.
- [ ] **Login** dengan akun hasil seed berhasil, dan cookie `access_token` ter-set (`SameSite=None; Secure`).
- [ ] **Absensi dengan foto**: check-in berhasil dan foto tampil di halaman admin — ini membuktikan `PHOTO_STORAGE=database` dan `API_ORIGIN` di frontend benar.
- [ ] **Notifikasi realtime**: aksi (mis. pengajuan cuti) memunculkan notifikasi tanpa refresh — Socket.IO harus mengarah ke origin backend Render.
- [ ] **Lupa password**: email masuk lewat Brevo dan tautan reset mengarah ke URL Vercel (`FRONTEND_URL`). Kalau email tidak masuk, cek log Render (kunci yang dipakai harus `xkeysib-`, bukan SMTP key) dan pastikan sender sudah diverifikasi di Brevo.
- [ ] **Chatbot**: bertanya ke widget chatbot menghasilkan jawaban Gemini (pastikan `GEMINI_API_KEY` valid dan `GEMINI_MODEL` benar).
