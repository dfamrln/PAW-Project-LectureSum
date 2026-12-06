const { isValidId } = require('../utils/sanitize');

// Dipakai dengan router.param('id', validateIdParam('json' | 'text')).
// ID yang bukan bilangan bulat positif tidak mungkin ada di database,
// jadi ditolak lebih awal sebelum menyentuh query.
const validateIdParam = (mode = 'json') => (req, res, next, value) => {
    if (isValidId(value)) return next();
    if (mode === 'json') {
        return res.status(400).json({ success: false, message: 'ID materi tidak valid.' });
    }
    return res.status(404).send('Materi tidak ditemukan');
};

module.exports = validateIdParam;
