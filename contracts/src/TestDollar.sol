// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title A pretend dollar for trying HeatPay on a test network. It has no value.
/// @notice Anyone can mint it, so it must never be treated as real money.
contract TestDollar is ERC20 {
    /// @notice The most that one call to `mint` can create: 10,000 test dollars.
    uint256 public constant MAX_MINT = 10_000e6;

    error MintTooLarge(uint256 requested, uint256 maximum);

    constructor() ERC20("HeatPay Test Dollar (no value)", "TESTUSD") {}

    /// @notice Create test dollars for any address.
    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT) revert MintTooLarge(amount, MAX_MINT);
        _mint(to, amount);
    }

    /// @notice Six decimals, like the common dollar tokens.
    function decimals() public pure override returns (uint8) {
        return 6;
    }
}
