import { existsSync, rmSync } from "node:fs";
import { network } from "hardhat";
import { ulangi } from "./kirim.js";
import { SEPOLIA, bacaCommit, bacaDompet, berkasDeployment, pasangKontrak, pastikanChain, simpanJson } from "./pustaka.js";

const { ethers } = await network.create();
const provider = ethers.provider as any;
const chainId = await pastikanChain(provider);
const berkas = berkasDeployment(chainId);
// Hanya Sepolia yang bisa dilanjutkan. Node lokal selalu mulai dari kosong.
const berkasTertunda = chainId === SEPOLIA ? berkas.replace(".json", ".tertunda.json") : undefined;

if (berkasTertunda !== undefined) {
  if (existsSync(berkas)) throw new Error(`${berkas} sudah ada. Deploy ulang harus disengaja: pindahkan berkas itu dulu.`);
  if (existsSync(berkasTertunda)) console.log(`Melanjutkan deploy yang terputus dari ${berkasTertunda}`);
  else if (!bacaCommit().bersih) throw new Error("Ada perubahan di kontrak/ yang belum di-commit. Commit dulu sebelum deploy ke Sepolia.");
}

const { alamat, blokDeploy, hash, receipt, commit } = await pasangKontrak(bacaDompet(chainId, provider), { berkasTertunda });
const simpan = (waktu: string | null) => simpanJson(berkas, {
  chainId, alamat, blokDeploy, waktu, commit: commit.commit, kodeSesuaiCommit: commit.bersih, txHash: hash, label: "data simulasi", receipt,
});
// Alamat disimpan dulu; waktu blok hanya pelengkap dan boleh gagal dibaca.
simpan(null);
if (berkasTertunda !== undefined) rmSync(berkasTertunda, { force: true });
console.log(`FreelanceChain di chain ${chainId}: ${alamat} (blok ${blokDeploy}), gas ${receipt.gasUsed}`);
console.log(`Tersimpan di ${berkas}`);

const waktuBlok = async () => new Date((await provider.getBlock(blokDeploy)).timestamp * 1000).toISOString();
await ulangi(waktuBlok).then(simpan, () => console.log("Waktu blok belum terbaca, kolom waktu dibiarkan null."));
