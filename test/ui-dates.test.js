import { test } from "node:test";
import assert from "node:assert/strict";
import { composeDate, splitDate } from "../src/ui.js";

const names = {
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  bce: "BC",
  ce: "AD"
};

test("composeDate builds tag values like the iD date field", () => {
  assert.equal(composeDate({ year: "1871" }, names), "1871");
  assert.equal(composeDate({ year: "1871", month: "October" }, names), "1871-10");
  assert.equal(composeDate({ year: "1871", month: "october", day: "8" }, names), "1871-10-08");
  assert.equal(composeDate({ year: "500", era: "BC" }, names), "-0499");
  assert.equal(composeDate({ year: "1", era: "bc" }, names), "-0000");
  assert.equal(composeDate({ year: "1871", month: "3" }, names), "1871-03");
  assert.equal(composeDate({}, names), "");
});

test("composeDate marks bad input as invalid", () => {
  assert.equal(composeDate({ month: "May" }, names), "invalid");
  assert.equal(composeDate({ year: "1871", day: "3" }, names), "invalid");
  assert.equal(composeDate({ year: "1871", month: "Foo" }, names), "invalid");
  assert.equal(composeDate({ year: "12345" }, names), "invalid");
});

test("splitDate reverses composeDate", () => {
  assert.deepEqual(splitDate("1871-10-08", names), { month: "October", day: "8", year: "1871", era: "" });
  assert.deepEqual(splitDate("-0499", names), { month: "", day: "", year: "500", era: "BC" });
  assert.deepEqual(splitDate(undefined, names), { month: "", day: "", year: "", era: "" });
});
