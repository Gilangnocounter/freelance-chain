# Desain Sistem FreelanceChain

Versi 1.0, 25 Desember 2026, sesi S3 versi 2. Dokumen internal, acuan untuk S4 (kontrak), S5 (web), S6 (pengujian), dan S7 (makalah). Menggantikan `DESAIN-SISTEM.md`.

Salinannya wajib ada di repo sebagai `docs/DESAIN-SISTEM.md`. Kalau kode dan dokumen ini berbeda, hentikan pekerjaan, tulis perbedaannya di `docs/HANDOFF.md`, dan bawa ke sesi P.

## 0. Ringkasan keputusan

| ID | Pertanyaan | Keputusan | Alasan satu baris |
|---|---|---|---|
| K1 | Penengah diam | Setelah masa putusan habis, siapa pun boleh memicu pembagian 50:50 | Aturan ini **bisa** disalahgunakan, tetapi kerugian terburuknya paling kecil: 50%, bukan 100% |
| K2 | Penengah palsu atau alamat mati | Penengah harus menyatakan bersedia di kontrak sebelum freelancer bisa menyetujui syarat | Menutup cara termudah menyalahgunakan K1 |
| K3 | Kapan sengketa boleh diajukan | Hanya oleh klien, hanya setelah hasil diserahkan, hanya sebelum masa tinjau habis | Di luar keadaan itu, aturan waktu sudah memberi jalan keluar tanpa penengah |
| K4 | Klien menolak hasil tanpa sengketa | Tidak bisa | Penolakan sepihak mengembalikan masalah "sudah kerja, tidak dibayar" |
| K5 | Revisi | Dibicarakan di luar kontrak. Freelancer boleh menyerahkan ulang sebelum tenggat, dan masa tinjau diulang | Memberi ruang revisi tanpa fungsi baru; waktunya tetap terbatas |
| K6 | Cara mengirim dana | Keputusan hanya mencatat hak. ETH keluar lewat satu fungsi, `tarikSaldo` | Penerima yang menolak ETH tidak bisa mengunci bagian pihak lain |
| K7 | Tempat berkas dan deskripsi | Dipegang para pihak, disalin di browser, dicocokkan dengan hash di kontrak. Tanpa server, tanpa IPFS | Hasil kerja tidak terbuka untuk umum, tanpa kunci API, dan tetap jalan kalau web mati |
| K8 | Hash deskripsi | Ikut dicatat di kontrak saat proyek dibuat | Tanpa ini, lingkup kerja bisa diubah diam-diam saat sengketa |
| K9 | Transaksi yang ditolak | Kontrak revert dengan custom error; transaksi gagal di explorer menjadi buktinya | Diwarisi dari K3 desain lama |
| K10 | Library | ethers 6 dan Mocha | Diwarisi dari K6 desain lama; sudah dipakai saat UTS |

Pembahasan K1 sampai K8 ada di bagian 8.

K2 dan K8 adalah tambahan dari S3. Keduanya tidak mengubah keputusan terkunci: peran, wewenang, aset, dan tempat data tetap sama.

**Batas klaim.** FreelanceChain mengatur kapan dan kepada siapa dana keluar. Sistem tidak menilai mutu pekerjaan, tidak menjamin penengah jujur, dan tidak menghilangkan penipuan. Bukan escrow freelance pertama.

**Di luar lingkup.** Marketplace, administrator global, ERC-20, DAO, biaya penengah, mainnet. Jangan ditambahkan di sesi mana pun.

**Nilai uji baku** (dipakai di semua tes, eksperimen, dan contoh):

| Nama | Lokal | Demo Sepolia |
|---|---|---|
| Nilai proyek | 0,01 ETH | 0,01 ETH |
| Tenggat | 7 hari setelah proyek dibuat | 10 menit; 5 menit untuk skenario freelancer menghilang |
| Masa tinjau | 3 hari | 3 menit |
| Masa putusan | 3 hari | 3 menit |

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
| L2 | Buat proyek | Formulir syarat, unduh berkas deskripsi, setor dana. Peringatan kalau masa tinjau atau masa putusan di bawah 1 hari | Klien |
| L3 | Detail proyek | Syarat, status, tombol yang sah untuk peran dan waktu itu saja, pencocokan berkas dengan hash | Semua |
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
  Diserahkan --> Disengketakan: ajukanSengketa (klien, masa tinjau belum habis)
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

