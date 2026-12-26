# Handoff

Terakhir diperbarui: 26 Desember 2026, sesi S4.

## Status

| Tugas S4 | Keadaan |
|---|---|
| 1 sampai 8 | Selesai |
| 9. Deploy Sepolia | **Belum dikerjakan.** Menunggu Gilang menyiapkan wallet, ETH testnet, dan `kontrak/.env` |

Remote: <https://github.com/Gilangnocounter/freelance-chain> (publik). `main` sudah di-push.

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
- Hardhat 3.25 memakai aturan `osaka` secara bawaan. `amsterdam` tersedia, tetapi masih berlabel percobaan, jadi angka Sepolia bisa sedikit berbeda.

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
- Bytecode profil `default` dan `production` sudah dibandingkan dan identik, jadi verifikasi Etherscan seharusnya cocok. Verifikasinya sendiri belum pernah dicoba.

## Langkah berikutnya: tugas 9 (paling lambat 5 Januari 2027)

Yang disiapkan Gilang:

1. Repo GitHub kosong. Sudah ada.
2. Empat akun testnet baru yang berbeda satu sama lain dan berbeda dari akun MetaMask pribadi.
3. Salin `kontrak/.env.example` menjadi `kontrak/.env` dan isi sendiri. Jangan kirim isinya ke siapa pun, termasuk ke Claude.
4. ETH Sepolia. Perkiraan gas terpakai: deployer 9,5 juta, klien 840 ribu ditambah setoran 0,01 ETH, freelancer 250 ribu, penengah 32 ribu. Kalikan dengan harga gas saat itu dan beri cadangan: tiap transaksi juga menahan saldo untuk batas gas 1 juta sebelum dikirim.
5. Bilang ke Claude bahwa wallet siap.

Lalu, dari `kontrak/`. Kalau langkah 2 atau 4 terputus, jalankan perintah yang sama lagi:

1. `npx hardhat test`
2. `npx hardhat run scripts/deploy.ts --network sepolia`
3. `npx hardhat verify etherscan --network sepolia <alamat>`
4. `npx hardhat run scripts/proyek-normal.ts --network sepolia`
5. Periksa di Etherscan: kode terverifikasi, proyek selesai, dan satu transaksi gagal terlihat. Commit `deployments/11155111.json` dan `data/receipt/`.
