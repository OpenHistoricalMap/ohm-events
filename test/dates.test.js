import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDate, compareDates, toFullDate, formatDate, dateParts } from "../src/dates.js";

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

test("formatDate builds tag values from form parts", () => {
  assert.equal(formatDate({ year: "1889", month: "6", day: "6" }), "1889-06-06");
  assert.equal(formatDate({ year: "1871", month: "10" }), "1871-10");
  assert.equal(formatDate({ year: "500", bce: true }), "-0499");
  assert.equal(formatDate({ year: "1", bce: true }), "0000");
  assert.equal(formatDate({}), "");
  for (const parts of [{ year: "abc" }, { year: "1871", day: "5" }, { year: "1871", month: "2", day: "30" }, { year: "0", bce: true }]) {
    assert.equal(formatDate(parts), null, JSON.stringify(parts));
  }
});

test("dateParts is the inverse of formatDate", () => {
  assert.deepEqual(dateParts("-0499"), { year: "500", month: "", day: "", bce: true });
  assert.deepEqual(dateParts("1889-06-06"), { year: "1889", month: "6", day: "6", bce: false });
  assert.equal(dateParts("abc"), null);
  for (const value of ["1889-06-06", "1871-10", "-0499", "0000"]) assert.equal(formatDate(dateParts(value)), value);
});
