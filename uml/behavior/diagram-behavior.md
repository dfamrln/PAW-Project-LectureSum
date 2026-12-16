# Diagram Perilaku (Behavior) – LectureSum

Diagram di bawah ini menggambarkan **perilaku** aplikasi LectureSum: siapa yang memakai sistem, apa alur
tiap proses, urutan pemanggilan antar-komponen, dan perubahan keadaan antarmuka.

Semua diagram mengikuti kode di folder proyek (`app.js`, `routes/`, `middlewares/`, `controllers/`,
`services/`, `utils/`, `models/`, `views/`, `scripts/`). Diagram **B5** menggambarkan tes keamanan di `tests/integration/security.test.js`.
Sejak ada akun, semua halaman dan `/api/materi` memerlukan login. Ada dua peran: **mahasiswa** (mengelola materinya sendiri)
dan **admin** (mengelola pengguna dan memoderasi materi lewat `/admin`).
Sejak Week 13, kegagalan layanan AI dan penolakan dokumen oleh guardrail punya pesan dan status HTTP sendiri
(dijelaskan di B2a-2, B3, dan B6), tidak lagi satu pesan umum.

| Kode | Jenis | Isi |
|------|-------|-----|
| B1 | Use case | Aktor dan fungsi sistem |
| B2a-1 | Activity | Tambah materi, bagian 1: gerbang keamanan sampai validasi |
| B2a-2 | Activity | Tambah materi, bagian 2: ringkasan AI, kegagalan, dan penyimpanan |
| B2b | Activity | Dashboard dan pencarian (`GET /`) |
| B2c | Activity | Menentukan warna kartu mata kuliah |
| B2d-1 | Activity | Login (`POST /login`) |
| B2d-2 | Activity | Penjagaan akses pada setiap permintaan (sesi dan peran) |
| B3 | Sequence | Tambah materi dari browser sampai database |
| B4 | Sequence | Membuka dashboard dengan kata kunci pencarian |
| B5 | Sequence | Tes keamanan SQL injection dengan Vitest dan Supertest |
| B6 | State | Keadaan form tambah/edit materi |
| B7 | Sequence | Login mahasiswa atau admin sampai dashboard |
| B8 | Sequence | Admin menonaktifkan pengguna |
| B9 | State | Keadaan sesi pengguna |

---

## B1. Use case diagram

Aktor dan fungsi yang tersedia di LectureSum. Mahasiswa dan admin masuk lewat halaman `/login` yang sama.
Layanan AI (Groq) hanya dipanggil saat dokumen PDF diunggah.

```mermaid
flowchart LR
    mhs(["Mahasiswa"])
    adm(["Admin"])
    ai(["Layanan AI (Groq)"])

    subgraph SISTEM["Sistem LectureSum"]
        UCd(["Daftar akun"])
        UCl(["Masuk dan keluar"])
        UC1(["Lihat dashboard materi"])
        UC2(["Cari materi"])
        UC3(["Filter per mata kuliah"])
        UC4(["Tambah materi"])
        UC5(["Edit materi"])
        UC6(["Hapus materi"])
        UC7(["Lihat ringkasan materi"])
        UC8(["Cetak atau simpan PDF"])
        UC9(["Unduh dokumen asli"])
        UC10(["Pilih warna mata kuliah"])
        UC11(["Ganti tema terang atau gelap"])
        UCv(["Validasi dan sanitasi input di server"])
        UCu(["Unggah dokumen PDF atau TXT"])
        UCr(["Buat ringkasan dengan AI"])
        UCg(["Tolak dokumen yang tidak layak diringkas"])
        UCe(["Tampilkan pesan kegagalan AI yang jelas"])
        UCa1(["Kelola pengguna: aktifkan, nonaktifkan, ubah peran"])
        UCa2(["Lihat semua materi dan hapus materi bermasalah"])
        UCa3(["Tetapkan pemilik materi lama"])
        UCa4(["Lihat statistik pemakaian"])
    end

    mhs --- UCd
    mhs --- UCl
    mhs --- UC1
    mhs --- UC4
    mhs --- UC5
    mhs --- UC6
    mhs --- UC7
    mhs --- UC11
    adm --- UCl
    adm --- UCa1
    adm --- UCa2
    adm --- UCa4
    ai --- UCr

    UC1 -. include .-> UCl
    UCa1 -. include .-> UCl
    UC2 -. extend .-> UC1
    UC3 -. extend .-> UC1
    UC8 -. extend .-> UC7
    UC9 -. extend .-> UC7
    UC4 -. include .-> UCv
    UC5 -. include .-> UCv
    UCu -. extend .-> UC4
    UCu -. extend .-> UC5
    UC10 -. extend .-> UC4
    UC10 -. extend .-> UC5
    UCr -. extend .-> UCu
    UCg -. extend .-> UCr
    UCe -. extend .-> UCr
    UCa3 -. extend .-> UCa2
```

