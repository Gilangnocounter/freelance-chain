# FreelanceChain

Escrow proyek freelance di Ethereum: klien menyetor ETH, freelancer menyerahkan hash hasil, penengah hanya membagi dana saat sengketa dan dibayar lewat biaya terpisah yang disetor klien saat bersengketa. Tugas kuliah, data simulasi, testnet saja.

Acuan tunggal: `docs/DESAIN-SISTEM.md` (terkunci). Keadaan terakhir: `docs/HANDOFF.md`. Baca keduanya sebelum mulai.

## Perintah

Semua dijalankan dari `kontrak/`.

| Perintah | Guna |
|---|---|
| `npm ci` | Pasang dependensi sesuai lockfile |
| `npx hardhat build` | Kompilasi |
| `npx hardhat test` | Semua tes, U01 sampai U58 |
| `npx hardhat test --grep U44` | Satu kasus uji |
| `SEED=7 npx hardhat test --grep U48` | Urutan acak dengan seed lain (Bash) |
| `HARDFORK=amsterdam npx hardhat test` | Semua tes dengan aturan gas dan log Sepolia (Bash) |
| `node scripts/laporan.ts` | Tes, gas, dan cakupan ke `data/laporan/<commit>/`. Commit dulu |
| `npx hardhat run scripts/proyek-normal.ts` | Satu proyek normal di memori, tanpa node |
| `npx hardhat node` | Node lokal untuk cadangan demo |
| `npx hardhat run scripts/deploy.ts --network localhost` | Deploy; ganti `sepolia` untuk testnet |
| `npx hardhat run scripts/proyek-normal.ts --network localhost` | Satu proyek normal dan satu transaksi ditolak |
| `npx hardhat verify etherscan --network sepolia <alamat>` | Verifikasi kode di Etherscan |

## Aturan kerja

- Tulis tes, lihat gagal, tulis kode, lihat lolos, commit. Nama tes diawali ID kasus uji (`U01 ...`).
- Satu fitur satu branch. `main` harus selalu lolos tes.
- Tidak ada tes yang di-skip. Hasil tes dilaporkan apa adanya.
- Nama fungsi, parameter, event, error, dan urutan pemeriksaan persis bagian 5 desain.
- Kalau desain salah atau tidak bisa dikerjakan, jangan diubah diam-diam. Tulis di `docs/HANDOFF.md` dan bawa ke sesi P.
- File di `data/hasil/` dan `deployments/` ditulis oleh skrip, tidak diedit dengan tangan.
- Kode dan komentar berbahasa Indonesia.

## Batasan

- Solidity 0.8.28, Hardhat 3.25.0, hardhat-toolbox-mocha-ethers 4.0.0, OpenZeppelin 5.6.1 (hanya `ReentrancyGuard`), ethers 6.18.0. Versi dikunci di lockfile.
- Tidak ada owner, pause, upgrade, `receive()`, ERC-20, marketplace, daftar atau jaminan penengah, juri atau DAO, termin, atau mainnet.
- ETH hanya boleh dikirim dari `tarikSaldo`.
- Pemeriksaan kontrak ditulis `if (...) revert X();`, bukan `require`, supaya laporan cakupan memperlihatkan setiap cabang penolakan.
- Private key dan API key hanya di `kontrak/.env`. Jangan minta, tampilkan, atau commit nilainya. Pemilik repo mengisinya sendiri dari `kontrak/.env.example`.
- Skrip hanya boleh berjalan di chain 31337 dan 11155111.
