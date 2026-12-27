// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {HeatPay} from "../src/HeatPay.sol";
import {ReplayHeatPay} from "../src/ReplayHeatPay.sol";
import {TestDollar} from "../src/TestDollar.sol";

/// @notice The Tunis heatwave of August 2026, with the archived forecasts of 20 and 21 August.
contract ReplayHeatPayTest is Test {
    uint32 private constant DAY_20 = 20_685;
    uint32 private constant DAY_21 = DAY_20 + 1;
    uint256 private constant NOW = 20_814;
    bytes32 private constant CITY = "tunis";
    address private constant WORKER = address(0xBEEF);

    TestDollar private token;
    ReplayHeatPay private pay;

    function setUp() public {
        vm.warp(NOW * 1 days + 1 hours);
        token = new TestDollar();
        pay = new ReplayHeatPay(token, address(this));
        token.mint(address(this), 1_000e6);
        token.approve(address(pay), type(uint256).max);
    }

    function test_replay_paysOnThe21stAndCanBeRepeated() public {
        for (uint256 run = 1; run <= 3; ++run) {
            pay.setToday(DAY_20);
            uint256 id = _fund();
            pay.submitForecast(CITY, DAY_20, [int16(3435), 3585, 3635, 3635, 3860, 3835], "a");
            assertEq(pay.spellToPay(id), 0);
            vm.expectRevert(HeatPay.NoHeatSpell.selector);
            pay.trigger(id);

            pay.setToday(DAY_21);
            pay.submitForecast(CITY, DAY_21, [int16(3560), 3560, 3685, 3785, 3785, 3710], "b");
            assertEq(pay.spellToPay(id), DAY_21 + 4);
            pay.payWorkers(id, pay.trigger(id));
            assertEq(token.balanceOf(WORKER), run * 10e6);
        }
    }

    function test_replay_onlyTheForecasterSetsTheCalendar() public {
        vm.prank(WORKER);
        vm.expectRevert(HeatPay.NotForecaster.selector);
        pay.setToday(DAY_20);
    }

    function test_replay_onlyDaysThatAreOver() public {
        pay.setToday(NOW - 1);
        assertEq(pay.today(), NOW - 1);
        uint256[4] memory refused = [uint256(0), NOW, NOW + 1, type(uint256).max];
        for (uint256 i; i < refused.length; ++i) {
            vm.expectRevert(abi.encodeWithSelector(ReplayHeatPay.NotInThePast.selector, refused[i]));
            pay.setToday(refused[i]);
        }
    }

    function test_replay_keepsTheOtherDateChecks() public {
        pay.setToday(DAY_20);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ForecastNotForToday.selector, DAY_21, DAY_20));
        pay.submitForecast(CITY, DAY_21, [int16(0), 0, 0, 0, 0, 0], "b");
        pay.submitForecast(CITY, DAY_20, [int16(0), 0, 0, 0, 0, 0], "a");
        vm.expectRevert(HeatPay.ForecastAlreadySubmitted.selector);
        pay.submitForecast(CITY, DAY_20, [int16(1), 0, 0, 0, 0, 0], "a");
    }

    /// @dev Limits from 20 to 30 August, as in the app.
    function _fund() private returns (uint256 id) {
        int16[11] memory given = [int16(3680), 3680, 3680, 3670, 3670, 3650, 3630, 3620, 3590, 3570, 3560];
        int16[] memory limits = new int16[](given.length);
        for (uint256 i; i < given.length; ++i) {
            limits[i] = given[i];
        }
        id = pay.createFund(CITY, DAY_20, DAY_20 + 10, 10e6, limits);
        address[] memory workers = new address[](1);
        workers[0] = WORKER;
        pay.addWorkers(id, workers);
        pay.activate(id, 10e6);
    }
}