Catatan:
- Ringkasan AI hanya dibuat untuk **PDF**. Dokumen TXT tetap tersimpan, tetapi kartunya menampilkan "Ringkasan belum ada".
- Dokumen yang bukan materi kuliah, terlalu samar, atau PDF hasil scan tanpa teks **tidak diringkas dan materinya tidak disimpan**. Pengguna melihat alasannya di form.
- Mahasiswa hanya melihat dan mengubah materinya sendiri. Admin tidak memakai dashboard mahasiswa, tetapi punya halaman `/admin`.
- Akun admin pertama dibuat lewat `npm run seed:admin`, tidak lewat form pendaftaran. Form pendaftaran selalu membuat mahasiswa.
- Semua fungsi materi dan admin memerlukan login. Relasi include ke "Masuk dan keluar" hanya digambar untuk dua contoh agar diagram tetap terbaca.

---

## B2a-1. Activity diagram – tambah materi, bagian 1: gerbang keamanan

Urutan mengikuti `app.js` dan `routes/apiRoutes.js`: sesi dan CSRF, login, upload, validasi, lalu controller.
Validasi yang gagal menghapus file yang sudah terunggah. Kelanjutannya ada di B2a-2.

```mermaid
flowchart TD
    A(["Mulai: POST /api/materi (multipart/form-data)"]) --> B["securityHeaders, express.json dan urlencoded (batas 100 KB)"]
    B --> C1["session dan loadUser: baca pengguna dari database"]
    C1 --> C2{"Token CSRF di header X-CSRF-Token cocok dengan token sesi?"}
    C2 -- tidak --> C3["Balas 403: Token keamanan tidak valid"]
    C2 -- ya --> C4{"requireLogin: sudah login dan akun aktif?"}
    C4 -- tidak --> C5["Balas 401: Silakan login terlebih dahulu"]
    C4 -- ya --> D{"upload.single: PDF atau TXT, ukuran 10 MB atau kurang?"}
    D -- tidak --> E["errorHandler membalas 400 dengan pesan upload"]
    D -- ya --> F["validateMateri: sanitasi teks, cek judul, mata kuliah, pertemuan 1 sampai 100, status, warna"]
    F --> G{"Semua valid dan, untuk PDF, isi file diawali tanda PDF?"}
    G -- tidak --> H["Hapus file yang sudah terunggah, balas 400 beserta daftar errors"]
    G -- ya --> Z(["Lanjut ke createMateri (B2a-2)"])
```

---

## B2a-2. Activity diagram – tambah materi, bagian 2: ringkasan AI dan penyimpanan

`createMateri` hanya mengambil field yang diizinkan (whitelist) dan mengisi `user_id` dari sesi login.
Setiap kegagalan AI memakai satu `AiError` dengan kode, pesan, dan status HTTP sendiri. Aturan yang sama berlaku
saat mengganti dokumen lewat `PUT /api/materi/:id`.

