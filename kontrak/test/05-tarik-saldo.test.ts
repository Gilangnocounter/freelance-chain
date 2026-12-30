import { expect } from "chai";
import {
  BIAYA, HARI, HASH_A, HASH_DESKRIPSI, MASA, NILAI, PERSEN, Status,
  bawaKe, buatBaku, dibuat, ditolak, ethers, loadFixture, pasang, time,
} from "./bantu.js";

const ENAM_PULUH = 6_000_000_000_000_000n;
const EMPAT_PULUH = 4_000_000_000_000_000n;

async function selesai() {
  const s = await dibuat();
  await bawaKe(s, Status.Selesai);
  return s;
}

/** Panggil FreelanceChain sebagai kontrak penerima, bukan sebagai akun biasa. */
async function lewat(penerima: any, kontrak: any, fungsi: string, isi: unknown[] = [], opsi: object = {}) {
  const data = kontrak.interface.encodeFunctionData(fungsi, isi);
  return penerima.teruskan(await kontrak.getAddress(), data, opsi);
}

/** Proyek 1 disengketakan, dengan kontrak `jenis` sebagai penengahnya. */
async function sengketaDenganPenengah({ kontrak, klien, freelancer }: any, jenis: string) {
  const penengah: any = await ethers.deployContract(jenis);
  const { id } = await buatBaku(kontrak, klien, freelancer, penengah);
  await lewat(penengah, kontrak, "terimaPeranPenengah", [id]);
  expect((await kontrak.ambilProyek(id)).penengahSiap).to.equal(true);
  await kontrak.connect(freelancer).setujuiSyarat(id);
  await kontrak.connect(freelancer).serahkanHasil(id, HASH_A);
  await kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: BIAYA });
  return { penengah, alamatPenengah: await penengah.getAddress() };
}

