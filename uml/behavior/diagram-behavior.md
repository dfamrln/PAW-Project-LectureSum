# Diagram Perilaku (Behavior) – LectureSum

Diagram di bawah ini menggambarkan **perilaku** aplikasi LectureSum: siapa yang memakai sistem, apa alur
tiap proses, urutan pemanggilan antar-komponen, dan perubahan keadaan antarmuka.

Semua diagram mengikuti kode di folder proyek (`app.js`, `routes/`, `middlewares/`, `controllers/`,
`services/`, `utils/`, `models/`, `views/`, `scripts/`). Diagram **B5** menggambarkan tes keamanan di `tests/integration/security.test.js`.
Sejak ada akun, semua halaman dan `/api/materi` memerlukan login. Ada dua peran: **mahasiswa** (mengelola materinya sendiri)
dan **admin** (mengelola pengguna dan memoderasi materi lewat `/admin`).
Sejak Week 13, kegagalan layanan AI dan penolakan dokumen oleh guardrail punya pesan dan status HTTP sendiri
(dijelaskan di B2c, B3, dan B6), tidak lagi satu pesan umum.

| Kode | Jenis | Isi |
|------|-------|-----|
| B1 | Use case | Aktor dan fungsi sistem |
| B2a | Activity | 1. Daftar dan masuk |
| B2b | Activity | 2. Lihat dashboard |
| B2c | Activity | 3 dan 4. Tambah dan edit materi (termasuk ringkasan AI dan kegagalannya) |
| B2d | Activity | 6. Lihat ringkasan |
| B2e | Activity | 8. Moderasi materi |
| B3 | Sequence | Tambah materi dari browser sampai database |
| B4 | Sequence | Membuka dashboard dengan kata kunci pencarian |
| B5 | Sequence | Tes keamanan SQL injection dengan Vitest dan Supertest |
| B6 | State | Keadaan form tambah/edit materi |
| B7 | Sequence | Login mahasiswa atau admin sampai dashboard |
| B8 | Sequence | Admin menonaktifkan pengguna |
| B9 | State | Keadaan sesi pengguna |

---

## B1. Use case diagram

Aktor dan fungsi utama LectureSum. Setiap use case utama punya satu activity diagram di B2 (nomornya sama dengan nomor use case).
Mahasiswa dan admin masuk lewat halaman `/login` yang sama. Layanan AI (Groq) hanya dipanggil saat dokumen PDF diunggah.

```mermaid
flowchart LR
    mhs(["Mahasiswa"])
    adm(["Admin"])
    ai(["Layanan AI (Groq)"])

    subgraph SISTEM["Sistem LectureSum"]
        UC1(["1. Daftar dan masuk"])
        UC2(["2. Lihat dashboard"])
        UC3(["3. Tambah materi"])
        UC4(["4. Edit materi"])
        UC5(["5. Hapus materi"])
        UC6(["6. Lihat ringkasan"])
        UC7(["7. Kelola pengguna"])
        UC8(["8. Moderasi materi"])
        UCr(["Buat ringkasan dengan AI"])
    end

    mhs --- UC1
    mhs --- UC2
    mhs --- UC3
    mhs --- UC4
    mhs --- UC5
    mhs --- UC6
    adm --- UC1
    adm --- UC7
    adm --- UC8
    ai --- UCr

    UC2 -. include .-> UC1
    UC3 -. include .-> UC1
    UCr -. extend .-> UC3
    UCr -. extend .-> UC4
    UC6 -. extend .-> UC2
```

Isi tiap use case:

| No | Use case | Yang termasuk di dalamnya |
|---|---|---|
| 1 | Daftar dan masuk | daftar akun (selalu menjadi mahasiswa), masuk, keluar |
| 2 | Lihat dashboard | cari materi, filter per mata kuliah, warna kartu, ganti tema terang atau gelap |
| 3 | Tambah materi | isi form, unggah PDF atau TXT, pilih warna mata kuliah, validasi di server |
| 4 | Edit materi | sama seperti tambah, dan dokumen boleh diganti |
| 5 | Hapus materi | menghapus materi milik sendiri beserta file-nya |
| 6 | Lihat ringkasan | baca ringkasan, cetak atau simpan PDF, unduh dokumen asli |
| 7 | Kelola pengguna | aktifkan atau nonaktifkan akun, ubah peran, lihat statistik pemakaian |
| 8 | Moderasi materi | lihat semua materi, hapus materi bermasalah, tetapkan pemilik materi lama |

