# Desain Sistem FreelanceChain

Versi 3, 30 Desember 2026, sesi S3 revisi. Dokumen internal, acuan untuk S4 revisi (kontrak), S5 (web), S6 (pengujian), dan S7 (makalah). Menggantikan versi 25 Desember 2026.

**Yang berubah dari versi 2:** penengah mendapat biaya tetap yang disetor klien saat bersengketa (K11), sengketa mencantumkan hash hasil (K12), serta syarat dan rekam jejak penengah ditampilkan di web (K13). Jumlah status, jumlah fungsi, dan 12 pasangan fungsi dan status tidak berubah. Perbandingan rancangan ada di bagian 8 (K11), telusur kecurangan di 6.1, dan daftar dampak di bagian 12.

**Koreksi 31 Desember 2026 (sesi P):** hanya teks di 7.4, 11, dan 12. Aturan, fungsi, dan kasus uji tidak berubah.

Salinannya wajib ada di repo sebagai `docs/DESAIN-SISTEM.md`. Kalau kode dan dokumen ini berbeda, hentikan pekerjaan, tulis perbedaannya di `docs/HANDOFF.md`, dan bawa ke sesi P.

## 0. Ringkasan keputusan

| ID | Pertanyaan | Keputusan | Alasan satu baris |
|---|---|---|---|
| K1 | Penengah diam | Setelah masa putusan habis, siapa pun boleh memicu pembagian 50:50. Biaya penengah kembali ke klien | Aturan ini **bisa** disalahgunakan, tetapi kerugian terburuknya paling kecil: 50%, bukan 100% |
| K2 | Penengah palsu atau alamat mati | Penengah harus menyatakan bersedia di kontrak sebelum freelancer bisa menyetujui syarat | Menutup cara termudah menyalahgunakan K1 |
| K3 | Kapan sengketa boleh diajukan | Hanya oleh klien, hanya setelah hasil diserahkan, hanya sebelum masa tinjau habis | Di luar keadaan itu, aturan waktu sudah memberi jalan keluar tanpa penengah |
| K4 | Klien menolak hasil tanpa sengketa | Tidak bisa | Penolakan sepihak mengembalikan masalah "sudah kerja, tidak dibayar" |
| K5 | Revisi | Dibicarakan di luar kontrak. Freelancer boleh menyerahkan ulang sebelum tenggat, dan masa tinjau diulang | Memberi ruang revisi tanpa fungsi baru; waktunya tetap terbatas |
| K6 | Cara mengirim dana | Keputusan hanya mencatat hak. ETH keluar lewat satu fungsi, `tarikSaldo` | Penerima yang menolak ETH tidak bisa mengunci bagian pihak lain |
| K7 | Tempat berkas dan deskripsi | Dipegang para pihak, disalin di browser, dicocokkan dengan hash di kontrak. Tanpa server, tanpa IPFS | Hasil kerja tidak terbuka untuk umum, tanpa kunci API, dan tetap jalan kalau web mati |
| K8 | Hash deskripsi | Ikut dicatat di kontrak saat proyek dibuat | Tanpa ini, lingkup kerja bisa diubah diam-diam saat sengketa |
| K9 | Transaksi yang ditolak | Kontrak revert dengan custom error; transaksi gagal di explorer menjadi buktinya | Diwarisi dari K3 desain lama |
| K10 | Library | ethers 6 dan Mocha | Diwarisi dari K6 desain lama; sudah dipakai saat UTS |
| K11 | Penengah tidak punya insentif | Biaya 1 sampai 20% dari nilai, disepakati di awal, disetor klien saat mengajukan sengketa. Penengah menerimanya kalau sengketa ditutup sebelum masa putusan habis; selain itu kembali ke klien | Tanpa biaya, pilihan paling murah bagi penengah asing adalah diam, sehingga klien curang bisa mengandalkan pembagian 50% |
| K12 | Sengketa atas berkas yang belum dilihat | `ajukanSengketa` meminta hash hasil | Klien kini membayar untuk bersengketa, jadi berkas yang disengketakan harus pasti |
| K13 | Penengah untuk dua orang asing | Penengah adalah pihak luar yang bisa diperiksa, bukan kenalan. Boleh berupa kontrak, misalnya multisig. Web menampilkan rekam jejaknya dari event | Biaya hanya mendorong penengah menjawab. Yang mendorongnya menjawab dengan benar adalah pekerjaan berikutnya |

Pembahasan K1 sampai K8 dan K11 sampai K13 ada di bagian 8.

K2 dan K8 adalah tambahan dari S3 versi 2. K11 mengubah satu keputusan lama: penengah sekarang dibayar. Wewenangnya atas **nilai proyek** tidak berubah, yaitu hanya membagi antara klien dan freelancer.

**Batas klaim.** FreelanceChain mengatur kapan dan kepada siapa dana keluar. Sistem tidak menilai mutu pekerjaan, tidak menjamin penengah jujur, dan tidak menghilangkan penipuan. Bukan escrow freelance pertama.

**Batas sasaran pengguna.** Sistem cocok untuk dua orang asing **yang bisa menyepakati satu penengah yang dapat diperiksa keduanya**. Kalau penengah seperti itu tidak ada, sistem ini tidak menyelesaikan masalahnya, dan freelancer sebaiknya tidak menyetujui syarat. Biaya penengah mendorong penengah untuk menjawab, bukan membuktikan bahwa jawabannya adil.

**Di luar lingkup.** Marketplace, administrator global, ERC-20, DAO atau juri banyak orang, pendaftaran dan jaminan penengah di kontrak, pembayaran bertahap (termin), mainnet. Jangan ditambahkan di sesi mana pun.

**Nilai uji baku** (dipakai di semua tes, eksperimen, dan contoh):

| Nama | Lokal | Demo Sepolia |
|---|---|---|
| Nilai proyek | 0,01 ETH | 0,01 ETH |
| Tenggat | 7 hari setelah proyek dibuat | 10 menit; 5 menit untuk skenario freelancer menghilang |
| Masa tinjau | 3 hari | 3 menit |
| Masa putusan | 3 hari | 3 menit |
| Biaya penengah | 5% (0,0005 ETH) | 5% (0,0005 ETH) |

## 1. Arsitektur

### 1.1 Komponen

```mermaid
flowchart LR
  H["Klien, freelancer, penengah<br/>kunci masing-masing di MetaMask"]
  B["Berkas hasil dan deskripsi<br/>dipegang para pihak,<br/>salinan di browser"]
  W["Aplikasi web (Vite, React)<br/>tanpa server, tanpa kunci"]
  C["Kontrak FreelanceChain<br/>di Sepolia, cadangan Hardhat lokal<br/>dana, syarat, status, hash, event<br/>tanpa pemilik, tanpa admin"]
  S["saldoTarik<br/>hak tiap alamat<br/>(di dalam kontrak)"]
  E["Block explorer<br/>Etherscan Sepolia"]
  H <-->|"tukar berkas lewat jalur sendiri"| B
  H -->|"memakai"| W
  B -->|"hash dicocokkan di browser"| W
  W -->|"transaksi bertanda tangan"| C
  C -.->|"status dan event"| W
  C -->|"keputusan mencatat hak"| S
  S -->|"tarikSaldo: ETH hanya ke pemilik hak"| H
  C -.->|"kode dan transaksi terbuka"| E
  classDef inti fill:#e6f4ea,stroke:#1e7b3a,color:#111
  classDef netral fill:#eef2f7,stroke:#475467,color:#111
  classDef luar fill:#fff4e0,stroke:#b54708,color:#111
  class C,S inti
  class W,E,H netral
  class B luar
```

| Komponen | Tugas | Kunci yang dipegang | Kalau mati atau dikuasai penyerang |
|---|---|---|---|
| Kontrak `FreelanceChain` | Menyimpan dana dan syarat, memeriksa aturan, mencatat hak dan event | Tidak ada | Tidak bisa diubah setelah deploy. Tidak ada fungsi pemilik, jeda, atau upgrade |
| Aplikasi web | Menyiapkan transaksi, menampilkan status, menghitung hash | Tidak ada | Mati: para pihak memanggil kontrak lewat Etherscan. Dikuasai: bisa menampilkan data palsu, jadi isi transaksi di MetaMask tetap harus dibaca |
| MetaMask tiap pihak | Menandatangani | Kunci pihak itu | Kunci bocor berarti peran itu diambil alih |
| Berkas dan deskripsi | Isi kesepakatan dan hasil | Tidak ada | Hilang di semua pihak berarti hash tidak bisa dicocokkan lagi. Dana tetap mengikuti aturan |

### 1.2 Aturan kunci

1. Kunci klien, freelancer, dan penengah untuk pemakaian web hanya ada di MetaMask.
2. Deploy memakai `KUNCI_DEPLOYER` di `kontrak/.env`. Akun ini tidak punya hak apa pun setelah deploy.
3. Skrip uji di Sepolia butuh tiga akun peran. Kuncinya `KUNCI_KLIEN_UJI`, `KUNCI_FREELANCER_UJI`, `KUNCI_PENENGAH_UJI` di `.env`, khusus testnet dan berbeda dari akun MetaMask pribadi.
4. Skrip menolak berjalan di chain selain 11155111 (Sepolia) dan 31337 (Hardhat).
5. Semua `.env` masuk `.gitignore`. Repo hanya menyimpan `.env.example` tanpa nilai.

### 1.3 Layar web

| ID | Layar | Isi | Peran |
|---|---|---|---|
| L1 | Daftar proyek | Proyek milik akun yang terhubung, dikelompokkan menurut peran, status, dan hitung mundur | Semua |
| L2 | Buat proyek | Formulir syarat termasuk persen biaya penengah dan nilainya dalam ETH, unduh berkas deskripsi, setor dana. Peringatan kalau masa tinjau atau masa putusan di bawah 1 hari. Petunjuk memilih penengah (K13). Pemberitahuan bahwa biaya harus tersedia di dompet kalau nanti bersengketa | Klien |
| L3 | Detail proyek | Syarat, status, tombol yang sah untuk peran dan waktu itu saja, pencocokan berkas dengan hash. Kartu rekam jejak penengah (K13). Tombol sengketa menampilkan biaya yang akan disetor dan ke mana perginya | Semua |
| L4 | Riwayat | Garis waktu dari event dengan tautan explorer | Semua |
| L5 | Saldo saya | `saldoTarik` dan tombol tarik; muncul di semua layar kalau saldo lebih dari 0 | Semua |

Semua layar menampilkan label "data simulasi", nama jaringan, dan waktu dalam WIB. Peran dibaca dari kontrak, bukan dipilih pengguna.

### 1.4 Stack

Versi dicek ulang di npm pada 25 Desember 2026. Kunci semuanya di lockfile.

| Bagian | Pilihan | Versi | Catatan |
|---|---|---|---|
| Runtime | Node.js | 22.13 atau lebih baru; disarankan 24 LTS | Syarat minimum Hardhat 3 |
| Kontrak | Solidity | 0.8.28, dikunci | OpenZeppelin 5.6.1 meminta `^0.8.20` |
| Kerangka uji | Hardhat | 3.25.0 | Dengan `@nomicfoundation/hardhat-toolbox-mocha-ethers` 4.0.0 |
| Pustaka kontrak | OpenZeppelin Contracts | 5.6.1 | Hanya `ReentrancyGuard`, dipakai di `tarikSaldo` |
| Library web3 | ethers | 6.18.0 | Dipakai di tes, skrip, dan web |
| Web | Vite dan React | Kunci saat S5 | Tanpa server |
| Wallet | MetaMask | Terbaru | Khusus testnet |

## 2. Status proyek

### 2.1 Diagram