describe("tarikSaldo", () => {
  it("U39 menarik hak dari satu proyek", async () => {
    const { kontrak, freelancer, id } = await loadFixture(selesai);
    const tx = kontrak.connect(freelancer).tarikSaldo();
    await expect(tx).to.emit(kontrak, "SaldoDitarik").withArgs(freelancer.address, NILAI);
    await expect(tx).to.changeEtherBalances(ethers, [kontrak, freelancer], [-NILAI, NILAI]);
    expect(await kontrak.saldoTarik(freelancer.address)).to.equal(0n);
    expect((await kontrak.ambilProyek(id)).nilai).to.equal(NILAI);
  });
  it("U39 menarik hak dari dua proyek sekaligus", async () => {
    const s = await loadFixture(selesai);
    const { kontrak, klien, freelancer, penengah } = s;
    const kedua = await buatBaku(kontrak, klien, freelancer, penengah, 27n);
    await bawaKe({ ...s, ...kedua }, Status.Selesai);
    const tx = kontrak.connect(freelancer).tarikSaldo();
    await expect(tx).to.emit(kontrak, "SaldoDitarik").withArgs(freelancer.address, 10_000_000_000_000_027n);
    await expect(tx).to.changeEtherBalances(
      ethers, [kontrak, freelancer], [-10_000_000_000_000_027n, 10_000_000_000_000_027n],
    );
    expect(await kontrak.saldoTarik(freelancer.address)).to.equal(0n);
  });

  it("U40 menolak penarikan tanpa hak", async () => {
    const { kontrak, klien } = await loadFixture(selesai);
    await ditolak(kontrak.connect(klien).tarikSaldo(), kontrak, "SaldoKosong");
  });
  it("U40 menolak penarikan kedua", async () => {
    const { kontrak, freelancer } = await loadFixture(selesai);
    await kontrak.connect(freelancer).tarikSaldo();
    await ditolak(kontrak.connect(freelancer).tarikSaldo(), kontrak, "SaldoKosong");
  });

  for (const [nama, jenis] of [
    ["menolak ETH", "PenerimaMenolak"], ["menghabiskan gas", "PenerimaPenghabisGas"],
  ] as const) {
    it(`U41 klien yang ${nama} tidak mengunci hak freelancer`, async () => {
      const { kontrak, alamat, freelancer, penengah } = await loadFixture(pasang);
      const klien = await ethers.deployContract(jenis);
      const alamatKlien = await klien.getAddress();
      const tenggat = (await time.latest()) + 7 * HARI;
      await lewat(klien, kontrak, "buatProyek",
        [freelancer.address, penengah.address, tenggat, MASA, MASA, PERSEN, HASH_DESKRIPSI], { value: NILAI });
      expect((await kontrak.ambilProyek(1)).klien).to.equal(alamatKlien);
      await kontrak.connect(penengah).terimaPeranPenengah(1);
      await kontrak.connect(freelancer).setujuiSyarat(1);
      await kontrak.connect(freelancer).serahkanHasil(1, HASH_A);
      await lewat(klien, kontrak, "ajukanSengketa", [1, HASH_A], { value: BIAYA });

      await kontrak.connect(penengah).putuskanSengketa(1, ENAM_PULUH);
      expect((await kontrak.ambilProyek(1)).status).to.equal(Status.Diputus);

      await ditolak(lewat(klien, kontrak, "tarikSaldo", [], { gasLimit: 1_000_000 }), kontrak, "TransferGagal");
      expect(await kontrak.saldoTarik(alamatKlien)).to.equal(EMPAT_PULUH);

      await expect(kontrak.connect(freelancer).tarikSaldo())
        .to.changeEtherBalances(ethers, [kontrak, freelancer], [-ENAM_PULUH, ENAM_PULUH]);
      expect(await kontrak.saldoTarik(alamatKlien)).to.equal(EMPAT_PULUH);
      expect(await ethers.provider.getBalance(alamat)).to.equal(EMPAT_PULUH + BIAYA);
    });

    it(`U41 penengah yang ${nama} tidak mengunci hak klien dan freelancer`, async () => {
      const awal = await loadFixture(pasang);
      const { kontrak, alamat, klien, freelancer } = awal;
      const { penengah, alamatPenengah } = await sengketaDenganPenengah(awal, jenis);

      await lewat(penengah, kontrak, "putuskanSengketa", [1, ENAM_PULUH]);
      expect((await kontrak.ambilProyek(1)).status).to.equal(Status.Diputus);

      await ditolak(lewat(penengah, kontrak, "tarikSaldo", [], { gasLimit: 1_000_000 }), kontrak, "TransferGagal");
      expect(await kontrak.saldoTarik(alamatPenengah)).to.equal(BIAYA);

      await expect(kontrak.connect(freelancer).tarikSaldo())
        .to.changeEtherBalances(ethers, [kontrak, freelancer], [-ENAM_PULUH, ENAM_PULUH]);
      await expect(kontrak.connect(klien).tarikSaldo())
        .to.changeEtherBalances(ethers, [kontrak, klien], [-EMPAT_PULUH, EMPAT_PULUH]);
      expect(await kontrak.saldoTarik(alamatPenengah)).to.equal(BIAYA);
      expect(await ethers.provider.getBalance(alamat)).to.equal(BIAYA);
    });
  }

  /** Freelancer berupa kontrak yang memanggil ulang, dengan hak penuh dari proyek 1. Proyek 2 milik orang lain. */
  async function penyerang(tangkap: boolean) {
    const s = await loadFixture(pasang);
    const { kontrak, klien, freelancer, penengah } = s;
    const penerima = await ethers.deployContract("PenerimaPanggilUlang", [s.alamat, tangkap]);
    const { id } = await buatBaku(kontrak, klien, penerima, penengah);
    await kontrak.connect(penengah).terimaPeranPenengah(id);
    await lewat(penerima, kontrak, "setujuiSyarat", [id]);
    await lewat(penerima, kontrak, "serahkanHasil", [id, HASH_A]);
    await kontrak.connect(klien).setujuiHasil(id, HASH_A);
    await buatBaku(kontrak, klien, freelancer, penengah);
    return { ...s, penerima, alamatPenerima: await penerima.getAddress() };
  }

  it("U42 menggagalkan penarikan kalau error pemanggilan ulang diteruskan", async () => {
    const { kontrak, alamat, penerima, alamatPenerima } = await penyerang(false);
    await ditolak(lewat(penerima, kontrak, "tarikSaldo", [], { gasLimit: 1_000_000 }), kontrak, "TransferGagal");
    expect(await kontrak.saldoTarik(alamatPenerima)).to.equal(NILAI);
    expect(await ethers.provider.getBalance(alamat)).to.equal(2n * NILAI);
    expect(await ethers.provider.getBalance(alamatPenerima)).to.equal(0n);
  });
  it("U42 mengeluarkan dana tepat satu kali kalau error pemanggilan ulang ditangkap", async () => {
    const { kontrak, alamat, penerima, alamatPenerima } = await penyerang(true);
    await lewat(penerima, kontrak, "tarikSaldo");
    expect(await penerima.errorPanggilanDalam()).to.equal(ethers.id("ReentrancyGuardReentrantCall()").slice(0, 10));
    expect(await penerima.hakSaatMenerima()).to.equal(0n);
    expect(await penerima.jumlahMasuk()).to.equal(1n);
    expect(await ethers.provider.getBalance(alamatPenerima)).to.equal(NILAI);
    expect(await kontrak.saldoTarik(alamatPenerima)).to.equal(0n);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });

  it("U58 penengah berupa kontrak menerima peran, memutus, dan menarik biayanya", async () => {
    const awal = await loadFixture(pasang);
    const { kontrak } = awal;
    const { penengah, alamatPenengah } = await sengketaDenganPenengah(awal, "PenerimaBiasa");
    await lewat(penengah, kontrak, "putuskanSengketa", [1, ENAM_PULUH]);
    expect((await kontrak.ambilProyek(1)).status).to.equal(Status.Diputus);
    expect(await kontrak.saldoTarik(alamatPenengah)).to.equal(BIAYA);

    const tx = lewat(penengah, kontrak, "tarikSaldo");
    await expect(tx).to.emit(kontrak, "SaldoDitarik").withArgs(alamatPenengah, BIAYA);
    await expect(tx).to.changeEtherBalances(ethers, [kontrak, penengah], [-BIAYA, BIAYA]);
    expect(await kontrak.saldoTarik(alamatPenengah)).to.equal(0n);
  });

  it("U49 ETH yang dipaksa masuk tidak mengubah hak siapa pun", async () => {
    const s = await loadFixture(dibuat);
    const { kontrak, alamat, klien, freelancer, penengah } = s;
    await ethers.deployContract("PemaksaEth", [alamat], { value: 5n });
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI + 5n);

    await bawaKe(s, Status.Diputus);
    expect(await kontrak.saldoTarik(freelancer.address)).to.equal(ENAM_PULUH);
    expect(await kontrak.saldoTarik(klien.address)).to.equal(EMPAT_PULUH);
    expect(await kontrak.saldoTarik(penengah.address)).to.equal(BIAYA);

    await expect(kontrak.connect(freelancer).tarikSaldo())
      .to.changeEtherBalances(ethers, [kontrak, freelancer], [-ENAM_PULUH, ENAM_PULUH]);
    await expect(kontrak.connect(klien).tarikSaldo())
      .to.changeEtherBalances(ethers, [kontrak, klien], [-EMPAT_PULUH, EMPAT_PULUH]);
    await expect(kontrak.connect(penengah).tarikSaldo())
      .to.changeEtherBalances(ethers, [kontrak, penengah], [-BIAYA, BIAYA]);
    expect(await ethers.provider.getBalance(alamat)).to.equal(5n);
  });
});
