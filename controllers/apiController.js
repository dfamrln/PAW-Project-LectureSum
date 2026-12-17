const fs = require('fs');
const { PDFParse } = require('pdf-parse');
const sequelize = require('../config/appConfig');
const Materi = require('../models/materiModel');
const warnaService = require('../services/warna.service');
const geminiService = require('../services/gemini.service');
const telegramService = require('../services/telegram.service');
const { AiError } = geminiService;
const { formatAiSummary } = require('../utils/helpers');
const { normalizeSearch, buildSearchWhere } = require('../utils/sanitize');
const { milikPengguna } = require('../utils/akses');

const SERVER_ERROR = 'Terjadi kesalahan pada server.';

// File yang baru diunggah dihapus jika materinya gagal disimpan, supaya tidak ada file yatim di public/uploads.
const hapusFileUnggahan = (req) => {
    if (req.file && req.file.path) fs.unlink(req.file.path, () => {});
};

// Kegagalan layanan AI dijawab dengan pesan yang jelas dan aman (tanpa detail penyedia atau kunci API).
const jawabErrorAi = (error, res) => {
    res.status(error.httpStatus).json({ success: false, message: error.publicMessage, code: error.code });
};

// Hanya field ini yang boleh ditulis dari request (whitelist, mencegah mass assignment).
const pickMateriFields = (body = {}) => {
    const data = {};
    ['judul', 'mata_kuliah', 'pertemuan', 'status', 'warna'].forEach((key) => {
        if (body[key] !== undefined) data[key] = body[key];
    });
    return data;
};

// Fungsi untuk mengekstrak teks dari PDF
const extractPDFText = async (filePath) => {
    const data = new Uint8Array(fs.readFileSync(filePath));

    const parser = new PDFParse({ data });

    try {
        const result = await parser.getText();
        return result.text;
    } finally {
        await parser.destroy();
    }
};

// Cek status API
const getStatus = (req, res) => {
    res.json({
        status: "success",
        message: "API berjalan baik."
    });
};

// Mengambil semua materi
const getMateri = async (req, res) => {
    try {
        const q = normalizeSearch(req.query && req.query.q);
        const materi = await Materi.findAll({
            // Hanya materi milik pengguna yang login (pencarian ditambahkan ke kondisi yang sama).
            where: { user_id: req.user.id, ...buildSearchWhere(q) },
            order: [['createdAt', 'DESC']]
        });

        res.json(materi);

    } catch (error) {
        console.error("ERROR GET MATERI:", error);
        res.status(500).json({ error: SERVER_ERROR });
    }
};

// Mengambil materi berdasarkan ID
const getMateriById = async (req, res) => {
    try {
        const materi = await Materi.findByPk(req.params.id);

        // Materi milik orang lain dijawab 404 (sama seperti tidak ada), bukan 403.
        if (!milikPengguna(materi, req.user)) {
            return res.status(404).json({
                message: "Materi tidak ditemukan!"
            });
        }

        res.json(materi);

    } catch (error) {
        console.error("ERROR GET MATERI BY ID:", error);
        res.status(500).json({ error: SERVER_ERROR });
    }
};

