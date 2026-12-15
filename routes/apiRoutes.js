const express = require('express');
const router = express.Router();
const apiController = require('../controllers/apiController');
const upload = require('../middlewares/upload');
const validateMateri = require('../middlewares/validateMateri');
const validateIdParam = require('../middlewares/validateId');
const { requireLogin } = require('../middlewares/auth');

// Semua parameter :id divalidasi (bilangan bulat positif) sebelum controller dijalankan.
router.param('id', validateIdParam('json'));

// Data API bersifat pribadi per pengguna, jadi jangan disimpan di cache browser atau proxy.
router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

// Dua rute ini terbuka tanpa login: cek status, dan token CSRF untuk permintaan fetch.
router.get('/status', apiController.getStatus);
router.get('/csrf', (req, res) => res.json({ csrfToken: res.locals.csrfToken }));

// Semua rute materi hanya untuk pengguna yang sudah login.
router.use(requireLogin('json'));
router.get('/materi', apiController.getMateri);
router.get('/materi/:id', apiController.getMateriById);
// Urutan: upload (parsing multipart) -> validasi & sanitasi body -> controller.
router.post('/materi', upload.single('dokumen'), validateMateri(), apiController.createMateri);
router.put('/materi/:id', upload.single('dokumen'), validateMateri({ partial: true }), apiController.updateMateri);
router.delete('/materi/:id', apiController.deleteMateri);

module.exports = router;