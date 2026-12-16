# UML Struktur Folder `tests/` – LectureSum

Dokumen ini menjelaskan isi folder `tests/` dan cara menjalankannya. Tes memakai **Vitest 3** dan **Supertest**.
Seluruh tes (449 tes dalam 30 file) berjalan **tanpa PostgreSQL dan tanpa internet**: database dan layanan AI
dipalsukan (`vi.spyOn` dan `vi.stubGlobal`). Evaluasi AI dengan Groq sungguhan **bukan** bagian dari `npm test`, tetapi dijalankan terpisah dengan `npm run eval:ai`.
Tes yang butuh pengguna login memakai `loginAgent()` di `fixtures/auth.js`: login sungguhan lewat form, sesi, dan token CSRF, dengan database dipalsukan.

| Kode | Jenis | Isi |
|------|-------|-----|
| T0 | Pohon folder | File dan jumlah tes di tiap folder |
| T1 | Component | Folder tes dan modul aplikasi yang diuji |
| T2 | Sequence | Satu tes integrasi: `POST /api/materi` dengan PDF |
| T3 | Activity | Cara perintah `npm test` dan turunannya berjalan |
| T4 | Mindmap | Hal yang diuji di tiap folder |
| T5 | Activity | Menyiapkan lingkungan sebelum menjalankan tes |

---

## T0. Pohon folder

```text
tests/
├── setup/
│   └── test-setup.js              env palsu (termasuk SESSION_SECRET), log dibungkam, service warna, transaksi, dan User.findByPk dipalsukan
├── fixtures/
│   ├── materi.js                  data contoh (semua milik user 1) dan createMockRes()
│   ├── auth.js                    pengguna palsu, loginAgent() untuk login sungguhan, reqLogin()
│   └── sample.pdf                 PDF kecil untuk tes unggah
├── unit/                          281 tes, satu modul per file
│   ├── controllers/
│   │   ├── apiController.test.js        25
│   │   ├── viewController.test.js       10
│   │   └── chatController.test.js        2
│   ├── middlewares/
│   │   ├── validateMateri.test.js       38
│   │   ├── securityMiddlewares.test.js  14   (securityHeaders, validateId, errorHandler)
│   │   ├── auth.test.js                 13   (loadUser, requireLogin, requireAdmin)
│   │   ├── csrf.test.js                 17
│   │   ├── uploadAccess.test.js         11
│   │   ├── validateChatInput.test.js     6
│   │   └── logger.test.js                1
│   ├── models/
│   │   ├── materiModel.test.js           8
│   │   └── userModel.test.js             8
│   ├── services/
│   │   ├── auth.service.test.js         13
│   │   ├── warna.service.test.js         9
│   │   └── gemini.service.test.js       27   (panggilan normal, guardrail, penanda penolakan, kode error, tanpa kebocoran kunci)
│   └── utils/
│       ├── sanitize.test.js             30
│       ├── authInput.test.js            17
│       ├── password.test.js             10
│       ├── warna.test.js                 7
│       ├── loginLimiter.test.js          5
│       ├── akses.test.js                 5
│       └── helpers.test.js               5
└── integration/                   168 tes, request nyata ke app lewat Supertest
    ├── auth.test.js                     40   (akses tanpa login, register, login, limiter, sesi, logout, CSRF)
    ├── admin.test.js                    37   (hak akses, pengguna, materi, aturan keselamatan)
    ├── security.test.js                 34
    ├── api-materi.test.js               22
    ├── ai-errors.test.js                10   (kegagalan AI: kode, status, file dihapus, materi tidak tersimpan)
    ├── ownership.test.js                15   (materi, ubah, hapus, dan file unggahan hanya milik sendiri)
    ├── view.test.js                      6
    └── chat.test.js                      4
```

---

## T1. Component diagram – folder tes dan modul yang diuji

Panah menunjukkan modul aplikasi yang dimuat (`require`) oleh tiap kelompok tes.

