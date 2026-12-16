# Diagram Struktural (Structural) – LectureSum

Diagram di bawah ini menggambarkan **struktur** aplikasi LectureSum. Urutannya mengikuti kelompok Structure Diagram
pada UML: Class, Object, Component, lalu Deployment. Package dan ER dijadikan lampiran karena bukan bagian dari empat
diagram utama. Aplikasi memakai Node.js, Express 5, EJS, Sequelize, dan PostgreSQL. Ringkasan dokumen dibuat oleh
model `openai/gpt-oss-20b` lewat Groq.

| No | Diagram | Pertanyaan yang dijawab |
|----|---------|-------------------------|
| 1.1 | Class | Modul apa saja, dan siapa memakai siapa? |
| 1.2 | Object | Seperti apa contoh isi data sebenarnya? |
| 1.3 | Component | Komponen apa yang dilewati satu permintaan? |
| 1.4 | Deployment | Di mana tiap bagian berjalan? |
| A | Package (lampiran) | Bagaimana folder proyek disusun? |
| B | ER (lampiran) | Bagaimana struktur tabel di PostgreSQL? |

---

## 1.1 Class diagram

Satu diagram untuk seluruh aplikasi. Kodenya berbentuk modul (CommonJS), bukan kelas JavaScript, jadi tiap modul
digambar sebagai kelas dengan stereotipe seperti `<<controller>>` dan `<<service>>`. Isi kotak adalah fungsi (method) dan field yang benar-benar diekspor modul itu. Untuk router, isinya daftar rute yang dilayani. Setiap garis diberi **kata kerja**
yang menjelaskan hubungannya, supaya bisa dibaca seperti kalimat ("ApiController meminta ringkasan ke GeminiService").

```mermaid
classDiagram
    direction TB

    class App {
        <<app.js>>
        memasang middleware, lalu router
    }
    class MiddlewareGlobal {
        <<middleware>>
        +securityHeaders()
        +logger()
        +session()
        +loadUser()
        +attachCsrf()
        +csrfProtect()
        +uploadAccess()
        +errorHandler()
    }
    class ApiRoutes {
        <<router /api>>
        GET /status
        GET /csrf
        GET /materi
        GET /materi/:id
        POST /materi
        PUT /materi/:id
        DELETE /materi/:id
    }
    class AuthRoutes {
        <<router />>
        GET dan POST /login
        GET dan POST /register
        POST /logout
    }
    class AdminRoutes {
        <<router /admin>>
        GET /
        GET /materi
        POST /pengguna/:id/aktif
        POST /pengguna/:id/role
        POST /materi/:id/hapus
        POST /materi/:id/pemilik
    }
    class ViewRoutes {
        <<router />>
        GET /
        GET /form
        GET /materi/:id
    }
    class MiddlewareRute {
        <<middleware>>
        +requireLogin()
        +requireAdmin()
        +upload()
        +validateMateri()
        +validateId()
    }
    class ApiController {
        <<controller>>
        +getStatus()
        +getMateri()
        +getMateriById()
        +createMateri()
        +updateMateri()
        +deleteMateri()
    }
    class AuthController {
        <<controller>>
        +renderLogin()
        +renderRegister()
        +login()
        +register()
        +logout()
    }
    class AdminController {
        <<controller>>
        +renderDashboard()
        +renderMateri()
        +setAktif()
        +setRole()
        +hapusMateri()
        +setPemilik()
    }
    class ViewController {
        <<controller>>
        +renderDashboard()
        +renderForm()
        +renderDetail()
    }
    class AuthService {
        <<service>>
        +registerUser()
        +authenticate()
        +ensureAdmin()
    }
    class WarnaService {
        <<service>>
        +warnaKursus()
        +setWarnaKursus()
    }
    class GeminiService {
        <<service>>
        +MODEL
        +MIN_TEXT_LENGTH
        +summarizeDocument()
        +summarizeDocumentDetailed()
    }
    class Error {
        <<bawaan JavaScript>>
        +message
    }
    class AiError {
        <<turunan Error>>
        +code
        +httpStatus
        +publicMessage
    }
    class User {
        <<model>>
        +id
        +nama
        +email
        +password_hash
        +role
        +aktif
    }
    class Materi {
        <<model>>
        +id
        +user_id
        +judul
        +mata_kuliah
        +pertemuan
        +status
        +file_dokumen
        +ringkasan
        +warna
    }
    class Database {
        <<Sequelize PostgreSQL>>
        +sequelize
    }
    class Groq {
        <<layanan luar>>
        +chat completions API
    }

    App ..> MiddlewareGlobal : memasang lebih dulu
    App ..> ApiRoutes : memasang di /api
    App ..> AuthRoutes : memasang
    App ..> AdminRoutes : memasang di /admin
    App ..> ViewRoutes : memasang

    ApiRoutes ..> MiddlewareRute : memakai
    AdminRoutes ..> MiddlewareRute : memakai
    ViewRoutes ..> MiddlewareRute : memakai
    ApiRoutes ..> ApiController : meneruskan ke
    AuthRoutes ..> AuthController : meneruskan ke
    AdminRoutes ..> AdminController : meneruskan ke
    ViewRoutes ..> ViewController : meneruskan ke

    ApiController ..> GeminiService : meminta ringkasan
    ApiController ..> WarnaService : menentukan warna
    AuthController ..> AuthService : memeriksa login

    ApiController ..> Materi : membaca dan menulis
    ViewController ..> Materi : membaca
    AdminController ..> Materi : memoderasi
    AdminController ..> User : mengelola
    AuthService ..> User : mencari akun
    WarnaService ..> Materi : menyamakan warna
    MiddlewareGlobal ..> User : memuat pengguna
    MiddlewareGlobal ..> Materi : mengecek pemilik file

    GeminiService ..> Groq : memanggil API
    GeminiService ..> AiError : melempar
    Error <|-- AiError : turunan dari

    Materi "*" --> "0..1" User : dimiliki oleh
    User ..> Database : tersimpan di
    Materi ..> Database : tersimpan di
```

