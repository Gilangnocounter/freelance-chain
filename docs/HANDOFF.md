# Handoff

Terakhir diperbarui: 31 Desember 2026, sesi S4 revisi, R8 (deploy ulang Sepolia).

## Status

| Tugas | Keadaan |
|---|---|
| S4 versi 2, tugas 1 sampai 9 | Selesai 28 Desember 2026, commit `c58b8c3` |
| R1 sampai R7 | Selesai |
| R8 deploy ulang | Selesai 31 Desember 2026, commit `30504e2` |

Remote: <https://github.com/Gilangnocounter/freelance-chain> (publik).

Yang berubah di versi 3: `buatProyek` menerima `persenBiaya`, `ajukanSengketa` meminta hash hasil dan setoran biaya, dan satu fungsi internal (`_bayarBiaya`) membayar biaya ke penengah sebelum `batasPutusan` atau ke klien tepat pada batas itu dan sesudahnya. Jumlah status, jumlah fungsi, dan enam slot per proyek tetap. Enam slot itu dicek dengan membaca penyimpanan kontrak.

## Hasil tes

Laporan mentah versi 3: `data/laporan/ad79a58/`. Laporan `data/laporan/140328b/` berlaku untuk versi 2 saja; jangan dicampur.

| Perintah | Lolos | Gagal | Dilewati |
|---|---|---|---|
| Laporan, `HARDFORK=osaka` | 365 | 0 | 0 |
| Laporan, `HARDFORK=amsterdam` | 365 | 0 | 0 |
| `npx hardhat test` tanpa `HARDFORK` | 366 | 0 | 0 |

Tanpa `HARDFORK` ada satu tes lebih, karena tes skrip proyek normal dijalankan untuk dua aturan sekaligus.

- Semua ID U01 sampai U58 ada di kedua berkas mentah.
- U44: 12 pasangan berhasil, 78 ditolak `StatusTidakSesuai`.
- U48: 1.500 langkah acak, seed 20261225, 198 proyek, saldo kontrak kembali 0. Biaya sampai ke penengah 18 kali dan kembali ke klien 6 kali. Seed 1, 2, dan 3 juga lolos.
- Cakupan `FreelanceChain.sol`: 100% baris dan 100% pernyataan.
- Uji mutasi pada baris biaya: 24 perubahan, termasuk `<` menjadi `<=`, penerima ditukar, dan pembayaran dihapus. Semuanya membuat tes di berkas 01, 04, atau 05 gagal. Satu perubahan (`+=` menjadi `=` untuk klien) awalnya hanya tertangkap U48, lalu ditambah tes di U56. Dijalankan pada salinan sekali pakai; skripnya tidak disimpan di repo.
- Review kode oleh subagen terpisah: tidak ada temuan kritis atau penting. Dua celah kecil di tes sudah ditutup: penolakan U55 sekarang benar-benar masuk blok, dan U30 punya kasus dengan masa tinjau dan masa putusan berbeda.

## Sepolia sudah memakai Glamsterdam