```mermaid
stateDiagram-v2
  direction TB
  [*] --> Dibuat: buatProyek + setor ETH (klien)
  Dibuat --> Dibuat: terimaPeranPenengah (penengah)
  Dibuat --> Berjalan: setujuiSyarat (freelancer)
  Dibuat --> Dibatalkan: batalkanProyek (klien)
  Berjalan --> Diserahkan: serahkanHasil (freelancer, sebelum tenggat)
  Berjalan --> Dikembalikan: klaimSetelahTenggat (klien, tenggat lewat)
  Diserahkan --> Diserahkan: serahkanHasil ulang (sebelum tenggat)
  Diserahkan --> Selesai: setujuiHasil (klien)
  Diserahkan --> Selesai: klaimSetelahTinjau (freelancer, masa tinjau habis)
  Diserahkan --> Disengketakan: ajukanSengketa + biaya (klien, masa tinjau belum habis)
  Disengketakan --> Selesai: setujuiHasil (klien mengalah)
  Disengketakan --> Diputus: putuskanSengketa (penengah, masa putusan belum habis)
  Disengketakan --> DibagiRata: bagiRataSengketa (siapa pun, masa putusan habis)
  Dibatalkan --> [*]
  Dikembalikan --> [*]
  Selesai --> [*]
  Diputus --> [*]
  DibagiRata --> [*]
  classDef jalan fill:#eef2f7,stroke:#475467,color:#111
  classDef sengketa fill:#fff4e0,stroke:#b54708,color:#111
  classDef akhir fill:#e6f4ea,stroke:#1e7b3a,color:#111
  class Dibuat,Berjalan,Diserahkan jalan
  class Disengketakan sengketa
  class Selesai,Dibatalkan,Dikembalikan,Diputus,DibagiRata akhir
```

| Nilai | Status | Arti | Hak atas dana |
|---|---|---|---|
| 0 | `TidakAda` | ID belum dipakai | Tidak ada |
| 1 | `Dibuat` | Dana sudah masuk, menunggu penengah dan freelancer | Belum diputuskan, klien bisa membatalkan |
| 2 | `Berjalan` | Syarat disetujui, freelancer bekerja | Dikunci sampai hasil diserahkan atau tenggat lewat |
| 3 | `Diserahkan` | Hash hasil tercatat, masa tinjau berjalan | Dikunci sampai klien menjawab atau masa tinjau habis |
| 4 | `Disengketakan` | Menunggu putusan | Dikunci sampai diputus atau masa putusan habis |
| 5 | `Selesai` | Akhir | 100% freelancer |
| 6 | `Dibatalkan` | Akhir | 100% klien |
| 7 | `Dikembalikan` | Akhir | 100% klien |
| 8 | `Diputus` | Akhir | Dibagi sesuai putusan penengah |
| 9 | `DibagiRata` | Akhir | 50:50; kalau nilainya ganjil, 1 wei sisanya untuk klien |

**Aturan biaya penengah.** Biaya hanya ada selama status `Disengketakan`. Satu aturan berlaku untuk ketiga jalan keluarnya:

| Sengketa ditutup | Lewat | Biaya ke |
|---|---|---|
| Sebelum `batasPutusan` | `putuskanSengketa`, atau `setujuiHasil` (klien mengalah) | Penengah |
| Tepat atau sesudah `batasPutusan` | `bagiRataSengketa`, atau `setujuiHasil` | Klien |

Klien yang mengalah tetap membayar penengah. Kalau biayanya kembali, klien bisa menunggu putusan muncul di antrean transaksi, lalu mengalah lebih dulu supaya penengah bekerja tanpa dibayar.

### 2.2 Lompatan status yang dilarang

Hanya 12 pasangan fungsi dan status yang sah (tabel 5.1). Dari 10 fungsi pengubah status dan 9 status, 78 pasangan lain wajib ditolak dengan `StatusTidakSesuai` dan semuanya diuji di U44. Lompatan yang paling penting:

| ID | Lompatan yang dilarang | Kalau diizinkan |
|---|---|---|
| D1 | `Dibuat` ke `Diserahkan` atau `Selesai` | Freelancer dibayar tanpa pernah menyetujui syarat |
| D2 | `Berjalan` ke `Dibatalkan` | Klien membatalkan setelah freelancer bekerja |
| D3 | `Berjalan` ke `Disengketakan` | Penengah dilibatkan sebelum ada hasil yang bisa dinilai |
| D4 | `Berjalan` ke `Selesai` | Dana keluar tanpa hash hasil yang tercatat |
| D5 | `Diserahkan` ke `Dikembalikan` | Klien menunggu tenggat lewat, lalu mengambil dana walaupun hasil sudah diserahkan |
| D6 | `Diserahkan` ke `Diputus` atau `DibagiRata` | Penengah atau orang luar membagi dana tanpa sengketa |
| D7 | `Disengketakan` ke `Diserahkan` | Freelancer mengganti berkas saat penengah menilai |
| D8 | `Disengketakan` ke `Dikembalikan` | Klien menghindari putusan |
| D9 | Status akhir ke status mana pun | Dana yang sama dicatat dua kali |
| D10 | `TidakAda` ke status mana pun selain lewat `buatProyek` | Proyek tanpa dana |

### 2.3 Bukti setiap status punya jalan keluar

| Status | Klien diam | Freelancer diam | Penengah diam |
|---|---|---|---|
| `Dibuat` | Freelancer menyetujui syarat (kalau penengah siap dan tenggat belum lewat). Selain itu dana menunggu klien, satu-satunya pihak yang berhak | Klien `batalkanProyek` kapan saja | Klien `batalkanProyek`, lalu membuat proyek dengan penengah lain |
| `Berjalan` | Freelancer `serahkanHasil`, lalu `klaimSetelahTinjau`. Kalau freelancer juga melewati tenggat, dana menunggu klien, satu-satunya pihak yang berhak | Klien `klaimSetelahTenggat` | Tidak dibutuhkan |
| `Diserahkan` | Freelancer `klaimSetelahTinjau` | Klien `setujuiHasil` atau `ajukanSengketa` | Tidak dibutuhkan |
| `Disengketakan` | Penengah memutus, atau siapa pun `bagiRataSengketa` | Sama | Siapa pun `bagiRataSengketa` setelah masa putusan habis |

"Menunggu klien" bukan dana terkunci: klien bisa mengambilnya kapan saja, tanpa batas waktu dan tanpa persetujuan siapa pun.

Aturan waktu dibuat saling meniadakan. Pada detik batas, tepat satu fungsi yang sah:

| Batas | Sebelum batas (`waktu < batas`) | Tepat atau sesudah batas (`waktu >= batas`) |
|---|---|---|
| `tenggat` | `setujuiSyarat`, `serahkanHasil` | `klaimSetelahTenggat` |
| `batasTinjau` | `ajukanSengketa` | `klaimSetelahTinjau` |
| `batasPutusan` | `putuskanSengketa` | `bagiRataSengketa` |

`setujuiHasil` tidak dibatasi waktu, karena klien hanya bisa memakainya untuk membayar penuh.

**Batas akhir setiap proyek: tenggat + masa tinjau + masa putusan.** Lewat dari itu, tidak ada proyek yang masih harus menunggu waktu.

Pemeriksaan rancangan: aturan di atas ditulis sebagai model kecil (`MODEL-STATUS-FREELANCECHAIN.py` di proyek, bukan bagian aplikasi), lalu semua keadaan yang mungkin dijelajahi pada waktu diskret (1.922 keadaan, nilai 101, biaya 5, tenggat 4, masa tinjau 2, masa putusan 2). Hasilnya: tepat 12 lompatan sah, jumlah hak selalu sama dengan jumlah setoran, nilai proyek hanya menjadi hak klien atau freelancer, biaya keluar ke tepat satu pihak sesuai aturan di 2.1, tidak ada dua fungsi berbatas waktu yang sah bersamaan, dan status akhir tidak bisa berubah. Pemeriksanya juga diuji dengan empat aturan yang sengaja dirusak, dan keempatnya tertangkap. Dari setiap status, klien yang sendirian selalu bisa keluar. Freelancer yang sendirian selalu bisa keluar sejak hasil diserahkan. **Ini pemeriksaan rancangan, bukan hasil uji aplikasi.** Angka untuk makalah harus berasal dari S6.

## 3. Matriks peran dan fungsi

Y = boleh, T = ditolak. "Orang lain" termasuk deployer dan pembuat aplikasi. Peran berlaku per proyek: klien di proyek 1 bisa menjadi freelancer di proyek 2.

| Fungsi | Klien | Freelancer | Penengah | Orang lain | Error kalau ditolak |
|---|---|---|---|---|---|
| `buatProyek` | Y | Y | Y | Y | Pemanggil otomatis menjadi klien proyek baru |
| `terimaPeranPenengah` | T | T | Y | T | `BukanPenengah` |
| `setujuiSyarat` | T | Y | T | T | `BukanFreelancer` |
| `batalkanProyek` | Y | T | T | T | `BukanKlien` |
| `serahkanHasil` | T | Y | T | T | `BukanFreelancer` |
| `setujuiHasil` | Y | T | T | T | `BukanKlien` |
| `klaimSetelahTinjau` | T | Y | T | T | `BukanFreelancer` |
| `klaimSetelahTenggat` | Y | T | T | T | `BukanKlien` |
| `ajukanSengketa` | Y | T | T | T | `BukanKlien` |
| `putuskanSengketa` | T | T | Y | T | `BukanPenengah` |
| `bagiRataSengketa` | Y | Y | Y | Y | Tidak ada; hasilnya sama siapa pun pemanggilnya, dan pemanggil tidak dibayar |
| `tarikSaldo` | Y | Y | Y | Y | `SaldoKosong` kalau pemanggil tidak punya hak |
| Fungsi baca | Y | Y | Y | Y | Tidak ada |

Yang sengaja tidak ada: fungsi mengubah syarat, mengganti pihak, menjeda kontrak, menarik dana darurat, dan meng-upgrade kontrak.

## 4. Data

### 4.1 Data on-chain

Struct `Proyek`, satu per ID:

| Nama | Tipe | Isi | Alasan ada di kontrak |
|---|---|---|---|
| `klien` | `address` | Pembuat proyek | Dasar hak akses |
| `tenggat` | `uint40` | Detik Unix | Menentukan hak klien mengambil kembali |
| `status` | `Status` (enum) | Lihat 2.1 | Menentukan fungsi yang sah |
| `penengahSiap` | `bool` | Penengah sudah bersedia | Syarat sebelum proyek berjalan |
| `freelancer` | `address` | | Dasar hak akses |
| `masaTinjau` | `uint32` | Detik | Syarat yang disepakati |
| `masaPutusan` | `uint32` | Detik | Syarat yang disepakati |
| `penengah` | `address` | | Dasar hak akses |
| `batasTinjau` | `uint40` | Diisi saat hasil diserahkan | Menentukan hak sengketa dan klaim |
| `batasPutusan` | `uint40` | Diisi saat sengketa diajukan | Menentukan kapan pembagian rata berlaku |
| `persenBiaya` | `uint8` | 1 sampai 20 | Syarat yang disepakati; biaya = `nilai * persenBiaya / 100`, dibulatkan ke bawah |
| `nilai` | `uint256` | Wei yang disetor | Tidak berubah, juga setelah status akhir |
| `hashDeskripsi` | `bytes32` | Hash deskripsi | Mengunci lingkup kerja |
| `hashHasil` | `bytes32` | Hash berkas terakhir | Menunjuk berkas yang diserahkan |

Dengan urutan ini, empat baris pertama muat dalam satu slot penyimpanan, tiga berikutnya satu slot, dan empat berikutnya satu slot (31 dari 32 byte). Totalnya tetap enam slot per proyek, jadi `persenBiaya` tidak menambah slot. Tata letak ini dan `ProyekDibuat` dengan sepuluh parameter sudah dicoba kompilasi dengan solc 0.8.28 di salinan sekali pakai, tanpa error "stack too deep". Salinan itu tidak disimpan di repo.

Di luar struct: `mapping(uint256 => Proyek)`, `mapping(address => uint256) saldoTarik`, dan `uint256 jumlahProyek`. ID dimulai dari 1.

