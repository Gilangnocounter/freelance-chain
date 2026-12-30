import { expect } from "chai";
import {
  ALAMAT_NOL, BIAYA, HARI, HASH_A, HASH_B, HASH_DESKRIPSI, HASH_NOL, MASA, NILAI, PERSEN, Status,
  bawaKe, berjalan, buatBaku, dibuat, diserahkan, disengketakan, ditolak, ethers, loadFixture, padaWaktu, pasang, time,
} from "./bantu.js";

type Peran = "klien" | "freelancer" | "penengah" | "orangLain" | "deployer";
type NamaStatus = Exclude<keyof typeof Status, "TidakAda">;

const SEMUA_STATUS: NamaStatus[] = [
  "Dibuat", "Berjalan", "Diserahkan", "Disengketakan", "Selesai", "Dibatalkan", "Dikembalikan", "Diputus", "DibagiRata",
];

/** Sepuluh fungsi pengubah status, argumen yang sah, dan batas waktu yang membuatnya sah. */
const FUNGSI: Record<string, { peran: Peran; isi: unknown[]; nilai?: bigint; mulai?: "tenggat" | "batasTinjau" | "batasPutusan" }> = {
  terimaPeranPenengah: { peran: "penengah", isi: [] },
  setujuiSyarat: { peran: "freelancer", isi: [] },
  batalkanProyek: { peran: "klien", isi: [] },
  serahkanHasil: { peran: "freelancer", isi: [HASH_B] },
  setujuiHasil: { peran: "klien", isi: [HASH_A] },
  klaimSetelahTinjau: { peran: "freelancer", isi: [], mulai: "batasTinjau" },
  klaimSetelahTenggat: { peran: "klien", isi: [], mulai: "tenggat" },
  ajukanSengketa: { peran: "klien", isi: [HASH_A], nilai: BIAYA },
  putuskanSengketa: { peran: "penengah", isi: [1n] },
  bagiRataSengketa: { peran: "orangLain", isi: [], mulai: "batasPutusan" },
};

/** Tepat 12 pasangan sah: [fungsi, status awal, status akhir, event]. */
const SAH: [string, NamaStatus, NamaStatus, string][] = [
  ["terimaPeranPenengah", "Dibuat", "Dibuat", "PenengahSiap"],
  ["setujuiSyarat", "Dibuat", "Berjalan", "SyaratDisetujui"],
  ["batalkanProyek", "Dibuat", "Dibatalkan", "ProyekDibatalkan"],
  ["serahkanHasil", "Berjalan", "Diserahkan", "HasilDiserahkan"],
  ["klaimSetelahTenggat", "Berjalan", "Dikembalikan", "DiklaimSetelahTenggat"],
  ["serahkanHasil", "Diserahkan", "Diserahkan", "HasilDiserahkan"],
  ["setujuiHasil", "Diserahkan", "Selesai", "HasilDisetujui"],
  ["klaimSetelahTinjau", "Diserahkan", "Selesai", "DiklaimSetelahTinjau"],
  ["ajukanSengketa", "Diserahkan", "Disengketakan", "SengketaDiajukan"],
  ["setujuiHasil", "Disengketakan", "Selesai", "HasilDisetujui"],
  ["putuskanSengketa", "Disengketakan", "Diputus", "SengketaDiputus"],
  ["bagiRataSengketa", "Disengketakan", "DibagiRata", "SengketaDibagiRata"],
];

const panggil = (kontrak: any, siapa: any, fungsi: string, isi: unknown[]) =>
  kontrak.connect(siapa)[fungsi](...isi, { value: FUNGSI[fungsi].nilai ?? 0n });

/** Majukan waktu ke batas yang dibutuhkan fungsi, kalau batas itu masih di depan. */
async function keWaktuSah(kontrak: any, id: bigint, fungsi: string) {
  const { mulai } = FUNGSI[fungsi];
  if (mulai === undefined) return;
  const batas = Number((await kontrak.ambilProyek(id))[mulai]);
  if (batas > (await time.latest())) await padaWaktu(batas);
}

