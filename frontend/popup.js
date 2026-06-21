// ===== MUAT DATA TERSIMPAN SAAT POPUP DIBUKA =====
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['extractedData', 'extractedFileName'], (result) => {
        if (result.extractedData) {
            const hasilContainer = document.getElementById('hasil-container');
            const statusDiv = document.getElementById('status');
            const btnHapus = document.getElementById('btn-hapus');
            const infoFile = document.getElementById('info-file');

            statusDiv.textContent = "✅ Data dimuat dari penyimpanan. Klik untuk mengisi form.";
            statusDiv.style.color = "green";

            if (result.extractedFileName) {
                infoFile.textContent = `📄 ${result.extractedFileName}`;
                infoFile.style.display = 'block';
            }

            renderDataKeUI(result.extractedData, hasilContainer);
            btnHapus.style.display = 'block';
        }
    });

    // Setup tombol toggle log
    const btnToggleLog = document.getElementById('btn-toggle-log');
    const logPanel = document.getElementById('log-panel');
    const btnClearLog = document.getElementById('btn-clear-log');

    if (btnToggleLog) {
        btnToggleLog.addEventListener('click', () => {
            const isVisible = logPanel.style.display === 'block';
            logPanel.style.display = isVisible ? 'none' : 'block';
            btnToggleLog.textContent = isVisible ? '📋 Tampilkan Log Proses' : '📋 Sembunyikan Log Proses';
            btnToggleLog.classList.toggle('active', !isVisible);
        });
    }

    if (btnClearLog) {
        btnClearLog.addEventListener('click', () => {
            const logContent = document.getElementById('log-content');
            const thinkingContent = document.getElementById('thinking-content');
            const thinkingPanel = document.getElementById('thinking-panel');
            if (logContent) logContent.innerHTML = '';
            if (thinkingContent) thinkingContent.textContent = '';
            if (thinkingPanel) thinkingPanel.style.display = 'none';
        });
    }
});

// ===== FUNGSI LOG =====
function tambahLog(message, tipe = 'log') {
    const logContent = document.getElementById('log-content');
    if (!logContent) return;

    const entry = document.createElement('div');
    entry.className = 'log-entry';

    // Tentukan kelas warna berdasarkan tipe
    if (tipe === 'error') entry.classList.add('error');
    else if (tipe === 'warning') entry.classList.add('warning');
    else if (message.startsWith('✅') || tipe === 'done') entry.classList.add('success');

    // Timestamp
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    entry.innerHTML = `<span class="timestamp">[${ts}]</span>${message}`;

    logContent.appendChild(entry);
    logContent.scrollTop = logContent.scrollHeight;
}