Pemeriksaan rancangan: aturan di atas ditulis sebagai model kecil (`MODEL-STATUS-FREELANCECHAIN.py` di proyek, bukan bagian aplikasi), lalu semua keadaan yang mungkin dijelajahi pada waktu diskret (1.754 keadaan, tenggat 4, masa tinjau 2, masa putusan 2). Hasilnya: tepat 12 lompatan sah, jumlah dana selalu sama dengan nilai proyek, tidak ada dua fungsi berbatas waktu yang sah bersamaan, dan status akhir tidak bisa berubah. Dari setiap status, klien yang sendirian selalu bisa keluar. Freelancer yang sendirian selalu bisa keluar sejak hasil diserahkan. **Ini pemeriksaan rancangan, bukan hasil uji aplikasi.** Angka untuk makalah harus berasal dari S6.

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
| `bagiRataSengketa` | Y | Y | Y | Y | Tidak ada; hasilnya sama siapa pun pemanggilnya |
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
| `nilai` | `uint256` | Wei yang disetor | Tidak berubah, juga setelah status akhir |
| `hashDeskripsi` | `bytes32` | Hash deskripsi | Mengunci lingkup kerja |
| `hashHasil` | `bytes32` | Hash berkas terakhir | Menunjuk berkas yang diserahkan |

Dengan urutan ini, empat baris pertama muat dalam satu slot penyimpanan, tiga berikutnya satu slot, dan tiga berikutnya satu slot. Totalnya enam slot per proyek. Tata letak ini dan `ProyekDibuat` dengan sembilan parameter sudah dicoba kompilasi dengan solc 0.8.28 memakai potongan sekali pakai, tanpa error "stack too deep".

Di luar struct: `mapping(uint256 => Proyek)`, `mapping(address => uint256) saldoTarik`, dan `uint256 jumlahProyek`. ID dimulai dari 1.

| Konstanta | Nilai | Alasan |
|---|---|---|
| `MIN_MASA` | 2 menit | Cukup pendek untuk demo Sepolia. Bukan saran untuk pemakaian nyata |
| `MAKS_MASA` | 30 hari | Klien tidak bisa mengunci dana dengan masa tinjau bertahun-tahun |
| `MAKS_TENGGAT` | 365 hari dari sekarang | Mencegah salah satuan. Waktu JavaScript memakai milidetik |

