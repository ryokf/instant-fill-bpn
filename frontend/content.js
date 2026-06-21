let lastFocusedElement = null;
let widgetContainer = null;

// Pantau setiap kali kursor berpindah ke kolom input/textarea
document.addEventListener('focusin', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        lastFocusedElement = e.target;
        console.log("[Ekstensi Notaris] Kolom siap menerima data:", lastFocusedElement);
    }
});

// Fungsi untuk menyuntikkan teks ke input aktif
function injectTeksKeForm(data) {
    if (lastFocusedElement) {
        lastFocusedElement.value = data;

        // Trigger events agar framework modern (React/Vue/Angular) tahu nilai berubah
        lastFocusedElement.dispatchEvent(new Event('input', { bubbles: true }));
        lastFocusedElement.dispatchEvent(new Event('change', { bubbles: true }));

        console.log("[Ekstensi Notaris] ✅ SUKSES: Data disuntikkan!");
    } else {
        console.warn("[Ekstensi Notaris] ❌ GAGAL: Belum ada kolom yang diklik.");
        alert("Silakan klik salah satu kolom (input) di halaman web terlebih dahulu!");
    }
}

// Dengarkan pesan postMessage dari iframe widget
window.addEventListener('message', (event) => {
    // Pastikan pesan datang dari ekstensi kita
    if (event.data && event.data.action === "inject_teks") {
        injectTeksKeForm(event.data.data);
    }
});

// Dengarkan pesan dari background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "toggle_widget") {
        toggleWidget();
    } else if (request.action === "inject_teks") {
        injectTeksKeForm(request.data);
    }
});

// Fungsi untuk membuat & mengelola widget mengambang
function createWidget() {
    if (widgetContainer) return;

    // 1. Buat Container Utama
    widgetContainer = document.createElement('div');
    widgetContainer.id = 'notaris-ai-widget-container';
    widgetContainer.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        width: 350px;
        height: 600px;
        max-height: calc(100vh - 40px);
        background: #ffffff;
        border: 1px solid #dee2e6;
        border-radius: 12px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.15);
        z-index: 2147483647; /* Berada paling depan */
        display: flex;
        flex-direction: column;
        overflow: hidden;
        transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease;
        transform: translateX(120%);
        opacity: 0;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;

    // 2. Buat Header Widget
    const header = document.createElement('div');
    header.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        background: #f8f9fa;
        border-bottom: 1px solid #e9ecef;
        user-select: none;
    `;

    const title = document.createElement('span');
    title.textContent = 'Ekstraktor Notaris AI';
    title.style.cssText = `
        font-weight: bold;
        font-size: 14px;
        color: #212529;
    `;

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
        background: none;
        border: none;
        font-size: 16px;
        cursor: pointer;
        color: #adb5bd;
        padding: 0 4px;
        line-height: 1;
        transition: color 0.15s ease;
    `;
    closeBtn.addEventListener('mouseenter', () => closeBtn.style.color = '#495057');
    closeBtn.addEventListener('mouseleave', () => closeBtn.style.color = '#adb5bd');
    closeBtn.addEventListener('click', toggleWidget);

    header.appendChild(title);
    header.appendChild(closeBtn);

    // 3. Buat Iframe yang memuat HTML ekstensi
    const iframe = document.createElement('iframe');
    iframe.src = chrome.runtime.getURL('sidepanel.html');
    iframe.style.cssText = `
        flex-grow: 1;
        border: none;
        width: 100%;
        height: 100%;
    `;

    widgetContainer.appendChild(header);
    widgetContainer.appendChild(iframe);
    document.body.appendChild(widgetContainer);
}

function toggleWidget() {
    createWidget();
    
    // Gunakan setTimeout agar efek transisi CSS berjalan lancar setelah penambahan ke DOM
    setTimeout(() => {
        if (widgetContainer.style.opacity === '1') {
            widgetContainer.style.transform = 'translateX(120%)';
            widgetContainer.style.opacity = '0';
            // Hindari memblokir klik saat disembunyikan
            setTimeout(() => {
                if (widgetContainer.style.opacity === '0') {
                    widgetContainer.style.display = 'none';
                }
            }, 300);
        } else {
            widgetContainer.style.display = 'flex';
            // Force reflow
            widgetContainer.offsetHeight;
            widgetContainer.style.transform = 'translateX(0)';
            widgetContainer.style.opacity = '1';
        }
    }, 10);
}