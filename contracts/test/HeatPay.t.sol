// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {HeatPay} from "../src/HeatPay.sol";
import {TestDollar} from "../src/TestDollar.sol";

contract HeatPayTest is Test {
    uint32 private constant TODAY = 20_800;
    uint32 private constant END = TODAY + 9;
    uint128 private constant AMOUNT = 10e6;
    bytes32 private constant CITY = "tunis";

    TestDollar private token;
    HeatPay private pay;
    address private immutable ORG = makeAddr("organisation");
    address private immutable OTHER = makeAddr("other");
    address private immutable FORECASTER = makeAddr("forecaster");

    function setUp() public {
        vm.warp(uint256(TODAY) * 1 days + 5 hours);
        token = new TestDollar();
        pay = new HeatPay(token, FORECASTER);
        token.mint(ORG, 10_000e6);
        token.mint(OTHER, 10_000e6);
        vm.prank(ORG);
        token.approve(address(pay), type(uint256).max);
        vm.prank(OTHER);
        token.approve(address(pay), type(uint256).max);
    }

    // --- creating ---

    function test_create_storesEverything() public {
        uint256 id = _draft();
        HeatPay.Fund memory fund = pay.getFund(id);
        assertEq(id, 1);
        assertEq(pay.fundCount(), 1);
        assertEq(fund.organisation, ORG);
        assertEq(uint8(fund.status), uint8(HeatPay.Status.Draft));
        assertEq(fund.startDay, TODAY);
        assertEq(fund.endDay, END);
        assertEq(fund.city, CITY);
        assertEq(fund.amountPerWorker, AMOUNT);
        assertEq(fund.balance, 0);
        int16[] memory limits = pay.getLimits(id);
        assertEq(limits.length, 10);
        assertEq(limits[0], 3500);
        assertEq(limits[9], 3509);
    }

    function test_create_rejectsBadDates() public {
        vm.expectRevert(HeatPay.InvalidDates.selector);
        pay.createFund(CITY, TODAY - 1, END, AMOUNT, _limits(11));
        vm.expectRevert(HeatPay.InvalidDates.selector);
        pay.createFund(CITY, TODAY + 1, TODAY, AMOUNT, _limits(0));
        vm.expectRevert(HeatPay.InvalidDates.selector);
        pay.createFund(CITY, TODAY, TODAY + 366, AMOUNT, _limits(367));
    }

    function test_create_allowsOneDayAndAFullLeapYear() public {
        pay.createFund(CITY, TODAY, TODAY, AMOUNT, _limits(1));
        pay.createFund(CITY, TODAY, TODAY + 365, AMOUNT, _limits(366));
        assertEq(pay.fundCount(), 2);
    }

    function test_create_rejectsEmptyCityAndAmount() public {
        vm.expectRevert(HeatPay.InvalidCity.selector);
        pay.createFund(bytes32(0), TODAY, END, AMOUNT, _limits(10));
        vm.expectRevert(HeatPay.InvalidAmount.selector);
        pay.createFund(CITY, TODAY, END, 0, _limits(10));
    }

    function test_create_needsOneLimitPerDay() public {
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongNumberOfLimits.selector, 9, 10));
        pay.createFund(CITY, TODAY, END, AMOUNT, _limits(9));
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongNumberOfLimits.selector, 11, 10));
        pay.createFund(CITY, TODAY, END, AMOUNT, _limits(11));
    }

    function test_create_rejectsLimitsBelow35C() public {
        int16[] memory limits = _limits(10);
        limits[4] = 3499;
        vm.expectRevert(abi.encodeWithSelector(HeatPay.LimitTooLow.selector, 4, int16(3499)));
        pay.createFund(CITY, TODAY, END, AMOUNT, limits);
    }

    function test_constructor_rejectsBadAddresses() public {
        vm.expectRevert(HeatPay.InvalidToken.selector);
        new HeatPay(IERC20(OTHER), FORECASTER);
        vm.expectRevert(HeatPay.InvalidForecaster.selector);
        new HeatPay(token, address(0));
    }

    // --- workers ---

    function test_addWorkers_inSeveralCalls() public {
        uint256 id = _draft();
        vm.startPrank(ORG);
        pay.addWorkers(id, _workers(1, 3));
        pay.addWorkers(id, _workers(4, 2));
        vm.stopPrank();
        assertEq(pay.workerCount(id), 5);
        assertEq(pay.workerAt(id, 0), address(1001));
        assertEq(pay.workerAt(id, 4), address(1005));
    }

    function test_addWorkers_rejectsZeroAndDuplicates() public {
        uint256 id = _draft();
        address[] memory list = new address[](2);
        vm.startPrank(ORG);

        vm.expectRevert(abi.encodeWithSelector(HeatPay.WorkersNotInOrder.selector, 0));
        pay.addWorkers(id, list);

        list[0] = address(1001);
        list[1] = address(1001);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WorkersNotInOrder.selector, 1));
        pay.addWorkers(id, list);

        pay.addWorkers(id, _workers(1, 3));
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WorkersNotInOrder.selector, 0));
        pay.addWorkers(id, _workers(3, 1));
    }

    function test_addWorkers_onlyTheOrganisation() public {
        uint256 id = _draft();
        vm.prank(OTHER);
        vm.expectRevert(HeatPay.NotOrganisation.selector);
        pay.addWorkers(id, _workers(1, 1));
    }

    // --- activating and locking ---

    function test_activate_movesTheMoneyAndLocks() public {
        uint256 id = _active(3, 30e6);
        HeatPay.Fund memory fund = pay.getFund(id);
        assertEq(uint8(fund.status), uint8(HeatPay.Status.Active));
        assertEq(fund.balance, 30e6);
        assertEq(token.balanceOf(address(pay)), 30e6);
        assertEq(token.balanceOf(ORG), 9_970e6);

        bytes memory locked = abi.encodeWithSelector(HeatPay.WrongStatus.selector, HeatPay.Status.Active);
        vm.startPrank(ORG);
        vm.expectRevert(locked);
        pay.addWorkers(id, _workers(50, 1));
        vm.expectRevert(locked);
        pay.activate(id, 30e6);
    }

    function test_activate_needsOneFullPayout() public {
        uint256 id = _draft();
        vm.startPrank(ORG);
        vm.expectRevert(HeatPay.NoWorkers.selector);
        pay.activate(id, 100e6);
        pay.addWorkers(id, _workers(1, 3));
        vm.expectRevert(abi.encodeWithSelector(HeatPay.DepositTooSmall.selector, 30e6 - 1, 30e6));
        pay.activate(id, 30e6 - 1);
    }

    function test_activate_onlyTheOrganisationAndNotAfterTheEnd() public {
        uint256 id = _draft();
        vm.prank(ORG);
        pay.addWorkers(id, _workers(1, 1));
        vm.prank(OTHER);
        vm.expectRevert(HeatPay.NotOrganisation.selector);
        pay.activate(id, AMOUNT);

        vm.warp((uint256(END) + 1) * 1 days);
        vm.prank(ORG);
        vm.expectRevert(HeatPay.InvalidDates.selector);
        pay.activate(id, AMOUNT);
    }

    function test_activate_withoutApprovalChangesNothing() public {
        uint256 id = _draft();
        vm.startPrank(ORG);
        pay.addWorkers(id, _workers(1, 1));
        token.approve(address(pay), 0);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(pay), 0, AMOUNT)
        );
        pay.activate(id, AMOUNT);
        assertEq(uint8(pay.getFund(id).status), uint8(HeatPay.Status.Draft));
        assertEq(pay.getFund(id).balance, 0);
    }

    function test_unknownFundIsRejected() public {
        vm.expectRevert(HeatPay.NotOrganisation.selector);
        pay.activate(99, AMOUNT);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongStatus.selector, HeatPay.Status.None));
        pay.topUp(99, AMOUNT);
    }

    // --- topping up ---

    function test_topUp_byAnyoneOnlyWhileActive() public {
        uint256 draft = _draft();
        vm.prank(OTHER);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongStatus.selector, HeatPay.Status.Draft));
        pay.topUp(draft, 1);

        uint256 id = _active(1, AMOUNT);
        vm.startPrank(OTHER);
        pay.topUp(id, 5e6);
        assertEq(pay.getFund(id).balance, 15e6);
        vm.expectRevert(HeatPay.InvalidAmount.selector);
        pay.topUp(id, 0);
        vm.warp((uint256(END) + 1) * 1 days);
        vm.expectRevert(HeatPay.InvalidDates.selector);
        pay.topUp(id, 5e6);
    }

    function testFuzz_fundsKeepSeparateBalances(uint128 a, uint128 b) public {
        a = uint128(bound(a, 2 * AMOUNT, 5_000e6));
        b = uint128(bound(b, 3 * AMOUNT, 5_000e6));
        uint256 first = _active(2, a);
        uint256 second = _active(3, b);
        assertEq(pay.getFund(first).balance, a);
        assertEq(pay.getFund(second).balance, b);
        assertEq(token.balanceOf(address(pay)), uint256(a) + b);
    }

    /// @dev Run with -vv to see the gas for a realistic fund: 200 workers for 120 days.
    function test_gas_200Workers() public {
        vm.startPrank(ORG);
        uint256 g = gasleft();
        uint256 id = pay.createFund(CITY, TODAY, TODAY + 119, AMOUNT, _limits(120));
        emit log_named_uint("create, 120 days", g - gasleft());
        address[] memory list = _workers(1, 200);
        g = gasleft();
        pay.addWorkers(id, list);
        emit log_named_uint("add 200 workers", g - gasleft());
        g = gasleft();
        pay.activate(id, 200 * AMOUNT);
        emit log_named_uint("activate", g - gasleft());
        assertEq(pay.workerCount(id), 200);
    }

    // --- helpers ---

    function _draft() private returns (uint256) {
        vm.prank(ORG);
        return pay.createFund(CITY, TODAY, END, AMOUNT, _limits(10));
    }

    function _active(uint256 workers, uint128 deposit) private returns (uint256 id) {
        id = _draft();
        vm.startPrank(ORG);
        pay.addWorkers(id, _workers(1, workers));
        pay.activate(id, deposit);
        vm.stopPrank();
    }

    function _limits(uint256 length) private pure returns (int16[] memory limits) {
        limits = new int16[](length);
        for (uint256 i; i < length; ++i) {
            // forge-lint: disable-next-line(unsafe-typecast)
            limits[i] = int16(int256(3500 + i));
        }
    }

    function _workers(uint256 first, uint256 count) private pure returns (address[] memory list) {
        list = new address[](count);
        for (uint256 i; i < count; ++i) {
            // forge-lint: disable-next-line(unsafe-typecast)
            list[i] = address(uint160(1000 + first + i));
        }
    }
}
