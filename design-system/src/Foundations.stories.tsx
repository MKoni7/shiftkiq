import type { Meta, StoryObj } from '@storybook/react'
import tokens from './tokens.json'

const meta: Meta = { title: 'Foundations', parameters: { layout: 'padded' } }
export default meta
type Story = StoryObj

type ColorToken = { name: string; value: string | Record<string, string>; usage: string }
const colorTokens = tokens.color.tokens as ColorToken[]
const show = (t: ColorToken) => !t.name.startsWith('brand-') && !t.name.startsWith('slate-')

/** Semantic colours. Switch the theme in the toolbar to see dark values. */
export const Colors: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {colorTokens.filter(show).map((t) => (
        <div key={t.name} className="flex gap-3 rounded-lg border border-border bg-surface p-3">
          <span className="h-12 w-12 shrink-0 rounded-md border border-border" style={{ background: `var(--${t.name})` }} />
          <div className="min-w-0">
            <code className="font-mono text-small font-medium">{t.name}</code>
            <p className="m-0 mt-0.5 text-caption font-normal text-ink-muted">{t.usage}</p>
          </div>
        </div>
      ))}
    </div>
  ),
}

/** Type styles from tokens.json, available as Tailwind text-* utilities (text-page-title, text-body…). */
export const Typography: Story = {
  render: () => (
    <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
      {tokens.type.groups.flatMap((g) => g.styles).map((s) => (
        <div key={s.name} className="grid grid-cols-[160px_1fr] items-baseline gap-6 px-5 py-4">
          <div>
            <code className="font-mono text-small font-medium">text-{s.name}</code>
            <p className="m-0 text-caption font-normal text-ink-subtle">{s.fontSize} / {s.lineHeight} · {s.fontWeight}</p>
          </div>
          <div>
            <p className={`m-0 text-${s.name} ${'family' in s && s.family === 'mono' ? 'font-mono' : ''} ${s.name === 'overline' ? 'uppercase' : ''}`}>{s.sample}</p>
            <p className="m-0 mt-1 text-caption font-normal text-ink-subtle">{s.usage}</p>
          </div>
        </div>
      ))}
    </div>
  ),
}

/** Radii, shadows and spacing. */
export const ShapeAndSpace: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap gap-6">
        {tokens.radius.tokens.filter((r) => r.name !== 'radius-full').map((r) => (
          <div key={r.name} className="flex flex-col items-center gap-2">
            <span className="h-16 w-24 border border-border-strong bg-primary-soft" style={{ borderRadius: r.value }} />
            <code className="font-mono text-caption">{r.name} · {r.value}</code>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-6">
        {tokens.shadow.tokens.map((s) => (
          <div key={s.name} className="flex flex-col items-center gap-2">
            <span className="h-16 w-28 rounded-lg bg-surface" style={{ boxShadow: `var(--${s.name})` }} />
            <code className="font-mono text-caption">{s.name}</code>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {tokens.spacing.tokens.map((s) => (
          <div key={s.name} className="flex items-center gap-3">
            <code className="w-24 font-mono text-caption">{s.name}</code>
            <span className="h-3 rounded-sm bg-primary" style={{ width: s.value }} />
            <span className="text-caption font-normal text-ink-subtle">{s.value} · {s.usage}</span>
          </div>
        ))}
      </div>
    </div>
  ),
}