**Aturan akuntansi yang harus selalu benar:** saldo kontrak >= jumlah `nilai` semua proyek yang belum berakhir + jumlah semua `saldoTarik`. Keduanya sama persis, kecuali ada ETH yang dipaksa masuk (A14).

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
| F1 | `buatProyek(address freelancer, address penengah, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, bytes32 hashDeskripsi) external payable returns (uint256 id)` | 1. `msg.value > 0` (`NilaiNol`); 2. kedua alamat bukan 0 dan bukan kontrak ini (`AlamatTidakValid`); 3. klien, freelancer, penengah berbeda (`PeranGanda`); 4. sekarang < tenggat <= sekarang + 365 hari (`TenggatTidakValid`); 5. kedua masa di antara 2 menit dan 30 hari (`MasaTidakValid`); 6. hash bukan 0 (`HashKosong`) | Status `Dibuat`. `ProyekDibuat` | U01 sampai U08 |
| F2 | `terimaPeranPenengah(uint256 id)` | 1. ada; 2. penengah; 3. `Dibuat`; 4. belum siap (`PenengahSudahSiap`) | `penengahSiap` = true. `PenengahSiap` | U09, U10 |
| F3 | `setujuiSyarat(uint256 id)` | 1. ada; 2. freelancer; 3. `Dibuat`; 4. sekarang < tenggat (`TenggatTerlewat`); 5. penengah siap (`PenengahBelumSiap`) | Status `Berjalan`. `SyaratDisetujui` | U11 sampai U14 |
| F4 | `batalkanProyek(uint256 id)` | 1. ada; 2. klien; 3. `Dibuat` | Status `Dibatalkan`, hak klien + nilai. `ProyekDibatalkan` | U15 sampai U17 |
| F5 | `serahkanHasil(uint256 id, bytes32 hashHasil)` | 1. ada; 2. freelancer; 3. `Berjalan` atau `Diserahkan`; 4. sekarang < tenggat (`TenggatTerlewat`); 5. hash bukan 0 (`HashKosong`) | Status `Diserahkan`, `batasTinjau` = sekarang + masa tinjau. `HasilDiserahkan` | U18 sampai U21 |
| F6 | `setujuiHasil(uint256 id, bytes32 hashHasil)` | 1. ada; 2. klien; 3. `Diserahkan` atau `Disengketakan`; 4. hash sama dengan yang tercatat (`HashTidakCocok`) | Status `Selesai`, hak freelancer + nilai. `HasilDisetujui` | U22 sampai U25 |
| F7 | `klaimSetelahTinjau(uint256 id)` | 1. ada; 2. freelancer; 3. `Diserahkan`; 4. sekarang >= `batasTinjau` (`MasaTinjauBelumHabis`) | Status `Selesai`, hak freelancer + nilai. `DiklaimSetelahTinjau` | U26, U27 |
| F8 | `klaimSetelahTenggat(uint256 id)` | 1. ada; 2. klien; 3. `Berjalan`; 4. sekarang >= tenggat (`TenggatBelumLewat`) | Status `Dikembalikan`, hak klien + nilai. `DiklaimSetelahTenggat` | U28, U29 |
| F9 | `ajukanSengketa(uint256 id)` | 1. ada; 2. klien; 3. `Diserahkan`; 4. sekarang < `batasTinjau` (`MasaTinjauHabis`) | Status `Disengketakan`, `batasPutusan` = sekarang + masa putusan. `SengketaDiajukan` | U30, U31 |
| F10 | `putuskanSengketa(uint256 id, uint256 bagianFreelancer)` | 1. ada; 2. penengah; 3. `Disengketakan`; 4. sekarang < `batasPutusan` (`MasaPutusanHabis`); 5. bagian <= nilai (`BagianMelebihiNilai`) | Status `Diputus`, hak freelancer + bagian, hak klien + (nilai - bagian). `SengketaDiputus` | U32 sampai U36 |
| F11 | `bagiRataSengketa(uint256 id)` | 1. ada; 2. `Disengketakan`; 3. sekarang >= `batasPutusan` (`MasaPutusanBelumHabis`) | Status `DibagiRata`, hak freelancer + nilai / 2, hak klien + sisanya. `SengketaDibagiRata` | U37, U38 |
| F12 | `tarikSaldo() external nonReentrant` | 0. guard; 1. `saldoTarik` pemanggil > 0 (`SaldoKosong`); 2. kirim berhasil (`TransferGagal`) | `saldoTarik` = 0 **sebelum** ETH dikirim ke pemanggil. `SaldoDitarik` | U39 sampai U42 |
| F13 | `ambilProyek(uint256 id) view returns (Proyek memory)`, `saldoTarik(address) view`, `jumlahProyek() view` | `ambilProyek`: proyek ada | Tidak ada | U01, U43 |

Error langkah bersama: proyek ada (`ProyekTidakAda`), klien (`BukanKlien`), freelancer (`BukanFreelancer`), penengah (`BukanPenengah`), status (`StatusTidakSesuai`).

Alasan rancangan:
- **`putuskanSengketa` tidak menerima alamat.** Penengah hanya mengirim satu angka. Kode tidak menyediakan cara mengirim dana ke alamat lain.
- **`setujuiHasil` meminta hash.** Freelancer bisa menyerahkan ulang tepat sebelum klien menyetujui. Tanpa hash, klien bisa membayar berkas yang belum dilihatnya.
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
    K->>C: ajukanSengketa
    alt penengah memutus tepat waktu
      P->>C: putuskanSengketa(bagianFreelancer)
      Note over C: dibagi antara klien<br/>dan freelancer saja
    else penengah diam sampai masa putusan habis
      F->>C: bagiRataSengketa (siapa pun)
      Note over C: masing-masing 50%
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
| `ProyekDibuat` | `uint256 id, address indexed klien, address indexed freelancer, address indexed penengah, uint256 nilai, uint40 tenggat, uint32 masaTinjau, uint32 masaPutusan, bytes32 hashDeskripsi` |
| `PenengahSiap` | `uint256 indexed id, address indexed penengah` |
| `SyaratDisetujui` | `uint256 indexed id, address indexed freelancer` |
| `ProyekDibatalkan` | `uint256 indexed id, uint256 nilai` |
| `HasilDiserahkan` | `uint256 indexed id, bytes32 indexed hashHasil, uint40 batasTinjau` |
| `HasilDisetujui` | `uint256 indexed id, bytes32 indexed hashHasil, uint256 nilai` |
| `DiklaimSetelahTinjau` | `uint256 indexed id, uint256 nilai` |
| `DiklaimSetelahTenggat` | `uint256 indexed id, uint256 nilai` |
| `SengketaDiajukan` | `uint256 indexed id, uint40 batasPutusan` |
| `SengketaDiputus` | `uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien` |
| `SengketaDibagiRata` | `uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, address pemanggil` |
| `SaldoDitarik` | `address indexed penerima, uint256 nominal` |