| Konstanta | Nilai | Alasan |
|---|---|---|
| `MIN_MASA` | 2 menit | Cukup pendek untuk demo Sepolia. Bukan saran untuk pemakaian nyata |
| `MAKS_MASA` | 30 hari | Klien tidak bisa mengunci dana dengan masa tinjau bertahun-tahun |
| `MAKS_TENGGAT` | 365 hari dari sekarang | Mencegah salah satuan. Waktu JavaScript memakai milidetik |
| `MAKS_PERSEN_BIAYA` | 20 | Kerugian klien saat bersengketa tidak pernah melebihi 120% nilai. Minimalnya 1 |

**Aturan akuntansi yang harus selalu benar:** saldo kontrak >= jumlah `nilai` semua proyek yang belum berakhir + jumlah biaya semua proyek yang sedang `Disengketakan` + jumlah semua `saldoTarik`. Keduanya sama persis, kecuali ada ETH yang dipaksa masuk (A14).

### 4.2 Data off-chain

| Data | Lokasi | Alasan tidak di kontrak |
|---|---|---|
| Deskripsi proyek | Berkas JSON yang dipegang ketiga pihak, salinan di IndexedDB browser | Mahal dan akan terbuka untuk umum |
| Berkas hasil | Dikirim freelancer lewat jalur sendiri (surel, Drive), salinan di IndexedDB browser | Sama; hasil kerja bukan untuk umum |
| Alasan sengketa dan putusan | Komunikasi para pihak | Kontrak tidak menilai isi |
| Nama simulasi pihak | `data/pihak.json` | Hanya untuk tampilan |
| Alamat kontrak dan blok deploy | `deployments/<chainId>.json` | Dipakai web untuk mulai membaca event |
| Hasil uji | `data/hasil/` | Bahan makalah |

### 4.3 Format deskripsi dan hash

Kolom deskripsi, semuanya wajib: `versi` (1), `judul`, `lingkup`, `kriteriaHasil`, `garam` (32 byte acak dalam hex), `label` ("data simulasi"). Nilai, tenggat, masa, dan alamat tidak diulang di sini karena sudah ada di kontrak.

- `hashDeskripsi = keccak256(UTF-8 dari JSON kanonik)`. JSON kanonik: nama kolom diurutkan menurut abjad, tanpa spasi atau baris baru di luar nilai.
- `hashHasil = keccak256(isi berkas mentah)`. Beberapa berkas dijadikan satu ZIP lebih dulu.
- `garam` mencegah orang luar menebak deskripsi pendek dari hash-nya.
- Fungsi hash ditulis sekali di `bersama/` dan dipakai web serta skrip uji.

Kesepakatan yang ditampilkan di L3 sebelum freelancer menyetujui syarat: **pihak yang menyebut suatu berkas wajib menunjukkannya kepada penengah, dan hash-nya harus cocok.** Freelancer yang mencatat hash tetapi tidak mau memberikan berkasnya dianggap tidak menyerahkan hasil. Ini aturan untuk penengah, bukan sesuatu yang bisa dipaksakan kontrak.

## 5. Fungsi kontrak

Nama kontrak: `FreelanceChain`. Tanpa constructor berparameter, tanpa `receive()`, tanpa `fallback()`.

### 5.1 Daftar fungsi

Urutan pemeriksaan selalu sama: **proyek ada, peran, status, waktu, isi**. Hanya pelanggaran pertama yang menjadi error.

| ID | Fungsi | Urutan pemeriksaan (error) | Akibat dan event | Uji |
|---|---|---|---|---|
| F1 | `buatProyek(address freelancer, address penengah, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, uint8 persenBiaya, bytes32 hashDeskripsi) external payable returns (uint256 id)` | 1. `msg.value > 0` (`NilaiNol`); 2. kedua alamat bukan 0 dan bukan kontrak ini (`AlamatTidakValid`); 3. klien, freelancer, penengah berbeda (`PeranGanda`); 4. sekarang < tenggat <= sekarang + 365 hari (`TenggatTidakValid`); 5. kedua masa di antara 2 menit dan 30 hari (`MasaTidakValid`); 6. persen biaya 1 sampai 20 dan biayanya minimal 1 wei (`BiayaTidakValid`); 7. hash bukan 0 (`HashKosong`) | Status `Dibuat`. `ProyekDibuat` | U01 sampai U08, U54 |
| F2 | `terimaPeranPenengah(uint256 id)` | 1. ada; 2. penengah; 3. `Dibuat`; 4. belum siap (`PenengahSudahSiap`) | `penengahSiap` = true. `PenengahSiap` | U09, U10 |
| F3 | `setujuiSyarat(uint256 id)` | 1. ada; 2. freelancer; 3. `Dibuat`; 4. sekarang < tenggat (`TenggatTerlewat`); 5. penengah siap (`PenengahBelumSiap`) | Status `Berjalan`. `SyaratDisetujui` | U11 sampai U14 |
| F4 | `batalkanProyek(uint256 id)` | 1. ada; 2. klien; 3. `Dibuat` | Status `Dibatalkan`, hak klien + nilai. `ProyekDibatalkan` | U15 sampai U17 |
| F5 | `serahkanHasil(uint256 id, bytes32 hashHasil)` | 1. ada; 2. freelancer; 3. `Berjalan` atau `Diserahkan`; 4. sekarang < tenggat (`TenggatTerlewat`); 5. hash bukan 0 (`HashKosong`) | Status `Diserahkan`, `batasTinjau` = sekarang + masa tinjau. `HasilDiserahkan` | U18 sampai U21 |
| F6 | `setujuiHasil(uint256 id, bytes32 hashHasil)` | 1. ada; 2. klien; 3. `Diserahkan` atau `Disengketakan`; 4. hash sama dengan yang tercatat (`HashTidakCocok`) | Status `Selesai`, hak freelancer + nilai. Kalau sebelumnya `Disengketakan`, biaya dibayarkan menurut aturan 2.1. `HasilDisetujui` | U22 sampai U25, U56 |
| F7 | `klaimSetelahTinjau(uint256 id)` | 1. ada; 2. freelancer; 3. `Diserahkan`; 4. sekarang >= `batasTinjau` (`MasaTinjauBelumHabis`) | Status `Selesai`, hak freelancer + nilai. `DiklaimSetelahTinjau` | U26, U27 |
| F8 | `klaimSetelahTenggat(uint256 id)` | 1. ada; 2. klien; 3. `Berjalan`; 4. sekarang >= tenggat (`TenggatBelumLewat`) | Status `Dikembalikan`, hak klien + nilai. `DiklaimSetelahTenggat` | U28, U29 |
| F9 | `ajukanSengketa(uint256 id, bytes32 hashHasil) external payable` | 1. ada; 2. klien; 3. `Diserahkan`; 4. sekarang < `batasTinjau` (`MasaTinjauHabis`); 5. hash sama dengan yang tercatat (`HashTidakCocok`); 6. `msg.value` tepat sama dengan biaya (`BiayaTidakSesuai`) | Status `Disengketakan`, `batasPutusan` = sekarang + masa putusan. `SengketaDiajukan` | U30, U31, U55, U57 |
| F10 | `putuskanSengketa(uint256 id, uint256 bagianFreelancer)` | 1. ada; 2. penengah; 3. `Disengketakan`; 4. sekarang < `batasPutusan` (`MasaPutusanHabis`); 5. bagian <= nilai (`BagianMelebihiNilai`) | Status `Diputus`, hak freelancer + bagian, hak klien + (nilai - bagian), hak penengah + biaya. `SengketaDiputus` | U32 sampai U36, U56 |
| F11 | `bagiRataSengketa(uint256 id)` | 1. ada; 2. `Disengketakan`; 3. sekarang >= `batasPutusan` (`MasaPutusanBelumHabis`) | Status `DibagiRata`, hak freelancer + nilai / 2, hak klien + sisanya + biaya. `SengketaDibagiRata` | U37, U38, U56 |
| F12 | `tarikSaldo() external nonReentrant` | 0. guard; 1. `saldoTarik` pemanggil > 0 (`SaldoKosong`); 2. kirim berhasil (`TransferGagal`) | `saldoTarik` = 0 **sebelum** ETH dikirim ke pemanggil. `SaldoDitarik` | U39 sampai U42 |
| F13 | `ambilProyek(uint256 id) view returns (Proyek memory)`, `saldoTarik(address) view`, `jumlahProyek() view` | `ambilProyek`: proyek ada | Tidak ada | U01, U43 |

Error langkah bersama: proyek ada (`ProyekTidakAda`), klien (`BukanKlien`), freelancer (`BukanFreelancer`), penengah (`BukanPenengah`), status (`StatusTidakSesuai`).

Alasan rancangan:
- **`putuskanSengketa` tidak menerima alamat.** Penengah hanya mengirim satu angka. Kode tidak menyediakan cara mengirim nilai proyek ke alamat lain, termasuk ke penengah sendiri.
- **Biaya terpisah dari nilai.** Biaya disetor klien di `ajukanSengketa` dan tidak dipotong dari nilai proyek. Besarnya sama apa pun putusannya, jadi biaya tidak mendorong penengah memihak salah satu pihak.
- **Biaya disetor saat bersengketa, bukan saat proyek dibuat.** Proyek tanpa sengketa tidak menyetor, tidak menerima kembali, dan tidak membayar gas tambahan untuk biaya yang tidak terpakai.
- **Satu fungsi internal untuk biaya.** F6, F10, dan F11 memanggil fungsi yang sama, dan penerimanya hanya ditentukan oleh `block.timestamp < batasPutusan`.
- **`setujuiHasil` dan `ajukanSengketa` meminta hash.** Freelancer bisa menyerahkan ulang tepat sebelum transaksi klien masuk. Tanpa hash, klien bisa membayar, atau menyengketakan, berkas yang belum dilihatnya.
- **ETH hanya keluar di `tarikSaldo`.** Di seluruh kontrak hanya ada satu baris yang mengirim ETH, jadi pemeriksaan keamanan pengiriman cukup di satu tempat.
- **ETH dikirim dengan `call`,** bukan `transfer`, karena `transfer` membatasi gas dan bisa menggagalkan wallet berupa kontrak.
- **Semua batas waktu dihitung dari `block.timestamp`.** Waktu komputer pengguna tidak dipakai.

### 5.2 Alur utama

```mermaid
sequenceDiagram
  autonumber
  participant K as Klien
  participant C as Kontrak
  participant F as Freelancer
  participant P as Penengah
  K->>C: buatProyek(syarat, hashDeskripsi) + ETH
  K-->>F: kirim berkas deskripsi (di luar blockchain)
  K-->>P: kirim berkas deskripsi (di luar blockchain)
  P->>C: terimaPeranPenengah
  F->>C: setujuiSyarat
  Note over F: kerjakan
  F->>C: serahkanHasil(hashHasil)
  F-->>K: kirim berkas hasil (di luar blockchain)
  Note over K: cocokkan hash,<br/>lalu tinjau
  alt klien puas
    K->>C: setujuiHasil(hashHasil)
    Note over C: hak freelancer 100%
  else klien diam sampai masa tinjau habis
    F->>C: klaimSetelahTinjau
    Note over C: hak freelancer 100%
  else klien keberatan sebelum masa tinjau habis
    K->>C: ajukanSengketa(hashHasil) + biaya
    alt penengah memutus tepat waktu
      P->>C: putuskanSengketa(bagianFreelancer)
      Note over C: nilai dibagi antara klien<br/>dan freelancer saja,<br/>biaya ke penengah
      P->>C: tarikSaldo
    else penengah diam sampai masa putusan habis
      F->>C: bagiRataSengketa (siapa pun)
      Note over C: masing-masing 50%,<br/>biaya kembali ke klien
    end
  end
  F->>C: tarikSaldo
  C->>F: ETH sesuai hak
  opt dana dibagi
    K->>C: tarikSaldo
    C->>K: ETH sesuai hak
  end
```

Tidak digambar: freelancer melewati tenggat. Klien memanggil `klaimSetelahTenggat`, lalu `tarikSaldo`.

