// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {HeatRule} from "../src/HeatRule.sol";

contract HeatRuleTest is Test {
    uint256 private constant TODAY = 20_800;
    int16 private constant HOT = 3501;
    int16 private constant AT = 3500;

    function test_needsThreeHotDaysInARow() public pure {
        assertEq(_find([HOT, HOT, AT, AT, AT, AT], 0), 0);
        assertEq(_find([HOT, HOT, AT, HOT, HOT, AT], 0), 0);
        assertEq(_find([HOT, AT, HOT, HOT, AT, HOT], 0), 0);
        assertEq(_find([HOT, HOT, HOT, AT, AT, AT], 0), TODAY + 2);
    }

    function test_exactlyAtTheLimitIsNotHot() public pure {
        assertEq(_find([AT, AT, AT, AT, AT, AT], 0), 0);
        assertEq(_find([HOT, HOT, AT, AT, HOT, HOT], 0), 0);
    }

    function test_firstAndLastPossibleStart() public pure {
        assertEq(_find([HOT, HOT, HOT, HOT, HOT, HOT], 0), TODAY + 2);
        assertEq(_find([AT, AT, AT, HOT, HOT, HOT], 0), TODAY + 5);
        // Two hot days at the end could be a spell starting 6 days ahead, which is too far.
        assertEq(_find([AT, AT, AT, AT, HOT, HOT], 0), 0);
    }

    function test_earliestStartCutsIntoALongSpell() public pure {
        int16[6] memory allHot = [HOT, HOT, HOT, HOT, HOT, HOT];
        assertEq(_find(allHot, TODAY + 3), TODAY + 3);
        assertEq(_find(allHot, TODAY + 5), TODAY + 5);
        assertEq(_find(allHot, TODAY + 6), 0);
    }

    /// @dev Compares with the plainest possible version of the rule.
    function testFuzz_matchesASimpleVersion(int16[6] memory highs, int16[6] memory limits, uint8 offset) public pure {
        for (uint256 i; i < 6; ++i) {
            highs[i] = int16(bound(highs[i], 3498, 3504));
            limits[i] = int16(bound(limits[i], 3498, 3501));
        }
        uint256 earliest = TODAY + bound(offset, 0, 8);
        uint256 expected;
        for (uint256 lead = 5; lead >= 2; --lead) {
            uint256 i = lead - 2;
            bool hot = highs[i] > limits[i] && highs[i + 1] > limits[i + 1] && highs[i + 2] > limits[i + 2];
            if (hot && TODAY + lead >= earliest) expected = TODAY + lead;
        }
        assertEq(HeatRule.findSpell(TODAY, highs, limits, earliest), expected);
    }

    function _find(int16[6] memory highs, uint256 earliest) private pure returns (uint256) {
        return HeatRule.findSpell(TODAY, highs, [AT, AT, AT, AT, AT, AT], earliest);
    }
}
