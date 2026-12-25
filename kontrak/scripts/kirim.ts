import type { HDNodeWallet, Interface, TransactionReceipt, TransactionRequest, Wallet } from "ethers";
import { keccak256 } from "ethers";

export type HasilKirim = { hash: string; receipt: TransactionReceipt; alasan: string | null };

/**
 * Kirim transaksi menurut bagian 5.5: tanda tangani, hitung hash, baru kirim.
 * Kalau pengiriman galat, cari receipt dari hash yang sudah diketahui, jangan mengirim ulang.
 * Transaksi yang ditolak tidak melempar error; alasannya ada di `alasan`.
 */
export async function kirim(
  dompet: Wallet | HDNodeWallet, permintaan: TransactionRequest, antarmuka: Interface,
): Promise<HasilKirim> {
  const provider = dompet.provider!;
  const mentah = await dompet.signTransaction(await dompet.populateTransaction(permintaan));
  const hash = keccak256(mentah);

  try {
    await provider.broadcastTransaction(mentah);
  } catch (galat) {
    // Hardhat melempar error untuk transaksi yang revert walaupun sudah masuk blok.
    const sampai = (await provider.getTransactionReceipt(hash)) ?? (await provider.getTransaction(hash));
    if (sampai === null) throw galat;
  }

  const receipt = (await provider.getTransactionReceipt(hash)) ?? (await tunggu(provider, hash));
  const alasan = receipt.status === 0 ? await bacaAlasan(provider, dompet.address, permintaan, receipt, antarmuka) : null;
  return { hash, receipt, alasan };
}

const jeda = (ms: number) => new Promise((lanjut) => setTimeout(lanjut, ms));

async function tunggu(provider: NonNullable<Wallet["provider"]>, hash: string): Promise<TransactionReceipt> {
  const batas = Date.now() + 5 * 60_000;
  while (Date.now() < batas) {
    const receipt = await provider.getTransactionReceipt(hash);
    if (receipt !== null) return receipt;
    await jeda(1_000);
  }
  throw new Error(`Transaksi ${hash} belum masuk blok setelah 5 menit. Periksa di explorer sebelum mengirim ulang.`);
}

/** Receipt tidak memuat alasan, jadi panggilan yang sama diulang dengan eth_call pada blok yang sama. */
async function bacaAlasan(
  provider: NonNullable<Wallet["provider"]>, dari: string, permintaan: TransactionRequest,
  receipt: TransactionReceipt, antarmuka: Interface,
): Promise<string> {
  let pesan = "panggilan ulang berhasil";
  // Simpul RPC bisa belum mengenal blok terbaru, jadi galat tanpa data revert dicoba lagi.
  for (let percobaan = 0; percobaan < 5; percobaan++) {
    try {
      await provider.call({ ...permintaan, from: dari, blockTag: receipt.blockNumber });
      break;
    } catch (galat: any) {
      const data = galat.data ?? galat.info?.error?.data ?? galat.error?.data;
      if (typeof data === "string" && data !== "0x") {
        const isi = antarmuka.parseError(data);
        return isi === null ? data : `${isi.name}(${isi.args.join(", ")})`;
      }
      pesan = String(galat.shortMessage ?? galat.message);
      await jeda(1_000);
    }
  }
  return `tidak terbaca: ${pesan}`;
}
