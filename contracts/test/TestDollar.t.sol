// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {TestDollar} from "../src/TestDollar.sol";

contract TestDollarTest is Test {
    TestDollar private token;
    address private immutable ALICE = makeAddr("alice");
    address private immutable BOB = makeAddr("bob");

    function setUp() public {
        token = new TestDollar();
    }

    function test_nameAndSymbolSayItIsATest() public view {
        assertEq(token.name(), "HeatPay Test Dollar (no value)");
        assertEq(token.symbol(), "TESTUSD");
        assertEq(token.decimals(), 6);
        assertEq(token.totalSupply(), 0);
    }

    function testFuzz_anyoneCanMintUpToTheLimit(address caller, uint256 amount) public {
        amount = bound(amount, 0, token.MAX_MINT());
        vm.prank(caller);
        token.mint(ALICE, amount);
        assertEq(token.balanceOf(ALICE), amount);
        assertEq(token.totalSupply(), amount);
    }

    function testFuzz_mintAboveTheLimitFails(uint256 amount) public {
        uint256 maximum = token.MAX_MINT();
        amount = bound(amount, maximum + 1, type(uint256).max);
        vm.expectRevert(abi.encodeWithSelector(TestDollar.MintTooLarge.selector, amount, maximum));
        token.mint(ALICE, amount);
    }

    function test_transfer() public {
        token.mint(ALICE, 100e6);
        vm.prank(ALICE);
        assertTrue(token.transfer(BOB, 40e6));
        assertEq(token.balanceOf(ALICE), 60e6);
        assertEq(token.balanceOf(BOB), 40e6);
    }

    function test_transferFromNeedsApproval() public {
        token.mint(ALICE, 100e6);
        vm.prank(BOB);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, BOB, 0, 1));
        token.transferFrom(ALICE, BOB, 1);
    }
}
