import { network } from "hardhat";
import { SEPOLIA, bacaCommit, bacaDompet, bacaJson, berkasDeployment, pasangKontrak, pastikanChain, simpanJson } from "./pustaka.js";

const { ethers } = await network.create();
const provider = ethers.provider as any;
const chainId = await pastikanChain(provider);
const berkas = berkasDeployment(chainId);
const { commit, bersih } = bacaCommit();

if (chainId === SEPOLIA) {
  if (!bersih) throw new Error("Ada perubahan di kontrak/ yang belum di-commit. Commit dulu sebelum deploy ke Sepolia.");
  if (bacaJson(berkas) !== null) throw new Error(`${berkas} sudah ada. Deploy ulang harus disengaja: pindahkan berkas itu dulu.`);
}

const { alamat, blokDeploy, hash, receipt } = await pasangKontrak(bacaDompet(chainId, provider));
const waktu = new Date((await provider.getBlock(blokDeploy)).timestamp * 1000).toISOString();
simpanJson(berkas, { chainId, alamat, blokDeploy, waktu, commit, kodeSesuaiCommit: bersih, txHash: hash, label: "data simulasi", receipt });
console.log(`FreelanceChain di chain ${chainId}: ${alamat} (blok ${blokDeploy}), gas ${receipt.gasUsed}`);
console.log(`Tersimpan di ${berkas}`);
