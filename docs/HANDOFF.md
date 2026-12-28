# Handoff

Terakhir diperbarui: 28 Desember 2026, sesi S4.

## Status

| Tugas S4 | Keadaan |
|---|---|
| 1 sampai 9 | Selesai |

Remote: <https://github.com/Gilangnocounter/freelance-chain> (publik). `main` sudah di-push.

## Sepolia

Kontrak: [`0x7D48B133139fa4C42d89F15F3Ba830EdfB520668`](https://sepolia.etherscan.io/address/0x7D48B133139fa4C42d89F15F3Ba830EdfB520668#code), blok deploy 12428291, commit `c3c8d53`. Kode terverifikasi di Etherscan. Alamat ada di `deployments/11155111.json`, receipt ada di `data/receipt/11155111-2026-12-28T06-43-15-316Z.json`.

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

## Hasil tes

Laporan mentah: `data/laporan/140328b/`, untuk commit `140328b62161162f9c6508b10ae71d2f803c188b`.

- `npx hardhat test`: 339 tes lolos, 0 gagal, 0 dilewati. Semua ID U01 sampai U53 ada.
- `HARDFORK=amsterdam npx hardhat test`: 338 lolos. Satu lebih sedikit karena tes skrip tidak diulang untuk aturan `osaka`.
- U44: 12 pasangan berhasil, 78 ditolak `StatusTidakSesuai`.
- U48: 1.500 langkah acak, seed 20261225, 191 proyek, saldo kontrak kembali 0. Setiap langkah dicocokkan dengan model pembanding di tes. Seed 1, 2, dan 3 juga lolos.
- Cakupan `FreelanceChain.sol`: 100% baris dan 100% pernyataan.
- Uji mutasi sekali pakai: 107 perubahan kecil pada kontrak (menghapus pemeriksaan, menggeser batas, membuang syarat atau pernyataan) semuanya membuat tes gagal. U48 tidak ikut dijalankan di sini. Skripnya tidak disimpan di repo.
- Skrip lokal (`scripts/proyek-normal.ts`): satu proyek normal selesai sampai `tarikSaldo`, di memori dan di `npx hardhat node`.
- Latihan jalur Sepolia di node lokal ber-chain ID 11155111 dengan aturan `amsterdam`: deploy berhasil, deploy kedua ditolak skrip, dan proyek yang dihentikan paksa di langkah keempat bisa dilanjutkan sampai selesai. Ini latihan lokal, **bukan** hasil Sepolia.
- Review kode oleh subagen terpisah: tidak ada bug di kontrak. Dua masalah kritis dan empat masalah penting di skrip sudah diperbaiki, masing-masing dengan tes yang gagal lebih dulu.

## Sepolia sudah memakai Glamsterdam

Menurut pengumuman Ethereum Foundation, Sepolia dijadwalkan pindah ke Glamsterdam pada 6 Oktober 2026 (<https://blog.ethereum.org/2026/09/17/glamsterdam-testnet-announcement>). Desain belum memperhitungkannya. Pada 26 Desember 2026, blok 12415249 di Sepolia sudah memuat kolom `blockAccessListHash` dan `slotNumber`, jadi aturan baru memang aktif. Harga gas saat itu sekitar 0,001 gwei.

- EIP-8037: slot penyimpanan baru dan kode kontrak jauh lebih mahal. Deploy naik dari 1,35 juta menjadi 9,44 juta gas.
- EIP-7708: transfer ETH menambah log `Transfer` dari alamat sistem `0xffff...fffe`. Di `buatProyek` log itu mendahului log kontrak.
- Hardhat 3.25 memakai aturan `osaka` secara bawaan. `amsterdam` tersedia, tetapi masih berlabel percobaan, jadi angka Sepolia bisa sedikit berbeda. Pada proyek pertama di Sepolia, gas deploy dan keenam langkah selain `buatProyek` sama persis dengan simulasi; `buatProyek` berselisih 12 gas (688.853 dibanding 688.841).

## Gas per fungsi

Dari semua tes, optimizer aktif 200 runs, evm cancun. Bukan angka E3; kondisi yang dipisah di 7.4 dikerjakan di S6.

| Fungsi | osaka: min / median / maks | amsterdam: min / median / maks |
|---|---|---|
| Deploy | 1.351.193 | 9.439.163 |
| `buatProyek` | 143.845 / 143.869 / 160.969 | 590.945 / 590.969 / 688.889 |
| `terimaPeranPenengah` | 30.880 | 32.080 |
| `setujuiSyarat` | 31.023 | 32.223 |
| `batalkanProyek` | 36.110 / 53.210 / 53.210 | 44.510 / 142.430 / 142.430 |
| `serahkanHasil` | 36.594 / 59.131 / 59.131 | 37.694 / 155.451 / 155.451 |
| `setujuiHasil` | 41.231 / 58.331 / 58.494 | 49.631 / 147.551 / 147.714 |
| `klaimSetelahTinjau` | 40.358 / 57.458 / 57.458 | 48.758 / 146.678 / 146.678 |
| `klaimSetelahTenggat` | 36.205 / 53.305 / 53.305 | 44.605 / 142.525 / 142.525 |
| `ajukanSengketa` | 36.103 | 44.503 |
| `putuskanSengketa` | 46.215 / 80.403 / 80.451 | 61.815 / 257.643 / 257.691 |
| `bagiRataSengketa` | 46.175 / 80.375 / 80.375 | 61.775 / 257.615 / 257.615 |
| `tarikSaldo` | 32.351 | 40.521 |

## Keputusan yang diambil di S4

1. Konstanta `MIN_MASA`, `MAKS_MASA`, dan `MAKS_TENGGAT` dibuat `private`. Kalau `public`, Solidity menambah tiga fungsi baca di luar 5.1 dan U50 gagal. Akibatnya S5 menyalin angka batasnya ke web.
2. Hardhat 3.25 hanya melaporkan baris dan pernyataan, tidak ada angka cabang. Karena itu semua penolakan ditulis `if (...) revert X();`: pernyataan `revert` yang terlewati berarti cabang tolaknya terlewati. Syarat gabungan (`||`, `&&`) diperiksa lewat tes dan uji mutasi.
3. Tes untuk skrip memakai awalan U51, karena menguji aturan 5.5.
4. `proyek-normal.ts` memuat satu transaksi yang sengaja ditolak: freelancer menyetujui hasilnya sendiri (`BukanKlien`).
5. Batas gas skrip dinaikkan dari 300.000 menjadi 1.000.000. Bagian 5.5 mengizinkannya setelah gas diukur; `buatProyek` memakai sampai 688.889 di `amsterdam`.
6. Skrip menyimpan transaksi yang sudah ditandatangani sebelum mengirimnya. Deploy atau proyek yang terputus dilanjutkan dengan menjalankan perintah yang sama.
7. "Orang lain" adalah akun keempat dan deployer adalah akun kelima, supaya U45 membuktikan deployer tidak punya hak khusus.

## Untuk sesi P

- Aturan 7.1 "setiap tes gagal hanya melanggar satu aturan" tidak bisa dipenuhi sepenuhnya di sebagian U35 dan U44. Contoh: pada status `Diserahkan`, `batasPutusan` masih 0, jadi batas waktu putusan juga terhitung lewat. Tesnya tetap benar karena status diperiksa lebih dulu.
- Batas gas 300.000 di 5.5 dan perkiraan ETH untuk E4 harus dihitung ulang dengan gas `amsterdam`. Makalah wajib menyebut aturan jaringan (hardfork) di setiap tabel gas.
- Bagian 5.3 "tepat satu event" tetap benar untuk event kontrak, tetapi receipt `buatProyek` dan `tarikSaldo` di Sepolia juga memuat log `Transfer` dari sistem. S5 dan S6 harus menyaring log menurut alamat kontrak.
- `ajukanSengketa` tidak meminta hash, berbeda dari `setujuiHasil`. Freelancer bisa menyerahkan ulang tepat sebelum sengketa masuk, sehingga yang disengketakan adalah berkas yang belum dilihat klien. Dana tetap aman. Usul: tulis sebagai batasan di dekat A11.
- Alasan penolakan dibaca dengan `eth_call` pada keadaan akhir blok. Kalau transaksi lain di blok yang sama mengubah proyek itu, alasannya bisa salah. Tidak berpengaruh pada proyek yang berurutan.
- Kontrak tidak perlu diubah.

## Perbaikan kecil yang ditunda

- `masaTinjau` dan `masaPutusan` di fixture sama-sama 3 hari (nilai baku), jadi kalau tertukar di kontrak hanya U48 yang menangkapnya.
- Penjumlahan hak (`+=`) di `batalkanProyek`, `klaimSetelahTinjau`, `klaimSetelahTenggat`, dan bagian klien di `bagiRataSengketa` hanya dijaga U48.
- U08 menguji fungsi yang tidak ada dengan mengirim 1 wei, belum dengan 0 wei. U50 sudah memastikan tidak ada fallback.

## Kendala dan catatan

- Build dengan `--coverage` menulis bytecode berinstrumentasi ke `artifacts/`. `hardhat run` selalu mengompilasi ulang, dan `scripts/laporan.ts` memakai folder terpisah, jadi tidak ikut ter-deploy. Jangan mengambil ABI atau bytecode dari `artifacts/` langsung setelah menjalankan cakupan dengan tangan.
- Solc memperingatkan `selfdestruct` usang di `contracts/uji/PemaksaEth.sol`. Itu disengaja, hanya untuk U49.
- Bytecode profil `default` dan `production` sudah dibandingkan dan identik, dan verifikasi Etherscan berhasil.
- Verifikasi yang dijalankan beberapa detik setelah deploy gagal dengan "does not have bytecode", karena Etherscan belum mengindeks kontraknya. Tunggu sebentar lalu ulangi.
- API `txlist` Etherscan mengisi `isError` 0 untuk transaksi yang ditolak tadi, padahal `txreceipt_status` 0 dan halamannya menampilkan gagal. S6 harus membaca `txreceipt_status` atau receipt dari RPC.

## Langkah berikutnya

1. Sesi P: bahas daftar "Untuk sesi P" di atas.
2. S5: aplikasi web. Alamat kontrak dan blok deploy dibaca dari `deployments/11155111.json`.
3. Tinggal di Sepolia per 28 Desember 2026: klien 0,020 ETH, freelancer 0,015 ETH, penengah 0,005 ETH, deployer kurang dari 0,01 ETH.

Kunci uji ada di `kontrak/.env` di laptop Gilang saja. Kalau file itu hilang, private key bisa disalin lagi dari MetaMask.