### 5.3 Event

Setiap perubahan status mengeluarkan tepat satu event.

| Event | Parameter |
|---|---|
| `ProyekDibuat` | `uint256 id, address indexed klien, address indexed freelancer, address indexed penengah, uint256 nilai, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, uint8 persenBiaya, bytes32 hashDeskripsi` |
| `PenengahSiap` | `uint256 indexed id, address indexed penengah` |
| `SyaratDisetujui` | `uint256 indexed id, address indexed freelancer` |
| `ProyekDibatalkan` | `uint256 indexed id, uint256 nilai` |
| `HasilDiserahkan` | `uint256 indexed id, bytes32 indexed hashHasil, uint40 batasTinjau` |
| `HasilDisetujui` | `uint256 indexed id, bytes32 indexed hashHasil, uint256 nilai, uint256 biayaPenengah` |
| `DiklaimSetelahTinjau` | `uint256 indexed id, uint256 nilai` |
| `DiklaimSetelahTenggat` | `uint256 indexed id, uint256 nilai` |
| `SengketaDiajukan` | `uint256 indexed id, uint40 batasPutusan, uint256 biaya` |
| `SengketaDiputus` | `uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, uint256 biayaPenengah` |
| `SengketaDibagiRata` | `uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, address pemanggil` |
| `SaldoDitarik` | `address indexed penerima, uint256 nominal` |

Solidity membatasi tiga parameter `indexed`. Di `ProyekDibuat`, ketiganya dipakai untuk alamat supaya web bisa mencari proyek menurut peran.

`biayaPenengah` adalah jumlah yang menjadi hak penengah pada transaksi itu: 0 kalau tidak ada sengketa atau biayanya kembali ke klien. `bagianKlien` tidak memasukkan biaya yang kembali.

### 5.4 Custom error

| Error | Parameter |
|---|---|
| `NilaiNol`, `AlamatTidakValid`, `PeranGanda`, `TenggatTidakValid`, `MasaTidakValid`, `BiayaTidakValid`, `HashKosong`, `BukanKlien`, `BukanFreelancer`, `BukanPenengah`, `PenengahSudahSiap`, `PenengahBelumSiap`, `SaldoKosong`, `TransferGagal` | Tidak ada |
| `ProyekTidakAda` | `uint256 id` |
| `StatusTidakSesuai` | `Status sekarang` |
| `TenggatTerlewat`, `TenggatBelumLewat` | `uint40 tenggat` |
| `MasaTinjauHabis`, `MasaTinjauBelumHabis` | `uint40 batasTinjau` |
| `MasaPutusanHabis`, `MasaPutusanBelumHabis` | `uint40 batasPutusan` |
| `HashTidakCocok` | `bytes32 tercatat` |
| `BagianMelebihiNilai` | `uint256 bagian, uint256 nilai` |
| `BiayaTidakSesuai` | `uint256 wajib` |
| `ReentrancyGuardReentrantCall` | Dari OpenZeppelin |

### 5.5 Pengiriman transaksi dari skrip

| Hal | Aturan | Alasan |
|---|---|---|
| Hash transaksi | Tanda tangani dulu, hitung hash, baru kirim | Di Hardhat, RPC melempar error saat transaksi revert walaupun transaksinya masuk blok |
| Gas untuk uji penolakan | Batas gas eksplisit 1.000.000 (dinaikkan dari 300.000 di S4 setelah gas diukur) | Tanpa ini, ethers menghentikan transaksi yang akan revert sebelum dikirim, sehingga tidak ada bukti on-chain |
| Alasan penolakan | Setelah receipt status 0, ulangi dengan `eth_call` pada blok yang sama, lalu simpan | Receipt tidak memuat alasan |
| Koneksi putus | Cek receipt dari hash yang sudah dihitung sebelum mengirim ulang | Mencegah proyek ganda |
| Polling | `pollingInterval` 1.000 ms | Bawaan ethers 4.000 ms, terlalu kasar untuk mengukur latensi |

Web memakai cara biasa: simulasi dulu, tampilkan alasan penolakan, baru minta tanda tangan.

## 6. Model ancaman

Status: **DITANGANI** (kontrak mencegahnya), **DIBATASI** (masih bisa terjadi, kerugiannya ada batasnya), **TIDAK DITANGANI**.

| ID | Ancaman | Status | Penjelasan | Bukti |
|---|---|---|---|---|
| A1 | Klien menghilang setelah menerima hasil | DITANGANI | Freelancer mengklaim 100% setelah masa tinjau | U26, SK2 |
| A2 | Freelancer menghilang setelah menyetujui syarat | DITANGANI | Klien mengambil 100% setelah tenggat. Waktunya tetap hilang | U28, SK3 |
| A3 | Penengah diam | DIBATASI | Dana dibagi 50:50. Pihak yang benar rugi 50%. Penengah kehilangan biayanya, yang kembali ke klien | U37, U56, SK6 |
| A4 | Penengah memihak, disuap, atau bersekongkol | DIBATASI | Freelancer yang benar bisa rugi 100% nilai **proyek itu**; klien yang benar bisa rugi 100% ditambah biaya. Biaya penengah tidak mencegah ini. Penengah tidak bisa mengambil nilai proyek untuk alamatnya sendiri lewat kontrak, tidak bisa menyentuh proyek lain, dan tidak bisa bertindak tanpa sengketa | U32, U35, U50, U52, SK7 |
| A5 | Penengah adalah alamat mati atau salah ketik | DITANGANI | Proyek tidak bisa berjalan sebelum penengah mengirim transaksi sendiri | U13 |
| A6 | Penengah adalah akun kedua milik klien, atau milik freelancer yang menyarankannya | TIDAK DITANGANI | Kontrak hanya menolak alamat yang sama. Biaya juga tidak menghalangi, karena kembali ke kantong pelaku. Perlindungannya di luar kontrak: periksa identitas penengah lewat kanal resminya sendiri, bukan dari pesan lawan transaksi (K13) | U04, U52 |
| A7 | Klien bersengketa tanpa alasan | DIBATASI | Kalau penengah memutus dengan benar, klien rugi sebesar biaya. Kalau penengah diam, klien menghemat 50% dan biayanya kembali | U37, U56, SK5, SK6 |
| A8 | Freelancer menyerahkan berkas asal-asalan pada detik terakhir | DIBATASI | Klien selalu mendapat masa tinjau penuh untuk bersengketa. Kalau klien lalai, freelancer mendapat 100% | U18, U53, SK8 |
| A9 | Reentrancy saat penarikan | DITANGANI | Dua lapis: `saldoTarik` dinolkan sebelum kirim, dan `ReentrancyGuard`. Fungsi lain tidak mengirim ETH sama sekali | U42 |
| A10 | Penerima menolak ETH atau menghabiskan gas | DITANGANI untuk pihak lain | Keputusan tidak mengirim ETH, jadi tidak bisa digagalkan. Hanya hak penerima itu sendiri yang tertahan, dan tidak ada fungsi pengalihan alamat | U41 |
| A11 | Berkas ditukar tepat sebelum klien menyetujui atau bersengketa | DITANGANI | `setujuiHasil` dan `ajukanSengketa` mencocokkan hash | U24, U57 |
| A12 | Syarat diubah setelah disetujui | DITANGANI | Tidak ada fungsi untuk mengubah syarat | U50 |
| A13 | Pembuat aplikasi mengambil atau membekukan dana | DITANGANI | Tidak ada pemilik, jeda, atau upgrade | U50 |
| A14 | ETH dipaksa masuk ke kontrak | DITANGANI | Hak dihitung dari catatan, bukan dari saldo kontrak. ETH yang dipaksa masuk tidak bisa diambil siapa pun | U49 |
| A15 | Transaksi terlambat masuk blok di dekat batas waktu | DIBATASI | Jaringan padat bisa membuat pihak yang menunda kehilangan haknya. Web menyarankan bertindak jauh sebelum batas dan memperingatkan masa di bawah 1 hari | U20, U31, U36 |
| A16 | Freelancer mencatat hash tanpa memberikan berkas | DIBATASI | Klien bersengketa. Penengah meminta berkas yang hash-nya cocok (4.3) | Prosedur, bukan kode |
| A17 | Kunci salah satu pihak bocor | TIDAK DITANGANI | Pencuri bertindak sebagai pihak itu, sebatas proyeknya dan `saldoTarik` miliknya | Tidak ada |
| A18 | Web atau RPC palsu | TIDAK DITANGANI | Aturan kontrak tetap berlaku, tetapi tampilan bisa salah. Cocokkan dengan explorer | Pemeriksaan manual |
| A19 | Alamat, nominal, dan pola kerja terlihat umum | TIDAK DITANGANI | Sifat blockchain publik. Isi deskripsi dan berkas tidak ikut terbuka | Tidak ada |
| A20 | Klien memakai hasil kerja lalu tetap bersengketa | DIBATASI | Penengah bisa memutus 100% untuk freelancer. Kontrak tidak melindungi hak cipta | U32, SK5 |
| A21 | Penengah memutus asal-asalan hanya untuk mendapat biaya | TIDAK DITANGANI | Kontrak tidak bisa membedakan putusan yang dipikirkan dari yang asal. Yang menahannya hanya kepentingan penengah pada pekerjaan berikutnya (K13) | Bagian C model |
| A22 | Klien mengalah sesaat sebelum putusan supaya penengah bekerja gratis | DITANGANI | Sebelum batas putusan, biaya tetap menjadi hak penengah | U56 |
| A23 | Freelancer menyerahkan hasil asal-asalan untuk memaksa klien membayar biaya | DIBATASI | Kerugian klien paling banyak sebesar biaya kalau penengah memutus benar. Freelancer tidak mendapat apa pun, tetapi juga tidak didenda | SK4 |
| A24 | Klien tidak punya ETH untuk biaya saat ingin bersengketa | DIBATASI | Klien kehilangan hak bersengketa kalau masa tinjau habis. L2 dan L3 memberi tahu jumlahnya sejak awal | U55 |
| A25 | Rekam jejak penengah dipalsukan dengan proyek pura-pura | TIDAK DITANGANI | Membuat proyek antar akun sendiri hanya butuh gas. L3 menyebut rekam jejak sebagai petunjuk, bukan bukti, dan menampilkan jumlah klien yang berbeda | Tidak ada |

### 6.1 Telusur kecurangan pada rancangan terpilih

Contoh dengan nilai 0,01 ETH dan biaya 0,0005 ETH. Angka adalah perubahan dompet sejak dana disetor, tanpa gas; "+" berarti diterima dari kontrak, "-" berarti biaya yang keluar dan tidak kembali. Ini perhitungan rancangan, bukan hasil uji.

| ID | Kejadian | Klien | Freelancer | Penengah | Siapa yang dirugikan |
|---|---|---|---|---|---|
| T1 | Hasil baik, klien curang bersengketa, penengah memutus benar | -0,0005 | +0,01 | +0,0005 | Hanya klien yang curang |
| T2 | Hasil buruk, klien bersengketa, penengah memutus benar | +0,01 dan -0,0005 | 0 | +0,0005 | Klien jujur, 5% |
| T3 | Penengah diam | +0,005, biaya kembali | +0,005 | 0 | Pihak yang benar, 50% |
| T4 | Penengah memutus 50:50 tanpa membaca | +0,005 dan -0,0005 | +0,005 | +0,0005 | Pihak yang benar, 50%; klien jujur 55% |
| T5 | Penengah adalah akun kedua klien, hasil baik | +0,01 | 0 | +0,0005, kembali ke klien | Freelancer, 100% |
| T6 | Penengah adalah akun kedua freelancer, hasil buruk | -0,0005 | +0,01 | +0,0005, kembali ke freelancer | Klien, 105% |
| T7 | Klien mengalah tepat sebelum putusan | -0,0005 | +0,01 | +0,0005 | Tidak ada pihak jujur |
| T8 | Penengah diam, klien mengalah setelah batas putusan | biaya kembali | +0,01 | 0 | Tidak ada |
| T9 | Penengah meminta sogokan ke kedua pihak | Paling buruk seperti T5 atau T6 | Paling buruk seperti T5 | Sogokan di luar kontrak | Pihak yang tidak menyogok |
| T10 | Freelancer mengganti berkas tepat sebelum sengketa | Transaksi ditolak, biaya tidak terpotong | Masa tinjau mulai lagi | 0 | Tidak ada |

