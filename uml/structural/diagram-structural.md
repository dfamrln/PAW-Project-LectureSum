# Diagram Struktural (Structural) – LectureSum

Diagram di bawah ini menggambarkan **struktur** aplikasi LectureSum: modul dan kelasnya, komponen,
paket (folder), tempat tiap bagian dijalankan, dan struktur tabel database. Sejak ada login, ada modul akun
(`User`, sesi, CSRF, penjagaan akses) dan modul admin.

Aplikasi memakai Node.js, Express 5, EJS, Sequelize, dan PostgreSQL. Karena kodenya berbentuk modul
(CommonJS) dan bukan kelas JavaScript, tiap modul digambar sebagai kelas dengan stereotipe `<<module>>`,
`<<controller>>`, `<<middleware>>`, dan seterusnya.

| Kode | Jenis | Isi |
|------|-------|-----|
| S1 | Class | Modul, fungsi, dan hubungan pemakaiannya |
| S2 | Component | Browser, lapisan Express, layanan luar, dan lapisan tes |
| S3 | Package | Folder proyek dan arah ketergantungannya |
| S4 | Deployment | Tempat tiap bagian berjalan |
| S5 | ER | Tabel `users` dan `materi` di PostgreSQL |

---

## S1. Class diagram

Garis putus-putus berarti "memakai"; garis tebal `Materi → User` adalah relasi kepemilikan (`materi.user_id`).
Modul chat (`chatRoutes`, `chatController`, `validateChatInput`) sudah ada
tetapi **belum dipasang di `app.js`**, jadi ditandai tidak aktif.

```mermaid
classDiagram
    direction TB

    class App {
        <<entry>>
        +PORT
        +listen()
        +sync_alter()
    }

    class AuthRoutes {
        <<router>>
        GET dan POST /login
        GET dan POST /register
        POST /logout
    }
    class AdminRoutes {
        <<router>>
        GET /admin
        GET /admin/materi
        POST /admin/pengguna/:id/aktif
        POST /admin/pengguna/:id/role
        POST /admin/materi/:id/hapus
        POST /admin/materi/:id/pemilik
    }
    class ApiRoutes {
        <<router>>
        GET /status (publik)
        GET /csrf (publik)
        GET /materi
        GET /materi/:id
        POST /materi
        PUT /materi/:id
        DELETE /materi/:id
    }
    class ViewRoutes {
        <<router>>
        GET /
        GET /form
        GET /materi/:id
    }
    class ChatRoutes {
        <<router, tidak aktif>>
        POST /chat
    }

    class ApiController {
        <<controller>>
        +getStatus()
        +getMateri()
        +getMateriById()
        +createMateri()
        +updateMateri()
        +deleteMateri()
        -pickMateriFields()
        -extractPDFText()
    }
    class ViewController {
        <<controller>>
        +renderDashboard()
        +renderForm()
        +renderDetail()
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
    class ChatController {
        <<controller, tidak aktif>>
        +processChat()
    }

    class SecurityHeaders {
        <<middleware>>
        CSP nonce per request
        nosniff, X-Frame-Options
    }
    class Logger {
        <<middleware>>
        +logger()
    }
    class Session {
        <<middleware, express-session>>
        cookie lecturesum.sid
        httpOnly, SameSite Lax, 8 jam
        SESSION_SECRET wajib
    }
    class Auth {
        <<middleware>>
        +loadUser()
        +requireLogin(mode)
        +requireAdmin()
    }
    class Csrf {
        <<middleware>>
        +attachCsrf()
        +csrfProtect()
    }
    class UploadAccess {
        <<middleware>>
        pemilik atau admin saja
        selain itu 404
    }
    class ErrorHandler {
        <<middleware>>
        400 upload dan JSON
        413 terlalu besar
        500 pesan umum
    }
    class Upload {
        <<middleware, multer>>
        +ALLOWED pdf dan txt
        +MAX_FILE_SIZE 10 MB
    }
    class ValidateMateri {
        <<middleware>>
        +validateMateri(partial)
        +STATUS_VALID
        +LIMITS
    }
    class ValidateId {
        <<middleware>>
        +validateIdParam(mode)
    }
    class ValidateChatInput {
        <<middleware, tidak aktif>>
        +validateChatInput()
    }

    class GeminiService {
        <<service, Groq>>
        +summarizeDocument(text)
    }
    class WarnaService {
        <<service>>
        +warnaKursus(nama, userId)
        +setWarnaKursus(nama, warna, userId, trx)
    }
    class AuthService {
        <<service>>
        +registerUser()
        +authenticate()
        +ensureAdmin()
    }

    class Sanitize {
        <<utils>>
        +stripHtml()
        +sanitizeText()
        +escapeLike()
        +normalizeSearch()
        +buildSearchWhere()
        +isValidId()
    }
    class Warna {
        <<utils>>
        +WARNA_VALID
        +WARNA_OTOMATIS
        +kunciKursus()
        +warnaOtomatis()
        +warnaKelompok()
    }
    class Helpers {
        <<utils>>
        +formatAiSummary()
    }
    class Password {
        <<utils>>
        +hashPassword()
        +verifyPassword()
        +dummyVerify()
    }
    class LoginLimiter {
        <<utils>>
        +isBlocked()
        +recordFailure()
        +clear()
    }
    class AuthInput {
        <<utils>>
        +cekRegister()
        +cekLogin()
    }
    class Akses {
        <<utils>>
        +milikPengguna()
    }
    class SeedAdmin {
        <<script>>
        npm run seed:admin
    }

    class User {
        <<model Sequelize>>
        +Integer id
        +String nama
        +String email
        +String password_hash
        +String role
        +Boolean aktif
        +Date createdAt
        +Date updatedAt
    }
    class Materi {
        <<model Sequelize>>
        +Integer id
        +Integer user_id
        +String judul
        +String mata_kuliah
        +Integer pertemuan
        +String status
        +String file_dokumen
        +String nama_file_asli
        +Text ringkasan
        +String warna
        +Date createdAt
        +Date updatedAt
    }
    class AppConfig {
        <<config>>
        +sequelize
    }

    App ..> SecurityHeaders
    App ..> Logger
    App ..> ErrorHandler
    App ..> Session
    App ..> Auth
    App ..> Csrf
    App ..> UploadAccess
    App ..> ApiRoutes
    App ..> AuthRoutes
    App ..> AdminRoutes
    App ..> ViewRoutes
    App ..> AppConfig

    ApiRoutes ..> Auth
    ViewRoutes ..> Auth
    AdminRoutes ..> Auth
    AuthRoutes ..> AuthController
    AdminRoutes ..> AdminController
    ApiRoutes ..> ApiController
    ApiRoutes ..> Upload
    ApiRoutes ..> ValidateMateri
    ApiRoutes ..> ValidateId
    ViewRoutes ..> ViewController
    ViewRoutes ..> ValidateId
    ChatRoutes ..> ChatController
    ChatRoutes ..> ValidateChatInput

    ApiController ..> Materi
    ApiController ..> GeminiService
    ApiController ..> WarnaService
    ApiController ..> Sanitize
    ApiController ..> Akses
    ApiController ..> AppConfig
    ViewController ..> Materi
    ViewController ..> Sanitize
    ViewController ..> Warna
    ViewController ..> Akses
    AuthController ..> AuthService
    AuthController ..> AuthInput
    AuthController ..> LoginLimiter
    AuthService ..> User
    AuthService ..> Password
    AdminController ..> User
    AdminController ..> Materi
    Auth ..> User
    UploadAccess ..> Materi
    UploadAccess ..> Akses
    SeedAdmin ..> AuthService
    SeedAdmin ..> AuthInput
    SeedAdmin ..> AppConfig
    User ..> AppConfig
    Materi "many" --> "0..1" User : pemilik
    ChatController ..> GeminiService

    ValidateMateri ..> Sanitize
    ValidateMateri ..> Warna
    ValidateId ..> Sanitize
    WarnaService ..> Materi
    WarnaService ..> Warna
    Materi ..> Warna
    Materi ..> AppConfig
```

