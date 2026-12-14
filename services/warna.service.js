// services/warna.service.js
// Warna kartu melekat pada MATA KULIAH: semua materi dengan nama mata kuliah yang sama
// (tanpa membedakan kapital) memakai warna yang sama.
const { Op, fn, col, where } = require('sequelize');
const Materi = require('../models/materiModel');
const { WARNA_VALID, kunciKursus } = require('../utils/warna');

// Kondisi "mata kuliah sama, milik pengguna yang sama". Warna hanya berlaku di antara materi satu pengguna.
// Nilai dikirim sebagai parameter (bukan digabung ke string SQL).
const mataKuliahSama = (nama, userId) => ({
    [Op.and]: [where(fn('lower', col('mata_kuliah')), kunciKursus(nama)), { user_id: userId }]
});

// Warna yang sudah dipakai mata kuliah ini milik pengguna tersebut (null jika belum ada / masih otomatis).
const warnaKursus = async (nama, userId) => {
    if (!kunciKursus(nama)) return null;
    const baris = await Materi.findOne({
        where: { [Op.and]: [mataKuliahSama(nama, userId), { warna: { [Op.ne]: null } }] },
        attributes: ['warna'],
        order: [['updatedAt', 'DESC']]
    });
    return baris && WARNA_VALID.includes(baris.warna) ? baris.warna : null;
};

// Menyamakan warna seluruh materi pada mata kuliah ini. warna null = kembali ke otomatis.
const setWarnaKursus = async (nama, warna, userId, transaction) => {
    if (!kunciKursus(nama)) return;
    await Materi.update({ warna: warna || null }, { where: mataKuliahSama(nama, userId), transaction });
};

module.exports = { warnaKursus, setWarnaKursus };
