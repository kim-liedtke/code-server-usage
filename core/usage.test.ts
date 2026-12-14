import { expect, test } from "vitest"
import { ancestors, cgroupPath, formatUsage, parseLimit, parseMeminfo, warnings } from "./usage"

const GB = 2 ** 30
const none = { own: false, ram: false, swap: false }

test("cgroupPath reads the v2 line", () => {
  expect(cgroupPath("0::/user.slice/user-1012.slice/session-3.scope\n")).toBe("/user.slice/user-1012.slice/session-3.scope")
  expect(cgroupPath("")).toBeNull()
})
test("ancestors lists nearest first", () => {
  expect(ancestors("/user.slice/user-1012.slice/session-3.scope")).toEqual([
    "/user.slice/user-1012.slice/session-3.scope", "/user.slice/user-1012.slice", "/user.slice"])
})
test("parseLimit", () => {
  expect(parseLimit("8589934592\n")).toBe(8 * GB)
  expect(parseLimit("max\n")).toBeNull()
})
test("parseMeminfo", () => {
  const text = "MemTotal: 1000 kB\nMemAvailable: 510 kB\nSwapTotal: 200 kB\nSwapFree: 150 kB\n"
  expect(parseMeminfo(text)).toEqual({ ramPct: 49, swapPct: 25 })
  expect(parseMeminfo("MemTotal: 1000 kB\nMemAvailable: 1000 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n").swapPct).toBe(0)
})
test("formatUsage", () => {
  expect(formatUsage({ ownBytes: 3.1 * GB, limitBytes: 8 * GB, ramPct: 49, swapPct: 0 })).toBe("RAM 3.1 / 8 GB · server 49% · swap 0%")
  expect(formatUsage({ ownBytes: 3.1 * GB, limitBytes: null, ramPct: 49, swapPct: 0 })).toBe("RAM 3.1 GB · server 49% · swap 0%")
  expect(formatUsage({ ownBytes: null, limitBytes: null, ramPct: 49, swapPct: 0 })).toBe("RAM n/a · server 49% · swap 0%")
})
test("warnings fire once per crossing", () => {
  const high = { ownBytes: 6.4 * GB, limitBytes: 8 * GB, ramPct: 90, swapPct: 50 }
  const first = warnings(high, none)
  expect(first.messages).toHaveLength(3)
  expect(warnings(high, first.next).messages).toHaveLength(0)
  const low = { ownBytes: 1 * GB, limitBytes: 8 * GB, ramPct: 40, swapPct: 0 }
  const rearmed = warnings(low, first.next)
  expect(rearmed.next).toEqual(none)
  expect(warnings(high, rearmed.next).messages).toHaveLength(3)
})
test("no own warning without a limit", () => {
  expect(warnings({ ownBytes: 50 * GB, limitBytes: null, ramPct: 10, swapPct: 0 }, none).messages).toHaveLength(0)
})
