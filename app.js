require('dotenv').config();
const express = require('express');
const app = express();
const path = require('path');
const sequelize = require('./config/appConfig');
const logger = require('./middlewares/logger');
const apiRoutes = require('./routes/apiRoutes');
const viewRoutes = require('./routes/viewRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const securityHeaders = require('./middlewares/securityHeaders');
const errorHandler = require('./middlewares/errorHandler');
const createSession = require('./middlewares/session');
const { loadUser, requireLogin } = require('./middlewares/auth');
const { attachCsrf, csrfProtect } = require('./middlewares/csrf');
const uploadAccess = require('./middlewares/uploadAccess');

app.disable('x-powered-by'); // jangan membocorkan teknologi server
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(securityHeaders);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
const sessionMiddleware = createSession();

// Dokumen unggahan hanya untuk pemilik materinya (atau admin), jadi dicek sebelum file statis disajikan.
app.use('/uploads', sessionMiddleware, loadUser, requireLogin('text'), uploadAccess);

app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
        // Pertahanan berlapis: file di folder upload selain PDF/TXT (mis. sisa unggahan lama
        // berekstensi .html) dipaksa menjadi unduhan, bukan dirender browser.
        if (filePath.includes(`${path.sep}uploads${path.sep}`) && !/\.(pdf|txt)$/i.test(filePath)) {
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('Content-Disposition', 'attachment');
        }
    }
}));
app.use(logger);

// Semua halaman dan API di bawah ini memakai sesi login. Urutannya: sesi -> pengguna -> token CSRF -> pemeriksaan CSRF.
app.use(sessionMiddleware, loadUser, attachCsrf, csrfProtect);

app.use('/api', apiRoutes);
app.use('/', authRoutes);
app.use('/admin', adminRoutes);
app.use('/', viewRoutes);
app.use(errorHandler);

const PORT = process.env.PORT || 5173;

// app diekspor agar bisa diuji dengan supertest tanpa menyalakan server/database.
module.exports = app;

// Server hanya dijalankan saat file ini dieksekusi langsung (npm start / npm run dev).
if (require.main === module) {
    sequelize.sync({ alter: true })
        .then(() => {
            console.log('Database PostgreSQL terhubung.');
            app.listen(PORT, () => console.log(`Server aktif di http://localhost:${PORT}`));
        })
        .catch(err => console.error('Koneksi gagal:', err));
}