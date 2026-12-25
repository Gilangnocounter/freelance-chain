// Jalankan: node scripts/laporan.ts
// Menyimpan hasil tes, cakupan, dan gas di data/laporan/<commit>/. Kode kontrak harus sudah di-commit.
import { exec, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const kontrak = fileURLToPath(new URL("../", import.meta.url));
const git = (...isi: string[]) => execFileSync("git", isi, { cwd: kontrak, encoding: "utf8" }).trim();
if (git("status", "--porcelain", "--", ".") !== "") throw new Error("Commit perubahan di kontrak/ dulu, supaya laporan cocok dengan hash commit.");

const commit = git("rev-parse", "HEAD");
const tujuan = `${kontrak}../data/laporan/${commit.slice(0, 7)}/`;
mkdirSync(tujuan, { recursive: true });

const jalankan = promisify(exec);
/** Tes yang gagal membuat perintah keluar dengan kode bukan 0, dan laporan ikut gagal. */
async function hardhat(isi: string, env: NodeJS.ProcessEnv = {}) {
  console.log(`npx hardhat ${isi}`);
  const { stdout } = await jalankan(`npx hardhat ${isi}`, {
    cwd: kontrak, encoding: "utf8", maxBuffer: 50_000_000, env: { ...process.env, RINCIAN_U48: "1", ...env },
  });
  return stdout.replace(/\x1b\[[0-9;]*m/g, "").replaceAll(kontrak, "").replace(/\r\n/g, "\n");
}

const waktuMulai = new Date().toISOString();
const versi = (paket: string) => JSON.parse(readFileSync(`${kontrak}node_modules/${paket}/package.json`, "utf8")).version;
const HARDFORK = ["osaka", "amsterdam"];
for (const h of HARDFORK) rmSync(`${kontrak}cache/gas-${h}.json`, { force: true });

// Gas diukur untuk dua aturan: osaka (bawaan Hardhat) dan amsterdam (dipakai Sepolia, masih percobaan di Hardhat).
// Cakupan diukur terpisah karena instrumentasinya menaikkan angka gas.
// Tiap run punya folder sendiri: statistik gas disimpan di folder cache dan akan tercampur kalau dipakai bersama.
const [cakupan, ...tes] = await Promise.all([
  hardhat("test --no-typechain --coverage", { RUANG_BUILD: "cakupan" }),
  ...HARDFORK.map((h) => hardhat(`test --no-typechain --gas-stats --gas-stats-json cache/gas-${h}.json`, { RUANG_BUILD: h, HARDFORK: h })),
]);
writeFileSync(`${tujuan}cakupan.txt`, cakupan);
copyFileSync(`${kontrak}coverage/lcov.info`, `${tujuan}lcov.info`);
HARDFORK.forEach((h, i) => {
  writeFileSync(`${tujuan}tes-dan-gas-${h}.txt`, tes[i]);
  copyFileSync(`${kontrak}cache/gas-${h}.json`, `${tujuan}gas-${h}.json`);
});
writeFileSync(`${tujuan}meta.json`, JSON.stringify({
  commit, waktuMulai, waktuSelesai: new Date().toISOString(), versiNode: process.version,
  versiHardhat: versi("hardhat"), versiSolc: "0.8.28", versiOpenZeppelin: versi("@openzeppelin/contracts"),
  hardfork: HARDFORK, label: "data simulasi",
}, null, 2) + "\n");
console.log(`Tersimpan di ${tujuan}`);