// Menambahkan materi baru
const createMateri = async (req, res) => {
    try {
        const data = pickMateriFields(req.body);
        data.user_id = req.user.id; // pemilik selalu pengguna yang login, tidak pernah dari input

        if (req.file) {
            data.file_dokumen = `/uploads/docs/${req.file.filename}`;
            data.nama_file_asli = req.file.originalname;

            // Jika file yang diupload adalah PDF
            if (req.file.mimetype === 'application/pdf') {

                // Ekstrak teks PDF
                const pdfText = await extractPDFText(req.file.path);

                // Batasi teks maksimal 20.000 karakter
                const textToSummarize = pdfText.substring(0, 20000);

                // Buat ringkasan menggunakan Gemini AI
                data.ringkasan = await geminiService.summarizeDocument(
                    textToSummarize
                );
            }
        }

        if (data.warna !== undefined) {
            // Warna dipilih (atau "otomatis" = null): samakan seluruh materi pada mata kuliah ini,
            // dalam satu transaksi supaya tidak ada materi yang tertinggal berbeda warna.
            await sequelize.transaction(async (transaction) => {
                await Materi.create(data, { transaction });
                await warnaService.setWarnaKursus(data.mata_kuliah, data.warna, req.user.id, transaction);
            });
        } else {
            // Tidak memilih warna: ikut warna yang sudah dipakai mata kuliah ini (jika ada).
            const diwarisi = await warnaService.warnaKursus(data.mata_kuliah, req.user.id);
            if (diwarisi) data.warna = diwarisi;
            await Materi.create(data);
        }

        res.status(201).json({
            message: "Materi ditambahkan!"
        });

        // Notifikasi Telegram dikirim setelah materi berhasil disimpan. Tidak ditunggu dan tidak pernah melempar
        // error, jadi kegagalan Telegram tidak mengubah hasil proses ini.
        telegramService.notifMateriBaru({ materi: data, pengguna: req.user, adaRingkasan: Boolean(data.ringkasan) });

    } catch (error) {
        hapusFileUnggahan(req);
        if (error instanceof AiError) return jawabErrorAi(error, res);
        console.error("ERROR SAAT SIMPAN MATERI:", error);

        res.status(500).json({ error: SERVER_ERROR });
    }
};

// Memperbarui materi
const updateMateri = async (req, res) => {
    try {
        const data = pickMateriFields(req.body);

        if (req.file) {
            data.file_dokumen = `/uploads/docs/${req.file.filename}`;
            data.nama_file_asli = req.file.originalname;

            // Jika file baru adalah PDF
            if (req.file.mimetype === 'application/pdf') {

                // Ekstrak teks PDF
                const pdfText = await extractPDFText(req.file.path);

                // Buat ringkasan menggunakan Gemini AI
                data.ringkasan = await geminiService.summarizeDocument(
                    pdfText.substring(0, 20000)
                );
            }
        }

        let updated;
        if (data.warna !== undefined) {
            // Warna diubah: berlaku untuk seluruh materi pada mata kuliah yang sama.
            await sequelize.transaction(async (transaction) => {
                [updated] = await Materi.update(data, { where: { id: req.params.id, user_id: req.user.id }, transaction });
                if (!updated) return;
                let namaKursus = data.mata_kuliah;
                if (namaKursus === undefined) {
                    const materi = await Materi.findByPk(req.params.id, { transaction });
                    namaKursus = materi && materi.mata_kuliah;
                }
                await warnaService.setWarnaKursus(namaKursus, data.warna, req.user.id, transaction);
            });
        } else {
            // Pindah ke mata kuliah lain tanpa memilih warna: ikut warna mata kuliah tujuan.
            if (data.mata_kuliah !== undefined) {
                const diwarisi = await warnaService.warnaKursus(data.mata_kuliah, req.user.id);
                if (diwarisi) data.warna = diwarisi;
            }
            [updated] = await Materi.update(data, {
                where: { id: req.params.id, user_id: req.user.id }
            });
        }

        if (!updated) {
            hapusFileUnggahan(req);
            return res.status(404).json({
                message: "Materi tidak ditemukan!"
            });
        }

        res.json({
            message: "Materi diperbarui!"
        });

    } catch (error) {
        hapusFileUnggahan(req);
        if (error instanceof AiError) return jawabErrorAi(error, res);
        console.error("ERROR SAAT UPDATE MATERI:", error);

        res.status(500).json({ error: SERVER_ERROR });
    }
};

// Menghapus materi
const deleteMateri = async (req, res) => {
    try {
        const deleted = await Materi.destroy({
            where: { id: req.params.id, user_id: req.user.id }
        });

        if (!deleted) {
            return res.status(404).json({
                message: "Materi tidak ditemukan!"
            });
        }

        res.json({
            message: "Materi dihapus!"
        });

    } catch (error) {
        console.error("ERROR DELETE MATERI:", error);

        res.status(500).json({ error: SERVER_ERROR });
    }
};

module.exports = {
    getStatus,
    getMateri,
    getMateriById,
    createMateri,
    updateMateri,
    deleteMateri
};
