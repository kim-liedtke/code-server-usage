import { expect, test } from 'claude-code/testing'

const MEMINFO = 'MemTotal: 1000 kB\nMemAvailable: 510 kB\nSwapTotal: 200 kB\nSwapFree: 150 kB\n'
const SCOPE = '/sys/fs/cgroup/user.slice/user-1012.slice/session-3.scope'
const SLICE = '/sys/fs/cgroup/user.slice/user-1012.slice'

test('the status line shows own use against the limit of the nearest limited cgroup', async ($, on) => {
  const files: Record<string, string> = {
    '/proc/self/cgroup': '0::/user.slice/user-1012.slice/session-3.scope\n',
    [`${SCOPE}/memory.high`]: 'max\n',
    [`${SCOPE}/memory.current`]: '1000\n',
    [`${SLICE}/memory.high`]: '8589934592\n',
    [`${SLICE}/memory.current`]: '3328599654\n',
    '/proc/meminfo': MEMINFO,
  }
  const shown: (string | undefined)[] = []
  on('fs.read', (_, e) => {
    if (!(e.path in files)) throw new Error('ENOENT')
    return { value: files[e.path] }
  })
  on('ui.status', (_, e) => { shown.push(e.text); return { value: undefined } })
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(shown[0]).toBe('RAM 3.1 / 8 GB · server 49% · swap 25%')
})

test('unreadable cgroup files leave the server part', async ($, on) => {
  const shown: (string | undefined)[] = []
  on('fs.read', (_, e) => {
    if (e.path !== '/proc/meminfo') throw new Error('ENOENT')
    return { value: MEMINFO }
  })
  on('ui.status', (_, e) => { shown.push(e.text); return { value: undefined } })
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(shown[0]).toBe('RAM n/a · server 49% · swap 25%')
})

test('a crossed threshold raises a toast the engine accepts', async ($, on) => {
  const toasts: { text: string; key?: string; place?: string }[] = []
  on('fs.read', (_, e) => {
    if (e.path !== '/proc/meminfo') throw new Error('ENOENT')
    return { value: 'MemTotal: 1000 kB\nMemAvailable: 50 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n' }
  })
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', (_, e) => { toasts.push(e); return { value: undefined } })
  on('clock.every', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect(toasts.map(t => t.text)).toEqual(['Server RAM is 95% used.'])
})
