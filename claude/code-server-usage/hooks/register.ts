import type { Register } from 'claude-code'
import {
  formatUsage, sample, warnings, REFRESH_MS, type Reader, type Warned,
} from './usage'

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