```mermaid
flowchart TD
    A(["Mulai: createMateri menerima data yang sudah valid"]) --> J{"Ada file dokumen?"}
    J -- tidak --> N
    J -- ya --> L{"Jenis file?"}
    L -- TXT --> N
    L -- PDF --> L1["pdf-parse mengambil teks, dipotong 20.000 karakter"]
    L1 --> L2{"Teks (setelah spasi dirapikan) 50 karakter atau lebih?"}
    L2 -- "tidak: AI_TEXT_TOO_SHORT, 422" --> GAGAL
    L2 -- ya --> L3{"GROQ_API_KEY terisi?"}
    L3 -- "tidak: AI_NOT_CONFIGURED, 503" --> GAGAL
    L3 -- ya --> L4["Kirim ke Groq: prompt guardrail, teks dibungkus tag dokumen, suhu 0,2, timeout 60 detik, tanpa percobaan ulang"]
    L4 --> L5{"Hasil panggilan?"}
    L5 -- "401 atau 403" --> GAGAL
    L5 -- "429" --> GAGAL
    L5 -- "lewat 60 detik" --> GAGAL
    L5 -- "error lain" --> GAGAL
    L5 -- "kosong" --> GAGAL
    L5 -- "ditolak guardrail" --> GAGAL
    L5 -- ringkasan --> L6["Ringkasan disimpan di field ringkasan"]
    L6 --> N

    GAGAL["Gagal: hapus file yang baru diunggah, materi tidak disimpan, balas JSON success false dengan message dan code. Detail penyedia hanya masuk log server"]
    GAGAL --> X(["Selesai dengan error"])

    N{"Field warna dikirim?"}
    N -- ya --> N1["Transaksi: Materi.create, lalu setWarnaKursus menyamakan warna semua materi milik pengguna pada mata kuliah itu"]
    N -- tidak --> N2["warnaKursus: ikut warna mata kuliah milik pengguna itu yang sudah ada, lalu Materi.create"]
    N1 --> Z(["Balas 201: Materi ditambahkan"])
    N2 --> Z
```

Kode dan status untuk tiap cabang kegagalan:

| Cabang | Kode | Status |
|---|---|---|
| Teks kurang dari 50 karakter (misalnya PDF hasil scan) | `AI_TEXT_TOO_SHORT` | 422 |
| Kunci API kosong | `AI_NOT_CONFIGURED` | 503 |
| Groq membalas 401 atau 403 | `AI_AUTH` | 503 |
| Groq membalas 429 (kuota atau batas laju) | `AI_QUOTA` | 429 |
| Tidak menjawab dalam 60 detik | `AI_TIMEOUT` | 504 |
| Error lain atau jaringan putus | `AI_UNAVAILABLE` | 502 |
| Jawaban kosong | `AI_EMPTY_RESPONSE` | 502 |
| Guardrail: bukan materi kuliah | `AI_REJECTED_NOT_MATERIAL` | 422 |
| Guardrail: isi terlalu samar | `AI_REJECTED_UNCLEAR` | 422 |

Kesalahan lain (misalnya database) ditangkap `try/catch` controller, file unggahan juga dihapus, dan dibalas 500
dengan pesan umum "Terjadi kesalahan pada server." Detail kesalahan hanya masuk log server.

---

## B2b. Activity diagram – dashboard dan pencarian (`GET /`)

Kata kunci pencarian tidak pernah digabung ke string SQL. Nilainya dikirim ke Sequelize sebagai parameter. Setiap kueri selalu dibatasi `user_id` pengguna yang login, jadi materi orang lain tidak pernah ikut terambil.

```mermaid
flowchart TD
    A(["Mulai: GET / atau GET /?q=kata"]) --> B["securityHeaders membuat nonce CSP"]
    B --> B1{"Sudah login? loadUser dan requireLogin"}
    B1 -- tidak --> B2["Alihkan ke /login"]
    B1 -- ya --> C["normalizeSearch: hanya string, buang karakter kontrol, rapikan spasi, maksimal 100 karakter"]
    C --> D{"Kata kunci kosong?"}
    D -- ya --> E["where hanya berisi user_id pengguna yang login"]
    D -- tidak --> F["buildSearchWhere: escapeLike lalu Op.iLike pada judul atau mata kuliah, digabung dengan user_id"]
    E --> G["Materi.findAll diurutkan: mata kuliah, pertemuan, terbaru"]
    F --> G
    G --> H["Kelompokkan materi per nama mata kuliah, tanpa membedakan kapital"]
    H --> I["warnaKelompok menentukan warna tiap kelompok"]
    I --> J["Render index.ejs: semua nilai di-escape oleh EJS"]
    J --> K{"Ada materi?"}
    K -- ya --> L["Tampilkan kartu, hitung progres, chip filter per mata kuliah"]
    K -- tidak --> M["Tampilkan keadaan kosong, atau pesan tidak ada hasil jika sedang mencari"]
    L --> Z(["Balas 200 HTML dengan CSP"])
    M --> Z
    J -. error .-> X["Balas 500: Gagal memuat dashboard"]
```

