import type { Register } from 'claude-code'
import {
  ancestors, cgroupPath, formatUsage, parseLimit, parseMeminfo, warnings, REFRESH_MS,
  type Usage, type Warned,
} from './usage'

type Reader = (path: string) => Promise<string>

const ROOT = '/sys/fs/cgroup'

async function attempt(read: Reader, path: string): Promise<string | null> {
  try {
    return await read(path)
  } catch {
    return null
  }
}

async function own(read: Reader): Promise<{ ownBytes: number | null; limitBytes: number | null }> {
  const path = cgroupPath((await attempt(read, '/proc/self/cgroup')) ?? '')
  if (path === null) return { ownBytes: null, limitBytes: null }
  const chain = ancestors(path)
  for (const cgroup of chain) {
    const limitBytes = parseLimit((await attempt(read, `${ROOT}${cgroup}/memory.high`)) ?? '')
    if (limitBytes === null) continue
    const current = parseLimit((await attempt(read, `${ROOT}${cgroup}/memory.current`)) ?? '')
    return { ownBytes: current, limitBytes: current === null ? null : limitBytes }
  }
  const nearest = chain[0]
  const current = nearest ? parseLimit((await attempt(read, `${ROOT}${nearest}/memory.current`)) ?? '') : null
  return { ownBytes: current, limitBytes: null }
}

export async function sample(read: Reader): Promise<Usage> {
  const server = parseMeminfo((await attempt(read, '/proc/meminfo')) ?? '')
  return { ...(await own(read)), ...server }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    const read: Reader = async path => String(await $.fs.read(path))
    let warned: Warned = { own: false, ram: false, swap: false }
    const tick = async () => {
      const usage = await sample(read)
      $.ui.status(formatUsage(usage))
      const { next: state, messages } = warnings(usage, warned)
      warned = state
      for (const message of messages) $.ui.toast(message, { key: 'code-server-usage', timeoutMs: 10000 })
    }
    await tick()
    $.clock.every(REFRESH_MS, () => void tick())
    return started
  })
}