**Arti garis** (notasi UML standar). Hanya tiga jenis yang benar-benar ada di kode:

| Garis | Nama UML | Dipakai untuk |
|---|---|---|
| Putus-putus, panah terbuka | Dependency | Satu modul memanggil atau me-`require` modul lain. Contoh: `ApiController` memanggil `GeminiService`. |
| Garis penuh, panah terbuka, angka `*` dan `0..1` | Navigable association | `Materi` punya kolom `user_id` yang menunjuk ke `User`. Banyak materi untuk satu pengguna, dan pemilik boleh kosong. |
| Garis penuh, segitiga kosong | Inheritance | `AiError` adalah turunan `Error` bawaan JavaScript (`class AiError extends Error`). |

Aggregation, composition, dan realization **tidak digambar** karena tidak ada di kode: tidak ada `interface`, dan
materi tidak ikut terhapus saat pengguna dihapus (`ON DELETE SET NULL`), jadi hubungannya bukan komposisi.

**Yang diringkas supaya terbaca.**
- `MiddlewareGlobal` mewakili middleware yang dipasang di `app.js` (daftarnya ada di dalam kotak). `MiddlewareRute` mewakili middleware yang dipasang per rute.
- Modul utilitas (`sanitize`, `warna`, `akses`, `helpers`, `password`, `authInput`, `loginLimiter`) dipakai oleh controller, service, dan middleware, tetapi garisnya tidak digambar karena akan menutupi diagram.
- Modul chat (`chatRoutes`, `chatController`, `validateChatInput`) sudah ada tetapi **belum dipasang di `app.js`**, jadi tidak digambar.
- `AuthController` juga membuat sesi lewat middleware `session`, dan semua model terhubung ke database lewat `config/appConfig`. Hubungan pertama tidak digambar, yang kedua diwakili oleh kotak `Database`.

`GeminiService` melempar `AiError` dengan salah satu kode berikut:

| Kode | Status | Penyebab |
|

---

## 1.2 Object diagram – contoh data nyata

Object diagram menunjukkan **contoh isi** (instansi) dari kelas `User` dan `Materi` pada satu saat, untuk memeriksa
bahwa relasi di Class diagram 1.1 masuk akal. Contoh: mahasiswa Budi punya dua materi Basis Data. Kedua materi memakai
warna yang sama karena warna disamakan per mata kuliah per pengguna. `m3` adalah materi lama dari sebelum ada login:
`user_id` masih kosong, jadi hanya terlihat di halaman admin sampai admin menetapkan pemiliknya (`admin1` di bawah).
Nilai `role`, `status`, dan `warna` memakai nilai yang benar-benar diterima aplikasi.

```mermaid
classDiagram
    direction LR

    class budi["budi : User"] {
        id = 7
        nama = "Budi Santoso"
        email = "budi@kampus.ac.id"
        role = "mahasiswa"
        aktif = true
    }
    class m1["m1 : Materi"] {
        id = 21
        user_id = 7
        judul = "Normalisasi Basis Data"
        mata_kuliah = "Basis Data"
        pertemuan = 4
        status = "Sedang dipelajari"
        file_dokumen = "docs/1765.pdf"
        ringkasan = "teks hasil Groq"
        warna = "biru"
    }
    class m2["m2 : Materi"] {
        id = 22
        user_id = 7
        judul = "Join dan Subquery"
        mata_kuliah = "Basis Data"
        pertemuan = 5
        status = "Belum dipelajari"
        file_dokumen = null
        ringkasan = null
        warna = "biru"
    }

    class admin1["admin1 : User"] {
        id = 1
        nama = "Admin"
        email = "admin@kampus.ac.id"
        role = "admin"
        aktif = true
    }
    class m3["m3 : Materi"] {
        id = 3
        user_id = null
        judul = "Pengantar Jaringan"
        mata_kuliah = "Jaringan Komputer"
        pertemuan = 1
        status = "Sudah Dipelajari"
        warna = null
    }

    m1 --> budi : milik
    m2 --> budi : milik
    m3 .. admin1 : belum punya pemilik
```

