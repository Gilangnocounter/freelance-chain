// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title FreelanceChain
/// @notice Menahan pembayaran proyek freelance sampai klien setuju, batas waktu lewat, atau penengah memutus.
/// @dev Tanpa pemilik, jeda, upgrade, dan receive().
contract FreelanceChain is ReentrancyGuard {
    enum Status {
        TidakAda,
        Dibuat,
        Berjalan,
        Diserahkan,
        Disengketakan,
        Selesai,
        Dibatalkan,
        Dikembalikan,
        Diputus,
        DibagiRata
    }

    /// @dev Urutan kolom sengaja: enam slot penyimpanan per proyek.
    struct Proyek {
        address klien;
        uint40 tenggat;
        Status status;
        bool penengahSiap;
        address freelancer;
        uint32 masaTinjau;
        uint32 masaPutusan;
        address penengah;
        uint40 batasTinjau;
        uint40 batasPutusan;
        uint8 persenBiaya;
        uint256 nilai;
        bytes32 hashDeskripsi;
        bytes32 hashHasil;
    }

    event ProyekDibuat(
        uint256 id,
        address indexed klien,
        address indexed freelancer,
        address indexed penengah,
        uint256 nilai,
        uint40 tenggat,
        uint32 masaTinjau,
        uint32 masaPutusan,
        uint8 persenBiaya,
        bytes32 hashDeskripsi
    );
    event PenengahSiap(uint256 indexed id, address indexed penengah);
    event SyaratDisetujui(uint256 indexed id, address indexed freelancer);
    event ProyekDibatalkan(uint256 indexed id, uint256 nilai);
    event HasilDiserahkan(uint256 indexed id, bytes32 indexed hashHasil, uint40 batasTinjau);
    event HasilDisetujui(uint256 indexed id, bytes32 indexed hashHasil, uint256 nilai, uint256 biayaPenengah);
    event DiklaimSetelahTinjau(uint256 indexed id, uint256 nilai);
    event DiklaimSetelahTenggat(uint256 indexed id, uint256 nilai);
    event SengketaDiajukan(uint256 indexed id, uint40 batasPutusan, uint256 biaya);
    event SengketaDiputus(
        uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, uint256 biayaPenengah
    );
    event SengketaDibagiRata(uint256 indexed id, uint256 bagianFreelancer, uint256 bagianKlien, address pemanggil);
    event SaldoDitarik(address indexed penerima, uint256 nominal);

    error NilaiNol();
    error AlamatTidakValid();
    error PeranGanda();
    error TenggatTidakValid();
    error MasaTidakValid();
    error BiayaTidakValid();
    error HashKosong();
    error BukanKlien();
    error BukanFreelancer();
    error BukanPenengah();
    error PenengahSudahSiap();
    error PenengahBelumSiap();
    error SaldoKosong();
    error TransferGagal();
    error ProyekTidakAda(uint256 id);
    error StatusTidakSesuai(Status sekarang);
    error TenggatTerlewat(uint40 tenggat);
    error TenggatBelumLewat(uint40 tenggat);
    error MasaTinjauHabis(uint40 batasTinjau);
    error MasaTinjauBelumHabis(uint40 batasTinjau);
    error MasaPutusanHabis(uint40 batasPutusan);
    error MasaPutusanBelumHabis(uint40 batasPutusan);
    error HashTidakCocok(bytes32 tercatat);
    error BagianMelebihiNilai(uint256 bagian, uint256 nilai);
    error BiayaTidakSesuai(uint256 wajib);

    uint32 private constant MIN_MASA = 2 minutes;
    uint32 private constant MAKS_MASA = 30 days;
    uint40 private constant MAKS_TENGGAT = 365 days;
    uint8 private constant MAKS_PERSEN_BIAYA = 20;

    uint256 public jumlahProyek;
    mapping(address => uint256) public saldoTarik;
    mapping(uint256 => Proyek) private _proyek;

    function buatProyek(
        address freelancer,
        address penengah,
        uint40 tenggat,
        uint32 masaTinjau,
        uint32 masaPutusan,
        uint8 persenBiaya,
        bytes32 hashDeskripsi
    ) external payable returns (uint256 id) {
        if (msg.value == 0) revert NilaiNol();
        if (freelancer == address(0) || freelancer == address(this)) revert AlamatTidakValid();
        if (penengah == address(0) || penengah == address(this)) revert AlamatTidakValid();
        if (msg.sender == freelancer || msg.sender == penengah || freelancer == penengah) revert PeranGanda();
        if (tenggat <= block.timestamp || tenggat > block.timestamp + MAKS_TENGGAT) revert TenggatTidakValid();
        if (masaTinjau < MIN_MASA || masaTinjau > MAKS_MASA) revert MasaTidakValid();
        if (masaPutusan < MIN_MASA || masaPutusan > MAKS_MASA) revert MasaTidakValid();
        // Biaya minimal 1 wei, jadi persen 0 ikut tertolak di sini.
        if (persenBiaya > MAKS_PERSEN_BIAYA || _biaya(msg.value, persenBiaya) == 0) revert BiayaTidakValid();
        if (hashDeskripsi == bytes32(0)) revert HashKosong();

        id = ++jumlahProyek;
        Proyek storage p = _proyek[id];
        p.klien = msg.sender;
        p.tenggat = tenggat;
        p.status = Status.Dibuat;
        p.freelancer = freelancer;
        p.masaTinjau = masaTinjau;
        p.masaPutusan = masaPutusan;
        p.penengah = penengah;
        p.persenBiaya = persenBiaya;
        p.nilai = msg.value;
        p.hashDeskripsi = hashDeskripsi;

        emit ProyekDibuat(
            id,
            msg.sender,
            freelancer,
            penengah,
            msg.value,
            tenggat,
            masaTinjau,
            masaPutusan,
            persenBiaya,
            hashDeskripsi
        );
    }

    function terimaPeranPenengah(uint256 id) external {
        Proyek storage p = _ambilSebagaiPenengah(id);
        _wajibStatus(p, Status.Dibuat);
        if (p.penengahSiap) revert PenengahSudahSiap();

        p.penengahSiap = true;
        emit PenengahSiap(id, msg.sender);
    }

    function setujuiSyarat(uint256 id) external {
        Proyek storage p = _ambilSebagaiFreelancer(id);
        _wajibStatus(p, Status.Dibuat);
        if (block.timestamp >= p.tenggat) revert TenggatTerlewat(p.tenggat);
        if (!p.penengahSiap) revert PenengahBelumSiap();

        p.status = Status.Berjalan;
        emit SyaratDisetujui(id, msg.sender);
    }

    function batalkanProyek(uint256 id) external {
        Proyek storage p = _ambilSebagaiKlien(id);
        _wajibStatus(p, Status.Dibuat);

        p.status = Status.Dibatalkan;
        saldoTarik[p.klien] += p.nilai;
        emit ProyekDibatalkan(id, p.nilai);
    }

    function serahkanHasil(uint256 id, bytes32 hashHasil) external {
        Proyek storage p = _ambilSebagaiFreelancer(id);
        if (p.status != Status.Berjalan && p.status != Status.Diserahkan) revert StatusTidakSesuai(p.status);
        if (block.timestamp >= p.tenggat) revert TenggatTerlewat(p.tenggat);
        if (hashHasil == bytes32(0)) revert HashKosong();

        uint40 batasTinjau = uint40(block.timestamp) + p.masaTinjau;
        p.status = Status.Diserahkan;
        p.batasTinjau = batasTinjau;
        p.hashHasil = hashHasil;
        emit HasilDiserahkan(id, hashHasil, batasTinjau);
    }

    function setujuiHasil(uint256 id, bytes32 hashHasil) external {
        Proyek storage p = _ambilSebagaiKlien(id);
        if (p.status != Status.Diserahkan && p.status != Status.Disengketakan) revert StatusTidakSesuai(p.status);
        if (hashHasil != p.hashHasil) revert HashTidakCocok(p.hashHasil);

        // Biaya hanya ada kalau sedang disengketakan, jadi dibayar sebelum status diubah.
        uint256 biayaPenengah;
        if (p.status == Status.Disengketakan) biayaPenengah = _bayarBiaya(p);
        p.status = Status.Selesai;
        saldoTarik[p.freelancer] += p.nilai;
        emit HasilDisetujui(id, hashHasil, p.nilai, biayaPenengah);
    }

    function klaimSetelahTinjau(uint256 id) external {
        Proyek storage p = _ambilSebagaiFreelancer(id);
        _wajibStatus(p, Status.Diserahkan);
        if (block.timestamp < p.batasTinjau) revert MasaTinjauBelumHabis(p.batasTinjau);

        p.status = Status.Selesai;
        saldoTarik[p.freelancer] += p.nilai;
        emit DiklaimSetelahTinjau(id, p.nilai);
    }

    function klaimSetelahTenggat(uint256 id) external {
        Proyek storage p = _ambilSebagaiKlien(id);
        _wajibStatus(p, Status.Berjalan);
        if (block.timestamp < p.tenggat) revert TenggatBelumLewat(p.tenggat);

        p.status = Status.Dikembalikan;
        saldoTarik[p.klien] += p.nilai;
        emit DiklaimSetelahTenggat(id, p.nilai);
    }

    function ajukanSengketa(uint256 id, bytes32 hashHasil) external payable {
        Proyek storage p = _ambilSebagaiKlien(id);
        _wajibStatus(p, Status.Diserahkan);
        if (block.timestamp >= p.batasTinjau) revert MasaTinjauHabis(p.batasTinjau);
        if (hashHasil != p.hashHasil) revert HashTidakCocok(p.hashHasil);
        uint256 biaya = _biaya(p.nilai, p.persenBiaya);
        if (msg.value != biaya) revert BiayaTidakSesuai(biaya);

        uint40 batasPutusan = uint40(block.timestamp) + p.masaPutusan;
        p.status = Status.Disengketakan;
        p.batasPutusan = batasPutusan;
        emit SengketaDiajukan(id, batasPutusan, biaya);
    }

    function putuskanSengketa(uint256 id, uint256 bagianFreelancer) external {
        Proyek storage p = _ambilSebagaiPenengah(id);
        _wajibStatus(p, Status.Disengketakan);
        if (block.timestamp >= p.batasPutusan) revert MasaPutusanHabis(p.batasPutusan);
        if (bagianFreelancer > p.nilai) revert BagianMelebihiNilai(bagianFreelancer, p.nilai);

        uint256 bagianKlien = p.nilai - bagianFreelancer;
        uint256 biayaPenengah = _bayarBiaya(p);
        p.status = Status.Diputus;
        saldoTarik[p.freelancer] += bagianFreelancer;
        saldoTarik[p.klien] += bagianKlien;
        emit SengketaDiputus(id, bagianFreelancer, bagianKlien, biayaPenengah);
    }

    function bagiRataSengketa(uint256 id) external {
        Proyek storage p = _ambil(id);
        _wajibStatus(p, Status.Disengketakan);
        if (block.timestamp < p.batasPutusan) revert MasaPutusanBelumHabis(p.batasPutusan);

        // Nilai ganjil: 1 wei sisanya untuk klien.
        uint256 bagianFreelancer = p.nilai / 2;
        uint256 bagianKlien = p.nilai - bagianFreelancer;
        _bayarBiaya(p);
        p.status = Status.DibagiRata;
        saldoTarik[p.freelancer] += bagianFreelancer;
        saldoTarik[p.klien] += bagianKlien;
        emit SengketaDibagiRata(id, bagianFreelancer, bagianKlien, msg.sender);
    }

    /// @notice Satu-satunya jalan keluar ETH dari kontrak ini.
    function tarikSaldo() external nonReentrant {
        uint256 nominal = saldoTarik[msg.sender];
        if (nominal == 0) revert SaldoKosong();

        saldoTarik[msg.sender] = 0;
        (bool berhasil,) = msg.sender.call{value: nominal}("");
        if (!berhasil) revert TransferGagal();
        emit SaldoDitarik(msg.sender, nominal);
    }

    function ambilProyek(uint256 id) external view returns (Proyek memory) {
        return _ambil(id);
    }

    function _ambil(uint256 id) private view returns (Proyek storage p) {
        p = _proyek[id];
        if (p.status == Status.TidakAda) revert ProyekTidakAda(id);
    }

    function _ambilSebagaiKlien(uint256 id) private view returns (Proyek storage p) {
        p = _ambil(id);
        if (msg.sender != p.klien) revert BukanKlien();
    }

    function _ambilSebagaiFreelancer(uint256 id) private view returns (Proyek storage p) {
        p = _ambil(id);
        if (msg.sender != p.freelancer) revert BukanFreelancer();
    }

    function _ambilSebagaiPenengah(uint256 id) private view returns (Proyek storage p) {
        p = _ambil(id);
        if (msg.sender != p.penengah) revert BukanPenengah();
    }

    /// @dev Biaya penengah, dibulatkan ke bawah.
    function _biaya(uint256 nilai, uint8 persenBiaya) private pure returns (uint256) {
        return nilai * persenBiaya / 100;
    }

    /// @dev Hanya untuk proyek yang sedang Disengketakan. Sengketa yang ditutup sebelum batasPutusan membayar
    /// penengah; tepat atau sesudahnya, biaya kembali ke klien.
    /// @return biayaPenengah Yang menjadi hak penengah; 0 kalau biaya kembali ke klien.
    function _bayarBiaya(Proyek storage p) private returns (uint256 biayaPenengah) {
        uint256 biaya = _biaya(p.nilai, p.persenBiaya);
        if (block.timestamp < p.batasPutusan) {
            saldoTarik[p.penengah] += biaya;
            return biaya;
        }
        saldoTarik[p.klien] += biaya;
    }

    function _wajibStatus(Proyek storage p, Status wajib) private view {
        if (p.status != wajib) revert StatusTidakSesuai(p.status);
    }
}
