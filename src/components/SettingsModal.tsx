import { useEffect, useState } from 'react'
import { Check, Loader2, PlugZap, X } from 'lucide-react'
import { api } from '../lib/api'
import { useStore } from '../lib/store'
import { Field, Modal, Toggle } from './ui'

const PRESETS = [
  {
    id: 'deepseek',
    name: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    note: 'platform.deepseek.com 申请 Key',
  },
  {
    id: 'dsh',
    name: 'DeepSeek Harness 网关',
    baseUrl: 'http://127.0.0.1:55460/v1',
    model: 'deepseek-chat',
    note: '本地 harness 的 OpenAI 兼容端口，按实际端口改',
  },
  {
    id: 'relay',
    name: '中转站 / one-api',
    baseUrl: 'http://127.0.0.1:3065/v1',
    model: 'auto',
    note: '填你的中转地址，再拉一次模型列表选一个',
  },
  {
    id: 'custom',
    name: '自定义（OpenAI 兼容）',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:14b',
    note: 'Ollama / vLLM / one-api / LM Studio 都行',
  },
] as const

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const model = useStore((s) => s.model)
  const setModel = useStore((s) => s.setModel)
  const ui = useStore((s) => s.ui)
  const setUi = useStore((s) => s.setUi)
  const meta = useStore((s) => s.meta)
  const patchMeta = useStore((s) => s.patchMeta)
  const notify = useStore((s) => s.notify)

  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [proxy, setProxy] = useState<string | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [modelFilter, setModelFilter] = useState('')
  const [pulling, setPulling] = useState(false)
  const [showModels, setShowModels] = useState(false)

  const pullModels = async () => {
    setPulling(true)
    setModelFilter('')
    try {
      const res = await api.ping(model)
      if (res.ok && res.models?.length) {
        setModels(res.models)
        setShowModels(true)
        setTestResult({ ok: true, text: `拉到 ${res.models.length} 个模型，点一个填进「模型名」` })
      } else {
        setShowModels(false)
        setTestResult({ ok: false, text: res.error || '这个网关不返回模型列表，直接手填模型名' })
      }
    } catch (err) {
      setShowModels(false)
      setTestResult({ ok: false, text: (err as Error).message })
    } finally {
      setPulling(false)
    }
  }

  const shownModels = modelFilter.trim()
    ? models.filter((m) => m.toLowerCase().includes(modelFilter.trim().toLowerCase()))
    : models

  useEffect(() => {
    if (!open) return
    api
      .net()
      .then((r) => setProxy(r.proxy))
      .catch(() => setProxy(null))
    setShowModels(false)
    setModelFilter('')
  }, [open])

  const test = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await api.ping(model)
      if (res.ok && res.models?.length) setModels(res.models)
      setTestResult({
        ok: res.ok,
        text: res.ok
          ? `连接成功 · ${res.latency}ms${res.models?.length ? ` · 可用模型 ${res.models.length} 个` : ''}`
          : res.error || '连接失败',
      })
    } catch (err) {
      setTestResult({ ok: false, text: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  const s = meta?.settings

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="设置"
      subtitle="模型接入、排版偏好与文件位置。Key 只存在这台机器的浏览器里。"
      width="max-w-[720px]"
      footer={
        <>
          <span className="mr-auto text-[11px] text-muted">
            正文目录：{meta?.settings.textDir || '正文'}
          </span>
          <button className="btn btn-accent h-8 px-4" onClick={onClose}>
            完成
          </button>
        </>
      }
    >
      <div className="space-y-6">
        {/* 模型 */}
        <section className="space-y-3">
          <h3 className="cap">模型接入</h3>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => {
              const active = model.provider === p.id
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    setModel({ provider: p.id as any, baseUrl: p.baseUrl, model: p.model })
                    setTestResult(null)
                  }}
                  className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    active ? 'border-accent/60 bg-accent-soft/50' : 'border-line bg-surface hover:border-accent/30'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[12px] font-medium text-ink">
                    {active && <Check size={11} className="text-accent" />}
                    {p.name}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-muted">{p.note}</div>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Base URL" hint="以 /v1 结尾">
              <input
                className="field font-mono text-[12px]"
                value={model.baseUrl}
                onChange={(e) => setModel({ baseUrl: e.target.value })}
                spellCheck={false}
              />
            </Field>
            <Field label="模型名" hint="不确定就点「拉取」">
              <div className="flex gap-1.5">
                <input
                  className="field font-mono text-[12px]"
                  value={model.model}
                  onChange={(e) => setModel({ model: e.target.value })}
                  spellCheck={false}
                />
                <button
                  className="btn btn-line h-8 shrink-0 px-2 text-[11.5px]"
                  onClick={pullModels}
                  disabled={pulling}
                  title="向这个地址要一次 /models，列出所有可用模型"
                >
                  {pulling ? <Loader2 size={12} className="animate-spin" /> : '拉取'}
                </button>
              </div>
            </Field>
          </div>

          {showModels && (
            <div className="rounded-lg border border-line bg-surface">
              <div className="flex items-center gap-2 border-b border-line/70 px-2 py-1.5">
                <input
                  className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink outline-none placeholder:text-muted/70"
                  placeholder={`筛选（共 ${models.length} 个）…`}
                  value={modelFilter}
                  onChange={(e) => setModelFilter(e.target.value)}
                  spellCheck={false}
                />
                <button className="btn-icon h-5 w-5" onClick={() => setShowModels(false)} title="收起">
                  <X size={11} />
                </button>
              </div>
              <div className="scroll-thin max-h-44 overflow-y-auto p-1">
                {shownModels.length === 0 && (
                  <div className="px-2 py-3 text-center text-[11px] text-muted">没有匹配的模型</div>
                )}
                {shownModels.map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setModel({ model: m })
                      setShowModels(false)
                      setTestResult(null)
                    }}
                    className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left font-mono text-[11.5px] transition-colors hover:bg-panel ${
                      m === model.model ? 'text-accent' : 'text-soft'
                    }`}
                  >
                    {m === model.model && <Check size={10} />}
                    <span className="truncate">{m}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Field label="API Key" hint="仅保存在本机 localStorage">
            <input
              className="field font-mono text-[12px]"
              type="password"
              value={model.apiKey}
              onChange={(e) => setModel({ apiKey: e.target.value })}
              placeholder="sk-…"
              spellCheck={false}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="温度" hint={`${model.temperature.toFixed(2)}`}>
              <input
                type="range"
                min={0.2}
                max={1.4}
                step={0.02}
                value={model.temperature}
                onChange={(e) => setModel({ temperature: Number(e.target.value) })}
                className="w-full"
              />
            </Field>
            <Field label="单次最大输出" hint="tokens">
              <input
                type="number"
                className="field font-mono text-[12px]"
                value={model.maxTokens}
                min={256}
                max={32000}
                step={256}
                onChange={(e) => setModel({ maxTokens: Number(e.target.value) })}
              />
            </Field>
          </div>

          <div className="flex items-center gap-2">
            <button className="btn btn-line h-8" onClick={test} disabled={testing}>
              {testing ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} />}
              测试连接
            </button>
            {testResult && (
              <span
                className={`flex items-center gap-1 text-[11.5px] ${testResult.ok ? 'text-jade' : 'text-accent'}`}
              >
                {testResult.ok ? <Check size={11} /> : <X size={11} />}
                {testResult.text}
              </span>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-muted">
            {proxy
              ? `出网走本机代理 ${proxy} —— GitHub 拉取与模型请求都经过它，127.0.0.1 与局域网地址直连。`
              : '直连出网，没有检测到代理。要改出网方式，设 HTTPS_PROXY 环境变量或系统代理后重启。'}
          </p>
        </section>

        <div className="h-px bg-line" />

        {/* 排版 */}
        <section className="space-y-3">
          <h3 className="cap">正文排版</h3>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['sans', '黑体', '现代、清晰，像阅读 App'],
                ['serif', '宋体', '纸书质感，长文耐看'],
                ['kai', '楷体', '手稿气息，适合改稿'],
              ] as const
            ).map(([key, label, desc]) => (
              <button
                key={key}
                onClick={() => setUi({ fontFamily: key })}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  ui.fontFamily === key ? 'border-accent/60 bg-accent-soft/50' : 'border-line hover:border-accent/30'
                }`}
              >
                <div
                  className="text-[13px] text-ink"
                  style={{
                    fontFamily:
                      key === 'serif'
                        ? '"Songti SC","SimSun",serif'
                        : key === 'kai'
                          ? '"KaiTi","STKaiti",serif'
                          : 'inherit',
                  }}
                >
                  {label}
                </div>
                <div className="mt-0.5 text-[10px] text-muted">{desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Field label="字号" hint={`${ui.fontSize}px`}>
              <input
                type="range"
                min={15}
                max={26}
                step={1}
                value={ui.fontSize}
                onChange={(e) => setUi({ fontSize: Number(e.target.value) })}
                className="w-full"
              />
            </Field>
            <Field label="行距" hint={`${ui.lineHeight}x`}>
              <input
                type="range"
                min={1.6}
                max={2.6}
                step={0.05}
                value={ui.lineHeight}
                onChange={(e) => setUi({ lineHeight: Number(e.target.value) })}
                className="w-full"
              />
            </Field>
            <div className="flex items-end pb-1">
              <Toggle checked={ui.indent} onChange={(v) => setUi({ indent: v })} label="首行缩进" />
            </div>
          </div>
        </section>

        <div className="h-px bg-line" />

        {/* 作品与文件 */}
        <section className="space-y-3">
          <h3 className="cap">作品与文件</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="书名">
              <input
                className="field"
                value={meta?.title ?? ''}
                onChange={(e) => patchMeta({ title: e.target.value })}
              />
            </Field>
            <Field label="副标题">
              <input
                className="field"
                value={meta?.subtitle ?? ''}
                onChange={(e) => patchMeta({ subtitle: e.target.value })}
                placeholder="可选"
              />
            </Field>
          </div>
          <Field label="作品主旨" hint="会进入每一次续写的系统提示">
            <textarea
              className="field min-h-[64px] leading-relaxed"
              value={meta?.premise ?? ''}
              onChange={(e) => patchMeta({ premise: e.target.value })}
              placeholder="一句话说清这本书围绕什么写：主角要什么、被什么挡住、代价是什么。"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="全书目标字数" hint="左栏与框架面板按它算进度">
              <input
                type="number"
                min={0}
                step={1000}
                className="field readout"
                value={s?.targetWords ?? 0}
                onChange={(e) => s && patchMeta({ settings: { ...s, targetWords: Math.max(0, Number(e.target.value) || 0) } })}
              />
            </Field>
            <Field label="每章目标字数" hint="续写默认按这个长度铺">
              <input
                type="number"
                min={200}
                step={100}
                className="field readout"
                value={s?.wordsPerChapter ?? 3000}
                onChange={(e) =>
                  s && patchMeta({ settings: { ...s, wordsPerChapter: Math.max(200, Number(e.target.value) || 200) } })
                }
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="正文目录" hint="相对仓库根目录或绝对路径">
              <input
                className="field font-mono text-[12px]"
                value={meta?.settings.textDir ?? '正文'}
                onChange={(e) => s && patchMeta({ settings: { ...s, textDir: e.target.value } })}
              />
            </Field>
            <Field label="草稿自动保存" hint={`${s?.autoSaveMs ?? 1200}ms`}>
              <input
                type="range"
                min={400}
                max={4000}
                step={200}
                value={s?.autoSaveMs ?? 1200}
                onChange={(e) => s && patchMeta({ settings: { ...s, autoSaveMs: Number(e.target.value) } })}
                className="w-full"
              />
            </Field>
          </div>
        </section>

        <div className="rounded-lg border border-line bg-panel/50 p-3 text-[11px] leading-relaxed text-muted">
          数据都在这台机器上：每本书一个目录 <code className="readout">data/projects/&lt;id&gt;/</code>（草稿在{' '}
          <code className="readout">chapters/</code>，设定在 <code className="readout">project.json</code>），书架索引在{' '}
          <code className="readout">data/workspace.json</code>。点「保存到正文」才写出到{' '}
          <code className="readout">{meta?.settings.textDir || '正文'}\</code>。API Key 只存在浏览器 localStorage，不落盘、不进仓库。
        </div>

        <div className="flex items-center justify-between rounded-lg border border-dashed border-line px-3 py-2">
          <div>
            <div className="text-[12px] font-medium text-soft">示例项目</div>
            <div className="text-[10.5px] text-muted">把《雾港手记》三章样本载入当前这本书，看看成品长什么样（会覆盖当前数据）</div>
          </div>
          <button
            className="btn btn-line h-7 text-[11.5px]"
            onClick={async () => {
              if (!window.confirm('载入示例会覆盖当前项目数据，确定继续？')) return
              try {
                await api.demo()
                window.location.reload()
              } catch (err) {
                notify((err as Error).message, 'err')
              }
            }}
          >
            载入示例
          </button>
        </div>
      </div>
    </Modal>
  )
}
