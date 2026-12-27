// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {HeatPay} from "../src/HeatPay.sol";

/// @dev A token that can refuse one address, or call back into HeatPay in the middle of a payment.
contract AwkwardToken is ERC20("Awkward", "AWK") {
    address public refused;
    HeatPay public target;
    uint256 public callsBack;
    bool public refundInstead;

    constructor() {
        _mint(msg.sender, type(uint128).max);
    }

    function refuse(address account) external {
        refused = account;
    }

    function callBack(HeatPay target_, uint256 times, bool refundInstead_) external {
        (target, callsBack, refundInstead) = (target_, times, refundInstead_);
    }

    function _update(address from, address to, uint256 amount) internal override {
        require(to != refused || to == address(0), "refused");
        super._update(from, to, amount);
        if (callsBack > 0 && from == address(target)) {
            --callsBack;
            if (refundInstead) {
                try target.refund(1) {} catch {}
            } else {
                try target.payWorkers(1, 1) {} catch {}
            }
        }
    }
}

contract HeatPayPayoutTest is Test {
    uint32 private constant START = 20_800;
    uint32 private constant END = START + 59;
    uint128 private constant AMOUNT = 10e6;
    bytes32 private constant CITY = "tunis";

    AwkwardToken private token;
    HeatPay private pay;

    function setUp() public {
        vm.warp(uint256(START) * 1 days);
        token = new AwkwardToken();
        pay = new HeatPay(token, address(this));
        token.approve(address(pay), type(uint256).max);
    }

    // --- batches ---

    function test_pay_oneWorker() public {
        _checkBatches(1, 1);
    }

    function test_pay_exactlyOneBatch() public {
        _checkBatches(100, 1);
    }

    function test_pay_oneOverABatch() public {
        _checkBatches(101, 2);
    }

    function test_pay_threeBatches() public {
        _checkBatches(250, 3);
    }

    function test_pay_byAnyoneAndOnlyWhatExists() public {
        uint256 id = _fund(2, 40e6);
        vm.expectRevert(HeatPay.NothingToPay.selector);
        pay.payWorkers(id, 1);
        _trigger(id, START);
        vm.expectRevert(HeatPay.NothingToPay.selector);
        pay.payWorkers(id, 2);
        vm.prank(makeAddr("anyone"));
        assertEq(pay.payWorkers(id, 1), 0);
        assertEq(token.balanceOf(_worker(0)), AMOUNT);
    }

    function test_pay_twoPayoutsInAnyOrder() public {
        uint256 id = _fund(3, 60e6);
        _trigger(id, START);
        _trigger(id, START + 20);
        pay.payWorkers(id, 2);
        pay.payWorkers(id, 1);
        for (uint256 i; i < 3; ++i) {
            assertEq(token.balanceOf(_worker(i)), 2 * AMOUNT);
        }
        assertEq(token.balanceOf(address(pay)), 0);
    }

    // --- awkward tokens ---

    function test_pay_oneRefusedWorkerDoesNotBlockTheRest() public {
        uint256 id = _fund(3, 30e6);
        _trigger(id, START);
        token.refuse(_worker(1));
        vm.expectEmit(address(pay));
        emit HeatPay.PaymentFailed(id, 1, _worker(1), AMOUNT);
        pay.payWorkers(id, 1);
        assertEq(token.balanceOf(_worker(0)), AMOUNT);
        assertEq(token.balanceOf(_worker(1)), 0);
        assertEq(token.balanceOf(_worker(2)), AMOUNT);
        assertEq(pay.unclaimed(_worker(1)), AMOUNT);

        vm.expectRevert();
        pay.claim(_worker(1));
        assertEq(pay.unclaimed(_worker(1)), AMOUNT);

        token.refuse(address(0));
        pay.claim(_worker(1));
        assertEq(token.balanceOf(_worker(1)), AMOUNT);
        vm.expectRevert(HeatPay.NothingToPay.selector);
        pay.claim(_worker(1));
    }

    function test_reentrancy_nestedPayNeverPaysTwice() public {
        uint256 id = _fund(250, 5_000e6);
        _trigger(id, START);
        token.callBack(pay, 5, false);
        pay.payWorkers(id, 1);
        _checkEachPaidOnce(250);
        assertEq(token.balanceOf(address(pay)), 2_500e6);
        assertEq(pay.getFund(id).balance, 2_500e6);
    }

    function test_reentrancy_nestedRefundReturnsMoneyOnce() public {
        // The token itself is the organisation, so its nested refund call is allowed in.
        vm.prank(address(token));
        uint256 id = pay.createFund(CITY, START, END, AMOUNT, _limits());
        address[] memory list = new address[](1);
        list[0] = _worker(0);
        token.transfer(address(token), 50e6);
        vm.startPrank(address(token));
        pay.addWorkers(id, list);
        token.approve(address(pay), 50e6);
        pay.activate(id, 50e6);
        vm.stopPrank();
        _fund(1, 70e6); // another fund's money, which must stay put

        vm.warp((uint256(END) + 1) * 1 days);
        token.callBack(pay, 3, true);
        vm.prank(address(token));
        pay.refund(id);
        assertEq(token.balanceOf(address(token)), 50e6);
        assertEq(token.balanceOf(address(pay)), 70e6);
    }

    // --- refunds ---

    function test_refund_onlyAfterTheEndAndOnlyOnce() public {
        uint256 id = _fund(2, 50e6);
        vm.warp(uint256(END) * 1 days + 23 hours);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.FundNotEnded.selector, END));
        pay.refund(id);

        vm.warp((uint256(END) + 1) * 1 days);
        vm.prank(makeAddr("anyone"));
        vm.expectRevert(HeatPay.NotOrganisation.selector);
        pay.refund(id);

        uint256 before = token.balanceOf(address(this));
        pay.refund(id);
        assertEq(token.balanceOf(address(this)) - before, 50e6);
        vm.expectRevert(HeatPay.NothingToPay.selector);
        pay.refund(id);
    }

    function test_refund_duringAPayoutLeavesWorkersTheirMoney() public {
        uint256 id = _fund(150, 2_000e6);
        _trigger(id, END - 4); // the spell ends on the fund's last day
        assertEq(pay.payWorkers(id, 1), 50);

        vm.warp((uint256(END) + 1) * 1 days);
        uint256 before = token.balanceOf(address(this));
        pay.refund(id);
        assertEq(token.balanceOf(address(this)) - before, 500e6);
        assertEq(token.balanceOf(address(pay)), 500e6);
        assertEq(pay.payWorkers(id, 1), 0);
        _checkEachPaidOnce(150);
        assertEq(token.balanceOf(address(pay)), 0);
    }

    function test_refund_unknownFund() public {
        vm.expectRevert(HeatPay.NotOrganisation.selector);
        pay.refund(99);
    }

    // --- the contract always holds exactly what it owes ---

    /// @dev Random days, forecasts, triggers, payments and top-ups over two funds.
    function testFuzz_neverPaysMoreThanItHolds(uint256 seed, uint8 workersA, uint8 workersB) public {
        uint256[2] memory count = [bound(workersA, 1, 130), bound(workersB, 1, 130)];
        uint256[2] memory paidIn = [count[0] * AMOUNT * 2, count[1] * AMOUNT];
        for (uint256 f; f < 2; ++f) {
            // forge-lint: disable-next-line(unsafe-typecast)
            _fund(count[f], uint128(paidIn[f]));
        }
        for (uint256 step; step < 25; ++step) {
            seed = uint256(keccak256(abi.encode(seed)));
            uint256 f = seed % 2;
            uint256 action = (seed >> 8) % 5;
            if (action == 0) {
                vm.warp(block.timestamp + ((seed >> 16) % 12) * 1 days);
            } else if (action == 1) {
                try this.submitHot() {} catch {}
            } else if (action == 2) {
                try pay.trigger(f + 1) {} catch {}
            } else if (action == 3) {
                try pay.payWorkers(f + 1, 1 + (seed >> 16) % 3) {} catch {}
            } else {
                try pay.topUp(f + 1, AMOUNT) {
                    paidIn[f] += AMOUNT;
                } catch {}
            }
            assertEq(token.balanceOf(address(pay)), _promised(1, count[0]) + _promised(2, count[1]));
        }

        // Finish everything: pay all workers and refund. Nothing may be left or missing.
        vm.warp((uint256(END) + 1) * 1 days);
        uint256 before = token.balanceOf(address(this));
        uint256 paidOut;
        for (uint256 id = 1; id <= 2; ++id) {
            uint256 payouts = pay.getFund(id).payoutCount;
            paidOut += payouts * count[id - 1] * AMOUNT;
            for (uint256 n = 1; n <= payouts; ++n) {
                while (pay.getPayout(id, n).workersDone < count[id - 1]) {
                    pay.payWorkers(id, n);
                }
            }
            if (pay.getFund(id).balance > 0) pay.refund(id);
        }
        assertEq(token.balanceOf(address(pay)), 0);
        assertEq(token.balanceOf(address(this)) - before + paidOut, paidIn[0] + paidIn[1]);
    }

    /// @dev Run with -vv to see the gas for a full batch.
    function test_gas_payOneBatch() public {
        uint256 id = _fund(100, 1_000e6);
        _trigger(id, START);
        uint256 g = gasleft();
        pay.payWorkers(id, 1);
        emit log_named_uint("pay 100 workers", g - gasleft());
    }

    // --- helpers ---

    function submitHot() external {
        // forge-lint: disable-next-line(unsafe-typecast)
        pay.submitForecast(CITY, uint32(pay.today()), [int16(4000), 4000, 4000, 4000, 4000, 4000], bytes32(0));
    }

    /// @dev Unused money plus what has been promised but not yet paid.
    function _promised(uint256 id, uint256 workers) private view returns (uint256 total) {
        HeatPay.Fund memory fund = pay.getFund(id);
        total = fund.balance;
        for (uint256 n = 1; n <= fund.payoutCount; ++n) {
            total += (workers - pay.getPayout(id, n).workersDone) * AMOUNT;
        }
    }

    function _checkBatches(uint256 workers, uint256 batches) private {
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 id = _fund(workers, uint128(workers * AMOUNT));
        _trigger(id, START);
        uint256 remaining = workers;
        for (uint256 i; i < batches; ++i) {
            assertGt(remaining, 0);
            remaining = pay.payWorkers(id, 1);
        }
        assertEq(remaining, 0);
        vm.expectRevert(HeatPay.NothingToPay.selector);
        pay.payWorkers(id, 1);
        _checkEachPaidOnce(workers);
        assertEq(token.balanceOf(address(pay)), 0);
    }

    function _checkEachPaidOnce(uint256 workers) private view {
        for (uint256 i; i < workers; ++i) {
            assertEq(token.balanceOf(_worker(i)), AMOUNT);
        }
    }

    function _trigger(uint256 id, uint256 day) private {
        vm.warp(day * 1 days);
        this.submitHot();
        pay.trigger(id);
    }

    function _fund(uint256 workers, uint128 deposit) private returns (uint256 id) {
        id = pay.createFund(CITY, START, END, AMOUNT, _limits());
        address[] memory list = new address[](workers);
        for (uint256 i; i < workers; ++i) {
            list[i] = _worker(i);
        }
        pay.addWorkers(id, list);
        pay.activate(id, deposit);
    }

    function _worker(uint256 i) private pure returns (address) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return address(uint160(0x10000 + i));
    }

    function _limits() private pure returns (int16[] memory limits) {
        limits = new int16[](60);
        for (uint256 i; i < 60; ++i) {
            limits[i] = 3500;
        }
    }
}