Catatan:
- Ringkasan AI hanya dibuat untuk **PDF**. Dokumen TXT tetap tersimpan, tetapi kartunya menampilkan "Ringkasan belum ada".
- Dokumen yang bukan materi kuliah, terlalu samar, atau PDF hasil scan tanpa teks **tidak diringkas dan materinya tidak disimpan**. Pengguna melihat alasannya di form.
- Mahasiswa hanya melihat dan mengubah materinya sendiri. Admin tidak memakai dashboard mahasiswa, tetapi punya halaman `/admin`.
- Akun admin pertama dibuat lewat `npm run seed:admin`, tidak lewat form pendaftaran.
- Use case 7 dan 8 sangat pendek alurnya (satu langkah ditambah pesan hasil), jadi hanya use case 8 yang digambar activity-nya.

---

## B2a. Activity diagram – 1. Daftar dan masuk

Pendaftaran selalu membuat akun mahasiswa lalu mengarahkan ke halaman masuk. Alur masuk di bawah berlaku untuk mahasiswa dan admin. Pesan salah sengaja sama untuk email tak terdaftar dan password salah.

```mermaid
flowchart TD
    R0(["Daftar: isi nama, email, password"]) --> R1{"Isian valid dan email belum terdaftar?"}
    R1 -- tidak --> R2["Tampilkan pesan: 400 atau 409"]
    R1 -- ya --> R3["Buat akun mahasiswa, arahkan ke halaman masuk"]
    R3 --> A

    A(["Mulai masuk: kirim email dan password"]) --> B{"Token CSRF dan isian valid?"}
    B -- tidak --> B1["Tolak: 403 atau 400"]
    B -- ya --> C{"Sudah 5 kali gagal dalam 15 menit?"}
    C -- ya --> C1["Balas 429: terlalu banyak percobaan"]
    C -- tidak --> D{"Email dan password cocok?"}
    D -- tidak --> D1["Catat kegagalan, balas 401"]
    D -- ya --> E{"Akun aktif?"}
    E -- tidak --> E1["Balas 403: akun dinonaktifkan"]
    E -- ya --> F["Buat sesi baru"]
    F --> G{"Peran?"}
    G -- admin --> H(["Ke /admin"])
    G -- mahasiswa --> I(["Ke dashboard"])
```

Setelah login, setiap permintaan membaca ulang pengguna dari database. Akun yang dinonaktifkan atau diturunkan
perannya langsung kehilangan akses, dan rute `/admin` menjawab 403 untuk selain admin.

---

---

## B2b. Activity diagram – 2. Lihat dashboard (`GET /`)

Kata kunci pencarian tidak pernah digabung ke string SQL, melainkan dikirim ke Sequelize sebagai parameter.
Setiap kueri selalu dibatasi `user_id` pengguna yang login, jadi materi orang lain tidak ikut terambil.

```mermaid
flowchart TD
    A(["Mulai: buka dashboard, boleh dengan ?q=kata"]) --> B{"Sudah login?"}
    B -- tidak --> B1["Alihkan ke /login"]
    B -- ya --> C["Bersihkan kata kunci: hanya teks, maksimal 100 karakter"]
    C --> D["Ambil materi milik pengguna, dicocokkan ke judul atau mata kuliah"]
    D --> E["Kelompokkan per mata kuliah, beri warna tiap kelompok"]
    E --> F{"Ada materi?"}
    F -- ya --> G["Tampilkan kartu, progres, dan filter mata kuliah"]
    F -- tidak --> H["Tampilkan keadaan kosong atau pesan tidak ada hasil"]
    G --> Z(["Balas 200 HTML"])
    H --> Z
```

Warna kelompok: memakai warna yang tersimpan pada materi mata kuliah itu. Jika belum ada, dipilih otomatis dari nama
mata kuliah (satu dari 6 warna cerah, warna arang tidak pernah dipilih otomatis). Semua materi bernama mata kuliah yang
sama selalu satu warna.

---

## B2c. Activity diagram – 3 dan 4. Tambah dan edit materi

Tambah (`POST /api/materi`) dan edit (`PUT /api/materi/:id`) memakai alur yang sama. Bedanya, pada edit materi harus milik
pengguna itu dan dokumen baru boleh tidak dikirim. Urutan antarkomponen ada di B3.

