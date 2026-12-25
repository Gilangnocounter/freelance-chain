import type { HDNodeWallet, Interface, TransactionReceipt, TransactionRequest, Wallet } from "ethers";
import { Transaction } from "ethers";

type Dompet = Wallet | HDNodeWallet;
export type HasilKirim = { hash: string; receipt: TransactionReceipt; alasan: string | null };
export type Tertandatangani = { hash: string; mentah: string; dari: string; nonce: number };
export type Opsi = {
  /** Dipanggil sebelum transaksi dikirim, supaya hash bisa disimpan lebih dulu. */
  saatDitandatangani?: (transaksi: Tertandatangani) => void;
  jedaMs?: number;
  batasMs?: number;
};

const jeda = (ms: number) => new Promise((lanjut) => setTimeout(lanjut, ms));
const pesanGalat = (galat: any) => String(galat?.shortMessage ?? galat?.message ?? galat);

/** Ulangi pembacaan RPC yang galat. Hanya untuk panggilan yang tidak mengubah apa pun. */
export async function ulangi<T>(baca: () => Promise<T>, { jedaMs = 1_000 }: Opsi = {}, kali = 5): Promise<T> {
  for (let ke = 1; ; ke++) {
    try {
      return await baca();
    } catch (galat) {
      if (ke >= kali) throw galat;
      await jeda(jedaMs);
    }
  }
}

// Simpul RPC publik bisa terlambat, jadi nonce berikutnya juga diingat di sini.
const nonceBerikut = new WeakMap<Dompet, number>();

/**
 * Kirim transaksi menurut bagian 5.5: tanda tangani, hitung hash, baru kirim.
 * Transaksi yang ditolak kontrak tidak melempar error: `receipt.status` 0 dan alasannya ada di `alasan`.
 */
export async function kirim(
  dompet: Dompet, permintaan: TransactionRequest, antarmuka: Interface, opsi: Opsi = {},
): Promise<HasilKirim> {
  const provider = dompet.provider!;
  const isi = await ulangi(async () => {
    const nonce = Math.max(await provider.getTransactionCount(dompet.address, "pending"), nonceBerikut.get(dompet) ?? 0);
    return dompet.populateTransaction({ ...permintaan, nonce });
  }, opsi);
  const mentah = await dompet.signTransaction(isi);
  const { hash, nonce } = Transaction.from(mentah);
  opsi.saatDitandatangani?.({ hash: hash!, mentah, dari: dompet.address, nonce });
  nonceBerikut.set(dompet, nonce + 1);
  return siarkan(provider, mentah, antarmuka, opsi);
}

/**
 * Siarkan transaksi yang sudah ditandatangani sampai receipt-nya ada.
 * Aman dipanggil ulang: byte yang sama berarti hash dan nonce yang sama, jadi tidak mungkin terkirim dua kali.
 */
export async function siarkan(
  provider: NonNullable<Dompet["provider"]>, mentah: string, antarmuka: Interface, opsi: Opsi = {},
): Promise<HasilKirim> {
  const { jedaMs = 1_000, batasMs = 5 * 60_000 } = opsi;
  const hash = Transaction.from(mentah).hash!;
  const batas = Date.now() + batasMs;
  let diterima = false;
  let galatKirim = "";
  let galatBaca = "";

  for (let ke = 1; Date.now() < batas; ke++) {
    if (!diterima) {
      try {
        await (provider as any).send("eth_sendRawTransaction", [mentah]);
        diterima = true;
      } catch (galat) {
        // Bisa jadi tetap sampai: balasan putus, sudah dikenal, atau Hardhat melempar error untuk transaksi yang revert.
        galatKirim = pesanGalat(galat);
      }
    }
    try {
      const receipt = await provider.getTransactionReceipt(hash);
      if (receipt !== null) {
        return { hash, receipt, alasan: receipt.status === 0 ? await bacaAlasan(provider, mentah, receipt, antarmuka, opsi) : null };
      }
      if (!diterima) diterima = (await provider.getTransaction(hash)) !== null;
      if (!diterima && ke >= 10) break;
    } catch (galat) {
      galatBaca = pesanGalat(galat);
    }
    await jeda(jedaMs);
  }
  const sebab = diterima ? `belum masuk blok. ${galatBaca}` : `belum diterima RPC. ${galatKirim}`;
  throw new Error(`Transaksi ${hash} ${sebab.trim()} Periksa hash ini di explorer sebelum mengirim yang baru.`);
}

/** Receipt tidak memuat alasan, jadi panggilan yang sama diulang dengan eth_call pada blok yang sama. */
async function bacaAlasan(
  provider: NonNullable<Dompet["provider"]>, mentah: string, receipt: TransactionReceipt, antarmuka: Interface,
  { jedaMs = 1_000 }: Opsi,
): Promise<string> {
  const { from, to, data, value, gasLimit } = Transaction.from(mentah);
  if (receipt.gasUsed >= gasLimit) return `gas habis (batas ${gasLimit})`;
  let pesan = "panggilan ulang berhasil";
  // Simpul RPC bisa belum mengenal blok terbaru, jadi galat tanpa data revert dicoba lagi selama beberapa blok.
  for (let ke = 0; ke < 40; ke++) {
    try {
      await provider.call({ from, to, data, value, gasLimit, blockTag: receipt.blockNumber });
      break;
    } catch (galat: any) {
      const balasan = galat.data ?? galat.info?.error?.data ?? galat.error?.data;
      if (typeof balasan === "string" && balasan !== "0x") {
        const isi = antarmuka.parseError(balasan);
        return isi === null ? balasan : `${isi.name}(${isi.args.join(", ")})`;
      }
      pesan = pesanGalat(galat);
      await jeda(jedaMs);
    }
  }
  return `tidak terbaca: ${pesan}`;
}
