// Dengarkan klik pada ikon ekstensi di toolbar, lalu kirim sinyal toggle ke tab aktif
chrome.action.onClicked.addListener((tab) => {
    if (tab && tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: "toggle_widget" }).catch(err => {
            console.log("[Ekstensi Notaris] Gagal mengirim pesan ke content script. Halaman mungkin belum siap atau merupakan halaman internal Chrome:", err.message);
        });
    }
});
