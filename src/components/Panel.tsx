import { ChevronDown, ChevronUp } from 'lucide-react'
import type { ReactNode } from 'react'

export interface PanelTab {
  key: string
  label: string
}

/**
 * 标签式面板：头部是一条「书签」，点一下折叠，下面的面板像挤水一样占满剩余高度。
 * 折叠后只留这条书签，其余面板自动分配空间。
 */
export function Panel({
  id,
  label,
  badge,
  actions,
  tabs,
  activeTab,
  onTabChange,
  collapsed,
  onToggle,
  flex = '1 1 0%',
  children,
}: {
  id: string
  label: string
  badge?: ReactNode
  actions?: ReactNode
  tabs?: PanelTab[]
  activeTab?: string
  onTabChange?: (key: string) => void
  collapsed: boolean
  onToggle: () => void
  /** 展开时的 flex 简写：'1 1 0%' 等分 / '0 0 186px' 固定 / '0 0 34%' */
  flex?: string
  children: ReactNode
}) {
  return (
    <section
      data-panel={id}
      className="card flex min-h-0 flex-col overflow-hidden"
      style={{ flex: collapsed ? '0 0 auto' : flex }}
    >
      <div
        className={`flex h-9 shrink-0 items-center gap-1 px-2.5 transition-colors ${
          collapsed ? 'bg-panel/40' : ''
        }`}
      >
        {tabs ? (
          <div className="flex flex-1 items-center gap-0.5">
            {tabs.map((t) => {
              const active = t.key === activeTab
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    onTabChange?.(t.key)
                    if (collapsed) onToggle()
                  }}
                  className={`rounded-md px-2 py-1 text-[11.5px] transition-colors ${
                    active
                      ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--c-line)]'
                      : 'text-muted hover:bg-panel hover:text-soft'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        ) : (
          <button onClick={onToggle} className="group flex min-w-0 flex-1 items-center gap-1.5 text-left">
            <span className="cap truncate">{label}</span>
            {badge !== undefined && <span className="shrink-0">{badge}</span>}
            <span className="shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100">
              {collapsed ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
            </span>
          </button>
        )}

        {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}

        {tabs && (
          <button className="btn-icon h-6 w-6" onClick={onToggle} title={collapsed ? '展开' : '收起'}>
            {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
        )}
      </div>

      {/* 折叠时不卸载，保住输入内容与请求结果 */}
      <div className={collapsed ? 'hidden' : 'flex min-h-0 flex-1 flex-col'}>
        <div className="h-px shrink-0 bg-line/60" />
        {children}
      </div>
    </section>
  )
}
