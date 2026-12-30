import { expect } from "chai";
import {
  BIAYA, HARI, HASH_A, HASH_B, HASH_DESKRIPSI, NILAI, PERSEN, Status,
  bawaKe, buatBaku, dibuat, diserahkan, disengketakan, ditolak, ethers, loadFixture, padaWaktu, pasang, periksaAkhir, time, waktuBlok,
} from "./bantu.js";

/**
 * Receipt transaksi di blok terakhir. Transaksi yang ditolak hanya masuk blok kalau gasnya eksplisit;
 * tanpa itu ethers berhenti sebelum mengirim, dan pemeriksaan saldo sesudahnya tidak membuktikan apa pun.
 */
async function receiptTerakhir() {
  const blok = (await ethers.provider.getBlock("latest"))!;
  return (await ethers.provider.getTransactionReceipt(blok.transactions[0]))!;
}

describe("ajukanSengketa", () => {
  it("U30 klien bersengketa satu detik sebelum batasTinjau", async () => {
    const { kontrak, alamat, klien, freelancer, penengah, id, batasTinjau } = await loadFixture(diserahkan);
    await padaWaktu(batasTinjau - 1);
    const batasPutusan = BigInt(batasTinjau - 1 + 259_200);
    await expect(kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: BIAYA }))
      .to.emit(kontrak, "SengketaDiajukan").withArgs(1n, batasPutusan, 500_000_000_000_000n);
    const p = await kontrak.ambilProyek(id);
    expect(p.status).to.equal(Status.Disengketakan);
    expect(p.batasPutusan).to.equal(batasPutusan);
    expect(await ethers.provider.getBalance(alamat)).to.equal(10_500_000_000_000_000n);
    for (const pihak of [klien, freelancer, penengah]) expect(await kontrak.saldoTarik(pihak.address)).to.equal(0n);
  });
  it("U30 batasPutusan memakai masa putusan, bukan masa tinjau", async () => {
    const { kontrak, klien, freelancer, penengah } = await loadFixture(pasang);
    const tenggat = (await time.latest()) + 7 * HARI;
    await kontrak.connect(klien).buatProyek(
      freelancer, penengah, tenggat, 2 * HARI, 4 * HARI, PERSEN, HASH_DESKRIPSI, { value: NILAI },
    );
    await kontrak.connect(penengah).terimaPeranPenengah(1);
    await kontrak.connect(freelancer).setujuiSyarat(1);
    const serah = await waktuBlok(await kontrak.connect(freelancer).serahkanHasil(1, HASH_A));
    const sengketa = await waktuBlok(await kontrak.connect(klien).ajukanSengketa(1, HASH_A, { value: BIAYA }));
    const p = await kontrak.ambilProyek(1);
    expect(p.batasTinjau).to.equal(serah + 172_800n);
    expect(p.batasPutusan).to.equal(sengketa + 345_600n);
  });
  it("U31 menolak sengketa tepat pada batasTinjau", async () => {
    const { kontrak, klien, id, batasTinjau } = await loadFixture(diserahkan);
    await padaWaktu(batasTinjau);
    await ditolak(kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: BIAYA }), kontrak, "MasaTinjauHabis", [BigInt(batasTinjau)]);
  });
  for (const peran of ["freelancer", "penengah", "orangLain"] as const) {
    it(`U31 menolak ${peran} yang bersengketa`, async () => {
      const s = await loadFixture(diserahkan);
      await ditolak(s.kontrak.connect(s[peran]).ajukanSengketa(s.id, HASH_A, { value: BIAYA }), s.kontrak, "BukanKlien");
    });
  }
  it("U31 menolak sengketa kedua", async () => {
    const { kontrak, klien, id } = await loadFixture(disengketakan);
    await ditolak(kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: BIAYA }), kontrak, "StatusTidakSesuai", [Status.Disengketakan]);
  });

  for (const [nama, setoran] of [["0", 0n], ["biaya - 1 wei", BIAYA - 1n], ["biaya + 1 wei", BIAYA + 1n]] as const) {
    it(`U55 menolak sengketa dengan setoran ${nama}`, async () => {
      const { kontrak, alamat, klien, id } = await loadFixture(diserahkan);
      await ditolak(
        kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: setoran, gasLimit: 1_000_000 }), kontrak,
        "BiayaTidakSesuai", [500_000_000_000_000n],
      );
      expect((await receiptTerakhir()).status).to.equal(0);
      expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Diserahkan);
      expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
    });
  }
  it("U55 menerima sengketa dengan setoran tepat sebesar biaya", async () => {
    const { kontrak, klien, id } = await loadFixture(diserahkan);
    await expect(kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: 500_000_000_000_000n }))
      .to.changeEtherBalances(ethers, [klien, kontrak], [-500_000_000_000_000n, 500_000_000_000_000n]);
    expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Disengketakan);
  });
  // Pasangan U54: biaya terkecil yang diterima buatProyek benar-benar 1 wei.
  it("U54 nilai 100 wei dengan biaya 1% menghasilkan biaya 1 wei", async () => {
    const { kontrak, klien, freelancer, penengah } = await loadFixture(pasang);
    const { id } = await buatBaku(kontrak, klien, freelancer, penengah, 100n, 1);
    await kontrak.connect(penengah).terimaPeranPenengah(id);
    await kontrak.connect(freelancer).setujuiSyarat(id);
    await kontrak.connect(freelancer).serahkanHasil(id, HASH_A);
    await ditolak(kontrak.connect(klien).ajukanSengketa(id, HASH_A), kontrak, "BiayaTidakSesuai", [1n]);
  });

  it("U57 menolak hash lama setelah freelancer menyerahkan ulang, biaya tidak terpotong", async () => {
    const { kontrak, alamat, klien, freelancer, id } = await loadFixture(diserahkan);
    await kontrak.connect(freelancer).serahkanHasil(id, HASH_B);
    const saldoAwal = await ethers.provider.getBalance(klien.address);
    await ditolak(
      kontrak.connect(klien).ajukanSengketa(id, HASH_A, { value: BIAYA, gasLimit: 1_000_000 }), kontrak,
      "HashTidakCocok", [HASH_B],
    );
    const receipt = await receiptTerakhir();
    expect([receipt.from, receipt.status]).to.deep.equal([klien.address, 0]);
    expect(await ethers.provider.getBalance(klien.address)).to.equal(saldoAwal - receipt.gasUsed * receipt.gasPrice);
    expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Diserahkan);
    expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
  });

  it("U21 menolak penyerahan ulang saat sengketa", async () => {
    const { kontrak, freelancer, id } = await loadFixture(disengketakan);
    await ditolak(
      kontrak.connect(freelancer).serahkanHasil(id, HASH_B), kontrak, "StatusTidakSesuai", [Status.Disengketakan],
    );
  });
  it("U25 klien menyetujui hasil saat sengketa", async () => {
    const s = await loadFixture(disengketakan);
    expect((await s.kontrak.ambilProyek(s.id)).status).to.equal(Status.Disengketakan);
    await expect(s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A))
      .to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI, BIAYA);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n, BIAYA);
  });
});

