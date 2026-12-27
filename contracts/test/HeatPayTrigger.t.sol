// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {HeatPay} from "../src/HeatPay.sol";
import {TestDollar} from "../src/TestDollar.sol";

contract HeatPayTriggerTest is Test {
    uint32 private constant START = 20_800;
    uint32 private constant END = START + 59;
    uint128 private constant AMOUNT = 10e6;
    bytes32 private constant CITY = "tunis";
    bytes32 private constant HASH = keccak256("full forecast");
    int16 private constant HOT = 3501;
    int16 private constant MILD = 3500;

    TestDollar private token;
    HeatPay private pay;
    uint256 private id;
    address private immutable FORECASTER = makeAddr("forecaster");
    address private immutable ANYONE = makeAddr("anyone");

    function setUp() public {
        _goTo(START);
        token = new TestDollar();
        pay = new HeatPay(token, FORECASTER);
        token.mint(address(this), 10_000e6);
        token.approve(address(pay), type(uint256).max);
        // Two workers, and money for three payouts.
        id = _fund(CITY, 60e6);
    }

    // --- submitting forecasts ---

    function test_submit_storesTheForecast() public {
        int16[6] memory highs = [int16(3611), 3722, -50, 0, 3000, 4190];
        vm.expectEmit(address(pay));
        emit HeatPay.ForecastSubmitted(CITY, START, highs, HASH);
        _submit(highs);
        HeatPay.Forecast memory forecast = pay.getLatestForecast(CITY);
        assertEq(forecast.day, START);
        assertEq(forecast.fullHash, HASH);
        for (uint256 i; i < 6; ++i) {
            assertEq(forecast.highs[i], highs[i]);
        }
    }

    function test_submit_onlyTheForecaster() public {
        vm.expectRevert(HeatPay.NotForecaster.selector);
        pay.submitForecast(CITY, START, _mild(), HASH);
    }

    function test_submit_onlyForToday() public {
        _goTo(START + 1);
        vm.startPrank(FORECASTER);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ForecastNotForToday.selector, START, START + 1));
        pay.submitForecast(CITY, START, _mild(), HASH);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ForecastNotForToday.selector, START + 2, START + 1));
        pay.submitForecast(CITY, START + 2, _mild(), HASH);
        vm.expectRevert(HeatPay.InvalidCity.selector);
        pay.submitForecast(bytes32(0), START + 1, _mild(), HASH);
    }

    function test_submit_oncePerCityPerDay() public {
        _submit(_mild());
        vm.startPrank(FORECASTER);
        vm.expectRevert(HeatPay.ForecastAlreadySubmitted.selector);
        pay.submitForecast(CITY, START, _spellAt(2), HASH);
        pay.submitForecast("athens", START, _mild(), HASH);
        vm.stopPrank();
        _goTo(START + 1);
        _submit(_mild());
    }

    function test_submit_refusesKelvinAndOtherImpossibleHighs() public {
        int16[6] memory highs = _mild();
        highs[3] = 30_815; // 308.15 kelvin is 35C
        vm.startPrank(FORECASTER);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ImpossibleTemperature.selector, 3, int16(30_815)));
        pay.submitForecast(CITY, START, highs, HASH);
        highs[3] = 6001;
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ImpossibleTemperature.selector, 3, int16(6001)));
        pay.submitForecast(CITY, START, highs, HASH);
        highs[3] = -5001;
        vm.expectRevert(abi.encodeWithSelector(HeatPay.ImpossibleTemperature.selector, 3, int16(-5001)));
        pay.submitForecast(CITY, START, highs, HASH);
    }

    // --- triggering ---

    function test_trigger_byAnyoneSetsMoneyAside() public {
        _submit(_spellAt(3));
        assertEq(pay.spellToPay(id), START + 3);
        vm.expectEmit(address(pay));
        emit HeatPay.PayoutTriggered(id, 1, START, START + 3, 20e6);
        vm.prank(ANYONE);
        assertEq(pay.trigger(id), 1);

        HeatPay.Fund memory fund = pay.getFund(id);
        assertEq(fund.balance, 40e6);
        assertEq(fund.lastSpellEnd, START + 5);
        assertEq(fund.payoutCount, 1);
        HeatPay.Payout memory payout = pay.getPayout(id, 1);
        assertEq(payout.forecastDay, START);
        assertEq(payout.spellStart, START + 3);
        assertEq(payout.owed, 20e6);
        assertEq(token.balanceOf(address(pay)), 60e6);
    }

    function test_trigger_needsAForecastAndASpell() public {
        _expectNoSpell(id);
        _submit(_mild());
        _expectNoSpell(id);
    }

    function test_trigger_onlyOncePerSpell() public {
        _submit(_spellAt(2));
        pay.trigger(id);
        _expectNoSpell(id);
        _goTo(START + 1);
        _submit(_allHot());
        _expectNoSpell(id);
    }

    function test_trigger_gapAfterThePaidSpell() public {
        _submit(_spellAt(2)); // paid spell ends on START + 4
        pay.trigger(id);

        _goTo(START + 9);
        _submit(_only(2, 3)); // a spell starting exactly 7 days after it ended
        _expectNoSpell(id);

        _goTo(START + 10);
        _submit(_only(2, 3)); // 8 days after
        assertEq(pay.trigger(id), 2);
        assertEq(pay.getPayout(id, 2).spellStart, START + 12);
    }

    function test_trigger_forAnotherCityDoesNothing() public {
        uint256 athens = _fund("athens", 20e6);
        _submit(_spellAt(2));
        _expectNoSpell(athens);
    }

    function test_trigger_eachFundInACityIsSeparate() public {
        uint256 second = _fund(CITY, 20e6);
        _submit(_spellAt(2));
        pay.trigger(id);
        assertEq(pay.trigger(second), 1);
        assertEq(pay.getFund(second).balance, 0);
        assertEq(pay.getFund(id).balance, 40e6);
    }

    function test_trigger_withoutEnoughMoneyThenTopUp() public {
        uint256 poor = _fund(CITY, 20e6);
        _submit(_spellAt(2));
        pay.trigger(poor);
        _goTo(START + 20);
        _submit(_spellAt(2));
        assertEq(pay.spellToPay(poor), START + 22);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.NotEnoughMoney.selector, 0, 20e6));
        pay.trigger(poor);
        pay.topUp(poor, 20e6);
        assertEq(pay.trigger(poor), 2);
    }

    function test_trigger_lateOnlyIfTheSpellHasNotStarted() public {
        _submit(_only(4, 3));
        _goTo(START + 3);
        assertEq(pay.spellToPay(id), START + 4);
        _goTo(START + 4);
        _expectNoSpell(id);
    }

    function test_trigger_spellMustFitTheFundDates() public {
        _goTo(END - 5);
        _submit(_spellAt(3)); // ends on END
        assertEq(pay.spellToPay(id), END - 2);
        _goTo(END - 4);
        _submit(_only(3, 3)); // ends one day after END
        _expectNoSpell(id);
    }

    function test_trigger_onlyActiveFunds() public {
        uint256 draft = pay.createFund(CITY, START, END, AMOUNT, _limits());
        _submit(_allHot());
        assertEq(pay.spellToPay(draft), 0);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongStatus.selector, HeatPay.Status.Draft));
        pay.trigger(draft);
        vm.expectRevert(abi.encodeWithSelector(HeatPay.WrongStatus.selector, HeatPay.Status.None));
        pay.trigger(99);
    }

    // --- helpers ---

    function _expectNoSpell(uint256 fundId) private {
        assertEq(pay.spellToPay(fundId), 0);
        vm.expectRevert(HeatPay.NoHeatSpell.selector);
        pay.trigger(fundId);
    }

    function _fund(bytes32 city, uint128 deposit) private returns (uint256 fundId) {
        fundId = pay.createFund(city, START, END, AMOUNT, _limits());
        address[] memory workers = new address[](2);
        workers[0] = address(0x1001);
        workers[1] = address(0x1002);
        pay.addWorkers(fundId, workers);
        pay.activate(fundId, deposit);
    }

    function _limits() private pure returns (int16[] memory limits) {
        limits = new int16[](60);
        for (uint256 i; i < 60; ++i) {
            limits[i] = MILD;
        }
    }

    function _submit(int16[6] memory highs) private {
        // forge-lint: disable-next-line(unsafe-typecast)
        uint32 day = uint32(pay.today());
        vm.prank(FORECASTER);
        pay.submitForecast(CITY, day, highs, HASH);
    }

    function _goTo(uint256 day) private {
        vm.warp(day * 1 days + 6 hours);
    }

    /// @dev Hot for `count` days starting `lead` days ahead, mild otherwise.
    function _only(uint256 lead, uint256 count) private pure returns (int16[6] memory highs) {
        highs = _mild();
        for (uint256 i; i < count; ++i) {
            highs[lead - 2 + i] = HOT;
        }
    }

    function _spellAt(uint256 lead) private pure returns (int16[6] memory) {
        return _only(lead, 3);
    }

    function _mild() private pure returns (int16[6] memory) {
        return [MILD, MILD, MILD, MILD, MILD, MILD];
    }

    function _allHot() private pure returns (int16[6] memory) {
        return [HOT, HOT, HOT, HOT, HOT, HOT];
    }
}