Menurut pengumuman Ethereum Foundation, Sepolia dijadwalkan pindah ke Glamsterdam pada 6 Oktober 2026 (<https://blog.ethereum.org/2026/09/17/glamsterdam-testnet-announcement>). Desain belum memperhitungkannya. Pada 26 Desember 2026, blok 12415249 di Sepolia sudah memuat kolom `blockAccessListHash` dan `slotNumber`, jadi aturan baru memang aktif. Harga gas saat itu sekitar 0,001 gwei.

- EIP-8037: slot penyimpanan baru dan kode kontrak jauh lebih mahal. Deploy versi 2 naik dari 1,35 juta menjadi 9,44 juta gas, versi 3 dari 1,47 juta menjadi 10,32 juta.
- EIP-7708: transfer ETH menambah log `Transfer` dari alamat sistem `0xffff...fffe`. Di `buatProyek` dan `ajukanSengketa` log itu mendahului log kontrak.
- Hardhat 3.25 memakai aturan `osaka` secara bawaan. `amsterdam` tersedia, tetapi masih berlabel percobaan, jadi angka Sepolia bisa sedikit berbeda. Pada proyek pertama di Sepolia, gas deploy dan keenam langkah selain `buatProyek` sama persis dengan simulasi; `buatProyek` berselisih 12 gas (688.853 dibanding 688.841).

## Gas per fungsi, versi 3

Dari semua tes, optimizer aktif 200 runs, evm cancun. Bukan angka E3; kondisi yang dipisah di 7.4 dikerjakan di S6.

| Fungsi | osaka: min / median / maks | amsterdam: min / median / maks |
|---|---|---|
| Deploy | 1.474.027 | 10.318.875 |
| `buatProyek` | 144.625 / 144.661 / 161.773 | 591.725 / 591.761 / 689.693 |
| `terimaPeranPenengah` | 30.858 | 32.058 |
| `setujuiSyarat` | 31.001 | 32.201 |
| `batalkanProyek` | 36.110 / 36.110 / 53.210 | 44.510 / 44.510 / 142.430 |
| `serahkanHasil` | 36.570 / 59.107 / 59.107 | 37.670 / 155.427 / 155.427 |
| `setujuiHasil` | 41.663 / 58.763 / 84.036 | 50.063 / 147.983 / 261.276 |
| `klaimSetelahTinjau` | 40.336 / 57.436 / 57.436 | 48.736 / 146.656 / 146.656 |
| `klaimSetelahTenggat` | 36.205 / 53.305 / 53.305 | 44.605 / 142.525 / 142.525 |
| `ajukanSengketa` | 41.545 | 55.945 |
| `putuskanSengketa` | 49.685 / 103.797 / 103.845 | 65.285 / 369.057 / 369.105 |
| `bagiRataSengketa` | 47.361 / 81.561 / 81.561 | 62.961 / 258.801 / 258.801 |
| `tarikSaldo` | 32.351 | 40.521 |

Gas versi 2 ada di `data/laporan/140328b/`.

## Sepolia, kontrak versi 3 (berlaku)

Kontrak: [`0x376a371cb22e723D67CC0C2893f6f4715202c5a7`](https://sepolia.etherscan.io/address/0x376a371cb22e723D67CC0C2893f6f4715202c5a7#code), blok deploy 12446298, 2026-12-31T01:53:36.000Z, commit `30504e2` (kode `kontrak/` identik dengan `ad79a58`), `kodeSesuaiCommit` true. Kode terverifikasi di Etherscan (Exact Match), dan ABI di sana memuat `persenBiaya` di `buatProyek`. Alamat ada di `deployments/11155111.json`, receipt ada di `data/receipt/11155111-2026-12-31T01-54-03-690Z.json`.

Dibaca dari kontrak setelah selesai: proyek 1 berstatus `Selesai`, `persenBiaya` 5, nilai 0,01 ETH, saldo kontrak 0, `saldoTarik` ketiga peran 0, dan freelancer sudah menarik 0,01 ETH (event `SaldoDitarik`).

| Transaksi | Pemanggil | Hasil | Gas Sepolia | Gas simulasi `amsterdam` |
|---|---|---|---|---|
| [Deploy](https://sepolia.etherscan.io/tx/0x42ae8636ae70c83538095b1d11f1ee0e8524da04ab19d0c2f0d7f1b757e3690d) | Deployer | Berhasil | 10.318.875 | 10.318.875 |
| [`buatProyek`](https://sepolia.etherscan.io/tx/0xbe5a86e5aee2488596ec87e08371996dd3831de8ffecafb1677a02d2f43d4e30) | Klien | Berhasil | 689.645 | 689.633 |
| [`terimaPeranPenengah`](https://sepolia.etherscan.io/tx/0x3043d6e61b00449872c33c41ffb4b82b76983160f4116d84f4d88e6b95651776) | Penengah | Berhasil | 32.058 | 32.058 |
| [`setujuiSyarat`](https://sepolia.etherscan.io/tx/0xb307f40b78f8a2a9ee412f5ac935f91405b4a3449dacdd97a5da524854878888) | Freelancer | Berhasil | 32.201 | 32.201 |
| [`serahkanHasil`](https://sepolia.etherscan.io/tx/0x28814f786773c2bf3abb53c5e697b6c2dd1046e25950609b48943a147d4991a6) | Freelancer | Berhasil | 155.427 | 155.427 |
| [`setujuiHasil`](https://sepolia.etherscan.io/tx/0x642449ea066813b6fc9e72ad34e2f7ed39ce569c829054e707313e5692fd1797) | Freelancer | **Ditolak** `BukanKlien()` | 19.352 | 19.352 |
| [`setujuiHasil`](https://sepolia.etherscan.io/tx/0xce01f112ec2a2b4fad047080ba644839be23edc5333b29300e722225e413e292) | Klien | Berhasil | 147.983 | 147.983 |
| [`tarikSaldo`](https://sepolia.etherscan.io/tx/0xbe53ee66026cb55a7cb2db75edaf9bcab363034bd951b6d280ee3a8f75b7fa55) | Freelancer | Berhasil | 40.521 | 40.521 |

Selisih hanya di `buatProyek`: 12 gas. Harga gas berkisar 0,0010 sampai 0,0015 gwei.

Saldo uji sesudah R8: klien sekitar 0,009999 ETH, freelancer 0,025000 ETH, penengah 0,005000 ETH. Sebelum E4 dan bagian Sepolia dari E2, dana uji dikembalikan dari freelancer ke klien (desain 7.4).

## Sepolia, kontrak lama (versi 2)

Kontrak: [`0x7D48B133139fa4C42d89F15F3Ba830EdfB520668`](https://sepolia.etherscan.io/address/0x7D48B133139fa4C42d89F15F3Ba830EdfB520668#code), blok deploy 12428291, commit `c3c8d53`. Kode terverifikasi di Etherscan. Alamat diarsipkan di `deployments/arsip/11155111-0x7D48B133.json`, receipt ada di `data/receipt/11155111-2026-12-28T06-43-15-316Z.json`.

Proyek 1 berstatus `Selesai`. Freelancer menarik 0,01 ETH dan saldo kontrak kembali 0. Keadaan ini dicek ulang lewat RPC kedua.

| Transaksi | Pemanggil | Hasil | Gas |
|---|---|---|---|
| [Deploy](https://sepolia.etherscan.io/tx/0x4543e84131226eaef0a1decb920a70562a2486c6f8c457144e42480eed2205b1) | Deployer | Berhasil | 9.439.163 |
| [`buatProyek`](https://sepolia.etherscan.io/tx/0x091f9b8db136b8c6c30f929a50e480fcaef68b42b9c13464063d449cdc9c7543) | Klien | Berhasil | 688.853 |
| [`terimaPeranPenengah`](https://sepolia.etherscan.io/tx/0xfb46f80f00168194e2b6870424259e1ec7ed95995a05c83ef414a9f6ec8a1e7a) | Penengah | Berhasil | 32.080 |
| [`setujuiSyarat`](https://sepolia.etherscan.io/tx/0xf28f4b933d4a09104eb64c6ae8a6cac2efa347979360b0a66a0208e9d5ed7f48) | Freelancer | Berhasil | 32.223 |
| [`serahkanHasil`](https://sepolia.etherscan.io/tx/0x47b950ce1c24c3692f979b9dc1dfc2b01afb766e6bfa05ff0d66a4befdef2e88) | Freelancer | Berhasil | 155.451 |
| [`setujuiHasil`](https://sepolia.etherscan.io/tx/0x5aed0e04d7ec59f23d2ff17f0f798dbb1eac328d7f5ff5e3ffd2b9c2e1024815) | Freelancer | **Ditolak** `BukanKlien()` | 19.352 |
| [`setujuiHasil`](https://sepolia.etherscan.io/tx/0x3ee62c12c58a4c7aac0f67897298a7d4235a34d08498b9caff25aafc96e5396d) | Klien | Berhasil | 147.551 |
| [`tarikSaldo`](https://sepolia.etherscan.io/tx/0xd4adcaf8588ac288d83960d546a938a84a8300c274c7ca4050f393a163cc4350) | Freelancer | Berhasil | 40.521 |

## Keputusan yang diambil di S4 dan S4 revisi

1. Konstanta `MIN_MASA`, `MAKS_MASA`, dan `MAKS_TENGGAT` dibuat `private`. Kalau `public`, Solidity menambah tiga fungsi baca di luar 5.1 dan U50 gagal. Akibatnya S5 menyalin angka batasnya ke web.
2. Hardhat 3.25 hanya melaporkan baris dan pernyataan, tidak ada angka cabang. Karena itu semua penolakan ditulis `if (...) revert X();`: pernyataan `revert` yang terlewati berarti cabang tolaknya terlewati. Syarat gabungan (`||`, `&&`) diperiksa lewat tes dan uji mutasi.
3. Tes untuk skrip memakai awalan U51, karena menguji aturan 5.5.
4. `proyek-normal.ts` memuat satu transaksi yang sengaja ditolak: freelancer menyetujui hasilnya sendiri (`BukanKlien`).
5. Batas gas skrip dinaikkan dari 300.000 menjadi 1.000.000. Bagian 5.5 mengizinkannya setelah gas diukur; `buatProyek` memakai sampai 688.889 di `amsterdam`.
6. Skrip menyimpan transaksi yang sudah ditandatangani sebelum mengirimnya. Deploy atau proyek yang terputus dilanjutkan dengan menjalankan perintah yang sama.
7. "Orang lain" adalah akun keempat dan deployer adalah akun kelima, supaya U45 membuktikan deployer tidak punya hak khusus.
8. `MAKS_PERSEN_BIAYA` juga `private`, dengan alasan yang sama seperti nomor 1. S5 menyalin batas 1 sampai 20 ke web.
9. R3 dan R4 digabung dalam satu commit. Di antara keduanya biaya sudah masuk tetapi belum bisa keluar, jadi tes lain pasti gagal.
10. Kontrak pembantu `PenerimaBiasa` ditambahkan di `contracts/uji/` untuk U58, karena pembantu lain menolak ETH atau memanggil ulang.

## Untuk sesi P

- Aturan 7.1 "setiap tes gagal hanya melanggar satu aturan" tidak bisa dipenuhi sepenuhnya di sebagian U35 dan U44. Contoh: pada status `Diserahkan`, `batasPutusan` masih 0, jadi batas waktu putusan juga terhitung lewat. Tesnya tetap benar karena status diperiksa lebih dulu.
- Bagian 5.3 "tepat satu event" tetap benar untuk event kontrak, tetapi receipt `buatProyek`, `ajukanSengketa`, dan `tarikSaldo` di Sepolia juga memuat log `Transfer` dari sistem. S5 dan S6 harus menyaring log menurut alamat kontrak.
- `SengketaDibagiRata` tidak memuat biaya yang kembali ke klien. Web dan skrip S6 mengambil jumlahnya dari `SengketaDiajukan`.
- Makalah wajib menyebut aturan jaringan (hardfork) di setiap tabel gas.
- Alasan penolakan dibaca dengan `eth_call` pada keadaan akhir blok. Kalau transaksi lain di blok yang sama mengubah proyek itu, alasannya bisa salah. Tidak berpengaruh pada proyek yang berurutan.
- Desain versi 3 bisa dikerjakan seperti tertulis; tidak ada bagian yang perlu diubah.

## Perbaikan kecil yang ditunda

- Penjumlahan hak (`+=`) di `batalkanProyek`, `klaimSetelahTinjau`, `klaimSetelahTenggat`, dan bagian klien di `bagiRataSengketa` hanya dijaga U48.
- U08 menguji fungsi yang tidak ada dengan mengirim 1 wei, belum dengan 0 wei. U50 sudah memastikan tidak ada fallback.

## Kendala dan catatan

- R8: saat sesi dimulai, `docs/DESAIN-SISTEM.md` terhapus di folder kerja dan ada salinan identik `docs/DESAIN-FREELANCECHAIN.md` yang belum dilacak. Atas keputusan Gilang, berkas asli dipulihkan dan diedit. Salinan itu dan `docs/final_output/` tidak disentuh.
- R8: branch lokal `s4r/sepolia` (commit `ed2039b`, belum di-push) berisi pengarsipan alamat yang sama. Tidak dipakai dan tidak dihapus.
- Build dengan `--coverage` menulis bytecode berinstrumentasi ke `artifacts/`. `hardhat run` selalu mengompilasi ulang, dan `scripts/laporan.ts` memakai folder terpisah, jadi tidak ikut ter-deploy. Jangan mengambil ABI atau bytecode dari `artifacts/` langsung setelah menjalankan cakupan dengan tangan.
- Solc memperingatkan `selfdestruct` usang di `contracts/uji/PemaksaEth.sol`. Itu disengaja, hanya untuk U49.
- Bytecode profil `default` dan `production` sudah dibandingkan dan identik, dan verifikasi Etherscan berhasil.
- Verifikasi yang dijalankan beberapa detik setelah deploy gagal dengan "does not have bytecode", karena Etherscan belum mengindeks kontraknya. Tunggu sebentar lalu ulangi.
- API `txlist` Etherscan mengisi `isError` 0 untuk transaksi yang ditolak tadi, padahal `txreceipt_status` 0 dan halamannya menampilkan gagal. S6 harus membaca `txreceipt_status` atau receipt dari RPC.

## Langkah berikutnya

1. Gilang mengirim alamat kontrak baru ke sesi P.
2. Sesi P: baca berkas ini dan buat prompt S5.
3. S5: aplikasi web, mulai paling lambat 4 Januari 2027.

Kunci uji ada di `kontrak/.env` di laptop Gilang saja. Kalau file itu hilang, private key bisa disalin lagi dari MetaMask.
