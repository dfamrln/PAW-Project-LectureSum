const Materi = require('../models/materiModel');
const { normalizeSearch, buildSearchWhere, isValidId } = require('../utils/sanitize');
const { warnaKelompok } = require('../utils/warna');
const { milikPengguna } = require('../utils/akses');

const renderDashboard = async (req, res) => {
    try {
        // Kata kunci pencarian dinormalisasi lalu dipakai sebagai nilai (bukan potongan SQL).
        const q = normalizeSearch(req.query && req.query.q);
        const daftarMateri = await Materi.findAll({
            // Hanya materi milik pengguna yang login.
            where: { user_id: req.user.id, ...buildSearchWhere(q) },
            order: [['mata_kuliah', 'ASC'], ['pertemuan', 'ASC'], ['createdAt', 'DESC']]
        });

        // Kelompokkan materi berdasarkan nama mata kuliah (tidak membedakan kapital).
        const kelompokMap = new Map();
        daftarMateri.forEach(item => {
            const nama = (item.mata_kuliah || 'Tanpa Mata Kuliah').trim();
            const key = nama.toLocaleLowerCase('id-ID');
            if (!kelompokMap.has(key)) kelompokMap.set(key, { nama, items: [] });
            kelompokMap.get(key).items.push(item);
        });

        res.render('index', {
            title: 'LectureSum - Dashboard',
            materi: daftarMateri,
            q,
            // Tiap kelompok mata kuliah membawa warna kartunya (tersimpan, atau otomatis dari nama).
            kelompokMateri: Array.from(kelompokMap.values()).map(k => ({ ...k, warna: warnaKelompok(k.nama, k.items) }))
        });
    } catch (error) {
        res.status(500).send("Gagal memuat dashboard");
    }
};

const renderForm = async (req, res) => {
    try {
        const id = req.query.id;
        let materiEdit = null;
        if (id !== undefined) {
            if (!isValidId(id)) return res.status(404).send("Materi tidak ditemukan");
            materiEdit = await Materi.findByPk(id);
            if (!milikPengguna(materiEdit, req.user)) return res.status(404).send("Materi tidak ditemukan");
        }
        
        res.render('form', { 
            title: materiEdit ? 'Edit Materi' : 'Tambah Materi', 
            materi: materiEdit 
        });
    } catch (error) {
        res.status(500).send("Gagal memuat form");
    }
};

const renderDetail = async (req, res) => {
    try {
        const materi = await Materi.findByPk(req.params.id);
        if (!milikPengguna(materi, req.user)) return res.status(404).send("Materi tidak ditemukan");
        res.render('detail', { 
            title: `${materi.judul} - Ringkasan LectureSum`, 
            materi,
            // Warna mata kuliah (tersimpan, atau otomatis dari namanya) dipakai untuk label di halaman ringkasan.
            warna: warnaKelompok(materi.mata_kuliah, [materi])
        });
    } catch (error) {
        res.status(500).send("Gagal memuat dokumen ringkasan");
    }
};

module.exports = { renderDashboard, renderForm, renderDetail };