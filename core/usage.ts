export type Usage = { ownBytes: number | null; limitBytes: number | null; ramPct: number; swapPct: number }
export type Warned = { own: boolean; ram: boolean; swap: boolean }

export const REFRESH_MS = 15000
export const OWN_WARN_PCT = 80
export const RAM_WARN_PCT = 90
export const SWAP_WARN_PCT = 50

const GB = 2 ** 30

export function cgroupPath(procSelfCgroup: string): string | null {
  for (const line of procSelfCgroup.split("\n")) {
    if (line.startsWith("0::")) {
      const path = line.slice(3).trim()
      return path === "" ? null : path
    }
  }
  return null
}

export function ancestors(path: string): string[] {
  const parts = path.split("/").filter(Boolean)
  const out: string[] = []
  for (let n = parts.length; n > 0; n--) out.push("/" + parts.slice(0, n).join("/"))
  return out
}

export function parseLimit(memoryHigh: string): number | null {
  const value = Number(memoryHigh.trim())
  return memoryHigh.trim() !== "" && Number.isFinite(value) ? value : null
}

function field(text: string, name: string, separator = ":"): number {
  const match = text.match(new RegExp(`^${name}${separator}\\s*(\\d+)`, "m"))
  return match ? Number(match[1]) : 0
}

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0
}

export function parseMeminfo(text: string): { ramPct: number; swapPct: number } {
  const total = field(text, "MemTotal")
  const swapTotal = field(text, "SwapTotal")
  return {
    ramPct: pct(total - field(text, "MemAvailable"), total),
    swapPct: pct(swapTotal - field(text, "SwapFree"), swapTotal),
  }
}

function gb(bytes: number): string {
  return (bytes / GB).toFixed(1).replace(/\.0$/, "")
}

export function formatUsage(u: Usage): string {
  const own =
    u.ownBytes === null ? "RAM n/a"
    : u.limitBytes === null ? `RAM ${gb(u.ownBytes)} GB`
    : `RAM ${gb(u.ownBytes)} / ${gb(u.limitBytes)} GB`
  return `${own} · server ${u.ramPct}% · swap ${u.swapPct}%`
}

export function warnings(u: Usage, previous: Warned): { next: Warned; messages: string[] } {
  const ownPct =
    u.ownBytes !== null && u.limitBytes !== null && u.limitBytes > 0
      ? Math.round((u.ownBytes / u.limitBytes) * 1000) / 10
      : null
  const next: Warned = {
    own: ownPct !== null && ownPct >= OWN_WARN_PCT,
    ram: u.ramPct >= RAM_WARN_PCT,
    swap: u.swapPct >= SWAP_WARN_PCT,
  }
  const messages: string[] = []
  if (next.own && !previous.own && u.ownBytes !== null && u.limitBytes !== null)
    messages.push(`Your memory use is at ${gb(u.ownBytes)} of ${gb(u.limitBytes)} GB. Above the limit your processes are slowed down.`)
  if (next.ram && !previous.ram) messages.push(`Server RAM is ${u.ramPct}% used.`)
  if (next.swap && !previous.swap) messages.push(`Server swap is ${u.swapPct}% used.`)
  return { next, messages }
}

export type Reader = (path: string) => Promise<string>

const CGROUP_ROOT = "/sys/fs/cgroup"

async function attempt(read: Reader, path: string): Promise<string | null> {
  try {
    return await read(path)
  } catch {
    return null
  }
}

async function used(read: Reader, cgroup: string): Promise<number | null> {
  const current = parseLimit((await attempt(read, `${CGROUP_ROOT}${cgroup}/memory.current`)) ?? "")
  if (current === null) return null
  const cache = field((await attempt(read, `${CGROUP_ROOT}${cgroup}/memory.stat`)) ?? "", "inactive_file", " ")
  return Math.max(0, current - cache)
}

async function own(read: Reader): Promise<Pick<Usage, "ownBytes" | "limitBytes">> {
  const path = cgroupPath((await attempt(read, "/proc/self/cgroup")) ?? "")
  if (path === null) return { ownBytes: null, limitBytes: null }
  const chain = ancestors(path)
  for (const cgroup of chain) {
    const limitBytes = parseLimit((await attempt(read, `${CGROUP_ROOT}${cgroup}/memory.high`)) ?? "")
    if (limitBytes === null) continue
    const current = await used(read, cgroup)
    return { ownBytes: current, limitBytes: current === null ? null : limitBytes }
  }
  const nearest = chain[0]
  return { ownBytes: nearest ? await used(read, nearest) : null, limitBytes: null }
}

export async function sample(read: Reader): Promise<Usage> {
  const server = parseMeminfo((await attempt(read, "/proc/meminfo")) ?? "")
  return { ...(await own(read)), ...server }
}
