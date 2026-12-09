# Diagram Perilaku (Behavior) – LectureSum

Diagram di bawah ini menggambarkan **perilaku** aplikasi LectureSum: siapa yang memakai sistem, apa alur
tiap proses, urutan pemanggilan antar-komponen, dan perubahan keadaan antarmuka.

Semua diagram mengikuti kode di folder proyek (`app.js`, `routes/`, `middlewares/`, `controllers/`,
`services/`, `utils/`, `models/`, `views/`). Diagram **B5** menggambarkan tes keamanan di `tests/integration/security.test.js`.

| Kode | Jenis | Isi |
|------|-------|-----|
| B1 | Use case | Aktor dan fungsi sistem |
| B2a | Activity | Tambah materi (`POST /api/materi`) |
| B2b | Activity | Dashboard dan pencarian (`GET /`) |
| B2c | Activity | Menentukan warna kartu mata kuliah |
| B3 | Sequence | Tambah materi dari browser sampai database |
| B4 | Sequence | Membuka dashboard dengan kata kunci pencarian |
| B5 | Sequence | Tes keamanan SQL injection dengan Vitest dan Supertest |
| B6 | State | Keadaan form tambah/edit materi |

---

## B1. Use case diagram

Aktor dan fungsi yang tersedia di LectureSum. Layanan AI (Groq) hanya dipanggil saat dokumen PDF diunggah.

```mermaid
flowchart LR
    mhs(["Mahasiswa"])
    dev(["Pengembang / Penguji"])
    ai(["Layanan AI (Groq)"])

    subgraph SISTEM["Sistem LectureSum"]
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
        UCt(["Jalankan tes otomatis"])
    end

    mhs --- UC1
    mhs --- UC4
    mhs --- UC5
    mhs --- UC6
    mhs --- UC7
    mhs --- UC11
    dev --- UCt
    ai --- UCr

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
```

Catatan: ringkasan AI hanya dibuat untuk **PDF**. Dokumen TXT tetap tersimpan, tetapi kartunya menampilkan
"Ringkasan belum ada" dan tidak bisa dibuka halaman ringkasannya.

---

## B2a. Activity diagram – tambah materi (`POST /api/materi`)

Urutan mengikuti `routes/apiRoutes.js`: upload → validasi → controller. Validasi gagal menghapus file yang sudah terunggah.

```mermaid
flowchart TD
    A(["Mulai: POST /api/materi (multipart/form-data)"]) --> B["securityHeaders: nonce CSP dan header keamanan"]
    B --> C["express.json dan urlencoded: batas 100 KB"]
    C --> D{"upload.single: mimetype dan ekstensi cocok PDF atau TXT, ukuran 10 MB atau kurang?"}
    D -- tidak --> E["errorHandler membalas 400 dengan pesan upload"]
    D -- ya --> F["validateMateri: sanitasi teks, cek judul, mata kuliah, pertemuan 1 sampai 100, status, warna"]
    F --> G{"Semua valid dan, untuk PDF, isi file diawali tanda PDF?"}
    G -- tidak --> H["Hapus file yang sudah terunggah, balas 400 beserta daftar errors"]
    G -- ya --> I["createMateri: pickMateriFields hanya mengambil field whitelist"]
    I --> J{"Ada file dokumen?"}
    J -- tidak --> N
    J -- ya --> K["Simpan jalur file dan nama file asli"]
    K --> L{"Jenis file?"}
    L -- TXT --> N
    L -- PDF --> L1["pdf-parse mengambil teks, dipotong 20.000 karakter"]
    L1 --> L2["geminiService.summarizeDocument memanggil Groq"]
    L2 --> L3{"AI berhasil?"}
    L3 -- gagal --> X["Balas 500: Terjadi kesalahan pada server"]
    L3 -- berhasil --> L4["Hasil disimpan sebagai ringkasan"]
    L4 --> N
    N{"Field warna dikirim?"}
    N -- ya --> N1["Transaksi: Materi.create, lalu setWarnaKursus menyamakan warna semua materi pada mata kuliah itu"]
    N -- tidak --> N2["warnaKursus: ikut warna mata kuliah yang sudah ada, lalu Materi.create"]
    N1 --> Z(["Balas 201: Materi ditambahkan"])
    N2 --> Z
```

Kesalahan database di langkah mana pun ditangkap `try/catch` controller dan dibalas 500 dengan pesan umum.
Detail kesalahan hanya masuk log server.

---

## B2b. Activity diagram – dashboard dan pencarian (`GET /`)