// ===== TOMBOL EKSTRAK (Sekarang menggunakan SSE Streaming) =====
document.getElementById('btn-proses').addEventListener('click', async () => {
    const fileInput = document.getElementById('pdf-upload');
    const statusDiv = document.getElementById('status');
    const hasilContainer = document.getElementById('hasil-container');
    const btnProses = document.getElementById('btn-proses');
    const btnHapus = document.getElementById('btn-hapus');
    const infoFile = document.getElementById('info-file');
    const btnToggleLog = document.getElementById('btn-toggle-log');
    const logPanel = document.getElementById('log-panel');
    const logContent = document.getElementById('log-content');
    const thinkingContent = document.getElementById('thinking-content');
    const thinkingPanel = document.getElementById('thinking-panel');
    const thinkingStatus = document.getElementById('thinking-status');

    if (fileInput.files.length === 0) {
        statusDiv.textContent = "❌ Harap pilih file PDF terlebih dahulu.";
        statusDiv.style.color = "red";
        return;
    }

    const file = fileInput.files[0];
    const formData = new FormData();
    formData.append('file', file);

    // Reset UI
    btnProses.disabled = true;
    statusDiv.innerHTML = '<span class="spinner"></span> Sedang mengekstrak data... (Mohon tunggu)';
    statusDiv.style.color = "#007bff";
    hasilContainer.innerHTML = '';
    btnHapus.style.display = 'none';
    infoFile.style.display = 'none';

    // Tampilkan & buka panel log secara otomatis
    if (btnToggleLog) {
        btnToggleLog.style.display = 'block';
        btnToggleLog.textContent = '📋 Sembunyikan Log Proses';
        btnToggleLog.classList.add('active');
    }
    if (logPanel) logPanel.style.display = 'block';
    if (logContent) logContent.innerHTML = '';
    if (thinkingContent) thinkingContent.textContent = '';
    if (thinkingPanel) thinkingPanel.style.display = 'none';

    tambahLog(`🚀 Memulai ekstraksi untuk: ${file.name}`);

    try {
        const response = await fetch('http://127.0.0.1:8000/api/extract-stream', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) throw new Error("Gagal mengekstrak dokumen dari server.");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            // Parse SSE events dari buffer
            const lines = buffer.split('\n');
            buffer = lines.pop(); // Simpan sisa yang belum lengkap

            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;

                try {
                    const jsonStr = line.slice(6); // Hapus "data: "
                    const event = JSON.parse(jsonStr);

                    if (event.type === 'log' || event.type === 'error' || event.type === 'warning' || event.type === 'done') {
                        tambahLog(event.message, event.type);

                        // Update status bar untuk event penting
                        if (event.type === 'error') {
                            statusDiv.textContent = `❌ ${event.message}`;
                            statusDiv.style.color = "red";
                        }
                    } else if (event.type === 'thinking_start') {
                        // Tampilkan panel thinking Ollama
                        if (thinkingPanel) thinkingPanel.style.display = 'block';
                        if (thinkingStatus) thinkingStatus.innerHTML = '<span class="spinner"></span> Berpikir...';
                        tambahLog(event.message, 'log');
                    } else if (event.type === 'thinking') {
                        // Append token ke panel thinking secara real-time
                        if (thinkingContent) {
                            thinkingContent.textContent += event.token;
                            thinkingContent.scrollTop = thinkingContent.scrollHeight;
                        }
                    } else if (event.type === 'thinking_end') {
                        if (thinkingStatus) thinkingStatus.textContent = '✅ Selesai';
                        tambahLog(event.message, 'log');
                    } else if (event.type === 'result') {
                        // Data akhir diterima!
                        const dataJson = event.data;

                        // Simpan ke chrome.storage.local agar persisten
                        chrome.storage.local.set({
                            extractedData: dataJson,
                            extractedFileName: file.name,
                            extractedAt: new Date().toISOString()
                        });

                        statusDiv.textContent = "✅ Ekstraksi Selesai! Klik data untuk mengisi form.";
                        statusDiv.style.color = "green";

                        infoFile.textContent = `📄 ${file.name}`;
                        infoFile.style.display = 'block';

                        renderDataKeUI(dataJson, hasilContainer);
                        btnHapus.style.display = 'block';

                        tambahLog("🎉 Data berhasil diekstrak dan siap digunakan!", "done");
                    }
                } catch (parseErr) {
                    // Abaikan baris yang bukan JSON valid
                }
            }
        }

    } catch (error) {
        statusDiv.textContent = `❌ Error: ${error.message}`;
        statusDiv.style.color = "red";
        tambahLog(`❌ Error: ${error.message}`, 'error');
    } finally {
        btnProses.disabled = false;
    }
});

// ===== TOMBOL HAPUS DATA =====
document.getElementById('btn-hapus').addEventListener('click', () => {
    if (confirm('Yakin ingin menghapus data hasil ekstraksi?')) {
        chrome.storage.local.remove(['extractedData', 'extractedFileName', 'extractedAt'], () => {
            document.getElementById('hasil-container').innerHTML = '';
            document.getElementById('status').textContent = '🗑️ Data berhasil dihapus.';
            document.getElementById('status').style.color = '#666';
            document.getElementById('btn-hapus').style.display = 'none';
            document.getElementById('info-file').style.display = 'none';
        });
    }
});

