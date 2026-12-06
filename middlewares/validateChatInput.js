const validateChatInput = (req, res, next) => {
    const { message } = req.body || {};

    // Harus string: mencegah error saat message berupa angka/array/objek.
    if (typeof message !== 'string' || message.trim() === '') {
        return res.status(400).json({
            success: false,
            message: "Pesan tidak boleh kosong."
        });
    }

    if (message.length > 500) {
        return res.status(400).json({
            success: false,
            message: "Pesan terlalu panjang. Maksimal 500 karakter."
        });
    }

    next();
};

module.exports = validateChatInput;