---

## B2c. Activity diagram – menentukan warna kartu mata kuliah

Warna melekat pada **mata kuliah**: semua materi dengan nama yang sama memakai warna yang sama.

```mermaid
flowchart TD
    A(["Mulai: menampilkan satu kelompok mata kuliah"]) --> B{"Ada materi di kelompok ini dengan warna tersimpan yang valid?"}
    B -- ya --> C["Pakai warna tersimpan itu"]
    B -- tidak --> D["warnaOtomatis: hash djb2 dari nama dalam huruf kecil"]
    D --> E["Ambil satu dari 6 warna cerah. Warna arang tidak pernah dipilih otomatis"]
    C --> Z(["Kartu diberi kelas warna-nama"])
    E --> Z

    S(["Mulai: pengguna menyimpan materi"]) --> T{"Warna dipilih sendiri di form?"}
    T -- ya --> U["Server menyamakan warna semua materi pada mata kuliah itu dalam satu transaksi"]
    T -- tidak --> V["Server mengikuti warna mata kuliah yang sudah ada, jika ada"]
    U --> W{"Pilihan Otomatis?"}
    W -- ya --> W1["Warna semua materi mata kuliah itu dikosongkan, kembali otomatis"]
    W -- tidak --> W2["Warna yang dipilih disimpan untuk semua materinya"]
```

---

## B2d-1. Activity diagram – login

Berlaku untuk mahasiswa dan admin. Pesan kesalahan sengaja sama untuk email yang tidak terdaftar dan password yang salah.

```mermaid
flowchart TD
    A(["Mulai: POST /login (email, password, _csrf)"]) --> B{"Token CSRF cocok dengan token sesi?"}
    B -- tidak --> B1["Balas 403"]
    B -- ya --> C["cekLogin: email dan password harus string, dipotong ke batas panjang"]
    C --> D{"Valid?"}
    D -- tidak --> D1["Balas 400 dengan pesan field"]
    D -- ya --> E{"loginLimiter: sudah 5 kali gagal dalam 15 menit untuk IP dan email ini?"}
    E -- ya --> E1["Balas 429: Terlalu banyak percobaan"]
    E -- tidak --> F["authenticate: cari pengguna berdasarkan email, verifikasi hash scrypt"]
    F --> G{"Password cocok?"}
    G -- tidak --> G1["Catat kegagalan, balas 401: Email atau password salah"]
    G -- ya --> H{"Akun aktif?"}
    H -- tidak --> H1["Balas 403: Akun dinonaktifkan"]
    H -- ya --> I["Hapus hitungan gagal, ganti id sesi (cegah session fixation), simpan userId di sesi"]
    I --> J{"Peran?"}
    J -- admin --> K(["Alihkan ke /admin"])
    J -- mahasiswa --> L(["Alihkan ke /"])
```

---

## B2d-2. Activity diagram – penjagaan akses pada setiap permintaan

Dijalankan setiap ada permintaan setelah login. Karena `loadUser` membaca database di setiap permintaan, akun yang
dinonaktifkan atau diturunkan perannya langsung kehilangan akses tanpa menunggu sesinya habis.

```mermaid
flowchart TD
    S(["Setiap permintaan berikutnya"]) --> T["loadUser membaca ulang pengguna dari database"]
    T --> U{"Pengguna masih ada dan aktif?"}
    U -- tidak --> V["Anggap belum login: sesi dibersihkan"]
    U -- ya --> W{"Rute di bawah /admin?"}
    W -- tidak --> X(["Lanjut ke rute biasa"])
    W -- ya --> Y{"Peran admin?"}
    Y -- ya --> Z(["Lanjut ke halaman admin"])
    Y -- tidak --> Y1["Balas 403: Akses ditolak"]
```

---

## B3. Sequence diagram – tambah materi (browser sampai database)

Alur lengkap saat mahasiswa yang sudah login menyimpan materi baru dengan dokumen PDF.