Solidity membatasi tiga parameter `indexed`. Di `ProyekDibuat`, ketiganya dipakai untuk alamat supaya web bisa mencari proyek menurut peran.

### 5.4 Custom error

| Error | Parameter |
|---|---|
| `NilaiNol`, `AlamatTidakValid`, `PeranGanda`, `TenggatTidakValid`, `MasaTidakValid`, `HashKosong`, `BukanKlien`, `BukanFreelancer`, `BukanPenengah`, `PenengahSudahSiap`, `PenengahBelumSiap`, `SaldoKosong`, `TransferGagal` | Tidak ada |
| `ProyekTidakAda` | `uint256 id` |
| `StatusTidakSesuai` | `Status sekarang` |
| `TenggatTerlewat`, `TenggatBelumLewat` | `uint40 tenggat` |
| `MasaTinjauHabis`, `MasaTinjauBelumHabis` | `uint40 batasTinjau` |
| `MasaPutusanHabis`, `MasaPutusanBelumHabis` | `uint40 batasPutusan` |
| `HashTidakCocok` | `bytes32 tercatat` |
| `BagianMelebihiNilai` | `uint256 bagian, uint256 nilai` |
| `ReentrancyGuardReentrantCall` | Dari OpenZeppelin |

### 5.5 Pengiriman transaksi dari skrip

| Hal | Aturan | Alasan |
|---|---|---|
| Hash transaksi | Tanda tangani dulu, hitung hash, baru kirim | Di Hardhat, RPC melempar error saat transaksi revert walaupun transaksinya masuk blok |
| Gas untuk uji penolakan | Batas gas eksplisit, awalnya 300.000, disesuaikan setelah gas diukur | Tanpa ini, ethers menghentikan transaksi yang akan revert sebelum dikirim, sehingga tidak ada bukti on-chain |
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
| A3 | Penengah diam | DIBATASI | Dana dibagi 50:50. Pihak yang benar rugi 50% | U37, SK6 |
| A4 | Penengah memihak, disuap, atau bersekongkol | DIBATASI | Pihak yang benar bisa rugi 100% nilai **proyek itu**. Penengah tidak bisa mengambil untuk alamatnya sendiri lewat kontrak, tidak bisa menyentuh proyek lain, dan tidak bisa bertindak tanpa sengketa | U32, U35, U50, U52, SK7 |
| A5 | Penengah adalah alamat mati atau salah ketik | DITANGANI | Proyek tidak bisa berjalan sebelum penengah mengirim transaksi sendiri | U13 |
| A6 | Penengah adalah akun kedua milik klien | TIDAK DITANGANI | Kontrak hanya menolak alamat yang sama. Perlindungannya: freelancer jangan menyetujui penengah yang tidak ia kenal. L3 menampilkan peringatan ini | U04, U52 |
| A7 | Klien bersengketa tanpa alasan, berharap penengah diam | DIBATASI | Klien bisa menghemat paling banyak 50%. Hanya berhasil kalau penengah yang sudah menyatakan siap ternyata diam | U37, SK6 |
| A8 | Freelancer menyerahkan berkas asal-asalan pada detik terakhir | DIBATASI | Klien selalu mendapat masa tinjau penuh untuk bersengketa. Kalau klien lalai, freelancer mendapat 100% | U18, U53, SK8 |
| A9 | Reentrancy saat penarikan | DITANGANI | Dua lapis: `saldoTarik` dinolkan sebelum kirim, dan `ReentrancyGuard`. Fungsi lain tidak mengirim ETH sama sekali | U42 |
| A10 | Penerima menolak ETH atau menghabiskan gas | DITANGANI untuk pihak lain | Keputusan tidak mengirim ETH, jadi tidak bisa digagalkan. Hanya hak penerima itu sendiri yang tertahan, dan tidak ada fungsi pengalihan alamat | U41 |
| A11 | Berkas ditukar tepat sebelum klien menyetujui | DITANGANI | `setujuiHasil` mencocokkan hash | U24 |
| A12 | Syarat diubah setelah disetujui | DITANGANI | Tidak ada fungsi untuk mengubah syarat | U50 |
| A13 | Pembuat aplikasi mengambil atau membekukan dana | DITANGANI | Tidak ada pemilik, jeda, atau upgrade | U50 |
| A14 | ETH dipaksa masuk ke kontrak | DITANGANI | Hak dihitung dari catatan, bukan dari saldo kontrak. ETH yang dipaksa masuk tidak bisa diambil siapa pun | U49 |
| A15 | Transaksi terlambat masuk blok di dekat batas waktu | DIBATASI | Jaringan padat bisa membuat pihak yang menunda kehilangan haknya. Web menyarankan bertindak jauh sebelum batas dan memperingatkan masa di bawah 1 hari | U20, U31, U36 |
| A16 | Freelancer mencatat hash tanpa memberikan berkas | DIBATASI | Klien bersengketa. Penengah meminta berkas yang hash-nya cocok (4.3) | Prosedur, bukan kode |
| A17 | Kunci salah satu pihak bocor | TIDAK DITANGANI | Pencuri bertindak sebagai pihak itu, sebatas proyeknya dan `saldoTarik` miliknya | Tidak ada |
| A18 | Web atau RPC palsu | TIDAK DITANGANI | Aturan kontrak tetap berlaku, tetapi tampilan bisa salah. Cocokkan dengan explorer | Pemeriksaan manual |
| A19 | Alamat, nominal, dan pola kerja terlihat umum | TIDAK DITANGANI | Sifat blockchain publik. Isi deskripsi dan berkas tidak ikut terbuka | Tidak ada |
| A20 | Klien memakai hasil kerja lalu tetap bersengketa | DIBATASI | Penengah bisa memutus 100% untuk freelancer. Kontrak tidak melindungi hak cipta | U32, SK5 |

