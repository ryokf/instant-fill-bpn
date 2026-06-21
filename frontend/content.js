let lastFocusedElement = null;

// Pantau setiap kali kursor berpindah
document.addEventListener('focusin', (e) => {
    console.log("[Ekstensi Notaris] Fokus terdeteksi pada elemen:", e.target.tagName);

    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        lastFocusedElement = e.target;
        console.log("[Ekstensi Notaris] Kolom siap menerima data:", lastFocusedElement);
    }
});

// Terima pesan dari popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log("[Ekstensi Notaris] Pesan diterima dari popup:", request);

    if (request.action === "inject_teks") {
        if (lastFocusedElement) {
            lastFocusedElement.value = request.data;

            // Trigger event
            lastFocusedElement.dispatchEvent(new Event('input', { bubbles: true }));
            lastFocusedElement.dispatchEvent(new Event('change', { bubbles: true }));

            console.log("[Ekstensi Notaris] ✅ SUKSES: Data disuntikkan!");
        } else {
            console.warn("[Ekstensi Notaris] ❌ GAGAL: Belum ada kolom yang diklik.");
            alert("Silakan klik salah satu kolom di halaman web terlebih dahulu!");
        }
    }
});