import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { PersonSchedule, PersonScheduleLegend } from './PersonSchedule'
import type { SchedulePerson } from './PersonSchedule'
import { openSpotsByDayThisWeek, peopleThisWeek, personDaysThisWeek } from '../data/demo'

const meta = {
  title: 'Components/PersonSchedule',
  component: PersonSchedule,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { days: personDaysThisWeek, people: peopleThisWeek, openSpots: openSpotsByDayThisWeek, budget: 300 },
  render: (args) => (
    <>
      <PersonSchedule {...args} />
      <PersonScheduleLegend className="mt-3" />
    </>
  ),
} satisfies Meta<typeof PersonSchedule>
export default meta
type Story = StoryObj<typeof meta>

/** One row per person, sorted by name. Chips show that day's role; blank days show Unavailable or Time off. */
export const ByName: Story = {}

/** Privilege order, as the app builds it: privilege level rank (highest first), then A–Z. A divider shows where the group changes. */
const RANK = ['Supervisor', 'Shift lead', 'Key holder']
const rank = (p: SchedulePerson) => (p.privilege ? RANK.indexOf(p.privilege) : RANK.length)
const byPrivilege: SchedulePerson[] = [...peopleThisWeek]
  .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
  .map((p) => ({ ...p, group: p.privilege ?? 'Staff' }))
export const ByPrivilegeLevel: Story = { args: { people: byPrivilege } }

/** The "Open spots" row collapses to a one-line summary and expands again. Controlled here to show the callback. */
export const OpenSpotsToggle: Story = {
  render: function Render(args) {
    const [open, setOpen] = useState(false)
    return (
      <>
        <PersonSchedule {...args} openExpanded={open} onOpenExpandedChange={setOpen} />
        <p className="m-0 mt-2 text-caption font-normal text-ink-subtle">Open spots row: {open ? 'expanded' : 'collapsed'}.</p>
      </>
    )
  },
}

/** Click handlers: a chip (offer a suggestion or open the shift), an open spot, or a blank day ("Add shift for …"). */
export const Interactive: Story = {
  render: function Render(args) {
    const [said, setSaid] = useState('Click a chip, an open spot, or the + on a blank day.')
    const name = (i: number) => args.people[i]?.name
    const day = (i: number) => args.days[i]?.label
    return (
      <>
        <PersonSchedule
          {...args}
          onShiftClick={(p, d) => setSaid(`Shift: ${name(p)} on ${day(d)}`)}
          onOpenClick={(d) => setSaid(`Open spot on ${day(d)}`)}
          onEmptyClick={(p, d) => setSaid(`Add shift for ${name(p)} on ${day(d)}`)}
        />
        <p role="status" className="m-0 mt-2 text-small text-ink-muted">{said}</p>
      </>
    )
  },
}
