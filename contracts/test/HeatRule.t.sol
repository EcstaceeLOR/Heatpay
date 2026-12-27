// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {HeatRule} from "../src/HeatRule.sol";

contract HeatRuleTest is Test {
    uint256 private constant TODAY = 20_000;

    function test_leadAllowed_atEdges() public pure {
        assertFalse(HeatRule.leadAllowed(TODAY, TODAY + 1));
        assertTrue(HeatRule.leadAllowed(TODAY, TODAY + 2));
        assertTrue(HeatRule.leadAllowed(TODAY, TODAY + 5));
        assertFalse(HeatRule.leadAllowed(TODAY, TODAY + 6));
    }

    function testFuzz_leadAllowed_neverForPastDays(uint256 daysAgo) public pure {
        daysAgo = bound(daysAgo, 0, TODAY);
        assertFalse(HeatRule.leadAllowed(TODAY, TODAY - daysAgo));
    }
}