```mermaid
flowchart LR
    subgraph TESTS["tests/"]
        direction TB
        SETUP["setup/test-setup.js"]
        FIX["fixtures/ (materi.js, auth.js, sample.pdf)"]
        UNIT["unit/ (281 tes)"]
        INTEG["integration/ (168 tes)"]
    end

    subgraph APPSRC["Kode aplikasi"]
        direction TB
        APP["app.js"]
        CTRL["controllers/"]
        MWR["middlewares/"]
        MDL["models/ (materiModel, userModel)"]
        SVC["services/"]
        UTL["utils/"]
        CFG["config/appConfig.js"]
    end

    subgraph MOCK["Pemalsuan (mock)"]
        direction TB
        M1["Materi.findAll, findByPk, create, update, destroy"]
        M1b["User.findOne, findByPk, create, findAll, count"]
        M2["geminiService.summarizeDocument"]
        M3["fetch global (Groq)"]
        M4["warnaService dan sequelize.transaction"]
    end

    SETUP --> MOCK
    SETUP -. "env palsu: DB_*, GROQ_API_KEY" .-> CFG
    FIX --> UNIT
    FIX --> INTEG
    UNIT --> CTRL
    UNIT --> MWR
    UNIT --> MDL
    UNIT --> SVC
    UNIT --> UTL
    INTEG --> APP
    APP --> CTRL
    APP --> MWR
    UNIT --> MOCK
    INTEG --> MOCK
```

---

## T2. Sequence diagram – satu tes integrasi (`POST /api/materi` dengan PDF)

Contoh alur tes di `tests/integration/api-materi.test.js`. Tes lebih dulu masuk sebagai mahasiswa lewat `loginAgent()`, karena `/api/materi` memerlukan login. Tidak ada koneksi database atau internet yang sebenarnya.

```mermaid
sequenceDiagram
    autonumber
    participant V as Vitest
    participant S as test-setup.js
    participant T as Berkas tes
    participant ST as Supertest
    participant A as app (tanpa listen)
    participant MW as sesi, CSRF, upload, validateMateri
    participant C as apiController
    participant MK as Spy: summarizeDocument dan Materi.create

    V->>S: muat setup (env palsu, bungkam log)
    S->>MK: spy warnaService, sequelize.transaction, dan User.findByPk
    V->>T: jalankan test
    T->>ST: loginAgent("mahasiswa"): GET /login, POST /login dengan token CSRF
    ST-->>T: agen yang membawa cookie sesi
    T->>MK: mockResolvedValue untuk ringkasan dan create
    T->>ST: agen.post("/api/materi").field(...).attach("dokumen", sample.pdf)
    ST->>A: kirim request dengan cookie sesi dan header X-CSRF-Token
    A->>MW: cek sesi dan token CSRF, multer menyimpan file, validasi isi dan field
    MW->>C: req.body bersih
    C->>MK: summarizeDocument(teks PDF)
    MK-->>C: ringkasan palsu
    C->>MK: Materi.create(data)
    MK-->>C: objek palsu
    C-->>ST: 201 Materi ditambahkan
    ST-->>T: respons
    T->>T: expect(status 201, create dipanggil dengan ringkasan)
    T->>T: hapus file uji di public/uploads/docs
    V->>V: restoreMocks otomatis setelah tiap tes
```

---

## T3. Activity diagram – menjalankan tes

Perintah ada di bagian `scripts` pada `package.json`.

```mermaid
flowchart TD
    A(["Mulai di folder proyek"]) --> B{"Perintah apa?"}
    B -- "npm test" --> C["vitest run: semua file tests/**/*.test.js"]
    B -- "npm run test:unit" --> D["vitest run tests/unit"]
    B -- "npm run test:integration" --> E["vitest run tests/integration"]
    B -- "npm run test:coverage" --> F["vitest run --coverage"]

    C --> G["Muat tests/setup/test-setup.js"]
    D --> G
    E --> G
    F --> G

    G --> H["Set env palsu, bungkam console.log dan console.error"]
    H --> I["Jalankan file tes satu per satu (fileParallelism: false)"]
    I --> J["Tiap tes: spy dan mock dipasang, lalu dipulihkan (restoreMocks)"]
    J --> K{"Ada tes yang gagal?"}
    K -- ya --> L["Tampilkan tes dan perbandingan nilai yang gagal, keluar dengan kode 1"]
    K -- tidak --> M{"Mode coverage?"}
    M -- tidak --> N(["Selesai: ringkasan lulus"])
    M -- ya --> O["Hitung cakupan kode dengan provider v8"]
    O --> P["Tulis laporan teks dan HTML ke folder coverage/"]
    P --> N
```

