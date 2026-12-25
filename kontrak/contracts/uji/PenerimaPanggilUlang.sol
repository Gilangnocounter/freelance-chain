// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {FreelanceChain} from "../FreelanceChain.sol";
import {PenerusPanggilan} from "./PenerusPanggilan.sol";

/// @dev Khusus tes. Memanggil ulang tarikSaldo saat menerima ETH.
contract PenerimaPanggilUlang is PenerusPanggilan {
    FreelanceChain public immutable KONTRAK;
    /// @dev true: error panggilan dalam ditangkap. false: error diteruskan.
    bool public immutable TANGKAP;

    uint256 public jumlahMasuk;
    uint256 public hakSaatMenerima = type(uint256).max;
    bytes public errorPanggilanDalam;

    constructor(FreelanceChain kontrak, bool tangkap) {
        KONTRAK = kontrak;
        TANGKAP = tangkap;
    }

    receive() external payable {
        jumlahMasuk++;
        hakSaatMenerima = KONTRAK.saldoTarik(address(this));
        try KONTRAK.tarikSaldo() {}
        catch (bytes memory balasan) {
            if (!TANGKAP) _lemparUlang(balasan);
            errorPanggilanDalam = balasan;
        }
    }
}