Kesimpulannya: versi 3 memperbaiki T1 dan mengurangi kemungkinan T3. T4, T5, T6, dan T9 **tidak** diselesaikan kontrak, dan harus ditulis sebagai keterbatasan.

## 7. Kasus uji dan eksperimen

### 7.1 Kasus uji kontrak

Setiap tes gagal hanya melanggar satu aturan, kecuali U46. "Orang lain" selalu memakai akun keempat.

| ID | Kasus | Hasil yang diharapkan |
|---|---|---|
| U01 | Buat proyek dengan nilai baku | ID 1, semua kolom benar termasuk `persenBiaya` 5, saldo kontrak 0,01 ETH, `ProyekDibuat` benar, `jumlahProyek` 1 |
| U02 | Setor 0 | `NilaiNol` |
| U03 | Freelancer atau penengah = alamat 0; = alamat kontrak | `AlamatTidakValid` |
| U04 | Klien = freelancer; klien = penengah; freelancer = penengah | `PeranGanda` |
| U05 | Tenggat = waktu blok; 365 hari + 1 detik; tepat 365 hari | `TenggatTidakValid`; `TenggatTidakValid`; berhasil |
| U06 | Tiap masa: 2 menit - 1 detik; 30 hari + 1 detik; tepat 2 menit; tepat 30 hari | `MasaTidakValid` dua kali; berhasil dua kali |
| U07 | Hash deskripsi 0 | `HashKosong` |
| U08 | Kirim ETH langsung ke kontrak; panggil fungsi yang tidak ada | Revert, saldo tetap |
| U09 | Penengah menerima peran | `penengahSiap` true, status tetap `Dibuat`, `PenengahSiap` |
| U10 | Klien, freelancer, dan orang lain menerima peran; penengah menerima dua kali | `BukanPenengah`; `PenengahSudahSiap` |
| U11 | Freelancer menyetujui syarat | Status `Berjalan`, `SyaratDisetujui` |
| U12 | Klien, penengah, dan orang lain menyetujui syarat | `BukanFreelancer` |
| U13 | Freelancer menyetujui sebelum penengah siap | `PenengahBelumSiap` |
| U14 | Menyetujui satu detik sebelum tenggat; tepat pada tenggat | Berhasil; `TenggatTerlewat` |
| U15 | Klien membatalkan: sebelum penengah siap, sesudahnya, dan setelah tenggat | Status `Dibatalkan`, hak klien 100% |
| U16 | Freelancer, penengah, dan orang lain membatalkan | `BukanKlien` |
| U17 | Klien membatalkan setelah syarat disetujui | `StatusTidakSesuai(Berjalan)` |
| U18 | Freelancer menyerahkan hasil | Hash dan `batasTinjau` benar, `HasilDiserahkan` |
| U19 | Klien, penengah, dan orang lain menyerahkan; hash 0 | `BukanFreelancer`; `HashKosong` |
| U20 | Menyerahkan satu detik sebelum tenggat; tepat pada tenggat | Berhasil; `TenggatTerlewat` |
| U21 | Menyerahkan ulang sebelum tenggat; setelah tenggat; saat sengketa | Hash dan `batasTinjau` baru, dua event; `TenggatTerlewat`; `StatusTidakSesuai` |
| U22 | Klien menyetujui hasil | Status `Selesai`, `saldoTarik` freelancer = nilai, saldo kontrak belum berkurang |
| U23 | Freelancer, penengah, dan orang lain menyetujui hasil | `BukanKlien` |
| U24 | Klien menyetujui hash lama setelah freelancer menyerahkan ulang | `HashTidakCocok(hash baru)` |
| U25 | Klien menyetujui saat sengketa; setelah masa tinjau habis | Keduanya berhasil, hak freelancer 100%. Tujuan biaya diperiksa di U56 |
| U26 | Freelancer mengklaim tepat pada `batasTinjau` | Status `Selesai`, hak freelancer 100% |
| U27 | Mengklaim satu detik sebelumnya; pihak lain mengklaim | `MasaTinjauBelumHabis`; `BukanFreelancer` |
| U28 | Klien mengklaim tepat pada tenggat | Status `Dikembalikan`, hak klien 100% |
| U29 | Mengklaim satu detik sebelumnya; pihak lain mengklaim; hasil sudah diserahkan lalu tenggat lewat | `TenggatBelumLewat`; `BukanKlien`; `StatusTidakSesuai(Diserahkan)` |
| U30 | Klien bersengketa satu detik sebelum `batasTinjau` dengan hash dan biaya yang benar | Status `Disengketakan`, `batasPutusan` benar, saldo kontrak = nilai + biaya, belum ada hak yang tercatat |
| U31 | Bersengketa tepat pada `batasTinjau`; freelancer, penengah, dan orang lain bersengketa; bersengketa dua kali | `MasaTinjauHabis`; `BukanKlien`; `StatusTidakSesuai` |
| U32 | Penengah memutus bagian 0; sebagian; seluruh nilai | Hak klien dan freelancer benar dan jumlahnya sama dengan nilai; hak penengah = biaya di ketiga kasus |
| U33 | Bagian = nilai + 1 wei | `BagianMelebihiNilai` |
| U34 | Klien, freelancer, dan orang lain memutus; penengah proyek lain memutus | `BukanPenengah` |
| U35 | Penengah memutus pada delapan status lain | `StatusTidakSesuai` |
| U36 | Memutus satu detik sebelum `batasPutusan`; tepat pada batas | Berhasil; `MasaPutusanHabis` |
| U37 | Orang lain membagi rata tepat pada `batasPutusan`, nilai 101 wei, biaya 5 wei | Freelancer 50, klien 51 + 5, penengah 0, pemanggil 0 |
| U38 | Membagi rata satu detik sebelumnya | `MasaPutusanBelumHabis` |
| U39 | Tarik saldo dari satu proyek; dari dua proyek sekaligus | ETH diterima tepat, `saldoTarik` 0, `SaldoDitarik` |
| U40 | Tarik saat hak 0; tarik dua kali | `SaldoKosong` |
| U41 | Klien, lalu penengah, berupa kontrak yang menolak ETH dan yang menghabiskan gas; sengketa diputus 60:40 | Putusan berhasil; pihak lain tetap bisa menarik; penarikan pihak yang menolak ETH gagal dan haknya tetap tercatat |
| U42 | Penerima memanggil ulang `tarikSaldo` saat menerima ETH: errornya diteruskan; errornya ditangkap | Panggilan dalam ditolak `ReentrancyGuardReentrantCall`. Lalu: `TransferGagal` dan hak tetap; dana keluar tepat satu kali |
| U43 | ID 0 dan ID yang belum ada, untuk F2 sampai F11 dan `ambilProyek` | `ProyekTidakAda` |
| U44 | Matriks penuh 10 fungsi x 9 status dengan peran yang benar | 12 berhasil, masing-masing dengan tepat satu event status; 78 ditolak `StatusTidakSesuai` |
| U45 | Matriks penuh peran sesuai bagian 3 | Sesuai tabel |
| U46 | Dua aturan berurutan dilanggar bersamaan, untuk setiap pasangan | Error mengikuti urutan 5.1 |
| U47 | Dua proyek dengan pihak bertukar peran berjalan bersamaan | Status dan dana tidak saling memengaruhi |
| U48 | Urutan acak minimal 1.000 langkah pada beberapa proyek, seed dicatat | Aturan akuntansi 4.1 benar setelah setiap langkah; semua proyek bisa ditutup dan saldo kontrak kembali 0 |
| U49 | ETH dipaksa masuk lewat kontrak pembantu | Semua hak tetap benar dan bisa ditarik |
| U50 | Periksa ABI | Hanya fungsi di 5.1; tidak ada fungsi pemilik, `putuskanSengketa` tidak punya parameter alamat, dan hanya `buatProyek` serta `ajukanSengketa` yang menerima ETH |
| U51 | Transaksi yang ditolak dikirim dengan gas eksplisit | Receipt status 0, jumlah log 0 |
| U52 | Penengah memutus 0 untuk freelancer walaupun hasilnya baik | Berhasil, dan penengah tetap menerima biaya. Mendokumentasikan batas perlindungan |
| U53 | Klien lalai, berkas asal-asalan, masa tinjau habis | Freelancer mendapat 100%. Mendokumentasikan batas perlindungan |
| U54 | Persen biaya 0; 21; 1; 20. Nilai 99 wei dengan 1%; nilai 100 wei dengan 1% | `BiayaTidakValid` dua kali; berhasil dua kali. `BiayaTidakValid`; berhasil dengan biaya 1 wei |
| U55 | Bersengketa dengan 0; biaya - 1 wei; biaya + 1 wei; tepat | `BiayaTidakSesuai(biaya)` tiga kali, saldo kontrak tetap; berhasil |
| U56 | Tujuan biaya: diputus; klien mengalah satu detik sebelum `batasPutusan`; klien mengalah tepat pada `batasPutusan`; dibagi rata; klien menyetujui tanpa sengketa | Penengah; penengah; klien; klien; tidak ada biaya. `biayaPenengah` di event sesuai |
| U57 | Freelancer menyerahkan ulang, lalu klien bersengketa dengan hash lama | `HashTidakCocok(hash baru)`, biaya tidak terpotong |
| U58 | Penengah berupa kontrak penerus panggilan | Bisa menerima peran, memutus, dan menarik biayanya |

### 7.2 Daftar eksperimen

| ID | Pertanyaan | Jaringan | Ulangan |
|---|---|---|---|
| E1 | Apakah fungsi, hak akses, dan status benar? | Lokal | U01 sampai U58, sekali per commit |
| E2 | Berapa dana yang hilang atau tertahan kalau satu pihak menghilang atau berselisih? | Lokal; SK2, SK3, dan SK4 juga di Sepolia | 3 cara bayar x 10 skenario; lokal 3 kali, Sepolia 1 kali |
| E3 | Berapa gas per fungsi dan per proyek? | Lokal dan receipt Sepolia | Semua fungsi pengubah data |
| E4 | Berapa latensinya? | Sepolia | 30 proyek jalur normal dan 30 transfer biasa, bergantian |

### 7.3 E2, perbandingan tiga cara bayar

- **BM, bayar di muka:** klien mentransfer langsung ke freelancer sebelum pekerjaan dimulai.
- **BB, bayar di belakang:** klien mentransfer langsung setelah menerima dan menyetujui hasil.
- **FC, FreelanceChain.**

BM dan BB adalah transfer ETH biasa dari skrip, tanpa kontrak. Penengah tidak dipakai di BM dan BB, karena tidak ada yang bisa memaksa hasilnya.

Setiap skenario menetapkan lebih dulu siapa yang berhak (N = nilai proyek, B = biaya penengah, nilai baku B = 5% N). "Hasil baik" dan "hasil buruk" adalah label skenario, bukan penilaian sistem.

