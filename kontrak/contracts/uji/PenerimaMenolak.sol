// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PenerusPanggilan} from "./PenerusPanggilan.sol";

/// @dev Khusus tes. Menolak setiap ETH yang masuk.
contract PenerimaMenolak is PenerusPanggilan {
    error TidakMauEth();

    receive() external payable {
        revert TidakMauEth();
    }
}
