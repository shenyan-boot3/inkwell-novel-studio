import { useEffect, useState } from 'react'
import type { AtlasCharacter, AtlasPlace } from '../lib/types'
import { Field, Modal } from './ui'

const COLORS = ['#bf5f3c', '#2f6b62', '#a67c2e', '#6b5aa6', '#3f6ba6', '#a6493f', '#6b7a3f']

export type AtlasDraft =
  | { kind: 'place'; value: AtlasPlace; isNew: boolean }
  | { kind: 'character'; value: AtlasCharacter; isNew: boolean }

export function AtlasModal({
  draft,
  onClose,
  onSave,
}: {
  draft: AtlasDraft | null
  onClose: () => void
  onSave: (draft: AtlasDraft) => void
}) {
  const [state, setState] = useState<AtlasDraft | null>(draft)

  useEffect(() => setState(draft), [draft])

  if (!state) return null

  const isPlace = state.kind === 'place'
  const place = state.value as AtlasPlace
  const character = state.value as AtlasCharacter

  return (
    <Modal
      open={!!draft}
      onClose={onClose}
      title={isPlace ? (state.isNew ? '标记新地点' : '编辑地点') : state.isNew ? '新增人物' : '编辑人物'}
      subtitle={isPlace ? '方位会显示在故事地图上，拖滑块就能摆位置。' : '性格底色会写进续写提示，别只写标签，写他遇事会怎么做。'}
      width="max-w-[520px]"
      footer={
        <>
          <button className="btn btn-ghost h-8" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-accent h-8 px-4" onClick={() => onSave(state)}>
            保存
          </button>
        </>
      }
    >
      {isPlace ? (
        <div className="space-y-3">
          <Field label="地名">
            <input
              className="field"
              value={place.name}
              onChange={(e) => setState({ ...state, value: { ...place, name: e.target.value } })}
              placeholder="比如「三号地窖」"
            />
          </Field>
          <Field label="所属区域" hint="大方位，比如「北坡」「城东」">
            <input
              className="field"
              value={place.region}
              onChange={(e) => setState({ ...state, value: { ...place, region: e.target.value } })}
              placeholder="可选"
            />
          </Field>
          <Field label="方位与特征" hint="写清它在哪、离谁多远、有什么标志物">
            <textarea
              rows={3}
              className="field leading-relaxed"
              value={place.note}
              onChange={(e) => setState({ ...state, value: { ...place, note: e.target.value } })}
              placeholder="比如：地窖在屋后三米，入口压着半块水泥板，进去要侧身。"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="地图横向位置" hint={`${place.x}%`}>
              <input
                type="range"
                min={4}
                max={96}
                value={place.x}
                onChange={(e) => setState({ ...state, value: { ...place, x: Number(e.target.value) } })}
                className="w-full"
              />
            </Field>
            <Field label="地图纵向位置" hint={`${place.y}%`}>
              <input
                type="range"
                min={8}
                max={92}
                value={place.y}
                onChange={(e) => setState({ ...state, value: { ...place, y: Number(e.target.value) } })}
                className="w-full"
              />
            </Field>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="姓名">
              <input
                className="field"
                value={character.name}
                onChange={(e) => setState({ ...state, value: { ...character, name: e.target.value } })}
                placeholder="比如「周李果」"
              />
            </Field>
            <Field label="身份 / 定位">
              <input
                className="field"
                value={character.role}
                onChange={(e) => setState({ ...state, value: { ...character, role: e.target.value } })}
                placeholder="主角 / 对手 / 阿灰"
              />
            </Field>
          </div>
          <Field label="性格底色" hint="写行为倾向，不写形容词堆砌">
            <textarea
              rows={4}
              className="field leading-relaxed"
              value={character.traits}
              onChange={(e) => setState({ ...state, value: { ...character, traits: e.target.value } })}
              placeholder="比如：不爱说话，遇事先算电量；嘴上应得快，手上做得慢；怕黑但不承认。"
            />
          </Field>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-soft">标记色</span>
            {COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setState({ ...state, value: { ...character, color: c } })}
                className={`h-5 w-5 rounded-full transition-transform ${
                  character.color === c ? 'scale-110 ring-2 ring-offset-2 ring-offset-surface' : 'opacity-70 hover:opacity-100'
                }`}
                style={{ background: c, boxShadow: character.color === c ? `0 0 0 2px ${c}` : undefined }}
              />
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
