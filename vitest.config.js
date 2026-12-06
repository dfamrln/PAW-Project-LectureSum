// Konfigurasi Vitest (project memakai CommonJS, jadi diekspor sebagai objek biasa)
module.exports = {
    test: {
        environment: 'node',
        include: ['tests/**/*.test.js'],
        setupFiles: ['./tests/setup/test-setup.js'],
        restoreMocks: true,
        // File test berjalan bergantian: beberapa test menulis ke folder upload yang sama.
        fileParallelism: false,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html'],
            reportsDirectory: './coverage',
            include: [
                'app.js',
                'controllers/**/*.js',
                'middlewares/**/*.js',
                'models/**/*.js',
                'routes/**/*.js',
                'services/**/*.js',
                'utils/**/*.js'
            ]
        }
    }
};