describe("proyek yang tidak ada", () => {
  for (const [namaId, id] of [["ID 0", 0n], ["ID yang belum ada", 2n]] as const) {
    for (const [fungsi, { peran, isi }] of Object.entries(FUNGSI)) {
      it(`U43 ${fungsi} menolak ${namaId}`, async () => {
        const s = await loadFixture(dibuat);
        await ditolak(panggil(s.kontrak, s[peran], fungsi, [id, ...isi]), s.kontrak, "ProyekTidakAda", [id]);
      });
    }
    it(`U43 ambilProyek menolak ${namaId}`, async () => {
      const { kontrak } = await loadFixture(dibuat);
      await ditolak(kontrak.ambilProyek(id), kontrak, "ProyekTidakAda", [id]);
    });
  }
});

describe("matriks 10 fungsi x 9 status", () => {
  let berhasil = 0;
  let ditolakStatus = 0;

  for (const [fungsi, { peran, isi }] of Object.entries(FUNGSI)) {
    for (const awal of SEMUA_STATUS) {
      const sah = SAH.find(([f, a]) => f === fungsi && a === awal);
      it(`U44 ${fungsi} pada ${awal}: ${sah ? "berhasil" : "ditolak"}`, async () => {
        const s = await loadFixture(dibuat);
        // Penengah belum siap kecuali untuk setujuiSyarat, yang memang membutuhkannya.
        if (fungsi === "setujuiSyarat" && awal === "Dibuat") await s.kontrak.connect(s.penengah).terimaPeranPenengah(s.id);
        await bawaKe(s, Status[awal]);
        expect((await s.kontrak.ambilProyek(s.id)).status).to.equal(Status[awal]);
        await keWaktuSah(s.kontrak, s.id, fungsi);

        const tx = panggil(s.kontrak, s[peran], fungsi, [s.id, ...isi]);
        if (sah === undefined) {
          await ditolak(tx, s.kontrak, "StatusTidakSesuai", [Status[awal]]);
          ditolakStatus++;
          return;
        }
        const [, , akhir, event] = sah;
        const receipt = await (await tx).wait();
        // Di aturan amsterdam, setoran ETH menambah log sistem yang bukan dari kontrak ini.
        const log = receipt.logs.filter((l: any) => l.address === s.alamat);
        expect(log.map((l: any) => s.kontrak.interface.parseLog(l)!.name)).to.deep.equal([event]);
        expect((await s.kontrak.ambilProyek(s.id)).status).to.equal(Status[akhir]);
        berhasil++;
      });
    }
  }

  it("U44 jumlah: 12 berhasil, 78 ditolak StatusTidakSesuai", () => {
    expect({ berhasil, ditolakStatus }).to.deep.equal({ berhasil: 12, ditolakStatus: 78 });
  });
});

