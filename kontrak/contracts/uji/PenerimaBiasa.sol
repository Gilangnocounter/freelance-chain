// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PenerusPanggilan} from "./PenerusPanggilan.sol";

/// @dev Khusus tes. Menerima ETH seperti wallet berupa kontrak, misalnya multisig.
contract PenerimaBiasa is PenerusPanggilan {
    receive() external payable {}
}