```mermaid
sequenceDiagram
    autonumber
    actor U as Mahasiswa
    participant B as Browser (form.ejs)
    participant E as Express (securityHeaders, logger)
    participant SS as session, loadUser, csrfProtect
    participant R as apiRoutes
    participant UP as upload (multer)
    participant V as validateMateri
    participant C as apiController
    participant P as pdf-parse
    participant AI as gemini.service
    participant G as Groq API
    participant W as warna.service
    participant M as Model Materi (Sequelize)
    participant DB as PostgreSQL

    U->>B: Isi form, pilih PDF, klik Simpan
    B->>E: POST /api/materi (FormData, header X-CSRF-Token)
    E->>SS: baca cookie sesi, muat pengguna dari database, cek token CSRF
    alt Token salah atau belum login
        SS-->>B: 403 atau 401
        B-->>U: Pesan gagal atau diarahkan ke login
else Sesi dan token valid
    SS->>R: req.user terisi
    R->>UP: upload.single("dokumen")
    alt File bukan PDF/TXT atau lebih dari 10 MB
        UP-->>B: 400 lewat errorHandler
        B-->>U: Tampilkan pesan error di form
    else File diterima
        UP->>V: file tersimpan di public/uploads/docs
        V->>V: sanitasi teks, validasi field, cek isi PDF
        alt Data tidak valid
            V-->>B: 400 dengan daftar errors (file dihapus)
            B-->>U: Tampilkan semua pesan validasi
        else Data valid
            V->>C: req.body bersih (hanya field whitelist)
            C->>P: ekstrak teks PDF
            P-->>C: teks (maksimal 20.000 karakter dipakai)
            C->>AI: summarizeDocument(teks)
            alt Teks kurang dari 50 karakter atau kunci API kosong
                AI-->>C: AiError (Groq tidak dipanggil)
            else Groq dipanggil
                AI->>G: teks dibungkus tag dokumen, dengan prompt guardrail
                G-->>AI: ringkasan, penanda penolakan, atau error
                AI-->>C: ringkasan Markdown atau AiError
            end
            alt AiError (kode dan status ada di B2a-2)
                C->>C: hapus file yang baru diunggah
                C-->>B: 422, 429, 502, 503, atau 504 (JSON message dan code)
                B-->>U: Pesan tampil di form, materi tidak tersimpan
            else Ringkasan berhasil
                alt Warna dipilih
                    C->>M: transaction: create(data)
                    M->>DB: INSERT materi
                    C->>W: setWarnaKursus(mata kuliah, warna, id pengguna, transaksi)
                    W->>DB: UPDATE warna WHERE lower(mata_kuliah) = nama AND user_id = pengguna
                else Warna tidak dipilih
                    C->>W: warnaKursus(mata kuliah, id pengguna)
                    W->>DB: SELECT warna terbaru mata kuliah itu milik pengguna
                    W-->>C: warna atau null
                    C->>M: create(data)
                    M->>DB: INSERT materi
                end
                C-->>B: 201 Materi ditambahkan (user_id = pengguna login)
                B-->>U: Pindah ke dashboard
            end
        end
    end
end
```

---

## B4. Sequence diagram – membuka dashboard dengan pencarian

Dashboard dirender di server hanya untuk pengguna yang login dan hanya berisi materi miliknya. Nonce CSP dibuat per permintaan, lalu dipakai oleh skrip dan gaya inline di halaman.

```mermaid
sequenceDiagram
    autonumber
    actor U as Mahasiswa
    participant B as Browser
    participant E as Express (securityHeaders)
    participant SS as session, loadUser
    participant R as viewRoutes
    participant C as viewController
    participant S as utils/sanitize
    participant Z as utils/warna
    participant M as Model Materi
    participant DB as PostgreSQL
    participant T as index.ejs

    U->>B: Ketik kata kunci, klik Cari
    B->>E: GET /?q=kata
    E->>E: buat nonce acak, pasang CSP
    E->>SS: muat pengguna dari sesi
    SS->>R: req.user terisi (jika tidak, alihkan ke /login)
    R->>C: renderDashboard
    C->>S: normalizeSearch(q)
    S-->>C: kata kunci bersih
    C->>S: buildSearchWhere(q)
    S-->>C: where Op.iLike (nilai literal)
    C->>M: findAll(where user_id dan kata kunci, order)
    M->>DB: SELECT ... WHERE user_id = ? AND ILIKE parameter
    DB-->>M: baris materi
    M-->>C: daftar materi
    C->>C: kelompokkan per mata kuliah
    C->>Z: warnaKelompok(nama, items)
    Z-->>C: nama warna
    C->>T: render(kelompokMateri, q, cspNonce)
    T-->>B: HTML (EJS meng-escape semua nilai)
    B-->>U: Kartu berwarna, progres, chip filter
    U->>B: Klik chip mata kuliah
    B->>B: sembunyikan kartu lain (tanpa permintaan ke server)
```

