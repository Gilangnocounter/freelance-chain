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

async function tunggu(provider: NonNullable<Wallet["provider"]>, hash: string): Promise<TransactionReceipt> {
  for (;;) {
    const receipt = await provider.getTransactionReceipt(hash);
    if (receipt !== null) return receipt;
    await new Promise((lanjut) => setTimeout(lanjut, 1_000));
  }
}

/** Receipt tidak memuat alasan, jadi panggilan yang sama diulang dengan eth_call pada blok yang sama. */
async function bacaAlasan(
  provider: NonNullable<Wallet["provider"]>, dari: string, permintaan: TransactionRequest,
  receipt: TransactionReceipt, antarmuka: Interface,
): Promise<string> {
  try {
    await provider.call({ ...permintaan, from: dari, blockTag: receipt.blockNumber });
  } catch (galat: any) {
    const data = galat.data ?? galat.info?.error?.data ?? galat.error?.data;
    const isi = typeof data === "string" ? antarmuka.parseError(data) : null;
    if (isi !== null) return `${isi.name}(${isi.args.join(", ")})`;
    return data ?? String(galat.shortMessage ?? galat.message);
  }
  return "tidak terbaca: panggilan ulang berhasil";
}
