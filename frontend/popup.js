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
});

// ===== TOMBOL EKSTRAK =====
document.getElementById('btn-proses').addEventListener('click', async () => {
    const fileInput = document.getElementById('pdf-upload');
    const statusDiv = document.getElementById('status');
    const hasilContainer = document.getElementById('hasil-container');
    const btnProses = document.getElementById('btn-proses');
    const btnHapus = document.getElementById('btn-hapus');
    const infoFile = document.getElementById('info-file');

    if (fileInput.files.length === 0) {
        statusDiv.textContent = "❌ Harap pilih file PDF terlebih dahulu.";
        statusDiv.style.color = "red";
        return;
    }

    const file = fileInput.files[0];
    const formData = new FormData();
    formData.append('file', file);

    btnProses.disabled = true;
    statusDiv.textContent = "⏳ Sedang mengekstrak data... (Mohon tunggu)";
    statusDiv.style.color = "#007bff";
    hasilContainer.innerHTML = '';
    btnHapus.style.display = 'none';
    infoFile.style.display = 'none';

    try {
        const response = await fetch('http://127.0.0.1:8000/api/extract', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) throw new Error("Gagal mengekstrak dokumen dari server.");

        const dataJson = await response.json();

        // Simpan data ke chrome.storage.local agar persisten
        chrome.storage.local.set({
            extractedData: dataJson,
            extractedFileName: file.name,
            extractedAt: new Date().toISOString()
        });

        statusDiv.textContent = "✅ Ekstraksi Selesai! Klik data untuk mengisi form.";
        statusDiv.style.color = "green";

        infoFile.textContent = `📄 ${file.name}`;
        infoFile.style.display = 'block';

        // Panggil fungsi untuk membongkar JSON bersarang
        renderDataKeUI(dataJson, hasilContainer);
        btnHapus.style.display = 'block';

    } catch (error) {
        statusDiv.textContent = `❌ Error: ${error.message}`;
        statusDiv.style.color = "red";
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
    let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { action: "inject_teks", data: teksData });
}

// ===== Fungsi pintar untuk membongkar JSON bersarang secara rekursif =====
function renderDataKeUI(dataJson, container) {

    // Fungsi kecil pembuat tombol
    function buatTombol(label, value) {
        if (value === null || value === "") return;

        const btn = document.createElement('button');
        btn.className = 'data-btn';

        const spanLabel = document.createElement('span');
        spanLabel.className = 'data-label';
        spanLabel.textContent = label;

        const textNode = document.createTextNode(value);

        btn.appendChild(spanLabel);
        btn.appendChild(textNode);

        btn.addEventListener('click', () => {
            kirimDataKeForm(value.toString());
            const warnaAsli = btn.style.backgroundColor;
            btn.style.backgroundColor = '#d4edda';
            setTimeout(() => btn.style.backgroundColor = warnaAsli, 500);
        });

        container.appendChild(btn);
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
                        buatTombol(`${currentLabel} #${index + 1}`, item);
                    }
                });
            } else if (typeof value === 'object') {
                // Jika datanya berbentuk objek (misal: data_sertifikat)
                ekstrakRekursif(value, currentLabel);
            } else {
                // Jika datanya teks/angka langsung (misal: NIK, Nama)
                buatTombol(currentLabel, value);
            }
        }
    }

    ekstrakRekursif(dataJson);
}