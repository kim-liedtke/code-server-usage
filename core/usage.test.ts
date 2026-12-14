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

const MEMINFO = "MemTotal: 1000 kB\nMemAvailable: 510 kB\nSwapTotal: 200 kB\nSwapFree: 150 kB\n"
function reader(files: Record<string, string>) {
  return async (path: string) => {
    if (!(path in files)) throw new Error("ENOENT")
    return files[path]
  }
}
test("sample uses the nearest cgroup with a limit", async () => {
  const { sample } = await import("./usage")
  const u = await sample(reader({
    "/proc/self/cgroup": "0::/user.slice/user-1012.slice/session-3.scope\n",
    "/sys/fs/cgroup/user.slice/user-1012.slice/session-3.scope/memory.high": "max\n",
    "/sys/fs/cgroup/user.slice/user-1012.slice/session-3.scope/memory.current": "1000\n",
    "/sys/fs/cgroup/user.slice/user-1012.slice/memory.high": "8589934592\n",
    "/sys/fs/cgroup/user.slice/user-1012.slice/memory.current": "3328599654\n",
    "/proc/meminfo": MEMINFO,
  }))
  expect(u).toEqual({ ownBytes: 3328599654, limitBytes: 8589934592, ramPct: 49, swapPct: 25 })
})
test("sample without readable cgroup files keeps the server part", async () => {
  const { sample } = await import("./usage")
  expect(await sample(reader({ "/proc/meminfo": MEMINFO }))).toEqual({ ownBytes: null, limitBytes: null, ramPct: 49, swapPct: 25 })
})
test("sample without any limit reports the nearest cgroup", async () => {
  const { sample } = await import("./usage")
  const u = await sample(reader({
    "/proc/self/cgroup": "0::/a/b\n", "/sys/fs/cgroup/a/b/memory.high": "max\n", "/sys/fs/cgroup/a/memory.high": "max\n",
    "/sys/fs/cgroup/a/b/memory.current": "1073741824\n", "/proc/meminfo": MEMINFO,
  }))
  expect(u.ownBytes).toBe(1073741824); expect(u.limitBytes).toBeNull()
})
test("sample leaves inactive file cache out of the own usage", async () => {
  const { sample } = await import("./usage")
  const u = await sample(reader({
    "/proc/self/cgroup": "0::/a\n",
    "/sys/fs/cgroup/a/memory.high": "8589934592\n",
    "/sys/fs/cgroup/a/memory.current": "3000000000\n",
    "/sys/fs/cgroup/a/memory.stat": "anon 1500000000\nfile 1400000000\ninactive_file 1000000000\nactive_file 400000000\n",
    "/proc/meminfo": MEMINFO,
  }))
  expect(u.ownBytes).toBe(2000000000)
})
