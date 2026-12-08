// Tema terang/gelap.
// Skrip ini dimuat tanpa `defer` di <head> supaya tema yang tersimpan (atau preferensi sistem)
// dipasang sebelum halaman digambar, sehingga tidak ada kilatan tema terang saat memuat ulang.
(() => {
    const root = document.documentElement;
    const storageKey = 'lecturesum-color-mode';

    const readSaved = () => {
        try { return localStorage.getItem(storageKey); } catch (_) { return null; }
    };
    const systemPrefersDark = () =>
        typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

    // Ikon matahari/bulan diganti lewat CSS (html[data-theme]), bukan lewat atribut `hidden`,
    // karena `hidden` tidak berlaku pada elemen <svg>.
    function applyMode(mode, save) {
        const isDark = mode === 'dark';
        root.dataset.theme = isDark ? 'dark' : 'light';

        const toggle = document.getElementById('themeToggle');
        if (toggle) {
            toggle.setAttribute('aria-checked', String(isDark));
            toggle.setAttribute('aria-label', isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
            toggle.title = isDark ? 'Tema gelap aktif. Klik untuk tema terang.' : 'Tema terang aktif. Klik untuk tema gelap.';
        }
        if (save) {
            try { localStorage.setItem(storageKey, root.dataset.theme); } catch (_) { /* penyimpanan tidak tersedia */ }
        }
    }

    const saved = readSaved();
    applyMode(saved === 'dark' || saved === 'light' ? saved : (systemPrefersDark() ? 'dark' : 'light'), false);

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('themeToggle');
        applyMode(root.dataset.theme, false); // sinkronkan atribut tombol setelah DOM siap
        if (toggle) {
            toggle.addEventListener('click', () => applyMode(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
        }
    });
})();