| ID | Skenario | Yang berhak | BM: hilang | BB: hilang | FC: hilang |
|---|---|---|---|---|---|
| SK1 | Normal | Freelancer N | 0 | 0 | 0 |
| SK2 | Klien menghilang setelah hasil diserahkan | Freelancer N | 0 | Freelancer N | 0 |
| SK3 | Freelancer menghilang sebelum menyerahkan hasil | Klien N | Klien N | 0 | 0 |
| SK4 | Sengketa, hasil buruk, penengah jujur | Klien N | Klien N | 0 | **Klien B** |
| SK5 | Sengketa, hasil baik, klien curang, penengah jujur | Freelancer N | 0 | Freelancer N | 0 |
| SK6a | Seperti SK4, penengah diam | Klien N | Klien N | 0 | **Klien N/2** |
| SK6b | Seperti SK5, penengah diam | Freelancer N | 0 | Freelancer N | **Freelancer N/2** |
| SK7a | Seperti SK5, penengah bersekongkol dengan klien | Freelancer N | 0 | Freelancer N | **Freelancer N** |
| SK7b | Seperti SK4, penengah bersekongkol dengan freelancer | Klien N | Klien N | 0 | **Klien N + B** |
| SK8 | Hasil buruk, klien jujur tetapi lalai sampai masa tinjau habis | Klien N | Klien N | 0 | **Klien N** |

Isi tabel adalah perhitungan rancangan, bukan hasil uji. Hal yang wajib ditulis di makalah:

1. Hasil dana bersifat pasti, bukan acak. Pengulangan hanya memeriksa bahwa skrip konsisten, jadi jangan memakai statistik untuk dana.
2. FreelanceChain tidak selalu terbaik. Di SK4, SK6, SK7, dan SK8 ada kerugian, dan di setiap skenario tunggal ada cara bayar langsung yang juga tanpa kerugian. Kelebihannya: BM gagal kalau freelancer yang tidak jujur, BB gagal kalau klien yang tidak jujur, sedangkan FC membatasi kerugian pihak jujur menjadi 0 atau sebesar B (SK2 sampai SK5) selama penengah memutus dengan benar dan klien tidak lalai.
3. SK4, SK6, SK7, dan SK8 tidak boleh dihilangkan dari laporan. SK5 dilaporkan bersama biaya B yang ditanggung klien curang.
4. Skenario disusun oleh kelompok sendiri. Tabel ini menunjukkan perilaku aturan, bukan seberapa sering kecurangan terjadi di dunia nyata.

### 7.4 Metrik

| Metrik | Cara hitung |
|---|---|
| Dana hilang | Untuk tiap pihak: max(0, hak menurut skenario - yang diterima dari nilai proyek) + biaya penengah yang disetor dan tidak kembali, untuk pihak yang jujur. Gas tidak dihitung |
| Biaya penengah | Yang disetor, yang diterima penengah, dan siapa yang menanggung |
| Lama dana tertahan | Dari dana keluar dari dompet klien sampai masuk ke dompet penerima, dalam detik waktu blok. Dilaporkan bersama parameter masa, karena nilainya mengikuti parameter |
| Jumlah transaksi | Semua transaksi sampai dana diterima, dipisah per pihak |
| Gas | `gasUsed` dari receipt, per fungsi dan total per skenario. Selisih terhadap transfer biasa dalam gas dan kali lipat |
| Latensi transaksi | Dari sesaat sebelum kirim sampai receipt 1 konfirmasi. Median, persentil 95, minimum, maksimum, per fungsi |

Kondisi gas yang dipisah: `serahkanHasil` pertama dan ulang; keputusan yang mengisi `saldoTarik` kosong dan yang sudah berisi.

Beban E4: 30 proyek x 6 transaksi (F1, F2, F3, F5, F6, F12) = 180 transaksi, ditambah 30 transfer. Dengan blok 12 detik dan 1 sampai 2 blok per transaksi, perkiraannya 42 sampai 84 menit. Nilai proyek E4 cukup 0,0005 ETH: 30 proyek butuh 0,015 ETH. Saldo klien uji 0,01999 ETH (Etherscan, 31 Des) turun menjadi sekitar 0,010 ETH setelah proyek normal di R8, jadi tidak cukup. Sebelum E4 dan bagian Sepolia dari E2, dana uji dikembalikan dari akun freelancer uji ke klien uji. Transaksi pengembalian dicatat terpisah dan tidak dihitung sebagai data uji. Gas E4 kecil: di bawah 0,0001 ETH pada harga 31 Des (0,0023 gwei). Kalau saldo atau waktu kurang, turunkan menjadi 10 proyek dan tulis jumlahnya apa adanya.

### 7.5 Format data mentah

Semua file di `data/hasil/`. Nilai ETH disimpan dalam wei sebagai teks. Waktu dalam UTC, format ISO 8601. File hasil tidak pernah diedit dengan tangan, dan percobaan yang galat tetap disimpan.

| File | Kolom |
|---|---|
| `meta.json` | `idUji, commit, waktuMulai, waktuSelesai, chainId, alamatKontrak, versiNode, versiHardhat, versiSolc, label` |
| `skenario.csv` | `idUji, skenario, caraBayar, ulangan, nilaiWei, hakKlienWei, hakFreelancerWei, terimaKlienWei, terimaFreelancerWei, biayaSetorWei, terimaPenengahWei, biayaKembaliWei, hilangKlienWei, hilangFreelancerWei, tertahanDetik, tenggatDetik, masaTinjauDetik, masaPutusanDetik, jumlahTx, gasTotal, statusAkhir, txHash` |
| `gas.csv` | `idUji, chainId, fungsi, kondisi, caraBayar, gasUsed, hargaGasWei, txHash` |
| `latensi.csv` | `idUji, urutan, caraBayar, fungsi, waktuKirim, waktuReceipt, latensiMs, blok, status, txHash` |

`terimaKlienWei` tidak memasukkan gas dan tidak memasukkan biaya yang kembali. `txHash` di `skenario.csv` boleh berisi beberapa nilai yang dipisah titik koma.

## 8. Catatan keputusan

### K1. Penengah diam: 50:50

Pertanyaannya: apakah aturan ini bisa disalahgunakan? **Bisa.** Klien yang curang dapat bersengketa atas hasil yang baik dan menghemat 50%. Freelancer yang menyerahkan berkas asal-asalan dapat menerima 50%. Keduanya hanya terjadi kalau penengah diam.

| Aturan kalau penengah diam | Hasil baik, klien curang | Hasil buruk, klien jujur | Kerugian terburuk pihak jujur |
|---|---|---|---|
| **50:50 (dipilih)** | Freelancer rugi 50% | Klien rugi 50% | **50%** |
| Semua ke klien | Freelancer rugi 100% | 0 | 100%. Klien yang memilih penengah, jadi ia bisa memilih yang akan diam |
| Semua ke freelancer | 0 | Klien rugi 100% | 100%. Freelancer cukup membujuk penengah untuk diam |
| Dana tetap terkunci | Freelancer rugi 100% | Klien rugi 100% | 100%, dan melanggar syarat tidak ada dana terkunci |
| Penengah cadangan | Bergantung pada cadangan | Bergantung pada cadangan | Masalah yang sama terulang, ditambah fungsi dan peran baru |

Pengaman tambahan: penengah harus menyatakan siap (K2), masa putusan disetujui freelancer di awal, sengketa hanya bisa diajukan dalam masa tinjau (K3), dan klien tetap bisa mengalah dengan `setujuiHasil`. Setelah masa putusan habis, penengah tidak bisa memutus lagi. Tanpa aturan itu, akan ada perlombaan transaksi antara putusan dan pembagian rata.

**Koreksi versi 3.** Versi 2 menganggap penengah yang diam sebagai pengecualian. Untuk penengah asing yang tidak dibayar, diam justru pilihan yang paling masuk akal: memutus hanya menambah kerja dan gas. Akibatnya klien curang bisa mengandalkan 50%. Karena itu biaya ditambahkan (K11), dan aturan 50:50 kembali menjadi jaring pengaman.

### K2. Penengah harus bersedia

Klien yang mengisi alamat penengah. Tanpa K2, klien curang cukup memasukkan alamat mati, menerima hasil, bersengketa, lalu pasti mendapat kembali 50%. Salah ketik alamat berakibat sama. Biayanya satu fungsi dan satu transaksi. Alternatif yang ditolak: memeriksa apakah alamat pernah bertransaksi, karena kontrak tidak bisa mengetahuinya. K2 membuktikan alamat itu aktif di awal, bukan bahwa ia akan tetap aktif atau jujur.

### K3. Sengketa hanya dari klien

| Keadaan | Perlu sengketa? |
|---|---|
| Klien tidak menjawab | Tidak. Freelancer menunggu masa tinjau habis |
| Freelancer tidak menyerahkan hasil | Tidak. Klien menunggu tenggat |
| Freelancer baru selesai sebagian menjelang tenggat | Freelancer menyerahkan bagian yang ada. Klien menyetujui atau bersengketa, dan penengah bisa membagi |
| Klien keberatan dengan hasil | **Ya**, satu-satunya keadaan yang tidak bisa diselesaikan aturan waktu |

Freelancer tidak butuh tombol sengketa karena diamnya klien sudah menguntungkannya. Kalau freelancer boleh bersengketa sebelum menyerahkan hasil, ia bisa menahan dana tanpa bekerja. Konsekuensinya, freelancer yang terlambat karena klien telat memberi bahan tetap kehilangan hak. Sarannya: serahkan apa yang ada sebelum tenggat.

### K4 dan K5. Penolakan dan revisi

Tombol "tolak" yang mengembalikan dana berarti klien menjadi hakim untuk dirinya sendiri. Tombol "minta revisi" yang memperpanjang waktu bisa dipakai berulang untuk menunda pembayaran. Karena itu klien punya tiga pilihan saja: setuju, bersengketa, atau diam.

Revisi tetap mungkin. Klien meminta lewat jalur biasa, freelancer menyerahkan ulang sebelum tenggat, dan masa tinjau dimulai lagi. Riwayat hash tetap ada di event. Penundaan ini terbatas karena penyerahan ulang ditolak setelah tenggat. Kalau masa tinjau hampir habis dan revisi belum datang, klien harus bersengketa; web menampilkan peringatan ini.

### K6. Catat hak, tarik sendiri

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| **Catat hak, lalu `tarikSaldo` (dipilih)** | Satu titik keluar ETH, pihak yang menolak ETH tidak mengganggu pihak lain, reentrancy mudah dijelaskan | Satu transaksi tambahan untuk penerima |
| Kirim langsung saat keputusan | Dana langsung masuk dompet | Satu penerima yang menolak ETH membatalkan putusan untuk kedua pihak |
| Coba kirim, catat kalau gagal | Biasanya langsung masuk | Dua jalur kode, dan penerima bisa menghabiskan gas pemanggil |

Kalimat sinopsis "dana cair ketika klien menyetujui" dipenuhi begini: persetujuan memindahkan hak atas dana secara tetap ke freelancer, lalu freelancer menariknya kapan saja tanpa izin siapa pun. Tulis penjelasan ini di makalah dan siapkan untuk responsi. Biaya transaksi tambahannya diukur di E3.

### K7. Tempat berkas

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| **Dipegang para pihak, hash dicocokkan di browser (dipilih)** | Tidak perlu server, akun, atau kunci API. Hasil kerja tidak terbuka untuk umum | Para pihak harus menyimpan dan mengirim berkas sendiri |
| IPFS dengan layanan pinning | Dikenal dosen, alamatnya berasal dari isi berkas | Siapa pun yang punya alamatnya bisa membuka berkas. Butuh kunci API yang tidak boleh ada di web tanpa server. Berkas hilang kalau tidak ada yang menyimpannya |
| Basis data atau penyimpanan awan | Paling mudah dipakai | Menambah server, akun, dan pihak yang harus dipercaya |

Kalau S5 selesai lebih cepat, IPFS dengan berkas terenkripsi boleh ditambahkan tanpa mengubah kontrak. Jawaban untuk "kenapa bukan IPFS?": kontrak hanya butuh hash, dan berkas hasil kerja tidak seharusnya terbuka untuk umum.

### K8. Hash deskripsi ikut dicatat

Penengah menilai hasil terhadap kesepakatan. Kalau hanya hasil yang punya hash, salah satu pihak bisa menunjukkan deskripsi yang sudah diubah. Biayanya satu slot penyimpanan. Deskripsinya sendiri tetap di luar blockchain, sesuai keputusan terkunci.

### K11. Biaya penengah

