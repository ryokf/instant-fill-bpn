from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List, Optional, Union
from pdf2image import convert_from_bytes
import pytesseract
import ollama
import json

app = FastAPI(title="Ekstraktor Akta Notaris Lokal")

# Konfigurasi CORS untuk akses dari Ekstensi Chrome
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Skema Pydantic untuk memaksa struktur output JSON
# 1. Sub-Skema untuk Data Orang (Individu)
class DataIndividu(BaseModel):
    nama: Optional[str] = Field(default=None, description="Nama lengkap individu")
    nik: Optional[Union[str, int]] = Field(default=None, description="Nomor Induk Kependudukan (16 digit)")
    tempat_tanggal_lahir: Optional[str] = Field(default=None, description="Tempat dan tanggal lahir")
    alamat: Optional[str] = Field(default=None, description="Alamat lengkap sesuai identitas")
    pekerjaan: Optional[str] = Field(default=None, description="Pekerjaan yang tertera")
    keterangan_tambahan: Optional[str] = Field(default=None, description="Informasi lain yang relevan")

# 2. Sub-Skema untuk Data Perusahaan (Badan Hukum)
class DataPerusahaan(BaseModel):
    nama_pt: Optional[str] = Field(default=None, description="Nama lengkap PT/Badan Hukum")
    npwp: Optional[Union[str, int]] = Field(default=None, description="Nomor Pokok Wajib Pajak perusahaan")
    alamat: Optional[str] = Field(default=None, description="Alamat domisili perusahaan")
    keterangan_tambahan: Optional[str] = Field(default=None, description="SK Kemenkumham atau info lainnya")

# 3. Sub-Skema untuk Sertifikat
class DataSertifikat(BaseModel):
    nib: Optional[str] = Field(default=None, description="Nomor Induk Berusaha (NIB)")
    kode_sertifikat: Optional[str] = Field(default=None, description="Nomor atau kode sertifikat tanah/objek")

# 4. Skema Utama (Induk)
class DataAkta(BaseModel):
    # Data Penjual Utama (Bisa perusahaan, bisa null jika penjualnya langsung perorangan)
    penjual_pihak_pertama_pt: Optional[DataPerusahaan] = None
    
    # Data Individu yang mewakili penjual (atau penjual itu sendiri)
    penjual_pihak_pertama_persetujuan: List[DataIndividu] = []
    
    # Data Pembeli
    pembeli_pihak_kedua: List[DataIndividu] = []
    
    # Data Sertifikat Objek
    data_sertifikat: Optional[DataSertifikat] = None
    
    # Nilai Transaksi
    nilai_akta: Optional[Union[str, int]] = Field(default=None, description="Nominal transaksi dalam angka/huruf")
    
    # Data Saksi
    saksi_pihak_ketiga: List[DataIndividu] = []

@app.post("/api/extract", response_model=DataAkta)
async def extract_pdf(file: UploadFile = File(...)):
    if not file.filename.lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Format file wajib PDF.")
    
    try:
        pdf_bytes = await file.read()
        print(f"Memproses dokumen: {file.filename}...")
        
        # 1. Konversi PDF menjadi array gambar
        pages = convert_from_bytes(pdf_bytes)
        full_text = ""
        
        # 2. Proses OCR per halaman menggunakan Bahasa Indonesia ('ind')
        print("Menjalankan OCR...")
        for page in pages:
            text = pytesseract.image_to_string(page, lang='ind')
            full_text += text + "\n"
            
        if not full_text.strip():
            raise HTTPException(status_code=422, detail="Teks gagal diekstrak dari PDF.")

        # 3. Prompting Llama 3 dengan Skema Bersarang (Nested)
        # 3. Prompting Llama 3 dengan Aturan Deteksi (Anchoring)
        prompt = f"""
        Kamu adalah asisten legal ahli yang bertugas mengekstrak entitas data dari Akta Notaris ke dalam format JSON.
        
        ATURAN DETEKSI PIHAK (SANGAT PENTING):
        1. PIHAK PERTAMA (PENJUAL): Cari teks yang berujung pada frasa "selanjutnya disebut Pihak Pertama" atau "Pihak Pertama/Penjual". Semua nama orang dan perusahaan yang disebutkan SEBELUM frasa tersebut adalah bagian dari Pihak Pertama. Jika ada nama PT, pisahkan ke dalam "penjual_pihak_pertama_pt". Semua nama orang yang mewakili PT tersebut masukkan ke dalam array "penjual_pihak_pertama_persetujuan".
        2. PIHAK KEDUA (PEMBELI): Cari teks yang berujung pada frasa "selanjutnya disebut Pihak Kedua" atau "Pihak Kedua/Pembeli". Nama yang disebutkan SEBELUM frasa ini adalah pembeli.
        3. SAKSI: Cari nama-nama yang disebutkan di bagian akhir akta, biasanya sebelum atau sesudah frasa "Sebagai saksi-saksi" atau "Saksi-saksi".
        
        Ekstrak data berdasarkan struktur persis seperti kerangka JSON berikut. Jika ada data yang tidak disebutkan, isi dengan null.
        
        KERANGKA JSON YANG WAJIB DIIKUTI:
        {{
            "penjual_pihak_pertama_pt": {{
                "nama_pt": "Nama Perusahaan Penjual (misal: PT. DWI PERKASA UTAMA)",
                "npwp": "NPWP Perusahaan",
                "alamat": "Alamat Perusahaan",
                "keterangan_tambahan": "Detail lain"
            }},
            "penjual_pihak_pertama_persetujuan": [
                {{
                    "nama": "Nama wakil penjual",
                    "nik": "NIK 16 digit",
                    "tempat_tanggal_lahir": "Tempat, Tanggal Lahir",
                    "alamat": "Alamat",
                    "pekerjaan": "Pekerjaan",
                    "keterangan_tambahan": "Kapasitas mewakili (misal: Direktur/Komisaris)"
                }}
            ],
            "pembeli_pihak_kedua": [
                {{
                    "nama": "Nama pembeli",
                    "nik": "NIK 16 digit",
                    "tempat_tanggal_lahir": "Tempat, Tanggal Lahir",
                    "alamat": "Alamat",
                    "pekerjaan": "Pekerjaan",
                    "keterangan_tambahan": "Detail lain"
                }}
            ],
            "data_sertifikat": {{
                "nib": "Nomor Induk Berusaha atau NIB",
                "kode_sertifikat": "Nomor Hak Milik / HGB / Kode Sertipikat"
            }},
            "nilai_akta": "Nominal transaksi",
            "saksi_pihak_ketiga": [
                {{
                    "nama": "Nama saksi",
                    "nik": "NIK 16 digit",
                    "tempat_tanggal_lahir": "Tempat, Tanggal Lahir",
                    "alamat": "Alamat",
                    "pekerjaan": "Pekerjaan",
                    "keterangan_tambahan": "Posisi saksi"
                }}
            ]
        }}
        
        Teks Akta:
        {full_text}
        """

        print("Mengirim data ke Llama 3 Lokal...")
        response = ollama.generate(
            model='llama3',
            prompt=prompt,
            format='json'
        )
        
        # 4. Parsing dan Pengembalian Data
        hasil = json.loads(response['response'])
        return hasil

    except Exception as e:
        print(f"Error: {str(e)}")
        raise HTTPException(status_code=500, detail="Terjadi kesalahan pada pemrosesan server.")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)