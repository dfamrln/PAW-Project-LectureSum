const multer = require('multer');

// Penangan error global: pesan internal (stack trace, error database) hanya masuk log server,
// klien hanya menerima pesan umum.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);

    let status = 500;
    let message = 'Terjadi kesalahan pada server.';

    if (err instanceof multer.MulterError) {
        status = 400;
        message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran file terlalu besar. Maksimal 10 MB.'
            : 'Upload file tidak valid.';
    } else if (err && err.isUploadError) {
        status = 400;
        message = err.message;
    } else if (err && err.type === 'entity.parse.failed') {
        status = 400;
        message = 'Format JSON tidak valid.';
    } else if (err && err.type === 'entity.too.large') {
        status = 413;
        message = 'Data yang dikirim terlalu besar.';
    }

    if (status === 500) console.error('UNHANDLED ERROR:', err);

    if (req.originalUrl.startsWith('/api')) {
        return res.status(status).json({ success: false, message });
    }
    return res.status(status).type('text/plain').send(message);
};

module.exports = errorHandler;