describe("matriks peran", () => {
  const PERAN: Peran[] = ["klien", "freelancer", "penengah", "orangLain", "deployer"];
  const MATRIKS: [string, NamaStatus, Peran[], string][] = [
    ["terimaPeranPenengah", "Dibuat", ["penengah"], "BukanPenengah"],
    ["setujuiSyarat", "Dibuat", ["freelancer"], "BukanFreelancer"],
    ["batalkanProyek", "Dibuat", ["klien"], "BukanKlien"],
    ["serahkanHasil", "Berjalan", ["freelancer"], "BukanFreelancer"],
    ["setujuiHasil", "Diserahkan", ["klien"], "BukanKlien"],
    ["klaimSetelahTinjau", "Diserahkan", ["freelancer"], "BukanFreelancer"],
    ["klaimSetelahTenggat", "Berjalan", ["klien"], "BukanKlien"],
    ["ajukanSengketa", "Diserahkan", ["klien"], "BukanKlien"],
    ["putuskanSengketa", "Disengketakan", ["penengah"], "BukanPenengah"],
    ["bagiRataSengketa", "Disengketakan", PERAN, ""],
  ];

  for (const [fungsi, status, boleh, error] of MATRIKS) {
    for (const peran of PERAN) {
      const sah = boleh.includes(peran);
      it(`U45 ${fungsi} oleh ${peran}: ${sah ? "boleh" : "ditolak"}`, async () => {
        const s = await loadFixture(dibuat);
        if (fungsi === "setujuiSyarat") await s.kontrak.connect(s.penengah).terimaPeranPenengah(s.id);
        await bawaKe(s, Status[status]);
        await keWaktuSah(s.kontrak, s.id, fungsi);
        const tx = panggil(s.kontrak, s[peran], fungsi, [s.id, ...FUNGSI[fungsi].isi]);
        if (sah) expect((await (await tx).wait()).status).to.equal(1);
        else await ditolak(tx, s.kontrak, error);
      });
    }
  }

  for (const peran of PERAN) {
    it(`U45 buatProyek dan tarikSaldo oleh ${peran}: boleh`, async () => {
      const s = await loadFixture(dibuat);
      const k = s.kontrak.connect(s[peran]);
      await ditolak(k.tarikSaldo(), s.kontrak, "SaldoKosong");
      const { id } = await buatBaku(s.kontrak, s[peran], s.cadangan[0], s.cadangan[1]);
      expect((await s.kontrak.ambilProyek(id)).klien).to.equal(s[peran].address);
      await k.batalkanProyek(id);
      await expect(k.tarikSaldo()).to.changeEtherBalances(ethers, [s.kontrak, s[peran]], [-NILAI, NILAI]);
    });
    it(`U45 fungsi baca oleh ${peran}: boleh`, async () => {
      const s = await loadFixture(dibuat);
      const k = s.kontrak.connect(s[peran]);
      expect((await k.ambilProyek(s.id)).nilai).to.equal(NILAI);
      expect(await k.jumlahProyek()).to.equal(1n);
      expect(await k.saldoTarik(s.klien.address)).to.equal(0n);
    });
  }
});

