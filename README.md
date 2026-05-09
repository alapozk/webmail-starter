# Webmail Starter (Laravel + Inertia + React + TypeScript)

Webmail SPA-feel ala Gmail/Outlook, dibangun di atas Laravel 11 + Inertia.js +
React + TypeScript + Tailwind. Backend ngomong langsung ke server IMAP/SMTP
(Gmail App Password, Outlook, Yahoo, Mailcow, atau IMAP/SMTP server lain).

> Status: **starter / MVP**. Tujuannya bisa dipakai langsung untuk baca,
> kirim, dan kelola email dasar — bukan replacement Gmail.

## Fitur

- Auth: register / login / profile (Laravel Breeze, Inertia + React preset).
- Saat register, user isi credential **IMAP** (incoming) & **SMTP** (outgoing).
  Password IMAP/SMTP di-encrypt at rest pakai cast `encrypted` (kunci dari `APP_KEY`).
- Webmail UI: 3-pane layout (sidebar folder · message list · reader).
- Folder listing dari IMAP (Inbox, Sent, Drafts, Trash, Junk, dst.).
- Message list paginasi (newest first), search by subject/from.
- Baca message: HTML dirender di **sandboxed iframe** + plain text fallback,
  attachment download.
- Star/Unstar, Mark seen on read, Delete (move ke Trash via expunge), Move to folder.
- Compose / Reply / Forward (plain text body).
- Send email via per-user SMTP credentials.
- Preset cepat untuk Gmail / Outlook / Yahoo / Custom (Mailcow).

## Stack

| Layer | Tool |
|---|---|
| Framework | Laravel 11 |
| Frontend | Inertia.js + React 19 + TypeScript |
| Styling | Tailwind CSS |
| Bundler | Vite |
| IMAP | [`webklex/laravel-imap`](https://github.com/Webklex/laravel-imap) |
| SMTP | Laravel Mail (per-user runtime config) |
| Auth scaffolding | Laravel Breeze |
| DB | SQLite (default) — gampang swap ke MySQL/Postgres lewat `.env` |

## Prasyarat

- PHP 8.3+ dengan ekstensi: `mbstring`, `xml`, `curl`, `sqlite3` (atau `mysql`),
  `imap`, `bcmath`, `intl`, `gd`, `tokenizer`.
- Composer 2.x
- Node.js 20+ dan npm
- Akun email yang IMAP/SMTP-nya sudah aktif.
  Kalau Gmail/Yahoo: harus pakai **App Password**, bukan password akun biasa.

## Setup lokal

```bash
git clone https://github.com/alapozk/webmail-starter.git
cd webmail-starter

# 1. PHP deps + Laravel app key
composer install
cp .env.example .env
php artisan key:generate

# 2. (Opsional) Konfig DB. Default-nya SQLite, file otomatis dibuat:
touch database/database.sqlite

# 3. Migrate
php artisan migrate

# 4. JS deps + build dev / prod
npm install --legacy-peer-deps
npm run build         # untuk production-style asset
# atau, untuk dev mode dengan HMR:
# npm run dev

# 5. Jalanin server Laravel
php artisan serve     # default http://127.0.0.1:8000
```

Buka `http://127.0.0.1:8000`, klik **Register**, isi form (nama, email login
untuk webmail, password webmail, lalu IMAP/SMTP credentials akun email kamu).

> Tip: untuk Gmail, pilih preset **Gmail** lalu klik
> "Pakai email di atas sebagai username IMAP & SMTP" supaya username
> auto-keisi. Password-nya pakai
> [Google App Password](https://myaccount.google.com/apppasswords) — bukan
> password Gmail biasa.

## Konfigurasi DB MySQL (opsional)

Di `.env`:

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=webmail
DB_USERNAME=root
DB_PASSWORD=secret
```

Lalu `php artisan migrate:fresh`.

## Struktur penting

```
app/
├── Http/Controllers/
│   ├── MailController.php        # endpoint webmail (folders, list, show, send, dsb.)
│   └── Auth/RegisteredUserController.php  # register dengan IMAP/SMTP fields
├── Mail/GenericMail.php          # mailable plain-text untuk send via per-user SMTP
├── Models/User.php               # encrypted casts utk imap_password & smtp_password
└── Services/MailService.php      # wrapper webklex/laravel-imap + Laravel Mail

resources/js/
├── Pages/
│   ├── Auth/Register.tsx         # register form dengan IMAP/SMTP fields & presets
│   └── Webmail/Index.tsx         # halaman utama webmail (3-pane SPA)
└── ...

database/migrations/
└── 2026_..._add_imap_smtp_fields_to_users_table.php
```

## API endpoints (semua butuh auth session)

| Method | URL | Fungsi |
|---|---|---|
| GET | `/api/mail/folders` | List folder IMAP |
| GET | `/api/mail/messages?folder=INBOX&page=1&search=foo` | List message preview |
| GET | `/api/mail/messages/{uid}?folder=INBOX` | Detail message + attachments |
| PATCH | `/api/mail/messages/{uid}?folder=INBOX` | Set `seen` / `flagged` |
| DELETE | `/api/mail/messages/{uid}?folder=INBOX` | Hapus message (expunge) |
| POST | `/api/mail/messages/{uid}/move?folder=INBOX` | Pindah ke folder lain |
| GET | `/api/mail/messages/{uid}/attachments/{index}?folder=INBOX` | Download attachment |
| POST | `/api/mail/send` | Kirim email |
| POST | `/api/mail/settings` | Update IMAP/SMTP credentials user yang login |

## Catatan keamanan

- Password IMAP/SMTP user disimpan dengan Eloquent cast `encrypted`. Kunci
  enkripsi diambil dari `APP_KEY`. **Backup `APP_KEY`** kalau pindah server,
  kalau hilang = data IMAP/SMTP password tidak bisa di-decrypt.
- HTML email dirender di iframe `sandbox="allow-popups
  allow-popups-to-escape-sandbox"` (no `allow-scripts`) dengan
  `<base target="_blank">` supaya link aman dibuka di tab baru.
- Pastikan `.env` tidak ke-commit (sudah ada di `.gitignore`).
- Untuk production, set `APP_DEBUG=false` dan pakai HTTPS.

## TODO / ide lanjutan

- Settings page in-app untuk edit IMAP/SMTP credentials (sekarang baru via register).
- Rich-text editor untuk compose (TipTap / Lexical).
- Threading / conversation view.
- Attachment upload pada compose.
- OAuth flow (Gmail / Outlook OAuth) sebagai alternatif App Password.
- Background sync / push notifications via IMAP IDLE.

## Lisensi

MIT.
