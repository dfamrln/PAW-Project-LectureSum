// services/telegram.service.js
// Klien Telegram Bot API dan pembentuk pesan notifikasi. Dipakai bersama oleh controller (notifikasi otomatis)
// dan bot (balasan command), jadi cara mengirim pesan hanya ada di satu tempat (DRY).
//
// Prinsip: kegagalan Telegram TIDAK BOLEH menggagalkan proses bisnis aplikasi. Karena itu fungsi notif*
// tidak pernah melempar error: hasilnya {ok:false, reason} dan hanya dicatat di log server (tanpa token).

const BATAS_PESAN = 4000; // batas Telegram 4096 karakter per pesan
const TIMEOUT_KIRIM_MS = 10000;

class TelegramError extends Error {
    constructor(code, message, status) {
        super(message);
        this.name = 'TelegramError';
        this.code = code;
        this.status = status;
    }
}

// Env dibaca saat dipakai (bukan saat file dimuat) supaya app tetap bisa jalan tanpa konfigurasi Telegram.
const ambilKonfigurasi = () => ({
    token: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: (process.env.TELEGRAM_CHAT_ID || '').trim(),
    baseUrl: (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').trim().replace(/\/+$/, '')
});

const terkonfigurasi = () => {
    const { token, chatId } = ambilKonfigurasi();
    return Boolean(token && chatId);
};

// Token ada di URL Telegram, jadi tidak boleh ikut tercetak di log atau pesan error.
const sembunyikanToken = (teks, token) => {
    const s = String(teks || '');
    return token ? s.split(token).join('[token]') : s;
};

// Teks dari pengguna dibersihkan dari karakter kontrol dan dipotong, supaya pesan tetap rapi dan tidak terlalu panjang.
const bersihkan = (nilai, maks = 200) => {
    const s = String(nilai === null || nilai === undefined ? '' : nilai).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    return s.length > maks ? `${s.slice(0, maks - 1)}…` : s;
};

// Satu pintu ke Telegram Bot API. Melempar TelegramError dengan kode yang jelas.
const panggilApi = async (metode, payload = {}, { timeoutMs = TIMEOUT_KIRIM_MS, signal } = {}) => {
    const { token, baseUrl } = ambilKonfigurasi();
    if (!token) throw new TelegramError('TELEGRAM_NOT_CONFIGURED', 'TELEGRAM_BOT_TOKEN belum diisi.');

    const sinyal = [AbortSignal.timeout(timeoutMs)];
    if (signal) sinyal.push(signal);

    let respons;
    try {
        respons = await fetch(`${baseUrl}/bot${token}/${metode}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.any(sinyal)
        });
    } catch (error) {
        if (signal && signal.aborted) throw new TelegramError('TELEGRAM_ABORTED', 'Permintaan dibatalkan.');
        if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
            throw new TelegramError('TELEGRAM_TIMEOUT', 'Telegram terlalu lama menjawab.');
        }
        throw new TelegramError('TELEGRAM_UNAVAILABLE', sembunyikanToken(`Telegram tidak dapat dihubungi: ${error && error.message}`, token));
    }

    let badan = null;
    try { badan = await respons.json(); } catch (_) { /* badan bukan JSON */ }

    if (!respons.ok || !badan || badan.ok !== true) {
        const status = (badan && badan.error_code) || respons.status;
        const deskripsi = sembunyikanToken((badan && badan.description) || `HTTP ${respons.status}`, token);
        // Telegram menjawab 401 untuk token yang dicabut dan 404 untuk token yang salah format atau tidak dikenal.
        // Keduanya berarti token tidak berlaku, jadi dipetakan ke kode yang sama.
        const kode = status === 409 ? 'TELEGRAM_CONFLICT' : (status === 401 || status === 404) ? 'TELEGRAM_AUTH' : 'TELEGRAM_API';
        throw new TelegramError(kode, deskripsi, status);
    }
    return badan.result;
};

const kirimPesan = (chatId, teks, opsi) =>
    panggilApi('sendMessage', { chat_id: chatId, text: String(teks).slice(0, BATAS_PESAN), disable_web_page_preview: true }, opsi);

// Kirim ke admin (TELEGRAM_CHAT_ID). Tidak pernah melempar error.
const kirimKeAdmin = async (teks) => {
    try {
        if (!terkonfigurasi()) return { ok: false, reason: 'TELEGRAM_NOT_CONFIGURED' };
        await kirimPesan(ambilKonfigurasi().chatId, teks);
        return { ok: true };
    } catch (error) {
        const kode = (error && error.code) || 'TELEGRAM_ERROR';
        console.error(`[Telegram] Notifikasi gagal dikirim (${kode}). Proses aplikasi tetap berjalan.`);
        return { ok: false, reason: kode };
    }
};

const waktuSekarang = () => new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });

// ---- Pembentuk pesan (murni, mudah diuji) ----

const pesanMateriBaru = ({ materi, pengguna, adaRingkasan }) => {
    const jenisDokumen = materi.file_dokumen
        ? (/\.pdf$/i.test(materi.file_dokumen) ? 'PDF' : 'TXT')
        : 'Tanpa dokumen';
    return [
        'MATERI BARU',
        '',
        `Pengguna: ${bersihkan(pengguna && pengguna.nama, 80)} (${bersihkan(pengguna && pengguna.email, 120)})`,
        `Judul: ${bersihkan(materi.judul, 150)}`,
        `Mata kuliah: ${bersihkan(materi.mata_kuliah, 100)}`,
        `Pertemuan: ${bersihkan(materi.pertemuan, 10)}`,
        `Status belajar: ${bersihkan(materi.status || 'Belum dipelajari', 30)}`,
        `Dokumen: ${jenisDokumen}`,
        `Ringkasan AI: ${adaRingkasan ? 'Ada' : 'Tidak ada'}`,
        `Waktu: ${waktuSekarang()} WIB`,
        '',
        'Status: Berhasil disimpan'
    ].join('\n');
};

const pesanPenggunaBaru = (pengguna) => [
    'PENDAFTARAN BARU',
    '',
    `Nama: ${bersihkan(pengguna.nama, 80)}`,
    `Email: ${bersihkan(pengguna.email, 120)}`,
    `Peran: ${bersihkan(pengguna.role || 'mahasiswa', 20)}`,
    `Waktu: ${waktuSekarang()} WIB`,
    '',
    'Status: Akun berhasil dibuat'
].join('\n');

// ---- Notifikasi proses bisnis. Dipanggil SETELAH proses berhasil. Tidak pernah melempar error. ----

const notifMateriBaru = async (data) => {
    try { return await kirimKeAdmin(pesanMateriBaru(data)); } catch (_) { return { ok: false, reason: 'TELEGRAM_ERROR' }; }
};

const notifPenggunaBaru = async (pengguna) => {
    try { return await kirimKeAdmin(pesanPenggunaBaru(pengguna)); } catch (_) { return { ok: false, reason: 'TELEGRAM_ERROR' }; }
};

module.exports = {
    TelegramError,
    BATAS_PESAN,
    ambilKonfigurasi,
    terkonfigurasi,
    sembunyikanToken,
    bersihkan,
    panggilApi,
    kirimPesan,
    kirimKeAdmin,
    pesanMateriBaru,
    pesanPenggunaBaru,
    notifMateriBaru,
    notifPenggunaBaru
};
