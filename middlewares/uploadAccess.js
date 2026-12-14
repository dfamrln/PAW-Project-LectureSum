const Materi = require('../models/materiModel');

const POLA_FILE = /^\/docs\/(dokumen-[\w-]+\.(?:pdf|txt))$/;

// Dokumen unggahan hanya boleh dibuka pemilik materinya (atau admin). Dipasang pada /uploads
// setelah requireLogin. Selain itu dijawab 404 agar keberadaan file orang lain tidak terbongkar.
const uploadAccess = async (req, res, next) => {
    const cocok = POLA_FILE.exec(req.path);
    if (!cocok) return res.status(404).type('text/plain').send('File tidak ditemukan.');

    const materi = await Materi.findOne({
        where: { file_dokumen: `/uploads/docs/${cocok[1]}` },
        attributes: ['id', 'user_id']
    });
    if (materi && (req.user.role === 'admin' || materi.user_id === req.user.id)) return next();
    return res.status(404).type('text/plain').send('File tidak ditemukan.');
};

module.exports = uploadAccess;