describe("putuskanSengketa", () => {
  const putusan = [
    ["0", 0n, 10_000_000_000_000_000n],
    ["sebagian", 6_000_000_000_000_000n, 4_000_000_000_000_000n],
    ["seluruh nilai", 10_000_000_000_000_000n, 0n],
  ] as const;
  for (const [nama, bagianFreelancer, bagianKlien] of putusan) {
    it(`U32 penengah memutus ${nama} untuk freelancer`, async () => {
      const s = await loadFixture(disengketakan);
      await expect(s.kontrak.connect(s.penengah).putuskanSengketa(s.id, bagianFreelancer))
        .to.emit(s.kontrak, "SengketaDiputus").withArgs(1n, bagianFreelancer, bagianKlien, BIAYA);
      await periksaAkhir(s, Status.Diputus, bagianFreelancer, bagianKlien, BIAYA);
    });
  }

  it("U33 menolak bagian melebihi nilai 1 wei", async () => {
    const { kontrak, penengah, id } = await loadFixture(disengketakan);
    await ditolak(
      kontrak.connect(penengah).putuskanSengketa(id, 10_000_000_000_000_001n), kontrak,
      "BagianMelebihiNilai", [10_000_000_000_000_001n, 10_000_000_000_000_000n],
    );
  });

  for (const peran of ["klien", "freelancer", "orangLain"] as const) {
    it(`U34 menolak ${peran} yang memutus`, async () => {
      const s = await loadFixture(disengketakan);
      await ditolak(s.kontrak.connect(s[peran]).putuskanSengketa(s.id, 0n), s.kontrak, "BukanPenengah");
    });
  }
  it("U34 menolak penengah proyek lain", async () => {
    const { kontrak, klien, freelancer, cadangan, id } = await loadFixture(disengketakan);
    const penengahLain = cadangan[0];
    const lain = await buatBaku(kontrak, klien, freelancer, penengahLain);
    await kontrak.connect(penengahLain).terimaPeranPenengah(lain.id);
    await ditolak(kontrak.connect(penengahLain).putuskanSengketa(id, 0n), kontrak, "BukanPenengah");
  });

  for (const [nama, status] of Object.entries(Status)) {
    if (status === Status.TidakAda || status === Status.Disengketakan) continue;
    it(`U35 menolak putusan pada status ${nama}`, async () => {
      const s = await loadFixture(dibuat);
      await bawaKe(s, status);
      await ditolak(s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 0n), s.kontrak, "StatusTidakSesuai", [status]);
    });
  }

  it("U36 menerima putusan satu detik sebelum batasPutusan", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan - 1);
    const tx = await s.kontrak.connect(s.penengah).putuskanSengketa(s.id, NILAI);
    expect(await waktuBlok(tx)).to.equal(BigInt(s.waktuSengketa + 3 * HARI - 1));
    await periksaAkhir(s, Status.Diputus, NILAI, 0n, BIAYA);
  });
  it("U36 menolak putusan tepat pada batasPutusan", async () => {
    const { kontrak, penengah, id, batasPutusan } = await loadFixture(disengketakan);
    await padaWaktu(batasPutusan);
    await ditolak(
      kontrak.connect(penengah).putuskanSengketa(id, NILAI), kontrak, "MasaPutusanHabis", [BigInt(batasPutusan)],
    );
  });
});

