import { execFile, spawn } from 'node:child_process'
import { existsSync, rmSync, rmdirSync } from 'node:fs'
import { mkdtemp, open, readFile, readlink } from 'node:fs/promises'
import { createConnection, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, normalize } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

const execute = promisify(execFile)

const nativeOptions = { encoding: 'utf8', windowsHide: true, timeout: 15000, maxBuffer: 4194304 }
let windowsTool

// Build once per CLI invocation. Do not trust a cached executable in the project directory.
async function buildWindowsTool() {
  const compiler = ['Framework64', 'Framework']
    .map((dir) => join(process.env.SystemRoot, 'Microsoft.NET', dir, 'v4.0.30319', 'csc.exe'))
    .find(existsSync)
  if (!compiler) throw new Error('缺少 Windows 自带的 .NET Framework 4.x 编译器。')
  const directory = await mkdtemp(join(tmpdir(), 'trees-demo-'))
  const file = join(directory, 'WindowsProcess.exe')
  process.once('exit', () => {
    try {
      rmSync(file, { force: true })
      rmdirSync(directory)
    } catch {
      // An antivirus scanner may still have the temporary file open.
    }
  })
  try {
    await execute(
      compiler,
      [
        '/nologo',
        '/target:exe',
        '/r:System.Management.dll',
        '/r:System.Web.Extensions.dll',
        '/out:' + file,
        fileURLToPath(new URL('./WindowsProcess.cs', import.meta.url)),
      ],
      nativeOptions,
    )
  } catch (cause) {
    throw new Error('无法编译 Windows 进程检查工具，请检查 .NET Framework 和临时目录。', { cause })
  }
  return file
}

async function windowsProcess(pid, expected) {
  windowsTool ??= buildWindowsTool()
  const executable = await windowsTool
  const args = [String(pid)]
  if (expected) args.push(Buffer.from(JSON.stringify(expected)).toString('base64'))
  try {
    const { stdout } = await execute(executable, args, nativeOptions)
    return JSON.parse(stdout)
  } catch (cause) {
    throw new Error('无法核验 Windows 进程身份；未停止任何未经核验的进程。', { cause })
  }
}

export async function readProcess(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) throw new Error('无效的进程编号。')
  if (process.platform === 'win32') return windowsProcess(pid)
  try {
    const [status, boot, executable, args] = await Promise.all([
      readFile(`/proc/${pid}/stat`, 'utf8'),
      readFile('/proc/sys/kernel/random/boot_id', 'utf8'),
      readlink(`/proc/${pid}/exe`),
      readFile(`/proc/${pid}/cmdline`, 'utf8'),
    ])
    return {
      pid,
      startedAt: `${boot.trim()}:${status.slice(status.lastIndexOf(')') + 2).split(' ')[19]}`,
      executable,
      commandLine: args.replace(/\0/g, ' ').trim(),
    }
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ESRCH') return null
    throw new Error('无法核验进程身份。', { cause: error })
  }
}

function normalizedExecutable(path, platform) {
  if (typeof path !== 'string') return ''
  const value = normalize(path)
  return platform === 'win32' ? value.toLowerCase() : value
}

export function ownsProcess(record, actual, expected, platform = process.platform) {
  if (!record || !actual || !expected || !/^[a-f0-9-]{36}$/.test(record.runId ?? '')) return false
  const executable = normalizedExecutable(expected.executable, platform)
  const marker =
    expected.kind === 'server'
      ? `--spring.application.name=trees-x-demo-${record.runId}`
      : `--run-id=${record.runId}`
  return (
    record.kind === expected.kind &&
    record.pid === actual.pid &&
    record.startedAt === actual.startedAt &&
    normalizedExecutable(record.executable, platform) === executable &&
    normalizedExecutable(actual.executable, platform) === executable &&
    typeof actual.commandLine === 'string' &&
    record.commandLine === actual.commandLine &&
    actual.commandLine.includes(marker) &&
    actual.commandLine.includes(expected.script)
  )
}

export async function portAvailable(host, port) {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') resolve(false)
      else reject(error)
    })
    server.listen({ host, port, exclusive: true }, () => server.close(() => resolve(true)))
  })
}

export async function tcpReachable(host, port) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port })
    const finish = (reachable) => {
      socket.destroy()
      resolve(reachable)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
    socket.setTimeout(2000, () => finish(false))
  })
}

export async function listeningPids(port) {
  if (process.platform !== 'win32') return []
  const { stdout } = await execute(
    join(process.env.SystemRoot, 'System32', 'netstat.exe'),
    ['-ano'],
    nativeOptions,
  )
  const pids = new Set()
  // Windows uses an unspecified peer with port 0 for TCP listeners, in all locales.
  for (const line of stdout.split(/\r?\n/)) {
    const [protocol, local, peer, , pid] = line.trim().split(/\s+/)
    if (
      protocol === 'TCP' &&
      local?.endsWith(':' + port) &&
      (peer === '0.0.0.0:0' || peer === '[::]:0') &&
      Number(pid) > 0
    )
      pids.add(Number(pid))
  }
  return [...pids]
}

export async function spawnOwned({ executable, args, cwd, env, logPath, kind, runId, signal }) {
  if (signal?.aborted) throw new Error('演示启动已取消。')
  const log = await open(logPath, 'a')
  let child
  try {
    child = spawn(executable, args, {
      cwd,
      env,
      stdio: ['ignore', log.fd, log.fd],
      detached: true,
      windowsHide: true,
    })
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve)
      child.once('error', () => reject(new Error(`无法启动 ${kind} 进程。`)))
    })
    // Keep the owned ChildProcess handle until its OS identity has been captured.
    for (let attempt = 0; attempt < 30; attempt++) {
      const actual = await readProcess(child.pid)
      if (actual?.executable && actual.commandLine) {
        child.unref()
        return { kind, runId, ...actual }
      }
      if (child.exitCode !== null || signal?.aborted) break
      await delay(100)
    }
    throw new Error(`无法登记 ${kind} 进程身份。`)
  } catch (error) {
    // Only this newly spawned process is cleaned up through its original handle.
    if (child?.pid && child.exitCode === null) child.kill()
    throw error
  } finally {
    await log.close()
  }
}

export async function stopOwned(record, expected) {
  const actual = await readProcess(record.pid)
  if (!actual) return 'exited'
  if (!ownsProcess(record, actual, expected)) return 'foreign'
  if (process.platform === 'win32') return (await windowsProcess(record.pid, actual)) ?? 'exited'
  process.kill(record.pid, 'SIGTERM')
  for (let attempt = 0; attempt < 50; attempt++) {
    const current = await readProcess(record.pid)
    if (!current) return 'stopped'
    if (!ownsProcess(record, current, expected)) return 'foreign'
    await delay(100)
  }
  if (ownsProcess(record, await readProcess(record.pid), expected))
    process.kill(record.pid, 'SIGKILL')
  return 'stopped'
}