---

## S2. Component diagram

Komponen runtime dan arah komunikasinya. Lapisan tes memakai `app` langsung (tanpa server dan tanpa database).

```mermaid
flowchart LR
    subgraph KLIEN["Browser"]
        direction TB
        VIEW["Halaman EJS: index, form, detail, login, register, admin"]
        ASET["Aset statis: dashboard.css, theme.js, font"]
    end

    subgraph SERVER["Server Node.js dan Express 5"]
        direction TB
        subgraph MW["Lapisan middleware"]
            SH["securityHeaders (CSP nonce)"]
            BP["express.json dan urlencoded (100 KB)"]
            ST["express.static"]
            LG["logger"]
            SE["session, loadUser, attachCsrf, csrfProtect"]
            UA["uploadAccess (penjaga /uploads)"]
            VM["requireLogin, upload, validateMateri, validateId"]
            EH["errorHandler"]
        end
        RT["routes: apiRoutes, viewRoutes, authRoutes, adminRoutes"]
        CT["controllers: apiController, viewController, authController, adminController"]
        SV["services: gemini.service, warna.service, auth.service"]
        UT["utils: sanitize, warna, helpers, password, loginLimiter, authInput, akses"]
        MD["models: User, Materi (Sequelize)"]
    end

    DB[("PostgreSQL: lecturesum_db")]
    FS[["Folder public/uploads/docs"]]
    GROQ{{"Groq API (layanan AI)"}}

    subgraph TES["Lapisan tes (Vitest dan Supertest)"]
        UJI["tests/unit dan tests/integration"]
    end

    VIEW <--> RT
    ASET --> ST
    RT --> SH
    SH --> BP
    BP --> LG
    LG --> SE
    SE --> VM
    VM --> CT
    ST --> UA
    UA --> FS
    CT --> SV
    CT --> UT
    CT --> MD
    SV --> MD
    SV --> GROQ
    MD --> DB
    VM --> FS
    CT --> EH
    UJI -. "memanggil app, database dipalsukan" .-> RT
```

---

## S3. Package diagram

