import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'

export interface ProseEditorHandle {
  getText: () => string
  setText: (text: string) => void
  pushStream: (full: string) => void
  clearStream: () => void
  insertAtCursor: (text: string) => void
  getSelectionText: () => string
  replaceSelection: (text: string) => void
  focusEnd: () => void
}

interface Props {
  docId: string
  initialText: string
  readOnly?: boolean
  placeholder?: string
  onChange: (text: string) => void
  onSelectionChange?: (text: string) => void
  fontFamily: string
  fontSize: number
  lineHeight: number
  indent: boolean
  scrollRef?: React.RefObject<HTMLDivElement | null>
}

const FONT_STACK: Record<string, string> = {
  sans: '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif',
  serif: '"Songti SC", "Noto Serif SC", "Source Han Serif SC", "SimSun", serif',
  kai: '"Kaiti SC", "KaiTi", "STKaiti", "Songti SC", serif',
}

/** 纯文本 ↔ 段落节点 */
function renderParagraphs(el: HTMLElement, text: string) {
  el.innerHTML = ''
  const paras = (text || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (!paras.length) {
    el.innerHTML = '<p><br></p>'
    return
  }
  const frag = document.createDocumentFragment()
  for (const p of paras) {
    const node = document.createElement('p')
    node.textContent = p
    frag.appendChild(node)
  }
  el.appendChild(frag)
}

function readText(el: HTMLElement): string {
  const raw = el.innerText || ''
  return raw
    .split('\n')
    .map((l) => l.replace(/\u00a0/g, ' ').replace(/\s+$/g, ''))
    .filter((l) => l.trim().length > 0)
    .join('\n\n')
}

export const ProseEditor = forwardRef<ProseEditorHandle, Props>(function ProseEditor(
  { docId, initialText, readOnly, placeholder, onChange, onSelectionChange, fontFamily, fontSize, lineHeight, indent, scrollRef },
  ref,
) {
  const el = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const lastRange = useRef<Range | null>(null)

  useImperativeHandle(ref, () => ({
    getText: () => (el.current ? readText(el.current) : ''),
    setText: (text: string) => {
      if (!el.current) return
      renderParagraphs(el.current, text)
      el.current.classList.toggle('is-empty', !text.trim())
    },
    pushStream: (full: string) => {
      const root = el.current
      if (!root) return
      root.querySelectorAll('[data-stream="1"]').forEach((n) => n.remove())
      const paras = (full || '')
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
      const frag = document.createDocumentFragment()
      paras.forEach((p, i) => {
        const node = document.createElement('p')
        node.dataset.stream = '1'
        node.textContent = p
        if (i === 0) node.dataset.first = '1'
        frag.appendChild(node)
      })
      root.appendChild(frag)
      root.classList.remove('is-empty')
      const scroller = scrollRef?.current
      if (scroller) scroller.scrollTop = scroller.scrollHeight
    },
    clearStream: () => {
      el.current?.querySelectorAll('[data-stream="1"]').forEach((n) => n.remove())
    },
    insertAtCursor: (text: string) => {
      const root = el.current
      if (!root) return
      root.focus()
      const sel = window.getSelection()
      const range = sel?.rangeCount ? sel.getRangeAt(0) : null
      const inside = range && root.contains(range.commonAncestorContainer)
      const target = inside ? range! : (() => {
        const r = document.createRange()
        r.selectNodeContents(root)
        r.collapse(false)
        return r
      })()
      target.deleteContents()
      const node = document.createTextNode(text)
      target.insertNode(node)
      target.setStartAfter(node)
      target.collapse(true)
      sel?.removeAllRanges()
      sel?.addRange(target)
      onChange(readText(root))
    },
    getSelectionText: () => {
      const sel = window.getSelection()
      if (!sel || !el.current) return ''
      const t = sel.toString().trim()
      return sel.anchorNode && el.current.contains(sel.anchorNode) ? t : ''
    },
    replaceSelection: (text: string) => {
      const root = el.current
      if (!root) return
      const sel = window.getSelection()
      if (!sel?.rangeCount) return
      const range = sel.getRangeAt(0)
      if (!root.contains(range.commonAncestorContainer)) return
      range.deleteContents()
      const node = document.createTextNode(text)
      range.insertNode(node)
      range.setStartAfter(node)
      range.collapse(true)
      sel.removeAllRanges()
      sel.addRange(range)
      onChange(readText(root))
    },
    focusEnd: () => {
      const root = el.current
      if (!root) return
      root.focus()
      const range = document.createRange()
      range.selectNodeContents(root)
      range.collapse(false)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
    },
  }))

  // 切换章节时才重建 DOM，避免打断输入法
  useEffect(() => {
    if (!el.current) return
    renderParagraphs(el.current, initialText)
    el.current.classList.toggle('is-empty', !initialText.trim())
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p')
    } catch {
      /* 老浏览器忽略 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId])

  useEffect(() => {
    const root = el.current
    if (!root) return

    /** 给光标所在的那一段挂一条亮杠，写到哪儿一眼看得见 */
    const markCaretLine = (node: Node | null) => {
      root.querySelectorAll('.is-caret-line').forEach((n) => n.classList.remove('is-caret-line'))
      if (!node) return
      let block: HTMLElement | null = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement
      while (block && block !== root && block.tagName !== 'P' && block.tagName !== 'DIV') {
        block = block.parentElement
      }
      if (block && block !== root) block.classList.add('is-caret-line')
    }

    const onSel = () => {
      const sel = window.getSelection()
      if (!sel || !sel.rangeCount || !el.current) return
      const range = sel.getRangeAt(0)
      if (el.current.contains(range.commonAncestorContainer)) {
        lastRange.current = range.cloneRange()
        markCaretLine(range.startContainer)
        onSelectionChange?.(sel.toString().trim())
      }
    }

    const onFocus = () => {
      const sel = window.getSelection()
      markCaretLine(sel?.rangeCount ? sel.getRangeAt(0).startContainer : null)
    }
    const onBlur = () => markCaretLine(null)

    /**
     * 鼠标还没点下去，也要让人看见自己停在哪个段落。
     * 移过去就点亮那一行，移开就撤 —— 不用先点一下才知道笔落在哪儿。
     */
    const hoverEl: { current: HTMLElement | null } = { current: null }
    const clearHover = () => {
      if (hoverEl.current) {
        hoverEl.current.classList.remove('is-hover-line')
        hoverEl.current = null
      }
    }
    const onMove = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      if (!t) return
      let block: HTMLElement | null = t
      while (block && block !== root && block.tagName !== 'P') block = block.parentElement
      if (block === root) block = null
      if (block === hoverEl.current) return
      clearHover()
      if (block) {
        block.classList.add('is-hover-line')
        hoverEl.current = block
      }
    }

    document.addEventListener('selectionchange', onSel)
    root.addEventListener('mouseover', onMove)
    root.addEventListener('mousemove', onMove)
    root.addEventListener('mouseleave', clearHover)
    root.addEventListener('focus', onFocus)
    root.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('selectionchange', onSel)
      root.removeEventListener('mouseover', onMove)
      root.removeEventListener('mousemove', onMove)
      root.removeEventListener('mouseleave', clearHover)
      root.removeEventListener('focus', onFocus)
      root.removeEventListener('blur', onBlur)
      clearHover()
    }
  }, [onSelectionChange])

  return (
    <div
      ref={el}
      className="prose-page is-empty"
      data-placeholder={placeholder}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      spellCheck={false}
      style={{
        fontFamily: FONT_STACK[fontFamily] ?? FONT_STACK.sans,
        fontSize: `${fontSize}px`,
        lineHeight,
        ['--prose-size' as string]: `${fontSize}px`,
        ['--prose-leading' as string]: String(lineHeight),
        ['--prose-indent' as string]: indent ? '2em' : '0em',
      }}
      onCompositionStart={() => {
        composing.current = true
      }}
      onCompositionEnd={() => {
        composing.current = false
        if (el.current) onChange(readText(el.current))
      }}
      onInput={() => {
        if (!el.current) return
        const empty = !readText(el.current).trim()
        el.current.classList.toggle('is-empty', empty)
        if (!composing.current) onChange(readText(el.current))
      }}
      onPaste={(e) => {
        e.preventDefault()
        const text = e.clipboardData.getData('text/plain')
        const blocks = text.split(/\n+/).filter((p) => p.trim())
        document.execCommand('insertText', false, blocks.join('\n\n') || text)
        if (el.current) onChange(readText(el.current))
      }}
    />
  )
})