---

## B5. Sequence diagram – menjalankan tes keamanan SQL injection

Tes memakai `supertest` pada objek `app` tanpa menyalakan server. Karena `/api/materi` memerlukan login, tes lebih dulu masuk lewat `loginAgent()` (login sungguhan dengan sesi dan token CSRF). Database dipalsukan lewat `Materi.findAll` dan `User.findByPk`, jadi tidak butuh PostgreSQL.

```mermaid
sequenceDiagram
    autonumber
    actor D as Pengembang
    participant V as Vitest
    participant ST as Supertest
    participant A as app (Express)
    participant MW as middlewares (validateId, dll.)
    participant C as apiController
    participant SP as Spy Materi.findAll

    D->>V: npm run test:integration
    V->>V: jalankan test-setup (env palsu, bungkam log)
    V->>SP: vi.spyOn(Materi, "findAll").mockResolvedValue([])
    V->>ST: loginAgent("mahasiswa"): GET /login lalu POST /login dengan token CSRF
    ST->>A: login sungguhan (pengguna dari database palsu)
    A-->>ST: cookie sesi, disimpan oleh agen Supertest
    V->>ST: agen.get("/api/materi?q=' OR '1'='1")
    ST->>A: request tanpa listen, membawa cookie sesi
    A->>MW: securityHeaders, logger, routing
    MW->>C: getMateri
    C->>SP: findAll({ where: Op.or iLike "%payload%" })
    SP-->>C: []
    C-->>ST: 200 []
    ST-->>V: respons
    V->>V: expect(where mengandung payload sebagai teks literal)

    V->>ST: agen.get("/api/materi/1 OR 1=1")
    ST->>A: request
    A->>MW: router.param("id") memeriksa angka
    MW-->>ST: 400 ID materi tidak valid
    V->>V: expect(findByPk tidak pernah dipanggil)
    V-->>D: laporan lulus atau gagal
```

---

## B6. State diagram – keadaan form tambah/edit materi

Keadaan antarmuka `views/form.ejs` dari awal sampai materi tersimpan. Semua jawaban gagal dari server (400, 422, 429,
500, 502, 503, 504) memakai jalur yang sama: pesan dari server ditampilkan, tombol aktif lagi, dan isi form tidak hilang.

```mermaid
stateDiagram-v2
    [*] --> Siap : halaman dibuka
    Siap --> FileDipilih : pilih atau tarik file PDF/TXT
    Siap --> Mengirim : klik Simpan, tanpa file (tombol Menyimpan)
    FileDipilih --> Mengirim : klik Simpan (tombol AI Sedang Meringkas)

    Mengirim --> GagalValidasi : server membalas 400
    Mengirim --> GagalAI : server membalas 422, 429, 502, 503, atau 504
    Mengirim --> GagalServer : server membalas 500 atau jaringan putus
    Mengirim --> Tersimpan : server membalas 200 atau 201

    GagalValidasi --> Siap : pesan per field tampil, tombol aktif lagi
    GagalAI --> Siap : alasan tampil (misalnya kuota habis atau bukan materi), materi tidak tersimpan
    GagalServer --> Siap : pesan umum tampil, tombol aktif lagi
    Tersimpan --> [*] : pindah ke dashboard
```

---

## B7. Sequence diagram – login sampai dashboard

Dari halaman login sampai pengguna diarahkan sesuai perannya. Token CSRF dibuat per sesi dan dipasang di form.

