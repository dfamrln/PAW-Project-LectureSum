const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../public/uploads/docs');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Whitelist: mimetype -> satu-satunya ekstensi yang diizinkan.
const ALLOWED = {
    'application/pdf': '.pdf',
    'text/plain': '.txt'
};
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const uploadError = (message) => {
    const err = new Error(message);
    err.isUploadError = true;
    return err;
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        // Ekstensi diambil dari whitelist (bukan dari nama file kiriman klien),
        // sehingga file .html/.svg/.js tidak pernah tersimpan dengan ekstensi aslinya.
        cb(null, 'dokumen-' + uniqueSuffix + ALLOWED[file.mimetype]);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter: (req, file, cb) => {
        const expectedExt = ALLOWED[file.mimetype];
        const actualExt = path.extname(file.originalname || '').toLowerCase();
        // Mimetype dan ekstensi nama file harus cocok dan sama-sama ada di whitelist.
        if (expectedExt && actualExt === expectedExt) {
            cb(null, true);
        } else {
            cb(uploadError('Format tidak didukung. Harap unggah dokumen PDF atau TXT!'), false);
        }
    }
});

module.exports = upload;
module.exports.MAX_FILE_SIZE = MAX_FILE_SIZE;