---

## T4. Mindmap – hal yang diuji

```mermaid
mindmap
  root((tests))
    unit
      controllers
        apiController: CRUD, upload PDF, ringkasan AI, warna, pemilik materi
        viewController: dashboard, form, detail, pengelompokan
        chatController: balasan dan error
      middlewares
        validateMateri: wajib, batas panjang, tipe, whitelist
        securityMiddlewares: CSP, validateId, errorHandler
        auth: loadUser, requireLogin, requireAdmin
        csrf: token per sesi, ditolak jika salah
        uploadAccess: file hanya untuk pemilik atau admin
        validateChatInput
        logger
      models
        validasi Sequelize tanpa database (Materi dan User)
      services
        auth.service: daftar, autentikasi, admin pertama
        warna.service: kueri warna mata kuliah per pengguna
        gemini.service: Groq dengan fetch palsu, guardrail, kode AiError, kunci kosong
      utils
        sanitize: HTML, LIKE, ID, pencarian
        password: hash scrypt dan verifikasi
        loginLimiter: batas percobaan login
        authInput: validasi daftar dan login
        akses: kepemilikan materi
        warna: hash otomatis, warna kelompok
        helpers
    integration
      api-materi: status, daftar, detail, tambah, ubah, hapus, warna
      ai-errors: kunci kosong, kuota, timeout, ditolak guardrail, tanpa ringkasan palsu
      auth: tanpa login, register, login, limiter, sesi, logout, CSRF
      admin: hak akses, kelola pengguna, moderasi materi, admin terakhir
      ownership: materi hanya milik sendiri, file unggahan
      security: validasi, sanitasi, upload, SQL injection, XSS, CSP
      view: dashboard, form, detail
      chat
```

---

## T5. Activity diagram – menyiapkan lingkungan

Untuk **menjalankan tes**, cukup `npm install`. PostgreSQL dan kunci Groq hanya diperlukan untuk **menjalankan aplikasi**
demo `tugas/demo/sqli-demo.js`, atau evaluasi AI (`npm run eval:ai`). Server menolak menyala jika `SESSION_SECRET` kosong atau kurang dari 16 karakter.

```mermaid
flowchart TD
    A(["Mulai"]) --> B["npm install"]
    B --> C{"Tujuannya?"}

    C -- "Menjalankan tes" --> T["npm test"]
    T --> TZ(["Selesai: tidak perlu database, .env, atau internet"])

    C -- "Mengevaluasi AI" --> EV["Isi GROQ_API_KEY di .env, pastikan internet menyala"]
    EV --> EV2["npm run eval:ai"]
    EV2 --> EV3(["Hasil ditulis ke tugas/eval/hasil-ai-eval.json dan .md"])

    C -- "Menjalankan aplikasi" --> D["Salin .env.example menjadi .env"]
    D --> E["Isi DB_NAME, DB_USER, DB_PASS, DB_HOST, PORT, GROQ_API_KEY, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD"]
    E --> F["Buat database lecturesum_db di PostgreSQL"]
    F --> F1["npm run seed:admin: membuat tabel users dan akun admin pertama"]
    F1 --> G["npm start"]
    G --> H["sequelize.sync alter: membuat atau menyesuaikan tabel users dan materi, termasuk kolom user_id"]
    H --> I{"Koneksi berhasil?"}
    I -- ya --> J(["Server aktif di localhost:5173, login di /login"])
    I -- tidak --> K["Periksa PostgreSQL menyala dan isi .env"]
    K --> G
```