```mermaid
sequenceDiagram
    autonumber
    actor U as Pengguna (mahasiswa atau admin)
    participant B as Browser (login.ejs)
    participant E as Express (session, loadUser, csrf)
    participant AC as authController
    participant LL as loginLimiter
    participant AS as auth.service
    participant PW as utils/password
    participant DB as PostgreSQL

    U->>B: Buka /login
    B->>E: GET /login
    E->>E: buat sesi anonim dan token CSRF
    E-->>B: HTML form dengan token tersembunyi dan cookie lecturesum.sid
    U->>B: Isi email dan password, klik Masuk
    B->>E: POST /login (_csrf)
    E->>E: csrfProtect membandingkan token
    E->>AC: login
    AC->>LL: isBlocked(ip dan email)
    alt Sudah 5 kali gagal
        LL-->>B: 429 Terlalu banyak percobaan
    else Boleh mencoba
        AC->>AS: authenticate(email, password)
        AS->>DB: SELECT users WHERE email
        DB-->>AS: baris pengguna atau kosong
        AS->>PW: verifyPassword (scrypt, timingSafeEqual)
        PW-->>AS: cocok atau tidak
        alt Email tidak ada atau password salah
            AC->>LL: recordFailure
            AC-->>B: 401 Email atau password salah
        else Akun nonaktif
            AC-->>B: 403 Akun dinonaktifkan
        else Berhasil
            AC->>LL: clear
            AC->>E: session.regenerate lalu simpan userId
            alt Peran admin
                AC-->>B: 302 ke /admin
            else Peran mahasiswa
                AC-->>B: 302 ke /
            end
            B-->>U: Halaman sesuai peran
        end
    end
```

---

## B8. Sequence diagram – admin menonaktifkan pengguna

Aksi admin dikirim sebagai form POST dengan token CSRF. Server memeriksa peran admin dan dua aturan keselamatan sebelum mengubah data.

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant B as Browser (admin/index.ejs)
    participant E as Express (session, loadUser, csrf)
    participant R as adminRoutes
    participant AU as requireLogin dan requireAdmin
    participant C as adminController
    participant M as Model User
    participant DB as PostgreSQL

    A->>B: Klik Nonaktifkan pada baris pengguna
    B->>E: POST /admin/pengguna/5/aktif (aktif=false, _csrf)
    E->>R: token CSRF cocok, req.user terisi
    R->>AU: periksa login dan peran
    alt Bukan admin
        AU-->>B: 403 Akses ditolak
    else Admin
        AU->>C: setAktif
        C->>M: findByPk(5)
        M->>DB: SELECT users WHERE id = 5
        DB-->>C: pengguna sasaran
        alt Sasaran adalah akun admin yang sedang login
            C-->>B: flash galat: tidak bisa menonaktifkan akun sendiri
        else Sasaran admin aktif terakhir
            C->>M: count(role admin, aktif)
            C-->>B: flash galat: admin aktif terakhir tidak bisa dinonaktifkan
        else Boleh
            C->>M: update(aktif: false)
            M->>DB: UPDATE users SET aktif = false
            C-->>B: flash sukses dan redirect ke /admin
        end
        B-->>A: Pesan tampil sekali di daftar pengguna
    end
```

---

## B9. State diagram – keadaan sesi pengguna

Sesi disimpan di memori server dengan cookie `lecturesum.sid` (httpOnly, SameSite Lax, berlaku 8 jam).

```mermaid
stateDiagram-v2
    [*] --> Tamu : buka situs, sesi anonim dibuat
    Tamu --> Tamu : login gagal (dihitung oleh loginLimiter)
    Tamu --> Terkunci : 5 kali gagal dalam 15 menit
    Terkunci --> Tamu : jendela 15 menit lewat
    Tamu --> Mahasiswa : login berhasil, peran mahasiswa
    Tamu --> Admin : login berhasil, peran admin
    Mahasiswa --> Tamu : keluar atau sesi habis
    Admin --> Tamu : keluar atau sesi habis
    Mahasiswa --> Tamu : admin menonaktifkan akun
    Admin --> Tamu : admin lain menonaktifkan akun
    Admin --> Mahasiswa : admin lain menurunkan peran
    Mahasiswa --> Admin : admin menaikkan peran
```