**Status:** diterima, 30 Desember 2026. **Diputuskan oleh:** sesi S3 revisi, atas masalah yang ditemukan Gilang.

**Masalahnya terdiri dari dua hal yang berbeda.** Pertama, kemauan: penengah tidak mendapat apa pun. Kedua, kepercayaan: dua orang asing sulit menyepakati orang yang sama. Biaya menyelesaikan yang pertama. Untuk yang kedua, tidak ada rancangan yang bisa membuat kepercayaan dari nol; pilihannya hanya memindahkan kepercayaan ke pihak luar yang bisa diperiksa, ke juri banyak orang, atau ke jaminan uang.

**Uji premis.** Pihak ketiga yang dipercaya dua orang asing tidak berarti keduanya saling dekat. Di Indonesia sudah ada jasa rekening bersama (rekber): dulu biasanya perorangan yang aktif di forum jual beli, dengan tarif sekitar 0,5 sampai 5% dari nilai transaksi ([Telkomsel](https://www.telkomsel.com/jelajah/jelajah-lifestyle/apa-itu-rekber-jenis-contoh-cara-transfer), dicek 30 Des 2026; artikel perusahaan, bukan jurnal). Pembeli dan penjual tidak saling kenal, tetapi sama-sama mengenal reputasi rekber itu, dan rekbernya dibayar. Jadi premis "penengah untuk dua orang asing tidak mungkin ada" salah, sedangkan temuan "tanpa bayaran tidak ada yang mau" benar. Bedanya dengan rekber: penengah FreelanceChain tidak pernah memegang uang proyek.

**Perbandingan rancangan**

| Rancangan | Bekerja untuk dua orang asing | Insentif penengah | Penengah curang atau akun samaran | Penengah diam | Kesulitan dan waktu | Gas | Mudah dijelaskan |
|---|---|---|---|---|---|---|---|
| 1. Versi 2, klaim dipersempit | Hanya kalau ada penengah sukarela | Tidak ada | Tidak dicegah | Kemungkinan besar terjadi, rugi 50% | Nol | Tetap | Ya, tetapi lubangnya mudah ditanyakan |
| **2a. Biaya disetor klien saat bersengketa (dipilih, bersama K13)** | Ya, kalau ada penengah luar yang bisa diperiksa | Jelas, hanya kalau menjawab | Tidak dicegah | Penengah rugi biayanya | Rendah: 5 fungsi berubah, status tetap, muat sebelum S5 | Proyek normal hampir tetap | Ya: "seperti rekber, tetapi tidak memegang uangnya" |
| 2b. Kedua pihak menyetor biaya, yang kalah membayar | Sama dengan 2a | Jelas | Tidak dicegah | Sama dengan 2a | Sedang: tambah sekitar 1 status dan 2 fungsi, matriks uji membesar | Lebih mahal saat sengketa | Lebih panjang |
| 3. Daftar penengah terbuka, jaminan atau reputasi di kontrak | Memudahkan mencari, tidak memastikan netral | Jelas | Tidak dicegah: putusan curang tidak bisa dibuktikan di kontrak, dan satu orang bisa mendaftarkan banyak akun | Bisa didenda, ini kelebihan utamanya | Tinggi: sekitar 4 fungsi dan akuntansi jaminan | Lebih mahal | Sedang |
| 4. Juri terdesentralisasi (Kleros) | Paling cocok secara teori | Jelas | Paling sulit, karena juri dipilih acak | Ditangani protokolnya | Tinggi: kontrak perantara, bukti, token, dan bergantung pada layanan luar | Lebih mahal | Sulit; demo bergantung pada juri di testnet |
| 5a. Jaminan dua pihak, hangus kalau tidak sepakat | Ya, tanpa pihak ketiga | Tidak perlu | Tidak ada penengah | Tidak ada penengah | Sedang | Sedang | Sedang; "uangnya hangus" sulit dibela |
| 5b. Bagi otomatis setiap ada sengketa | Tidak: klien selalu untung 50% dengan bersengketa | Tidak perlu | Tidak ada penengah | Tidak ada penengah | Turun | Turun | Ya, tetapi rusak |
| 6. Dua penengah, satu dari tiap pihak, putusannya dirata-rata | Tampak adil | Perlu dua biaya | Kerugian terburuk turun ke 50% | Perlu aturan tambahan | Sedang | Lebih mahal | Ya |

**Alasan memilih 2a**

1. Menutup lubang yang nyata dengan perubahan paling kecil. Status, jumlah fungsi, dan matriks 12 dari 90 tetap, sehingga tes dan diagram lama sebagian besar masih berlaku.
2. Biayanya sama apa pun putusannya, jadi tidak menambah alasan untuk memihak.
3. Klien curang yang kalah menanggung biaya. Di versi 2, bersengketa tanpa alasan tidak ada ruginya.
4. Kalimat sinopsis tetap benar: nilai proyek hanya dibagi antara klien dan freelancer. Biaya adalah setoran terpisah.
5. Selesai sebelum S5 perlu dimulai.

**Kelemahan yang diterima**

1. Klien jujur yang menang tetap kehilangan biaya. Rancangan 2b menghilangkan ini, dan pola itu sudah dipakai standar arbitrase Ethereum: kedua pihak menyetor, pemenang mendapat kembali setorannya, dan yang tidak menyetor sampai batas waktu dianggap kalah ([ERC-792](https://developer.kleros.io/en/latest/implementing-an-arbitrable.html)). Tidak dipilih karena freelancer jujur yang terlambat menyetor beberapa hari saja kehilangan 100%, freelancer harus punya modal, dan tambahan status mengambil waktu S5. Ini peningkatan pertama kalau dipakai sungguhan.
2. Biaya mendorong penengah **menjawab**, bukan menjawab **dengan benar**. Lihat K13.
3. Persekongkolan dan akun samaran tidak berkurang. Kerugian terburuk klien naik dari 100% menjadi 100% ditambah biaya.
4. Proyek kecil di mainnet kurang menarik bagi penengah. Pada aturan `amsterdam`, penengah memakai sekitar 441.643 gas untuk menerima peran, memutus, dan menarik (perkiraan salinan sekali pakai). Pada 1 gwei itu 0,00044 ETH, sehingga biaya 5% baru menutup gas kalau nilai proyek sekitar 0,0088 ETH ke atas, belum termasuk waktu kerjanya. Di Sepolia ini tidak terasa karena gasnya hampir gratis.

**Kenapa yang lain tidak dipilih**

- **3.** Jaminan hanya bisa memotong penengah yang diam, karena hanya itu yang bisa dibuktikan kontrak. Biaya yang hangus sudah memberi dorongan yang sama tanpa meminta penengah mengunci uang untuk sengketa yang mungkin tidak pernah terjadi. Mengundi penengah dari daftar juga lemah selama daftarnya kecil: satu orang cukup mendaftarkan banyak akun.
- **4.** Dokumentasi Kleros mencantumkan kontrak KlerosLiquid di Sepolia ([alamat](https://docs.kleros.io/developer/deployment-addresses)), jadi integrasi mungkin secara teknis. Apakah ada juri aktif di sana belum diperiksa. Juri banyak orang juga di luar lingkup plan, dan menurut Gabuthy (2023) insentifnya bisa membuat juri menebak suara mayoritas. Memasukkannya berarti memotong E4 dan sebagian S5. Jalannya tetap terbuka, lihat K13.
- **5a.** Rancangan jaminan ganda Asgaonkar dan Krishnamachari ([arXiv:1806.08379](https://arxiv.org/abs/1806.08379), makalah konferensi, tidak dihitung sebagai jurnal) bekerja karena barang digitalnya sudah punya hash yang diketahui sebelum transaksi, sehingga kontrak bisa memeriksa sendiri siapa yang salah. Hasil kerja freelance belum ada saat kontrak dibuat dan mutunya perlu dinilai. Tanpa pemeriksaan otomatis, jaminan berubah menjadi alat saling mengancam.
- **6.** Kalau tiap pihak memilih penengah yang membelanya, hasilnya selalu mendekati 50:50, sama dengan 5b. Penengah ketiga untuk memecah kebuntuan mengembalikan masalah awal.

**Hasil hitungan pilihan yang masuk akal** (bagian C model). Asumsinya semua pihak hanya mengejar uang, biaya kerja freelancer 60%, biaya kerja penengah 2%:

| Keadaan | Penengah | Klien, hasil baik | Klien, hasil buruk | Freelancer |
|---|---|---|---|---|
| Versi 2, penengah asing | Diam | Bersengketa | Bersengketa | Asal-asalan |
| Versi 2, sukarelawan jujur | Memutus benar | Setuju | Bersengketa | Kerja baik |
| Biaya 5% saja | Memutus asal | Bersengketa | Bersengketa | Asal-asalan |
| Biaya 5% dan reputasi yang bernilai | Memutus benar | Setuju | Bersengketa | Kerja baik |

Baris ketiga penting: **biaya saja tidak cukup**. Di versi 2 reputasi juga tidak menolong penengah asing, karena pekerjaan berikutnya sama-sama tidak dibayar; biaya itulah yang membuat reputasi bernilai. Angka reputasi di model adalah asumsi, bukan hasil pengukuran. Tabel ini menjelaskan arah dorongan, bukan perilaku orang sungguhan, dan tidak boleh ditulis sebagai hasil uji.

**Biaya deploy ulang.** Deploy 28 Desember memakai 9.439.163 gas dan hanya 0,000001 ETH, karena harga gasnya sekitar 0,0001 gwei. Saldo deployer 30 Desember 0,009999 ETH (dibaca di Etherscan). Versi 3 diperkirakan 10,33 juta gas (naik sekitar 9%), atau 0,0000011 ETH pada harga yang sama. Saldo itu cukup sampai harga gas sekitar 0,97 gwei, kira-kira 9.000 kali harga 28 Desember. Jadi saldo bukan penghalang; yang mahal adalah waktu kerja.

| Fungsi (`amsterdam`) | Versi 2 | Versi 3, perkiraan |
|---|---|---|
| Deploy | 9.439.163 | 10.329.697 |
| `buatProyek` | 688.889 | 689.605 |
| `ajukanSengketa` | 44.503 | 55.941 |
| `putuskanSengketa`, semua penerima baru | 257.691 | 369.042 |

Kolom versi 3 berasal dari salinan sekali pakai pada 30 Desember. **Jangan dipakai di makalah**; ukur ulang di S4 revisi.

### K12. Sengketa mencantumkan hash

Temuan S4: freelancer bisa menyerahkan ulang tepat sebelum sengketa masuk, sehingga yang disengketakan adalah berkas yang belum dilihat klien. Di versi 2 dananya tetap aman, jadi cukup ditulis sebagai batasan. Sekarang klien membayar untuk bersengketa, dan kontrak memang harus dipasang ulang, jadi perbaikannya hampir tanpa biaya. Freelancer bisa memakai penyerahan ulang untuk menunda sengketa, tetapi hanya sampai tenggat, dan setiap penyerahan memberi klien masa tinjau baru.

### K13. Siapa yang layak menjadi penengah

Biaya membuat penengah mau bekerja. Yang membuatnya hati-hati adalah peluang dipilih lagi, dan itu hanya ada kalau calon klien bisa melihat riwayatnya.

1. **Petunjuk di L2 dan L3.** Penengah tidak perlu dikenal secara pribadi. Yang perlu: identitasnya bisa diperiksa di luar aplikasi (moderator komunitas, penyedia rekber, konsultan), alamatnya dicocokkan lewat kanal resminya sendiri, dan ia tidak punya hubungan dengan salah satu pihak. Kalau ragu, jangan menyetujui syarat.
2. **Kartu rekam jejak di L3,** dihitung di browser dari event `ProyekDibuat`, `PenengahSiap`, `SengketaDiajukan`, `SengketaDiputus`, `SengketaDibagiRata`, dan `HasilDisetujui`: jumlah peran yang diterima, sengketa yang masuk, yang diputus, yang dibiarkan sampai dibagi rata, jumlah klien yang berbeda, dan berapa kali bekerja untuk klien proyek ini. Tidak perlu fungsi atau penyimpanan baru di kontrak.
3. **Kalimat wajib di kartu itu:** "Riwayat bisa dibuat-buat dengan akun sendiri. Anggap sebagai petunjuk, bukan jaminan."
4. **Penengah boleh berupa kontrak.** Alamat multisig dua dari tiga orang bisa menjadi penengah tanpa mengubah FreelanceChain, begitu juga kontrak perantara ke layanan arbitrase. U58 hanya membuktikan bahwa penengah boleh berupa kontrak. Multisig dan Kleros sendiri tidak dibuat dan tidak diuji.

Aplikasi tidak memuat daftar penengah pilihan pembuat, karena itu menjadikan pembuat aplikasi pihak yang harus dipercaya.

### Yang ditinjau ulang kalau dipakai sungguhan

Masa minimal dinaikkan ke hitungan hari, audit pihak ketiga, biaya yang disetor kedua pihak dan ditanggung yang kalah (rancangan 2b), penengah berupa multisig atau layanan arbitrase, stablecoin supaya nilai proyek tidak naik turun, dan Layer 2 supaya biaya proyek kecil masuk akal.

## 9. Telusur janji sinopsis

| ID | Janji di sinopsis | Fungsi atau layar | Pengujian |
|---|---|---|---|
| J1 | Pembayaran ditahan di kontrak sampai disetujui, tenggat terlewat, atau sengketa diputus | F1, F6, F8, F10 | U01, U22, U28, U32, U44, U48 |
| J2 | Aturan pencairan disepakati sebelum pekerjaan dimulai | F3 | U11, U13, U44 |
| J3 | Aturan tidak bisa diubah sepihak oleh klien, freelancer, maupun pembuat aplikasi | Tidak ada fungsinya | U45, U50 |
| J4 | Sistem tidak menilai mutu | Tidak ada fungsinya | U52, U53 |
| J5 | Klien membuat proyek berisi nilai, tenggat, masa tinjau, alamat freelancer dan penengah, lalu menyetor | F1, L2 | U01 sampai U07, U54 |
| J6 | Freelancer menyetujui syarat | F3, L3 | U11 sampai U14 |
| J7 | Freelancer mencatat hash berkas hasil | F5, L3 | U18 sampai U21 |
| J8 | Dana cair ketika klien menyetujui | F6, F12, L5 | U22, U39, SK1 |
| J9 | Klien diam sampai masa tinjau habis: freelancer menarik dana | F7, F12 | U26, U27, SK2 |
| J10 | Freelancer melewati tenggat: klien mengambil dana kembali | F8, F12 | U28, U29, SK3 |
| J11 | Penengah hanya membagi dana antara kedua pihak, tidak ke alamat lain. Berlaku untuk nilai proyek; biaya penengah adalah setoran terpisah dengan jumlah yang sudah disepakati | F10 | U32 sampai U36, U50, U56 |
| J12 | Setiap perubahan status dicatat sebagai event | Bagian 5.3, L4 | U44 |
| J13 | Kontrak Solidity terpasang di Sepolia | Skrip deploy | Satu proyek normal dan satu transaksi ditolak di Sepolia, S4 |
| J14 | Aturan tetap berlaku walaupun server aplikasi mati | Kontrak | Satu proyek diselesaikan lewat Etherscan tanpa web, S6 |
| J15 | Kode dan transaksi bisa diperiksa di explorer | Verifikasi kode | Diperiksa saat deploy, S4 |
| J16 | Skenario kecurangan diuji dengan ETH testnet | Skrip skenario | E2, bagian Sepolia |
| J17 | Berkas dan deskripsi disimpan di luar blockchain | Bagian 4.2, L2, L3 | Uji black box: berkas cocok, berkas diubah 1 byte, S6 |
| J18 | Hardhat lokal sebagai cadangan demo | Skrip deploy lokal | Latihan demo dengan internet dimatikan, S8 |
| J19 | Aplikasi web untuk klien, freelancer, dan penengah | L1 sampai L5 | Uji black box per layar dan per peran, S6 |
| J20 | Pengujian fungsi, hak akses, gas, dan latensi | E1, E3, E4 | E1, E3, E4 |
| J21 | Tiga skenario pada pembayaran langsung dan FreelanceChain, dana hilang atau tertahan dibandingkan | Skrip skenario | E2: SK2, SK3, SK4 sampai SK7 |
| J22 | Proyek dan pengguna adalah data simulasi | Kolom `label`, label di semua layar | Pemeriksaan format, S5 |
| J23 | Laporan teknis | Makalah | S7 |

## 10. Rencana kerja S4 revisi

S4 versi 2 (tugas 1 sampai 9) selesai 28 Desember 2026 di commit `c58b8c3`. Yang berikut adalah perubahan untuk versi 3. Pola kerjanya sama: tulis tes, lihat gagal, tulis kode, lihat lolos, commit.

| No | Tugas | Selesai kalau |
|---|---|---|
| R1 | Salin dokumen ini ke `docs/DESAIN-SISTEM.md`, perbarui `CLAUDE.md` (daftar larangan dan rentang U01 sampai U58) | Tidak ada lagi larangan "biaya penengah" |
| R2 | F1 dengan `persenBiaya`, struct, konstanta, `ProyekDibuat` | U01 sampai U08 dan U54 lolos |
| R3 | F9 dengan hash dan biaya, `SengketaDiajukan` | U30, U31, U55, U57 lolos |
| R4 | Aturan biaya di F6, F10, F11, event terkait | U25, U32, U37, U52, U56 lolos |
| R5 | Penengah berupa kontrak | U41 dan U58 lolos |
| R6 | Matriks, urutan pemeriksaan, urutan acak, antarmuka, skrip | U43 sampai U51 lolos dengan aturan akuntansi 4.1 yang baru; `HARDFORK=amsterdam` juga lolos |
| R7 | Laporan tes, gas, dan cakupan dibuat ulang | `data/laporan/<commit>/` baru; jumlah tes di `HANDOFF.md` sama dengan di file mentah |
| R8 | Deploy ulang ke Sepolia, verifikasi, satu proyek normal dan satu transaksi ditolak | Alamat baru terverifikasi; berkas alamat lama diarsipkan |

R1 sampai R7 paling lambat **3 Januari 2027**. R8 paling lambat **5 Januari 2027**.

Kalau R6 belum selesai pada 3 Januari, dahulukan U44 dan U48. U46 boleh dipindah ke S6. Kalau R8 gagal sampai 5 Januari, responsi 7 Januari memakai kontrak lama untuk bukti Sepolia, dan itu dikatakan apa adanya.

Kontrak pembantu tes, di `contracts/uji/`: penerima yang menolak ETH, penerima yang menghabiskan gas, penerima yang memanggil ulang `tarikSaldo` (dua mode), dan pemaksa ETH. Penerima harus bisa bertindak sebagai klien, freelancer, atau penengah, jadi kontraknya perlu fungsi untuk meneruskan panggilan.

Yang mudah salah:
- Waktu di tes diatur ke detik tepat **blok transaksi**, bukan blok sebelumnya.
- ethers menolak angka di atas batas `uint40` sebelum transaksi dikirim. Uji salah satuan milidetik lewat U05, bukan dengan nilai milidetik mentah.
- U22 harus membuktikan bahwa ETH belum keluar dari kontrak.
- `StatusTidakSesuai` membawa status sekarang; tes memeriksa isinya.
- Pada status `Diserahkan`, `batasPutusan` masih 0. Fungsi biaya hanya boleh dipanggil dari `Disengketakan`.
- `biaya` dihitung sebelum status diubah di F6, karena status lama menentukan ada tidaknya biaya.
- Skrip deploy menolak berjalan kalau `deployments/11155111.json` masih ada. Pindahkan ke `deployments/arsip/11155111-0x7D48B133.json`, jangan dihapus.

Struktur repo:

| Folder | Isi | Dibuat di |
|---|---|---|
| `kontrak/` | `contracts/FreelanceChain.sol`, `contracts/uji/`, `test/`, `scripts/` | S4 |
| `bersama/` | Hash, format deskripsi, ABI | S5 |
| `web/` | Lima layar | S5 |
| `uji/` | Skrip E2 sampai E4 | S5, S6 |
| `data/` | Data simulasi dan hasil | S5, S6 |
| `deployments/` | Alamat kontrak per jaringan | S4 |
| `docs/` | Dokumen ini, `HANDOFF.md`, gambar diagram | S4 |

## 11. Yang belum pasti

| Hal | Dampak | Kapan diputuskan |
|---|---|---|
| Tema bentrok dengan kelompok lain atau tidak | Seluruh desain | Jawaban Gilang |
| Gas versi 3 di Sepolia | Tabel gas di makalah. Gas lokal sudah diukur di R7: deploy 10.318.875 (`amsterdam`), batas gas skrip 1.000.000 tetap cukup | R8 |
| Harga gas Sepolia saat deploy ulang dan E4 | Hanya masalah kalau mendekati 1 gwei | Dicek sesaat sebelum R8 dan E4 |
| Masukan dosen pada responsi 31 Desember | Bisa mengubah prioritas S5. Belum ada saat pemeriksaan S4 revisi, 31 Desember pagi | Setelah responsi |

## 12. Dampak perubahan versi 3

| Bagian | Dampak |
|---|---|
| Kontrak | F1, F6, F9, F10, F11 berubah; satu fungsi internal baru untuk biaya; 1 kolom struct; 4 event; 2 error baru (`BiayaTidakValid`, `BiayaTidakSesuai`). F2, F3, F4, F5, F7, F8, F12 tetap |
| Kontrak lama di Sepolia | Tetap ada dan tidak bisa diubah. Proyek 1 sudah selesai dan saldonya 0, jadi tidak ada dana yang dipindahkan. Alamatnya diarsipkan sebagai bukti S4 versi 2 |
| Tes | 5 ID baru (U54 sampai U58). Yang isinya berubah: U01, U25, U30, U32, U37, U41, U50, U52. Semua tes yang memanggil `buatProyek` atau `ajukanSengketa` perlu parameter baru. U48 dan model pembandingnya ikut menghitung biaya |
| Skrip | `pustaka.ts` (syarat proyek), arsip berkas deployment |
| Angka lama | 339 tes dan gas di `HANDOFF.md` berlaku untuk versi 2 saja. Jangan dicampur dengan versi 3 di makalah |
| Web (S5) | L2: persen biaya. L3: biaya saat bersengketa, petunjuk penengah, kartu rekam jejak. L5: penengah juga punya saldo. Mulai setelah R7, paling lambat 4 Januari |
| Pengujian (S6) | SK4 menjadi rugi B, SK7 dipecah dua, 10 skenario, 3 kolom CSV baru, nilai E4 0,0005 ETH |
| Sinopsis | Diubah di R12 revisi 7 (30 Des) menjadi versi 4: dua kalimat dan satu syarat di bagian Solusi memuat biaya penengah, tetap 1 halaman. Janji di bagian 9 tetap berlaku (J11) |
| Slide dan naskah 31 Desember | Diubah di R12 revisi 7 (30 Des) menjadi versi 3: satu kartu di slide 3 beserta catatannya, serta jawaban nomor 1 dan 5 |
| Paket responsi 7 Januari | Memuat biaya penengah dan alasan perubahannya, dengan alamat kontrak baru |
| Makalah (S7) | K11 menjadi bahan subbab perancangan. Keterbatasan: T4, T5, T6, T9. Tidak ada referensi baru yang wajib; Gabuthy (2023), Aouidef dkk. (2021), dan Hasan dan Salah (2018) sudah ada di `REFERENSI-FREELANCECHAIN.md` |
| Jadwal | S4 revisi memakai 1 sampai 5 Januari. S5 tetap selesai 12 Januari. Sebagai gantinya, termin dan perbandingan Layer 2 dibatalkan, bukan lagi "kalau sempat" |