## 7. Kasus uji dan eksperimen

### 7.1 Kasus uji kontrak

Setiap tes gagal hanya melanggar satu aturan, kecuali U46. "Orang lain" selalu memakai akun keempat.

| ID | Kasus | Hasil yang diharapkan |
|---|---|---|
| U01 | Buat proyek dengan nilai baku | ID 1, semua kolom benar, saldo kontrak 0,01 ETH, `ProyekDibuat` benar, `jumlahProyek` 1 |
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
| U25 | Klien menyetujui saat sengketa; setelah masa tinjau habis | Keduanya berhasil, hak freelancer 100% |
| U26 | Freelancer mengklaim tepat pada `batasTinjau` | Status `Selesai`, hak freelancer 100% |
| U27 | Mengklaim satu detik sebelumnya; pihak lain mengklaim | `MasaTinjauBelumHabis`; `BukanFreelancer` |
| U28 | Klien mengklaim tepat pada tenggat | Status `Dikembalikan`, hak klien 100% |
| U29 | Mengklaim satu detik sebelumnya; pihak lain mengklaim; hasil sudah diserahkan lalu tenggat lewat | `TenggatBelumLewat`; `BukanKlien`; `StatusTidakSesuai(Diserahkan)` |
| U30 | Klien bersengketa satu detik sebelum `batasTinjau` | Status `Disengketakan`, `batasPutusan` benar |
| U31 | Bersengketa tepat pada `batasTinjau`; freelancer, penengah, dan orang lain bersengketa; bersengketa dua kali | `MasaTinjauHabis`; `BukanKlien`; `StatusTidakSesuai` |
| U32 | Penengah memutus bagian 0; sebagian; seluruh nilai | Kedua hak benar dan jumlahnya sama dengan nilai |
| U33 | Bagian = nilai + 1 wei | `BagianMelebihiNilai` |
| U34 | Klien, freelancer, dan orang lain memutus; penengah proyek lain memutus | `BukanPenengah` |
| U35 | Penengah memutus pada delapan status lain | `StatusTidakSesuai` |
| U36 | Memutus satu detik sebelum `batasPutusan`; tepat pada batas | Berhasil; `MasaPutusanHabis` |
| U37 | Orang lain membagi rata tepat pada `batasPutusan`, nilai 101 wei | Freelancer 50, klien 51, pemanggil 0 |
| U38 | Membagi rata satu detik sebelumnya | `MasaPutusanBelumHabis` |
| U39 | Tarik saldo dari satu proyek; dari dua proyek sekaligus | ETH diterima tepat, `saldoTarik` 0, `SaldoDitarik` |
| U40 | Tarik saat hak 0; tarik dua kali | `SaldoKosong` |
| U41 | Klien berupa kontrak yang menolak ETH, lalu yang menghabiskan gas; sengketa diputus 60:40 | Putusan berhasil; freelancer tetap bisa menarik; penarikan klien gagal dan haknya tetap tercatat |
| U42 | Penerima memanggil ulang `tarikSaldo` saat menerima ETH: errornya diteruskan; errornya ditangkap | Panggilan dalam ditolak `ReentrancyGuardReentrantCall`. Lalu: `TransferGagal` dan hak tetap; dana keluar tepat satu kali |
| U43 | ID 0 dan ID yang belum ada, untuk F2 sampai F11 dan `ambilProyek` | `ProyekTidakAda` |
| U44 | Matriks penuh 10 fungsi x 9 status dengan peran yang benar | 12 berhasil, masing-masing dengan tepat satu event status; 78 ditolak `StatusTidakSesuai` |
| U45 | Matriks penuh peran sesuai bagian 3 | Sesuai tabel |
| U46 | Dua aturan berurutan dilanggar bersamaan, untuk setiap pasangan | Error mengikuti urutan 5.1 |
| U47 | Dua proyek dengan pihak bertukar peran berjalan bersamaan | Status dan dana tidak saling memengaruhi |
| U48 | Urutan acak minimal 1.000 langkah pada beberapa proyek, seed dicatat | Aturan akuntansi 4.1 benar setelah setiap langkah; semua proyek bisa ditutup dan saldo kontrak kembali 0 |
| U49 | ETH dipaksa masuk lewat kontrak pembantu | Semua hak tetap benar dan bisa ditarik |
| U50 | Periksa ABI | Hanya fungsi di 5.1; tidak ada fungsi pemilik, dan `putuskanSengketa` tidak punya parameter alamat |
| U51 | Transaksi yang ditolak dikirim dengan gas eksplisit | Receipt status 0, jumlah log 0 |
| U52 | Penengah memutus 0 untuk freelancer walaupun hasilnya baik | Berhasil. Mendokumentasikan batas perlindungan |
| U53 | Klien lalai, berkas asal-asalan, masa tinjau habis | Freelancer mendapat 100%. Mendokumentasikan batas perlindungan |

