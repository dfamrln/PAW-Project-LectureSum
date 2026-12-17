// services/statistik.service.js
// Angka-angka ringkasan aplikasi. Dipakai bersama oleh dashboard admin (web) dan bot Telegram (/statistik),
// supaya kedua tampilan selalu menghitung dengan aturan yang sama (DRY).
const { fn, col } = require('sequelize');
const User = require('../models/userModel');
const Materi = require('../models/materiModel');

// Statistik per pengguna: jumlah materi dan jumlah ringkasan AI (kolom ringkasan yang terisi).
const ambilStatistik = async () => {
    const baris = await Materi.findAll({
        attributes: ['user_id', [fn('COUNT', col('id')), 'materi'], [fn('COUNT', col('ringkasan')), 'ringkasan']],
        group: ['user_id'],
        raw: true
    });
    const perPengguna = new Map();
    let totalMateri = 0;
    let totalRingkasan = 0;
    let tanpaPemilik = 0;
    baris.forEach((b) => {
        const materi = Number(b.materi);
        const ringkasan = Number(b.ringkasan);
        totalMateri += materi;
        totalRingkasan += ringkasan;
        if (b.user_id === null) tanpaPemilik += materi;
        else perPengguna.set(b.user_id, { materi, ringkasan });
    });
    return { perPengguna, totalMateri, totalRingkasan, tanpaPemilik };
};

// Menyusun angka ringkasan dari daftar pengguna (cukup kolom role dan aktif) dan hasil ambilStatistik.
const susunRingkasan = (users, statistik) => ({
    pengguna: users.length,
    admin: users.filter((u) => u.role === 'admin').length,
    nonaktif: users.filter((u) => !u.aktif).length,
    materi: statistik.totalMateri,
    ringkasan: statistik.totalRingkasan,
    tanpaPemilik: statistik.tanpaPemilik
});

// Ringkasan lengkap untuk bot.
const ambilRingkasan = async () => {
    const [users, statistik] = await Promise.all([
        User.findAll({ attributes: ['role', 'aktif'] }),
        ambilStatistik()
    ]);
    return susunRingkasan(users, statistik);
};

// Materi terbaru beserta nama pemiliknya.
const materiTerbaru = (batas = 5) => Materi.findAll({
    include: [{ model: User, as: 'pemilik', attributes: ['id', 'nama'] }],
    order: [['createdAt', 'DESC']],
    limit: batas
});

module.exports = { ambilStatistik, susunRingkasan, ambilRingkasan, materiTerbaru };