---

## 1.3 Component diagram – jalur satu permintaan

Dibaca dari atas ke bawah. Kotak middleware berisi urutan sebenarnya di `app.js`. Lapisan tes memakai `app` langsung
(tanpa server dan tanpa database), dan skrip evaluasi AI memanggil `gemini.service` langsung.

```mermaid
flowchart TB
    subgraph KLIEN["Browser"]
        VIEW["Halaman EJS: index, form, detail, login, register, admin"]
        ASET["Aset statis: dashboard.css, theme.js, font"]
    end

    subgraph SERVER["Server Node.js dan Express 5"]
        direction TB
        PIPE["Middleware global, berurutan:<br/>securityHeaders, express.json dan urlencoded (100 KB),<br/>penjaga /uploads, express.static, logger,<br/>session, loadUser, attachCsrf, csrfProtect"]
        RT["routes: apiRoutes, viewRoutes, authRoutes, adminRoutes"]
        MWR["Middleware rute: requireLogin, upload, validateMateri, validateId"]
        CT["controllers: apiController, viewController, authController, adminController"]
        SV["services: gemini.service, warna.service, auth.service"]
        UT["utils: sanitize, warna, helpers, password, loginLimiter, authInput, akses"]
        MD["models: User, Materi (Sequelize)"]
        EH["errorHandler (dipasang terakhir)"]
    end

    DB[("PostgreSQL: lecturesum_db")]
    FS[["Folder public/uploads/docs"]]
    GROQ{{"Groq API: model openai/gpt-oss-20b"}}

    subgraph UJI["Pengujian"]
        TES["tests/unit dan tests/integration (Vitest, Supertest)"]
        EVAL["tugas/eval: npm run eval:ai"]
    end

    VIEW -- "HTTP" --> PIPE
    ASET -- "HTTP" --> PIPE
    PIPE --> RT
    RT --> MWR
    MWR --> CT
    CT --> UT
    CT --> SV
    CT --> MD
    SV --> MD
    MD --> DB
    MWR -- "simpan file" --> FS
    PIPE -- "penjaga /uploads: baca file" --> FS
    SV -- "HTTPS, hanya untuk PDF" --> GROQ
    CT -. "error" .-> EH
    TES -. "memanggil app, database dan AI dipalsukan" .-> PIPE
    EVAL -. "memanggil gemini.service" .-> SV
```

---

## 1.4 Deployment diagram

Tempat tiap bagian berjalan saat pengembangan di laptop. Sesi login disimpan di memori proses Node.js, jadi semua
pengguna harus login ulang setelah server dihidupkan ulang. Tes berjalan di Node.js yang sama dan tidak memerlukan
PostgreSQL maupun internet. Evaluasi AI (`npm run eval:ai`) butuh internet dan kunci Groq.

```mermaid
flowchart LR
    subgraph LAPTOP["Laptop pengembang (Windows)"]
        subgraph BROWSER["Browser (Brave atau Chrome)"]
            UI["Halaman LectureSum"]
        end

        subgraph NODE["Proses Node.js (npm start)"]
            EXP["Express 5, port 5173 (variabel PORT)"]
            ORM["Sequelize dan pg"]
            ENV[".env: DB_*, GROQ_API_KEY, SESSION_SECRET, ADMIN_*, GROQ_BASE_URL (opsional)"]
            MEM[("Sesi login di memori (hilang saat restart)")]
        end

        subgraph PGSRV["PostgreSQL lokal"]
            DBX[("lecturesum_db, tabel users dan materi")]
        end

        DISK[["public/uploads/docs (PDF dan TXT)"]]

        subgraph SKRIP["Proses sekali jalan"]
            SEEDP["npm run seed:admin: membuat akun admin pertama"]
            EVALP["npm run eval:ai: uji input, latency, konsistensi"]
            FAKE["node tugas/eval/fake-groq.js: server Groq tiruan, port 5199 (hanya uji error)"]
        end

        subgraph VT["Proses Vitest (npm test)"]
            TST["Supertest memanggil app, env dan database palsu"]
        end
    end

    subgraph CLOUD["Internet"]
        GROQ{{"api.groq.com: model openai/gpt-oss-20b"}}
    end

    UI -- "HTTP localhost:5173" --> EXP
    EXP --> ORM
    ORM -- "TCP 5432" --> DBX
    EXP -- "baca dan tulis file" --> DISK
    EXP -- "HTTPS, hanya untuk PDF" --> GROQ
    EVALP -- "HTTPS" --> GROQ
    EXP -. "GROQ_BASE_URL diarahkan ke sini saat uji error" .-> FAKE
    ENV -.-> EXP
    ENV -.-> SEEDP
    ENV -.-> EVALP
    EXP --> MEM
    SEEDP -- "INSERT users" --> DBX
    TST -. "require(app), tanpa listen" .-> EXP
```

