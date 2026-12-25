// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev Khusus tes. Memasukkan ETH ke alamat yang tidak punya receive().
contract PemaksaEth {
    constructor(address payable tujuan) payable {
        selfdestruct(tujuan);
    }
}