// ===== Fungsi untuk mengirim teks ke halaman web =====
async function kirimDataKeForm(teksData) {
    // 1. Kirim via postMessage ke halaman induk (jika berjalan di dalam iframe)
    window.parent.postMessage({ action: "inject_teks", data: teksData }, "*");

    // 2. Kirim via chrome runtime message (sebagai fallback untuk popup biasa)
    try {
        let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
            chrome.tabs.sendMessage(tab.id, { action: "inject_teks", data: teksData });
        }
    } catch (e) {
        // Abaikan jika dijalankan di dalam iframe tanpa tab API permission yang cukup
    }
}

// ===== Fungsi pintar untuk membongkar JSON bersarang secara rekursif =====
function renderDataKeUI(dataJson, container) {
    container.innerHTML = ''; // Kosongkan kontainer terlebih dahulu

    // Fungsi untuk membuat input yang bisa diedit beserta tombol pengisinya
    function buatInputEdit(label, parentObj, key) {
        const value = parentObj[key];
        if (value === null || value === undefined || value === "") return;

        const wrapper = document.createElement('div');
        wrapper.className = 'field-container';

        const spanLabel = document.createElement('span');
        spanLabel.className = 'data-label';
        spanLabel.textContent = label;

        const row = document.createElement('div');
        row.className = 'field-row';

        // Tentukan input atau textarea berdasarkan panjang nilai teks
        const input = document.createElement(value.toString().length > 45 ? 'textarea' : 'input');
        if (input.tagName === 'INPUT') {
            input.type = 'text';
        } else {
            input.rows = 2;
            input.style.resize = 'vertical';
        }
        input.className = 'field-input';
        input.value = value;

        // Dengarkan perubahan input dan simpan ke chrome storage
        input.addEventListener('input', () => {
            parentObj[key] = input.value;
            chrome.storage.local.set({ extractedData: dataJson });
        });

        const btn = document.createElement('button');
        btn.className = 'field-btn';
        btn.textContent = 'Isi';
        btn.title = 'Suntikkan nilai ini ke kolom aktif';

        btn.addEventListener('click', () => {
            kirimDataKeForm(input.value.toString());
            const warnaAsli = btn.style.backgroundColor;
            const borderAsli = btn.style.borderColor;
            btn.style.backgroundColor = '#28a745';
            btn.style.borderColor = '#28a745';
            btn.textContent = '✓';
            setTimeout(() => {
                btn.style.backgroundColor = warnaAsli;
                btn.style.borderColor = borderAsli;
                btn.textContent = 'Isi';
            }, 800);
        });

        row.appendChild(input);
        row.appendChild(btn);
        wrapper.appendChild(spanLabel);
        wrapper.appendChild(row);
        container.appendChild(wrapper);
    }

    // Fungsi rekursif untuk menelusuri setiap lapis JSON
    function ekstrakRekursif(obj, prefix = '') {
        for (const key in obj) {
            const value = obj[key];
            if (value === null || value === undefined) continue;

            // Rapikan nama kunci JSON untuk ditampilkan (contoh: nama_pt -> NAMA PT)
            const humanKey = key.replace(/_/g, ' ').toUpperCase();
            const currentLabel = prefix ? `${prefix} - ${humanKey}` : humanKey;

            if (Array.isArray(value)) {
                // Jika datanya berbentuk array (misal: pihak_terlibat ada banyak)
                value.forEach((item, index) => {
                    if (typeof item === 'object') {
                        ekstrakRekursif(item, `${currentLabel} (ORANG KE-${index + 1})`);
                    } else {
                        buatInputEdit(`${currentLabel} #${index + 1}`, value, index);
                    }
                });
            } else if (typeof value === 'object') {
                // Jika datanya berbentuk objek (misal: data_sertifikat)
                ekstrakRekursif(value, currentLabel);
            } else {
                // Jika datanya teks/angka langsung (misal: NIK, Nama)
                buatInputEdit(currentLabel, obj, key);
            }
        }
    }

    ekstrakRekursif(dataJson);
}