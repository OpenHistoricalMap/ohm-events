import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDate, compareDates, toFullDate } from "../src/dates.js";

test("isValidDate accepts OHM formats", () => {
  for (const d of ["1871", "1871-10", "1871-10-08", "-0500", "2000-02-29"]) assert.ok(isValidDate(d), d);
  for (const d of ["", "71-10", "1871-13", "1871-02-30", "1900-02-29", "1871/10/08", "500", "abc"]) assert.ok(!isValidDate(d), d);
});

test("compareDates sorts partial dates and puts invalid last", () => {
  const sorted = ["1900", "1871-10-08", "", "-0500", "1871"].sort(compareDates);
  assert.deepEqual(sorted, ["-0500", "1871", "1871-10-08", "1900", ""]);
});

test("toFullDate pads partial dates", () => {
  assert.equal(toFullDate("1871"), "1871-01-01");
  assert.equal(toFullDate("1871-10"), "1871-10-01");
  assert.equal(toFullDate("-0500"), "-0500-01-01");
  assert.equal(toFullDate("bad"), null);
});
