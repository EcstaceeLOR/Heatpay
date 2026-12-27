// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {HeatPay} from "../src/HeatPay.sol";
import {TestDollar} from "../src/TestDollar.sol";

/// @notice Replays every archived forecast from heatwave-test/ through the contract, day by day.
///         It must pay on exactly the days score_season.py did, false alarms included.
/// @dev The fixture is written by heatwave-test/export_fixture.py.
contract SeasonTest is Test {
    TestDollar private token;
    HeatPay private pay;

    function test_season_matchesTheForecastTest() public {
        string memory json = vm.readFile("test/fixtures/season.json");
        string[] memory cities = vm.parseJsonStringArray(json, ".cities");
        token = new TestDollar();
        pay = new HeatPay(token, address(this));
        token.mint(address(this), 10_000e6);
        token.approve(address(pay), type(uint256).max);

        uint256 total;
        for (uint256 i; i < cities.length; ++i) {
            total += _replay(json, cities[i]);
        }
        assertEq(cities.length, 14);
        assertEq(total, 21);
    }

    function _replay(string memory json, string memory city) private returns (uint256 paid) {
        string memory at = string.concat(".", city);
        uint256[] memory forecastDays = vm.parseJsonUintArray(json, string.concat(at, ".forecastDays"));
        int256[] memory highs = vm.parseJsonIntArray(json, string.concat(at, ".highs"));
        uint256[] memory expectedDays = vm.parseJsonUintArray(json, string.concat(at, ".paidForecastDays"));
        uint256[] memory expectedStarts = vm.parseJsonUintArray(json, string.concat(at, ".paidSpellStarts"));
        assertEq(highs.length, forecastDays.length * 6);

        bytes32 key = keccak256(bytes(city));
        vm.warp(vm.parseJsonUint(json, string.concat(at, ".startDay")) * 1 days);
        uint256 id = _fund(json, at, key);

        for (uint256 i; i < forecastDays.length; ++i) {
            vm.warp(forecastDays[i] * 1 days + 6 hours);
            int16[6] memory six;
            for (uint256 j; j < 6; ++j) {
                // forge-lint: disable-next-line(unsafe-typecast)
                six[j] = int16(highs[i * 6 + j]);
            }
            // forge-lint: disable-next-line(unsafe-typecast)
            pay.submitForecast(key, uint32(forecastDays[i]), six, bytes32(0));
            if (pay.spellToPay(id) == 0) continue;

            assertLt(paid, expectedDays.length, string.concat(city, ": an extra payout"));
            HeatPay.Payout memory payout = pay.getPayout(id, pay.trigger(id));
            assertEq(payout.forecastDay, expectedDays[paid], city);
            assertEq(payout.spellStart, expectedStarts[paid], city);
            ++paid;
        }
        assertEq(paid, expectedDays.length, string.concat(city, ": a missing payout"));
    }

    function _fund(string memory json, string memory at, bytes32 key) private returns (uint256 id) {
        int256[] memory raw = vm.parseJsonIntArray(json, string.concat(at, ".limits"));
        int16[] memory limits = new int16[](raw.length);
        for (uint256 i; i < raw.length; ++i) {
            // forge-lint: disable-next-line(unsafe-typecast)
            limits[i] = int16(raw[i]);
        }
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 start = uint32(pay.today());
        // forge-lint: disable-next-line(unsafe-typecast)
        id = pay.createFund(key, start, start + uint32(raw.length) - 1, 1e6, limits);
        address[] memory workers = new address[](1);
        workers[0] = address(0x1001);
        pay.addWorkers(id, workers);
        pay.activate(id, 100e6);
    }
}