### 7.2 Daftar eksperimen

| ID | Pertanyaan | Jaringan | Ulangan |
|---|---|---|---|
| E1 | Apakah fungsi, hak akses, dan status benar? | Lokal | U01 sampai U53, sekali per commit |
| E2 | Berapa dana yang hilang atau tertahan kalau satu pihak menghilang atau berselisih? | Lokal; SK2, SK3, dan SK4 juga di Sepolia | 3 cara bayar x 9 skenario; lokal 3 kali, Sepolia 1 kali |
| E3 | Berapa gas per fungsi dan per proyek? | Lokal dan receipt Sepolia | Semua fungsi pengubah data |
| E4 | Berapa latensinya? | Sepolia | 30 proyek jalur normal dan 30 transfer biasa, bergantian |

### 7.3 E2, perbandingan tiga cara bayar

- **BM, bayar di muka:** klien mentransfer langsung ke freelancer sebelum pekerjaan dimulai.
- **BB, bayar di belakang:** klien mentransfer langsung setelah menerima dan menyetujui hasil.
- **FC, FreelanceChain.**

BM dan BB adalah transfer ETH biasa dari skrip, tanpa kontrak. Penengah tidak dipakai di BM dan BB, karena tidak ada yang bisa memaksa hasilnya.

Setiap skenario menetapkan lebih dulu siapa yang berhak (N = nilai proyek). "Hasil baik" dan "hasil buruk" adalah label skenario, bukan penilaian sistem.

| ID | Skenario | Yang berhak | BM: hilang | BB: hilang | FC: hilang |
|---|---|---|---|---|---|
| SK1 | Normal | Freelancer N | 0 | 0 | 0 |
| SK2 | Klien menghilang setelah hasil diserahkan | Freelancer N | 0 | Freelancer N | 0 |
| SK3 | Freelancer menghilang sebelum menyerahkan hasil | Klien N | Klien N | 0 | 0 |
| SK4 | Sengketa, hasil buruk, penengah jujur | Klien N | Klien N | 0 | 0 |
| SK5 | Sengketa, hasil baik, klien curang, penengah jujur | Freelancer N | 0 | Freelancer N | 0 |
| SK6a | Seperti SK4, penengah diam | Klien N | Klien N | 0 | **Klien N/2** |
| SK6b | Seperti SK5, penengah diam | Freelancer N | 0 | Freelancer N | **Freelancer N/2** |
| SK7 | Seperti SK5, penengah bersekongkol dengan klien | Freelancer N | 0 | Freelancer N | **Freelancer N** |
| SK8 | Hasil buruk, klien jujur tetapi lalai sampai masa tinjau habis | Klien N | Klien N | 0 | **Klien N** |

