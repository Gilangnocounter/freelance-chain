// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev Khusus tes. Kontrak yang bertindak sebagai klien, freelancer, atau penengah dengan meneruskan panggilan.
abstract contract PenerusPanggilan {
    function teruskan(address tujuan, bytes calldata data) external payable {
        (bool berhasil, bytes memory balasan) = tujuan.call{value: msg.value}(data);
        if (!berhasil) _lemparUlang(balasan);
    }

    function _lemparUlang(bytes memory balasan) internal pure {
        assembly ("memory-safe") {
            revert(add(balasan, 32), mload(balasan))
        }
    }
}