describe("bagiRataSengketa", () => {
  it("U37 orang lain membagi rata 101 wei tepat pada batasPutusan", async () => {
    const awal = await loadFixture(pasang);
    const { kontrak, klien, freelancer, penengah, orangLain } = awal;
    const s = { ...awal, ...(await buatBaku(kontrak, klien, freelancer, penengah, 101n)) };
    await bawaKe(s, Status.Disengketakan);
    const { batasPutusan } = await kontrak.ambilProyek(s.id);
    await padaWaktu(batasPutusan);
    const tx = kontrak.connect(orangLain).bagiRataSengketa(s.id);
    await expect(tx).to.emit(kontrak, "SengketaDibagiRata").withArgs(1n, 50n, 51n, orangLain.address);
    expect(await waktuBlok(await tx)).to.equal(batasPutusan);
    await periksaAkhir(s, Status.DibagiRata, 50n, 56n, 0n);
    expect(await kontrak.saldoTarik(orangLain.address)).to.equal(0n);
  });
  it("U38 menolak pembagian rata satu detik sebelum batasPutusan", async () => {
    const { kontrak, orangLain, id, batasPutusan } = await loadFixture(disengketakan);
    await padaWaktu(batasPutusan - 1);
    await ditolak(
      kontrak.connect(orangLain).bagiRataSengketa(id), kontrak, "MasaPutusanBelumHabis", [BigInt(batasPutusan)],
    );
  });
});

