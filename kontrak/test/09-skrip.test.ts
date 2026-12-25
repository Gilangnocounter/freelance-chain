import { expect } from "chai";
import { Wallet } from "ethers";
import { bacaDompet, jalankanProyekNormal, pasangKontrak, pastikanChain } from "../scripts/pustaka.js";
import { NILAI, Status, ethers, loadFixture, pasang } from "./bantu.js";

const provider = ethers.provider as any;

describe("skrip", () => {
  it("U51 skrip hanya berjalan di chain 31337 dan 11155111", async () => {
    expect(await pastikanChain(provider)).to.equal(31_337);
    const palsu = (chainId: bigint) => ({ getNetwork: async () => ({ chainId }) }) as any;
    expect(await pastikanChain(palsu(11_155_111n))).to.equal(11_155_111);
    let pesan = "";
    await pastikanChain(palsu(1n)).catch((e) => (pesan = e.message));
    expect(pesan).to.equal("Chain 1 tidak diizinkan. Hanya 31337 (Hardhat) dan 11155111 (Sepolia).");
  });

  it("U51 skrip Sepolia menyebut nama kunci yang belum diisi tanpa menampilkan nilai kunci lain", () => {
    const rahasia = Wallet.createRandom().privateKey;
    expect(() => bacaDompet(11_155_111, provider, { KUNCI_DEPLOYER: rahasia, KUNCI_KLIEN_UJI: "salah" }))
      .to.throw(/^Isi kontrak\/\.env: KUNCI_KLIEN_UJI, KUNCI_FREELANCER_UJI, KUNCI_PENENGAH_UJI$/);
  });
  it("U51 skrip Sepolia menolak satu kunci untuk dua peran", () => {
    const [a, b, c] = [0, 1, 2].map(() => Wallet.createRandom().privateKey);
    expect(() => bacaDompet(11_155_111, provider, {
      KUNCI_DEPLOYER: a, KUNCI_KLIEN_UJI: b, KUNCI_FREELANCER_UJI: c, KUNCI_PENENGAH_UJI: b,
    })).to.throw(/^Keempat kunci di kontrak\/\.env harus berbeda\.$/);
  });

  it("U51 skrip proyek normal selesai sampai tarikSaldo dengan satu transaksi ditolak", async () => {
    await loadFixture(pasang);
    const dompet = bacaDompet(31_337, provider);
    const terpasang = await pasangKontrak(dompet);
    const saldoAwal = await provider.getBalance(dompet.freelancer.address);
    const hasil = await jalankanProyekNormal(terpasang.alamat, dompet);

    const kontrak: any = await ethers.getContractAt("FreelanceChain", terpasang.alamat);
    expect((await kontrak.ambilProyek(hasil.idProyek)).status).to.equal(Status.Selesai);
    expect(await kontrak.saldoTarik(dompet.freelancer.address)).to.equal(0n);
    expect(await provider.getBalance(terpasang.alamat)).to.equal(0n);

    const langkah = hasil.transaksi.map((t: any) => [t.fungsi, t.pemanggil, t.receipt.status, t.alasan]);
    expect(langkah).to.deep.equal([
      ["buatProyek", "klien", 1, null],
      ["terimaPeranPenengah", "penengah", 1, null],
      ["setujuiSyarat", "freelancer", 1, null],
      ["serahkanHasil", "freelancer", 1, null],
      ["setujuiHasil", "freelancer", 0, "BukanKlien()"],
      ["setujuiHasil", "klien", 1, null],
      ["tarikSaldo", "freelancer", 1, null],
    ]);
    const gasFreelancer = hasil.transaksi.filter((t: any) => t.pemanggil === "freelancer")
      .reduce((n: bigint, t: any) => n + BigInt(t.receipt.gasUsed) * BigInt(t.receipt.gasPrice), 0n);
    expect(await provider.getBalance(dompet.freelancer.address)).to.equal(saldoAwal + NILAI - gasFreelancer);
  });
});