Folder proyek (`Tugas akhir/`) dan arah ketergantungannya. Panah menunjuk ke folder yang dipakai.

```mermaid
flowchart LR
    subgraph ROOT["Tugas akhir/"]
        APP["app.js"]

        subgraph ROUTES["routes/"]
            direction TB
            R1["apiRoutes.js"]
            R2["viewRoutes.js"]
            R3["chatRoutes.js (tidak aktif)"]
            R4["authRoutes.js"]
            R5["adminRoutes.js"]
        end

        subgraph CONTROLLERS["controllers/"]
            direction TB
            C1["apiController.js"]
            C2["viewController.js"]
            C3["chatController.js (tidak aktif)"]
            C4["authController.js"]
            C5["adminController.js"]
        end

        subgraph MIDDLEWARES["middlewares/"]
            direction TB
            M1["securityHeaders.js"]
            M2["logger.js"]
            M3["upload.js"]
            M4["validateMateri.js"]
            M5["validateId.js"]
            M6["errorHandler.js"]
            M7["validateChatInput.js (tidak aktif)"]
            M8["session.js, auth.js, csrf.js, uploadAccess.js"]
        end

        subgraph SERVICES["services/"]
            direction TB
            S1["gemini.service.js"]
            S2["warna.service.js"]
            S3["auth.service.js"]
        end

        subgraph UTILS["utils/"]
            direction TB
            U1["sanitize.js"]
            U2["warna.js"]
            U3["helpers.js"]
            U4["password.js, loginLimiter.js"]
            U5["authInput.js, akses.js"]
        end

        subgraph MODELS["models/"]
            direction TB
            D1["materiModel.js"]
            D2["userModel.js"]
        end

        subgraph CONFIG["config/"]
            direction TB
            G1["appConfig.js"]
            G2["gemini.js (tidak dipakai)"]
        end

        subgraph VIEWS["views/"]
            direction TB
            V1["index.ejs, form.ejs, detail.ejs"]
            V2["login.ejs, register.ejs, pesan.ejs"]
            V3["admin/, partials/"]
        end

        subgraph PUBLIC["public/"]
            direction TB
            P1["css/, js/, fonts/"]
            P2["uploads/docs/ (tidak masuk git)"]
        end

        subgraph SCRIPTS["scripts/"]
            direction TB
            Z1["seed-admin.js"]
        end

        subgraph TESTS["tests/"]
            direction TB
            T1["unit/, integration/, setup/, fixtures/ (termasuk fixtures/auth.js)"]
        end

        subgraph TUGAS["tugas/"]
            direction TB
            X1["laporan minggu 11 dan 12, demo SQL injection"]
        end
    end

    APP --> ROUTES
    APP --> MIDDLEWARES
    APP --> CONFIG
    ROUTES --> CONTROLLERS
    ROUTES --> MIDDLEWARES
    CONTROLLERS --> SERVICES
    CONTROLLERS --> MODELS
    CONTROLLERS --> UTILS
    CONTROLLERS --> VIEWS
    MIDDLEWARES --> UTILS
    MIDDLEWARES --> PUBLIC
    SERVICES --> MODELS
    SERVICES --> UTILS
    MODELS --> CONFIG
    MODELS --> UTILS
    VIEWS --> PUBLIC
    SCRIPTS --> SERVICES
    SCRIPTS --> UTILS
    SCRIPTS --> CONFIG
    TESTS -.-> APP
    TESTS -.-> CONTROLLERS
    TESTS -.-> MIDDLEWARES
    TESTS -.-> SERVICES
    TESTS -.-> UTILS
    TESTS -.-> MODELS
    TUGAS -.-> MODELS
    TUGAS -.-> UTILS
```

---

## S4. Deployment diagram

Tempat tiap bagian berjalan saat pengembangan di laptop. Sesi login disimpan di memori proses Node.js, jadi semua pengguna harus login ulang setelah server dihidupkan ulang. Tes berjalan di Node.js yang sama dan tidak memerlukan PostgreSQL maupun internet.

```mermaid
flowchart LR
    subgraph LAPTOP["Laptop pengembang (Windows)"]
        subgraph BROWSER["Browser (Brave atau Chrome)"]
            UI["Halaman LectureSum"]
        end

        subgraph NODE["Proses Node.js (npm start)"]
            EXP["Express 5, port 5173 (variabel PORT)"]
            ORM["Sequelize dan pg"]
            ENV[".env: DB_*, GROQ_API_KEY, SESSION_SECRET, ADMIN_*"]
            MEM[("Sesi login di memori (hilang saat restart)")]
            SEEDP["npm run seed:admin (sekali jalan)"]
        end

        subgraph PGSRV["PostgreSQL lokal"]
            DBX[("lecturesum_db, tabel users dan materi")]
        end

        DISK[["public/uploads/docs (PDF dan TXT)"]]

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
    ENV -.-> EXP
    ENV -.-> SEEDP
    EXP --> MEM
    SEEDP -- "membuat akun admin pertama" --> DBX
    TST -. "require(app), tanpa listen" .-> EXP
```

---

## S5. Entity relationship diagram – tabel `users` dan `materi`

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