describe("urutan pemeriksaan", () => {
  describe("buatProyek", () => {
    const pasangan: [string, string, (s: any, t0: number) => Partial<Record<string, any>>][] = [
      ["NilaiNol", "AlamatTidakValid", () => ({ nilai: 0n, freelancer: ALAMAT_NOL })],
      ["AlamatTidakValid", "PeranGanda", () => ({ freelancer: ALAMAT_NOL, penengah: ALAMAT_NOL })],
      ["PeranGanda", "TenggatTidakValid", (s, t0) => ({ penengah: s.freelancer.address, tenggat: t0 })],
      ["TenggatTidakValid", "MasaTidakValid", (_s, t0) => ({ tenggat: t0, masaTinjau: 0 })],
      ["MasaTidakValid", "BiayaTidakValid", () => ({ masaPutusan: 0, persen: 0 })],
      ["BiayaTidakValid", "HashKosong", () => ({ persen: 0, hash: HASH_NOL })],
    ];
    for (const [pertama, kedua, ubah] of pasangan) {
      it(`U46 buatProyek: ${pertama} mendahului ${kedua}`, async () => {
        const s = await loadFixture(pasang);
        const t0 = (await time.latest()) + 100;
        const y = {
          freelancer: s.freelancer.address, penengah: s.penengah.address, tenggat: t0 + HARI,
          masaTinjau: MASA, masaPutusan: MASA, persen: PERSEN, hash: HASH_DESKRIPSI, nilai: NILAI, ...ubah(s, t0),
        };
        await padaWaktu(t0);
        await ditolak(s.kontrak.connect(s.klien).buatProyek(
          y.freelancer, y.penengah, y.tenggat, y.masaTinjau, y.masaPutusan, y.persen, y.hash, { value: y.nilai },
        ), s.kontrak, pertama);
      });
    }
  });

  // Peran yang salah pada ID yang tidak ada: aturan 1 dan 2 dilanggar bersamaan.
  for (const fungsi of Object.keys(FUNGSI)) {
    it(`U46 ${fungsi}: ProyekTidakAda mendahului pemeriksaan berikutnya`, async () => {
      const s = await loadFixture(dibuat);
      await ditolak(
        panggil(s.kontrak, s.orangLain, fungsi, [9n, ...FUNGSI[fungsi].isi]), s.kontrak, "ProyekTidakAda", [9n],
      );
    });
  }

  // Peran salah pada status yang salah.
  const ERROR_PERAN: Record<string, string> = { klien: "BukanKlien", freelancer: "BukanFreelancer", penengah: "BukanPenengah" };
  for (const [fungsi, { peran, isi }] of Object.entries(FUNGSI)) {
    if (peran === "orangLain") continue;
    it(`U46 ${fungsi}: ${ERROR_PERAN[peran]} mendahului StatusTidakSesuai`, async () => {
      const s = await loadFixture(dibuat);
      await bawaKe(s, Status.Dibatalkan);
      await ditolak(panggil(s.kontrak, s.orangLain, fungsi, [s.id, ...isi]), s.kontrak, ERROR_PERAN[peran]);
    });
  }

  it("U46 terimaPeranPenengah: StatusTidakSesuai mendahului PenengahSudahSiap", async () => {
    const s = await loadFixture(berjalan);
    await ditolak(s.kontrak.connect(s.penengah).terimaPeranPenengah(s.id), s.kontrak, "StatusTidakSesuai", [Status.Berjalan]);
  });
  it("U46 setujuiSyarat: StatusTidakSesuai mendahului TenggatTerlewat", async () => {
    const s = await loadFixture(berjalan);
    await padaWaktu(s.tenggat);
    await ditolak(s.kontrak.connect(s.freelancer).setujuiSyarat(s.id), s.kontrak, "StatusTidakSesuai", [Status.Berjalan]);
  });
  it("U46 setujuiSyarat: TenggatTerlewat mendahului PenengahBelumSiap", async () => {
    const s = await loadFixture(dibuat);
    await padaWaktu(s.tenggat);
    await ditolak(s.kontrak.connect(s.freelancer).setujuiSyarat(s.id), s.kontrak, "TenggatTerlewat", [BigInt(s.tenggat)]);
  });
  it("U46 serahkanHasil: StatusTidakSesuai mendahului TenggatTerlewat", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.tenggat);
    await ditolak(
      s.kontrak.connect(s.freelancer).serahkanHasil(s.id, HASH_B), s.kontrak, "StatusTidakSesuai", [Status.Disengketakan],
    );
  });
  it("U46 serahkanHasil: TenggatTerlewat mendahului HashKosong", async () => {
    const s = await loadFixture(berjalan);
    await padaWaktu(s.tenggat);
    await ditolak(s.kontrak.connect(s.freelancer).serahkanHasil(s.id, HASH_NOL), s.kontrak, "TenggatTerlewat", [BigInt(s.tenggat)]);
  });
  it("U46 setujuiHasil: StatusTidakSesuai mendahului HashTidakCocok", async () => {
    const s = await loadFixture(berjalan);
    await ditolak(s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A), s.kontrak, "StatusTidakSesuai", [Status.Berjalan]);
  });
  it("U46 klaimSetelahTinjau: StatusTidakSesuai mendahului MasaTinjauBelumHabis", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasTinjau - 1);
    await ditolak(
      s.kontrak.connect(s.freelancer).klaimSetelahTinjau(s.id), s.kontrak, "StatusTidakSesuai", [Status.Disengketakan],
    );
  });
  it("U46 klaimSetelahTenggat: StatusTidakSesuai mendahului TenggatBelumLewat", async () => {
    const s = await loadFixture(diserahkan);
    await padaWaktu(s.tenggat - 1);
    await ditolak(
      s.kontrak.connect(s.klien).klaimSetelahTenggat(s.id), s.kontrak, "StatusTidakSesuai", [Status.Diserahkan],
    );
  });
  it("U46 ajukanSengketa: StatusTidakSesuai mendahului MasaTinjauHabis", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasTinjau);
    await ditolak(
      s.kontrak.connect(s.klien).ajukanSengketa(s.id, HASH_A, { value: BIAYA }), s.kontrak, "StatusTidakSesuai", [Status.Disengketakan],
    );
  });
  it("U46 ajukanSengketa: MasaTinjauHabis mendahului HashTidakCocok", async () => {
    const s = await loadFixture(diserahkan);
    await padaWaktu(s.batasTinjau);
    await ditolak(
      s.kontrak.connect(s.klien).ajukanSengketa(s.id, HASH_B, { value: BIAYA }), s.kontrak,
      "MasaTinjauHabis", [BigInt(s.batasTinjau)],
    );
  });
  it("U46 ajukanSengketa: HashTidakCocok mendahului BiayaTidakSesuai", async () => {
    const s = await loadFixture(diserahkan);
    await ditolak(s.kontrak.connect(s.klien).ajukanSengketa(s.id, HASH_B), s.kontrak, "HashTidakCocok", [HASH_A]);
  });
  it("U46 putuskanSengketa: StatusTidakSesuai mendahului MasaPutusanHabis", async () => {
    const s = await loadFixture(disengketakan);
    await s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    await padaWaktu(s.batasPutusan);
    await ditolak(
      s.kontrak.connect(s.penengah).putuskanSengketa(s.id, 0n), s.kontrak, "StatusTidakSesuai", [Status.Selesai],
    );
  });
  it("U46 putuskanSengketa: MasaPutusanHabis mendahului BagianMelebihiNilai", async () => {
    const s = await loadFixture(disengketakan);
    await padaWaktu(s.batasPutusan);
    await ditolak(
      s.kontrak.connect(s.penengah).putuskanSengketa(s.id, NILAI + 1n), s.kontrak, "MasaPutusanHabis", [BigInt(s.batasPutusan)],
    );
  });
  it("U46 bagiRataSengketa: StatusTidakSesuai mendahului MasaPutusanBelumHabis", async () => {
    const s = await loadFixture(disengketakan);
    await s.kontrak.connect(s.klien).setujuiHasil(s.id, HASH_A);
    await padaWaktu(s.batasPutusan - 1);
    await ditolak(
      s.kontrak.connect(s.orangLain).bagiRataSengketa(s.id), s.kontrak, "StatusTidakSesuai", [Status.Selesai],
    );
  });

  it("U46 tarikSaldo: ReentrancyGuardReentrantCall mendahului SaldoKosong", async () => {
    const s = await loadFixture(pasang);
    const penerima: any = await ethers.deployContract("PenerimaPanggilUlang", [s.alamat, true]);
    const isi = (fungsi: any, a: any[]) => s.kontrak.interface.encodeFunctionData(fungsi, a);
    const tenggat = (await time.latest()) + HARI;
    await penerima.teruskan(s.alamat, isi("buatProyek",
      [s.freelancer.address, s.penengah.address, tenggat, MASA, MASA, PERSEN, HASH_DESKRIPSI]), { value: NILAI });
    await penerima.teruskan(s.alamat, isi("batalkanProyek", [1n]));
    await penerima.teruskan(s.alamat, isi("tarikSaldo", []));
    // Saat panggilan dalam terjadi, hak penerima sudah 0, jadi kedua aturan dilanggar.
    expect(await penerima.hakSaatMenerima()).to.equal(0n);
    expect(await penerima.errorPanggilanDalam()).to.equal(ethers.id("ReentrancyGuardReentrantCall()").slice(0, 10));
  });
  it("U46 tarikSaldo: SaldoKosong mendahului TransferGagal", async () => {
    const s = await loadFixture(pasang);
    const penerima: any = await ethers.deployContract("PenerimaMenolak");
    const data = s.kontrak.interface.encodeFunctionData("tarikSaldo");
    await ditolak(penerima.teruskan(s.alamat, data), s.kontrak, "SaldoKosong");
  });
});