describe("tujuan biaya penengah", () => {
  it("U56 diputus: biaya ke penengah", async () => {
    const s = await loadFixture(disengketakan);
    await expect(s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 6_000_000_000_000_000n))
      .to.emit(s.kontrak, "SengketaDiputus").withArgs(1n, 6_000_000_000_000_000n, 4_000_000_000_000_000n, 500_000_000_000_000n);
    await periksaAkhir(s, Status.Diputus, 6_000_000_000_000_000n, 4_000_000_000_000_000n, 500_000_000_000_000n);
  });
  it("U56 klien mengalah satu detik sebelum batasPutusan: biaya ke penengah", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan - 1);
    const tx = s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    await expect(tx).to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI, 500_000_000_000_000n);
    expect(await waktuBlok(await tx)).to.equal(BigInt(s.batasPutusan - 1));
    await periksaAkhir(s, Status.Selesai, NILAI, 0n, 500_000_000_000_000n);
  });
  it("U56 klien mengalah tepat pada batasPutusan: biaya kembali ke klien", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan);
    const tx = s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    await expect(tx).to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI, 0n);
    expect(await waktuBlok(await tx)).to.equal(BigInt(s.batasPutusan));
    await periksaAkhir(s, Status.Selesai, NILAI, 500_000_000_000_000n, 0n);
  });
  it("U56 dibagi rata: biaya kembali ke klien dan tidak masuk bagianKlien di event", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan);
    await expect(s.kontrak.connect(s.orangLain).bagiRataSengketa(s.id)).to.emit(s.kontrak, "SengketaDibagiRata")
      .withArgs(1n, 5_000_000_000_000_000n, 5_000_000_000_000_000n, s.orangLain.address);
    await periksaAkhir(s, Status.DibagiRata, 5_000_000_000_000_000n, 5_500_000_000_000_000n, 0n);
  });
  it("U56 klien menyetujui tanpa sengketa: tidak ada biaya", async () => {
    const s = await loadFixture(diserahkan);
    await expect(s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A))
      .to.emit(s.kontrak, "HasilDisetujui").withArgs(1n, HASH_A, NILAI, 0n);
    await periksaAkhir(s, Status.Selesai, NILAI, 0n, 0n);
  });
  it("U56 biaya dari dua sengketa dijumlahkan, bukan ditimpa", async () => {
    const s = await loadFixture(disengketakan);
    const kedua = { ...s, ...(await buatBaku(s.kontrak, s.klien, s.freelancer, s.penengah, 1_000n)) };
    await bawaKe(kedua, Status.Disengketakan);
    await s.kontrak.connect(s.penengah).putuskanSengketa(kedua.id, 0n);
    await s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 0n);
    expect(await s.kontrak.saldoTarik(s.penengah.address)).to.equal(500_000_000_000_050n);
  });
  it("U56 biaya yang kembali ditambahkan ke hak klien yang sudah ada", async () => {
    const s = await loadFixture(disengketakan);
    const kedua = { ...s, ...(await buatBaku(s.kontrak, s.klien, s.freelancer, s.penengah, 1_000n)) };
    await bawaKe(kedua, Status.Disengketakan);
    await padaWaktu((await s.kontrak.ambilProyek(kedua.id)).batasPutusan);
    await s.kontrak.connect(s.klien).setujuiHasil(kedua.id, HASH_A);
    await s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    expect(await s.kontrak.saldoTarik(s.klien.address)).to.equal(500_000_000_000_050n);
    expect(await s.kontrak.saldoTarik(s.penengah.address)).to.equal(0n);
  });
});
