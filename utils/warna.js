// utils/warna.js
// Daftar warna kartu mata kuliah + pemilihan warna otomatis (fungsi murni, tanpa database).

// Kunci warna yang boleh disimpan di database. "arang" adalah warna gelap, hanya dipilih manual.
const WARNA_VALID = ['biru', 'kuning', 'jingga', 'hijau', 'merah-muda', 'ungu', 'arang'];

// Warna otomatis hanya memakai 6 warna cerah pertama.
const WARNA_OTOMATIS = WARNA_VALID.slice(0, 6);

// Kunci nama mata kuliah: tidak membedakan kapital dan spasi berlebih di tepi.
const kunciKursus = (nama) => String(nama || '').trim().toLowerCase();

// Hash sederhana (djb2) supaya nama yang sama selalu menghasilkan warna yang sama.
const warnaOtomatis = (nama) => {
    const kunci = kunciKursus(nama);
    let hash = 5381;
    for (let i = 0; i < kunci.length; i += 1) {
        hash = ((hash << 5) + hash + kunci.charCodeAt(i)) >>> 0;
    }
    return WARNA_OTOMATIS[hash % WARNA_OTOMATIS.length];
};

// Warna sebuah kelompok mata kuliah: warna yang tersimpan (jika valid), kalau tidak hitung otomatis.
const warnaKelompok = (nama, items = []) => {
    const tersimpan = items.map((item) => item && item.warna).find((w) => WARNA_VALID.includes(w));
    return tersimpan || warnaOtomatis(nama);
};

module.exports = { WARNA_VALID, WARNA_OTOMATIS, kunciKursus, warnaOtomatis, warnaKelompok };