---

## Lampiran A. Package diagram – folder proyek

Folder proyek (`Tugas akhir/`) dan arah ketergantungannya. Panah menunjuk ke folder yang dipakai.
Folder pendukung (skrip, tes, laporan) digambar terpisah, dengan panah putus-putus ke bagian yang dipakainya.

```mermaid
flowchart TB
    APP["app.js"]
    ROUTES["routes/<br/>apiRoutes, viewRoutes, authRoutes, adminRoutes<br/>chatRoutes (tidak aktif)"]
    MW["middlewares/<br/>securityHeaders, logger, errorHandler<br/>session, auth, csrf, uploadAccess<br/>upload, validateMateri, validateId<br/>validateChatInput (tidak aktif)"]
    CT["controllers/<br/>apiController, viewController<br/>authController, adminController<br/>chatController (tidak aktif)"]
    SV["services/<br/>gemini.service, warna.service, auth.service"]
    UT["utils/<br/>sanitize, warna, helpers, password<br/>loginLimiter, authInput, akses"]
    MD["models/<br/>materiModel, userModel"]
    CF["config/<br/>appConfig (gemini.js tidak dipakai)"]
    VW["views/<br/>index, form, detail, login, register<br/>pesan, admin/, partials/"]
    PB["public/<br/>css/, js/, fonts/<br/>uploads/docs/ (tidak masuk git)"]

    APP --> ROUTES
    APP --> MW
    ROUTES --> MW
    ROUTES --> CT
    CT --> SV
    CT --> UT
    CT --> MD
    CT --> VW
    MW --> UT
    MW --> PB
    SV --> MD
    SV --> UT
    MD --> CF
    VW --> PB

    subgraph PENDUKUNG["Pendukung (di luar alur aplikasi)"]
        direction TB
        SC["scripts/<br/>seed-admin.js"]
        TS["tests/<br/>unit, integration, setup, fixtures"]
        TG["tugas/<br/>laporan minggu 11 sampai 13, demo SQL injection<br/>eval/: skrip evaluasi AI, server Groq tiruan, PDF sampel"]
        UM["uml/<br/>diagram perilaku, struktural, struktur tes"]
    end

    SC -.-> SV
    TS -.-> APP
    TG -.-> SV
```

---

## Lampiran B. Entity relationship diagram – tabel `users` dan `materi`

Dua tabel. Setiap materi dimiliki satu pengguna lewat `materi.user_id`. Kolom itu boleh kosong: materi lama yang dibuat
sebelum ada login belum punya pemilik, hanya terlihat di halaman admin, dan admin yang menetapkan pemiliknya.
Jika akun dihapus, `user_id` materinya menjadi kosong (`ON DELETE SET NULL`), materinya tidak ikut terhapus.
Tidak ada tabel mata kuliah terpisah: mata kuliah adalah kolom teks, dan warna kartu disamakan untuk semua baris
milik pengguna yang sama dengan nama mata kuliah yang sama (tanpa membedakan kapital).

```mermaid
erDiagram
    USERS ||--o{ MATERI : "memiliki"
    USERS {
        integer id PK
        string nama "wajib, 2 sampai 80 karakter"
        string email UK "wajib, unik, huruf kecil, maksimal 120 karakter"
        string password_hash "hash scrypt, bukan password asli"
        string role "mahasiswa atau admin, bawaan mahasiswa"
        boolean aktif "bawaan true, false berarti tidak bisa masuk"
        datetime createdAt
        datetime updatedAt
    }
    MATERI {
        integer id PK
        integer user_id FK "pemilik, boleh kosong untuk materi lama"
        string judul "wajib, maksimal 150 karakter"
        string mata_kuliah "wajib, maksimal 100 karakter"
        integer pertemuan "wajib, 1 sampai 100"
        string status "Belum dipelajari, Sedang dipelajari, atau Sudah Dipelajari"
        string file_dokumen "jalur file, boleh kosong"
        string nama_file_asli "boleh kosong"
        text ringkasan "hasil AI, boleh kosong"
        string warna "salah satu dari 7 warna, kosong berarti otomatis"
        datetime createdAt
        datetime updatedAt
    }
```
