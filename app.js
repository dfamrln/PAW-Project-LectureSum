require('dotenv').config();
const express = require('express');
const app = express();
const path = require('path');
const sequelize = require('./config/appConfig');
const logger = require('./middlewares/logger');
const apiRoutes = require('./routes/apiRoutes');
const viewRoutes = require('./routes/viewRoutes');
const securityHeaders = require('./middlewares/securityHeaders');
const errorHandler = require('./middlewares/errorHandler');

app.disable('x-powered-by'); // jangan membocorkan teknologi server
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(securityHeaders);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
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

app.use('/api', apiRoutes);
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