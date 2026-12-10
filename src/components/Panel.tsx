import { ChevronDown, ChevronUp, Maximize2, Minimize2 } from 'lucide-react'
import type { ReactNode } from 'react'

export interface PanelTab {
  key: string
  label: string
}

/**
 * 标签式面板：头部是一条「书签」，点一下折叠，下面的面板像挤水一样占满剩余高度。
 * 折叠后只留这条书签，其余面板自动分配空间。
 *
 * 另外每个面板都能「弹到中间」：点右上角 ⤢（或双击头部）就把整块面板变成居中大窗，
 * 写要领、翻记忆、看地图都够大；再点一下收回，Esc 也能关。
 * 弹出时只是换容器样式，DOM 不重建，所以输入框里的草稿不会丢。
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
  popped = false,
  onPopout,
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
  /** 是否已弹成居中大窗 */
  popped?: boolean
  /** 弹窗开关；不传就不显示放大按钮 */
  onPopout?: () => void
  children: ReactNode
}) {
  const open = popped || !collapsed

  return (
    <section
      data-panel={id}
      data-popped={popped ? 'true' : undefined}
      className={
        popped
          ? 'fixed inset-0 z-[55] flex items-center justify-center p-4 sm:p-6'
          : 'card flex min-h-0 flex-col overflow-hidden'
      }
      style={popped ? undefined : { flex: collapsed ? '0 0 auto' : flex }}
    >
      {popped && <div className="overlay absolute inset-0" onClick={onPopout} />}

      {/* 平时 display:contents 让头部和正文照旧参与外层的 flex；
          弹出时它变成那张大窗的卡片。同一棵树，输入状态不会丢。 */}
      <div
        className={
          popped
            ? 'relative flex h-[88vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-float'
            : 'contents'
        }
      >
        <div
          onDoubleClick={() => onPopout?.()}
          className={`flex shrink-0 items-center gap-1 px-2.5 transition-colors ${
            popped ? 'h-11 border-b border-line' : collapsed ? 'h-9 bg-panel/40' : 'h-9'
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
              {!popped && (
                <span className="shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100">
                  {collapsed ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
                </span>
              )}
            </button>
          )}

          {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}

          {onPopout && (
            <button
              className="btn-icon h-6 w-6"
              onClick={onPopout}
              title={popped ? '收回面板（Esc）' : '弹到中间，放大着用'}
            >
              {popped ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>
          )}

          {tabs && !popped && (
            <button className="btn-icon h-6 w-6" onClick={onToggle} title={collapsed ? '展开' : '收起'}>
              {collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
            </button>
          )}
        </div>

        {/* 折叠时不卸载，保住输入内容与请求结果 */}
        <div className={open ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <div className="h-px shrink-0 bg-line/60" />
          {children}
        </div>
      </div>
    </section>
  )
}
