import os from 'node:os'
import { execFile } from 'node:child_process'

type CpuSnap = { idle: number; total: number }
let last: CpuSnap | null = null

function snapshot(): CpuSnap {
  let idle = 0
  let total = 0
  for (const cpu of os.cpus()) {
    idle += cpu.times.idle
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq
  }
  return { idle, total }
}

function cpuUsage(): number {
  const now = snapshot()
  if (!last) {
    last = now
    return 0
  }
  const idleDelta = now.idle - last.idle
  const totalDelta = now.total - last.total
  last = now
  if (totalDelta <= 0) return 0
  return Math.min(100, Math.max(0, (1 - idleDelta / totalDelta) * 100))
}

let gpuCache: { at: number; value: GpuInfo } | null = null

interface GpuInfo {
  available: boolean
  name?: string
  util?: number
  memUsed?: number
  memTotal?: number
  temp?: number
  note?: string
}

function readGpu(): Promise<GpuInfo> {
  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu', '--format=csv,noheader,nounits'],
      { timeout: 1600, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout.trim()) {
          resolve({ available: false, note: '未检测到 NVIDIA 显卡' })
          return
        }
        const first = stdout.trim().split(/\r?\n/)[0]
        const [name, util, memUsed, memTotal, temp] = first.split(',').map((s) => s.trim())
        resolve({
          available: true,
          name,
          util: Number(util) || 0,
          memUsed: Number(memUsed) || 0,
          memTotal: Number(memTotal) || 0,
          temp: Number(temp) || 0,
        })
      },
    )
  })
}

export async function systemStats() {
  const now = Date.now()
  if (!gpuCache || now - gpuCache.at > 3000) {
    gpuCache = { at: now, value: await readGpu() }
  }
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const cpus = os.cpus()
  return {
    at: now,
    platform: process.platform,
    uptime: os.uptime(),
    cpu: {
      usage: Math.round(cpuUsage() * 10) / 10,
      cores: cpus.length,
      model: (cpus[0]?.model || 'CPU').replace(/\s+/g, ' ').trim(),
    },
    mem: {
      used: totalMem - freeMem,
      total: totalMem,
      usage: Math.round(((totalMem - freeMem) / totalMem) * 1000) / 10,
    },
    gpu: gpuCache.value,
  }
}