```mermaid
flowchart TD
    A(["Mulai: mahasiswa menyimpan materi"]) --> B{"Sudah login dan token CSRF benar?"}
    B -- tidak --> B1["Tolak: 401 atau 403"]
    B -- ya --> C{"File dan isian valid?"}
    C -- tidak --> C1["Hapus file yang terunggah, balas 400"]
    C -- ya --> D{"File PDF?"}
    D -- tidak --> G
    D -- ya --> E["Ambil teks PDF, minta ringkasan ke AI"]
    E --> F{"AI berhasil?"}
    F -- tidak --> F1["Hapus file, materi tidak disimpan, balas pesan error AI"]
    F -- ya --> G["Simpan materi beserta ringkasan dan warna"]
    G --> Z(["Balas 201 atau 200, kembali ke dashboard"])
```

Penyebab AI gagal dan balasannya:

| Penyebab | Kode | Status |
|---|---|---|
| Teks PDF kurang dari 50 karakter (misalnya hasil scan) | `AI_TEXT_TOO_SHORT` | 422 |
| Dokumen bukan materi kuliah atau terlalu samar | `AI_REJECTED_NOT_MATERIAL`, `AI_REJECTED_UNCLEAR` | 422 |
| Kunci API kosong atau ditolak | `AI_NOT_CONFIGURED`, `AI_AUTH` | 503 |
| Kuota habis | `AI_QUOTA` | 429 |
| Tidak menjawab dalam 60 detik | `AI_TIMEOUT` | 504 |
| Groq gangguan atau jawaban kosong | `AI_UNAVAILABLE`, `AI_EMPTY_RESPONSE` | 502 |

Dokumen TXT atau tanpa file langsung disimpan tanpa ringkasan. Kesalahan lain (misalnya database) dibalas 500 dengan
pesan umum, dan file yang terunggah ikut dihapus.

---

## B2d. Activity diagram – 6. Lihat ringkasan (`GET /materi/:id`)

```mermaid
flowchart TD
    A(["Mulai: buka kartu materi"]) --> B{"Sudah login?"}
    B -- tidak --> B1["Alihkan ke /login"]
    B -- ya --> C{"Materi ada dan milik pengguna ini?"}
    C -- tidak --> C1["Balas 404: Materi tidak ditemukan"]
    C -- ya --> D["Tampilkan ringkasan dengan warna mata kuliah"]
    D --> E{"Pilihan pengguna?"}
    E -- cetak --> F["Cetak atau simpan sebagai PDF lewat browser"]
    E -- unduh --> G["Unduh dokumen asli, hanya jika pemilik atau admin"]
    E -- kembali --> H(["Ke dashboard"])
```

Materi orang lain dijawab 404, bukan 403, supaya keberadaannya tidak bocor. Berkas di `/uploads` juga dijawab 404 untuk orang lain. Bedanya, admin boleh membuka berkas, tetapi halaman ringkasan hanya untuk pemilik.

---

## B2e. Activity diagram – 8. Moderasi materi (`/admin/materi`)

Hanya admin. Pada materi lama yang belum punya pemilik, admin memilih pengguna sebagai pemiliknya. Aksi pada pengguna
(use case 7) hanya satu langkah dan hasilnya ditampilkan sebagai pesan, sehingga tidak digambar terpisah.

```mermaid
flowchart TD
    A(["Mulai: buka /admin/materi"]) --> B{"Login dan peran admin?"}
    B -- tidak --> B1["Alihkan ke /login atau balas 403"]
    B -- ya --> C["Tampilkan semua materi beserta pemiliknya"]
    C --> D{"Aksi admin?"}
    D -- hapus --> E{"Materi ada?"}
    E -- ya --> E1["Hapus materi, tampilkan pesan Materi dihapus"]
    E -- tidak --> E2["Tampilkan pesan Materi tidak ditemukan"]
    D -- tetapkan pemilik --> F{"Pengguna yang dipilih valid?"}
    F -- ya --> F1["Ubah pemilik, tampilkan pesan sukses"]
    F -- tidak --> F2["Tampilkan pesan Pilih pengguna yang valid"]
    E1 --> G(["Kembali ke daftar materi"])
    E2 --> G
    F1 --> G
    F2 --> G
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
            alt AiError (kode dan status ada di B2c)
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