Isi tabel adalah perhitungan rancangan, bukan hasil uji. Hal yang wajib ditulis di makalah:

1. Hasil dana bersifat pasti, bukan acak. Pengulangan hanya memeriksa bahwa skrip konsisten, jadi jangan memakai statistik untuk dana.
2. FreelanceChain tidak selalu terbaik. Di SK6, SK7, dan SK8 ada kerugian, dan di setiap skenario tunggal ada cara bayar langsung yang juga tanpa kerugian. Kelebihannya: BM gagal kalau freelancer yang tidak jujur, BB gagal kalau klien yang tidak jujur, sedangkan FC menutup keduanya (SK2 sampai SK5) selama penengah bekerja dan klien tidak lalai.
3. SK6, SK7, dan SK8 tidak boleh dihilangkan dari laporan.
4. Skenario disusun oleh kelompok sendiri. Tabel ini menunjukkan perilaku aturan, bukan seberapa sering kecurangan terjadi di dunia nyata.

### 7.4 Metrik

| Metrik | Cara hitung |
|---|---|
| Dana hilang | Untuk tiap pihak: max(0, hak menurut skenario - yang diterima). Gas tidak dihitung |
| Lama dana tertahan | Dari dana keluar dari dompet klien sampai masuk ke dompet penerima, dalam detik waktu blok. Dilaporkan bersama parameter masa, karena nilainya mengikuti parameter |
| Jumlah transaksi | Semua transaksi sampai dana diterima, dipisah per pihak |
| Gas | `gasUsed` dari receipt, per fungsi dan total per skenario. Selisih terhadap transfer biasa dalam gas dan kali lipat |
| Latensi transaksi | Dari sesaat sebelum kirim sampai receipt 1 konfirmasi. Median, persentil 95, minimum, maksimum, per fungsi |

Kondisi gas yang dipisah: `serahkanHasil` pertama dan ulang; keputusan yang mengisi `saldoTarik` kosong dan yang sudah berisi.

Beban E4: 30 proyek x 6 transaksi (F1, F2, F3, F5, F6, F12) = 180 transaksi, ditambah 30 transfer. Dengan blok 12 detik dan 1 sampai 2 blok per transaksi, perkiraannya 42 sampai 84 menit. Nilai proyek E4 cukup 0,001 ETH. Kalau saldo atau waktu kurang, turunkan menjadi 10 proyek dan tulis jumlahnya apa adanya.

### 7.5 Format data mentah

Semua file di `data/hasil/`. Nilai ETH disimpan dalam wei sebagai teks. Waktu dalam UTC, format ISO 8601. File hasil tidak pernah diedit dengan tangan, dan percobaan yang galat tetap disimpan.

| File | Kolom |
|---|---|
| `meta.json` | `idUji, commit, waktuMulai, waktuSelesai, chainId, alamatKontrak, versiNode, versiHardhat, versiSolc, label` |
| `skenario.csv` | `idUji, skenario, caraBayar, ulangan, nilaiWei, hakKlienWei, hakFreelancerWei, terimaKlienWei, terimaFreelancerWei, hilangKlienWei, hilangFreelancerWei, tertahanDetik, tenggatDetik, masaTinjauDetik, masaPutusanDetik, jumlahTx, gasTotal, statusAkhir, txHash` |
| `gas.csv` | `idUji, chainId, fungsi, kondisi, caraBayar, gasUsed, hargaGasWei, txHash` |
| `latensi.csv` | `idUji, urutan, caraBayar, fungsi, waktuKirim, waktuReceipt, latensiMs, blok, status, txHash` |

`terimaKlienWei` tidak memasukkan gas. `txHash` di `skenario.csv` boleh berisi beberapa nilai yang dipisah titik koma.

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

Yang tidak diselesaikan: penengah tidak dibayar, jadi ia tidak punya dorongan untuk menjawab. Biaya penengah tidak ditambahkan karena keputusan terkunci hanya mengizinkan dana dibagi antara klien dan freelancer. Tulis sebagai keterbatasan di makalah.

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

### Yang ditinjau ulang kalau dipakai sungguhan

Masa minimal dinaikkan ke hitungan hari, audit pihak ketiga, dorongan untuk penengah, stablecoin supaya nilai proyek tidak naik turun, dan Layer 2 supaya biaya proyek kecil masuk akal.

