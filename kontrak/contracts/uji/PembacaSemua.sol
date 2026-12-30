// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {FreelanceChain} from "../FreelanceChain.sol";

/// @dev Khusus tes. Membaca keadaan FreelanceChain dalam satu panggilan.
contract PembacaSemua {
    /// @return status Status semua proyek, urut ID.
    /// @return terkunci Jumlah nilai semua proyek yang belum berakhir, ditambah biaya semua proyek yang disengketakan.
    /// @return hak saldoTarik tiap akun.
    /// @return saldo ETH yang dipegang kontrak.
    function ringkas(FreelanceChain kontrak, address[] calldata akun)
        external
        view
        returns (uint8[] memory status, uint256 terkunci, uint256[] memory hak, uint256 saldo)
    {
        status = new uint8[](kontrak.jumlahProyek());
        for (uint256 i = 0; i < status.length; i++) {
            FreelanceChain.Proyek memory p = kontrak.ambilProyek(i + 1);
            status[i] = uint8(p.status);
            if (p.status <= FreelanceChain.Status.Disengketakan) terkunci += p.nilai;
            if (p.status == FreelanceChain.Status.Disengketakan) terkunci += p.nilai * p.persenBiaya / 100;
        }
        hak = new uint256[](akun.length);
        for (uint256 i = 0; i < akun.length; i++) {
            hak[i] = kontrak.saldoTarik(akun[i]);
        }
        saldo = address(kontrak).balance;
    }
}
