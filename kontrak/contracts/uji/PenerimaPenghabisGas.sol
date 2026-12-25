// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PenerusPanggilan} from "./PenerusPanggilan.sol";

/// @dev Khusus tes. Menghabiskan semua gas yang diterimanya saat menerima ETH.
contract PenerimaPenghabisGas is PenerusPanggilan {
    receive() external payable {
        assembly {
            invalid()
        }
    }
}