Kata kunci pencarian tidak pernah digabung ke string SQL. Nilainya dikirim ke Sequelize sebagai parameter.

```mermaid
flowchart TD
    A(["Mulai: GET / atau GET /?q=kata"]) --> B["securityHeaders membuat nonce CSP"]
    B --> C["normalizeSearch: hanya string, buang karakter kontrol, rapikan spasi, maksimal 100 karakter"]
    C --> D{"Kata kunci kosong?"}
    D -- ya --> E["where tidak dipakai, semua materi diambil"]
    D -- tidak --> F["buildSearchWhere: escapeLike lalu Op.iLike pada judul atau mata kuliah"]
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

## B3. Sequence diagram – tambah materi (browser sampai database)

Alur lengkap saat mahasiswa menyimpan materi baru dengan dokumen PDF.

```mermaid
sequenceDiagram
    autonumber
    actor U as Mahasiswa
    participant B as Browser (form.ejs)
    participant E as Express (securityHeaders, logger)
    participant R as apiRoutes
    participant UP as upload (multer)
    participant V as validateMateri
    participant C as apiController
    participant P as pdf-parse
    participant AI as gemini.service (Groq)
    participant W as warna.service
    participant M as Model Materi (Sequelize)
    participant DB as PostgreSQL

    U->>B: Isi form, pilih PDF, klik Simpan
    B->>E: POST /api/materi (FormData)
    E->>R: lanjut setelah header keamanan dan logger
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
            AI-->>C: ringkasan Markdown
            alt Warna dipilih
                C->>M: transaction: create(data)
                M->>DB: INSERT materi
                C->>W: setWarnaKursus(mata kuliah, warna, transaksi)
                W->>DB: UPDATE warna WHERE lower(mata_kuliah) = nama
            else Warna tidak dipilih
                C->>W: warnaKursus(mata kuliah)
                W->>DB: SELECT warna terbaru milik mata kuliah itu
                W-->>C: warna atau null
                C->>M: create(data)
                M->>DB: INSERT materi
            end
            C-->>B: 201 Materi ditambahkan
            B-->>U: Pindah ke dashboard
        end
    end
```

---

## B4. Sequence diagram – membuka dashboard dengan pencarian

Dashboard dirender di server. Nonce CSP dibuat per permintaan, lalu dipakai oleh skrip dan gaya inline di halaman.

```mermaid
sequenceDiagram
    autonumber
    actor U as Mahasiswa
    participant B as Browser
    participant E as Express (securityHeaders)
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
    E->>R: lanjut
    R->>C: renderDashboard
    C->>S: normalizeSearch(q)
    S-->>C: kata kunci bersih
    C->>S: buildSearchWhere(q)
    S-->>C: where Op.iLike (nilai literal)
    C->>M: findAll(where, order)
    M->>DB: SELECT ... ILIKE parameter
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

Tes memakai `supertest` pada objek `app` tanpa menyalakan server, dan memalsukan `Materi.findAll`, jadi tidak butuh PostgreSQL.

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
    V->>ST: GET /api/materi?q=' OR '1'='1
    ST->>A: request tanpa listen
    A->>MW: securityHeaders, logger, routing
    MW->>C: getMateri
    C->>SP: findAll({ where: Op.or iLike "%payload%" })
    SP-->>C: []
    C-->>ST: 200 []
    ST-->>V: respons
    V->>V: expect(where mengandung payload sebagai teks literal)

    V->>ST: GET /api/materi/1 OR 1=1
    ST->>A: request
    A->>MW: router.param("id") memeriksa angka
    MW-->>ST: 400 ID materi tidak valid
    V->>V: expect(findByPk tidak pernah dipanggil)
    V-->>D: laporan lulus atau gagal
```

---

## B6. State diagram – keadaan form tambah/edit materi

Keadaan antarmuka `views/form.ejs` dari awal sampai materi tersimpan.

```mermaid
stateDiagram-v2
    [*] --> Siap : halaman dibuka
    Siap --> FileDipilih : pilih atau tarik file PDF/TXT
    Siap --> Mengirim : klik Simpan, tanpa file (tombol Menyimpan)
    FileDipilih --> Mengirim : klik Simpan (tombol AI Sedang Meringkas)

    Mengirim --> GagalValidasi : server membalas 400
    Mengirim --> GagalServer : server membalas 500 atau jaringan putus
    Mengirim --> Tersimpan : server membalas 200 atau 201

    GagalValidasi --> Siap : pesan error tampil, tombol aktif lagi
    GagalServer --> Siap : pesan error tampil, tombol aktif lagi
    Tersimpan --> [*] : pindah ke dashboard
```