## 9. Telusur janji sinopsis

| ID | Janji di sinopsis | Fungsi atau layar | Pengujian |
|---|---|---|---|
| J1 | Pembayaran ditahan di kontrak sampai disetujui, tenggat terlewat, atau sengketa diputus | F1, F6, F8, F10 | U01, U22, U28, U32, U44, U48 |
| J2 | Aturan pencairan disepakati sebelum pekerjaan dimulai | F3 | U11, U13, U44 |
| J3 | Aturan tidak bisa diubah sepihak oleh klien, freelancer, maupun pembuat aplikasi | Tidak ada fungsinya | U45, U50 |
| J4 | Sistem tidak menilai mutu | Tidak ada fungsinya | U52, U53 |
| J5 | Klien membuat proyek berisi nilai, tenggat, masa tinjau, alamat freelancer dan penengah, lalu menyetor | F1, L2 | U01 sampai U07 |
| J6 | Freelancer menyetujui syarat | F3, L3 | U11 sampai U14 |
| J7 | Freelancer mencatat hash berkas hasil | F5, L3 | U18 sampai U21 |
| J8 | Dana cair ketika klien menyetujui | F6, F12, L5 | U22, U39, SK1 |
| J9 | Klien diam sampai masa tinjau habis: freelancer menarik dana | F7, F12 | U26, U27, SK2 |
| J10 | Freelancer melewati tenggat: klien mengambil dana kembali | F8, F12 | U28, U29, SK3 |
| J11 | Penengah hanya membagi dana antara kedua pihak, tidak ke alamat lain | F10 | U32 sampai U36, U50 |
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

## 10. Rencana kerja S4

Kerjakan berurutan. Setiap tugas mengikuti pola: tulis tes, lihat gagal, tulis kode, lihat lolos, commit.

| No | Tugas | Selesai kalau |
|---|---|---|
| 1 | Repo, `CLAUDE.md`, `docs/`, Hardhat, `.gitignore`, `.env.example` | `npx hardhat build` dan `npx hardhat test` berjalan |
| 2 | Struct, enum, semua event dan error, F1, F13 | U01 sampai U08 lolos |
| 3 | F2, F3, F4 | U09 sampai U17 lolos |
| 4 | F5, F6, F7, F8 | U18 sampai U29 lolos, kecuali bagian sengketa di U21 dan U25 |
| 5 | F9, F10, F11 | U30 sampai U38 serta sisa U21 dan U25 lolos |
| 6 | F12 dan kontrak pembantu | U39 sampai U42, U49 lolos |
| 7 | Matriks, urutan pemeriksaan, dan urutan acak | U43 sampai U48, U50 sampai U53 lolos |
| 8 | Cakupan tes, laporan gas, skrip deploy lokal | Semua cabang di `FreelanceChain.sol` terlewati tes; satu proyek normal selesai lewat skrip lokal |
| 9 | Deploy Sepolia, setelah Gilang menyiapkan wallet dan ETH testnet | Kode terverifikasi; satu proyek normal dan satu transaksi ditolak terlihat di explorer |

Tugas 1 sampai 8 paling lambat **2 Januari 2027**. Tugas 9 paling lambat **5 Januari 2027**.

Kalau tugas 7 belum selesai pada 2 Januari, dahulukan U44 dan U48. U46 boleh dipindah ke S6.

Kontrak pembantu tes, di `contracts/uji/`: penerima yang menolak ETH, penerima yang menghabiskan gas, penerima yang memanggil ulang `tarikSaldo` (dua mode), dan pemaksa ETH. Penerima harus bisa bertindak sebagai klien atau freelancer, jadi kontraknya perlu fungsi untuk meneruskan panggilan.

Yang mudah salah:
- Waktu di tes diatur ke detik tepat **blok transaksi**, bukan blok sebelumnya.
- ethers menolak angka di atas batas `uint40` sebelum transaksi dikirim. Uji salah satuan milidetik lewat U05, bukan dengan nilai milidetik mentah.
- U22 harus membuktikan bahwa ETH belum keluar dari kontrak.
- `StatusTidakSesuai` membawa status sekarang; tes memeriksa isinya.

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
| Gas sebenarnya per fungsi | Batas gas 300.000 bisa berubah; kebutuhan ETH untuk E4 | S4 tugas 8 |
| Isi makalah ICIC 2021 karya dosen | Kalimat pembeda di makalah | S2 |
| Harga gas Sepolia saat E4 | Jumlah proyek E4: 30 atau 10 | S6 |
