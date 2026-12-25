import { expect } from "chai";
import {
  NILAI, Status, berjalan, dibuat, ditolak, ethers, loadFixture, padaWaktu, penengahSiap, waktuBlok,
} from "./bantu.js";

describe("terimaPeranPenengah", () => {
  it("U09 penengah menerima peran", async () => {
    const { kontrak, penengah, id } = await loadFixture(dibuat);
    await expect(kontrak.connect(penengah).terimaPeranPenengah(id))
      .to.emit(kontrak, "PenengahSiap").withArgs(1n, penengah.address);
    const p = await kontrak.ambilProyek(id);
    expect(p.penengahSiap).to.equal(true);
    expect(p.status).to.equal(Status.Dibuat);
  });

  for (const peran of ["klien", "freelancer", "orangLain"] as const) {
    it(`U10 menolak ${peran} sebagai penengah`, async () => {
      const s = await loadFixture(dibuat);
      await ditolak(s.kontrak.connect(s[peran]).terimaPeranPenengah(s.id), s.kontrak, "BukanPenengah");
    });
  }
  it("U10 menolak penengah yang menerima dua kali", async () => {
    const { kontrak, penengah, id } = await loadFixture(penengahSiap);
    await ditolak(kontrak.connect(penengah).terimaPeranPenengah(id), kontrak, "PenengahSudahSiap");
  });
});

describe("setujuiSyarat", () => {
  it("U11 freelancer menyetujui syarat", async () => {
    const { kontrak, freelancer, id } = await loadFixture(penengahSiap);
    await expect(kontrak.connect(freelancer).setujuiSyarat(id))
      .to.emit(kontrak, "SyaratDisetujui").withArgs(1n, freelancer.address);
    expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Berjalan);
  });

  for (const peran of ["klien", "penengah", "orangLain"] as const) {
    it(`U12 menolak ${peran} yang menyetujui syarat`, async () => {
      const s = await loadFixture(penengahSiap);
      await ditolak(s.kontrak.connect(s[peran]).setujuiSyarat(s.id), s.kontrak, "BukanFreelancer");
    });
  }

  it("U13 menolak persetujuan sebelum penengah siap", async () => {
    const { kontrak, freelancer, id } = await loadFixture(dibuat);
    await ditolak(kontrak.connect(freelancer).setujuiSyarat(id), kontrak, "PenengahBelumSiap");
  });

  it("U14 menerima persetujuan satu detik sebelum tenggat", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(penengahSiap);
    await padaWaktu(tenggat - 1);
    const tx = await kontrak.connect(freelancer).setujuiSyarat(id);
    expect(await waktuBlok(tx)).to.equal(BigInt(tenggat - 1));
    expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Berjalan);
  });
  it("U14 menolak persetujuan tepat pada tenggat", async () => {
    const { kontrak, freelancer, id, tenggat } = await loadFixture(penengahSiap);
    await padaWaktu(tenggat);
    await ditolak(kontrak.connect(freelancer).setujuiSyarat(id), kontrak, "TenggatTerlewat", [BigInt(tenggat)]);
  });
});

describe("batalkanProyek", () => {
  const keadaan = [
    ["sebelum penengah siap", dibuat, false],
    ["sesudah penengah siap", penengahSiap, false],
    ["setelah tenggat", penengahSiap, true],
  ] as const;
  for (const [nama, fixture, lewatTenggat] of keadaan) {
    it(`U15 klien membatalkan ${nama}`, async () => {
      const { kontrak, alamat, klien, freelancer, id, tenggat } = await loadFixture(fixture);
      if (lewatTenggat) await padaWaktu(tenggat + 1);
      await expect(kontrak.connect(klien).batalkanProyek(id))
        .to.emit(kontrak, "ProyekDibatalkan").withArgs(1n, NILAI);
      expect((await kontrak.ambilProyek(id)).status).to.equal(Status.Dibatalkan);
      expect(await kontrak.saldoTarik(klien.address)).to.equal(NILAI);
      expect(await kontrak.saldoTarik(freelancer.address)).to.equal(0n);
      expect(await ethers.provider.getBalance(alamat)).to.equal(NILAI);
    });
  }

  for (const peran of ["freelancer", "penengah", "orangLain"] as const) {
    it(`U16 menolak ${peran} yang membatalkan`, async () => {
      const s = await loadFixture(dibuat);
      await ditolak(s.kontrak.connect(s[peran]).batalkanProyek(s.id), s.kontrak, "BukanKlien");
    });
  }

  it("U17 menolak pembatalan setelah syarat disetujui", async () => {
    const { kontrak, klien, id } = await loadFixture(berjalan);
    await ditolak(kontrak.connect(klien).batalkanProyek(id), kontrak, "StatusTidakSesuai", [Status.Berjalan]);
  });
});
