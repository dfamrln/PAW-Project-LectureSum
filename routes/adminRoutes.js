const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const validateIdParam = require('../middlewares/validateId');
const { requireLogin, requireAdmin } = require('../middlewares/auth');

router.param('id', validateIdParam('text'));

// Setiap rute admin: harus login, lalu harus berperan admin (diperiksa di server).
router.use(requireLogin('redirect'), requireAdmin);

router.get('/', adminController.renderDashboard);
router.get('/materi', adminController.renderMateri);
router.post('/pengguna/:id/aktif', adminController.setAktif);
router.post('/pengguna/:id/role', adminController.setRole);
router.post('/materi/:id/hapus', adminController.hapusMateri);
router.post('/materi/:id/pemilik', adminController.setPemilik);

module.exports = router;
