/**
 * Fictional demo data for stories (a restaurant, "Main St"). Consistent across screens so hours and
 * rule reasons add up. In the app these come from the API — see IMPLEMENTATION.md for the mapping.
 */
import type { AssistantPreview } from '../components/AssistantPanel'
import type { HoursRow } from '../components/HoursList'
import type { PersonDay, PersonScheduleDay, PersonShift, SchedulePerson } from '../components/PersonSchedule'
import type { CalendarDay, CalendarWorker } from '../components/ScheduleCalendar'
import type { ShiftTemplateRange } from '../lib/templates'

// ─── Shift templates (set by the owner in Shift templates). Back to back, never overlapping. ───
export const weekdayTemplates: ShiftTemplateRange[] = [
  { id: 'opening', name: 'Opening', start: 6, end: 14 },
  { id: 'mid', name: 'Mid', start: 14, end: 20 },
  { id: 'close', name: 'Close', start: 20, end: 24 },
]
export const weekendTemplates: ShiftTemplateRange[] = [
  { id: 'brunch', name: 'Brunch', start: 8, end: 15 },
  { id: 'afternoon', name: 'Afternoon', start: 15, end: 20 },
  { id: 'close-we', name: 'Close', start: 20, end: 24 },
]

const ROLE: Record<string, [string, string]> = {
  lead: ['Shift lead', 'indigo'], prep: ['Prep', 'lime'], cash: ['Cashier', 'teal'], grill: ['Grill', 'amber'], dish: ['Dish', 'sky'],
}
/** 'role|Name|state' → CalendarWorker */
function w(spec: string): CalendarWorker {
  const [r, name, state] = spec.split('|')
  const [role, color] = ROLE[r!]!
  return { role, roleColor: color, name: name || undefined, state: (state || 'assigned') as CalendarWorker['state'] }
}
function week(dates: number[], specs: string[][][], opts: { today?: number; holiday?: number } = {}): CalendarDay[] {
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  return labels.map((label, i) => {
    const tpl = i >= 5 ? weekendTemplates : weekdayTemplates
    return {
      label, date: dates[i]!, isToday: opts.today === i,
      blocks: tpl.map((template, k) => ({ template, workers: specs[i]![k]!.map(w) })),
    }
  })
}

/** Week of Oct 5 (published). Today is Wed; now = 8.9 (8:54 AM). 49 spots, 5 open, 274 of 300 budgeted h. */
export const calendarThisWeek: CalendarDay[] = week([5, 6, 7, 8, 9, 10, 11], [
  [['lead|Tom B.', 'prep|Owen C.', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Marcus P.'], ['grill|Dev R.', 'dish|Leo F.']],
  [['lead|Tom B.', 'prep|Owen C.', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Jordan L.'], ['grill|Dev R.', 'dish|Sam N.']],
  [['lead|Lena O.', 'prep|Mia T.', 'cash|Kai W.'], ['grill|Sarah L.', 'cash|Jordan L.|callout', 'cash|Ana K.|cover'], ['grill|Dev R.', 'dish|Leo F.']],
  [['lead|Lena O.', 'prep|Owen C.', 'cash|Kai W.'], ['grill|Dev R.', 'cash|Ana K.'], ['grill|Priya S.', 'dish|Sam N.']],
  [['lead|Tom B.', 'prep|Mia T.', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Jordan L.'], ['grill|Priya S.', 'dish||open']],
  [['lead|Lena O.', 'prep|Mia T.', 'cash|Kai W.'], ['grill|Priya S.', 'cash||open'], ['grill||open', 'dish|Sam N.']],
  [['lead|Tom B.', 'prep||open', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Marcus P.'], ['grill||open', 'dish|Leo F.']],
], { today: 2 })

/** Draft for Oct 12 (Fair hours): 45 of 49 filled, 4 open, 9 changes from last week marked proposed. Mon is Thanksgiving. */
export const calendarNextWeekDraft: CalendarDay[] = week([12, 13, 14, 15, 16, 17, 18], [
  [['lead|Lena O.|proposed', 'prep|Owen C.', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Marcus P.'], ['grill|Dev R.', 'dish|Leo F.']],
  [['lead|Tom B.', 'prep|Mia T.|proposed', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Jordan L.'], ['grill|Dev R.', 'dish|Sam N.']],
  [['lead|Tom B.|proposed', 'prep|Mia T.', 'cash|Kai W.'], ['grill|Dev R.|proposed', 'cash|Jordan L.'], ['grill|Priya S.', 'dish|Leo F.']],
  [['lead|Lena O.', 'prep|Owen C.', 'cash|Kai W.'], ['grill|Dev R.', 'cash|Ana K.'], ['grill|Priya S.', 'dish|Sam N.']],
  [['lead|Tom B.', 'prep|Mia T.', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Jordan L.'], ['grill|Priya S.|proposed', 'dish|Leo F.|proposed']],
  [['lead|Lena O.', 'prep|Owen C.|proposed', 'cash|Kai W.'], ['grill|Priya S.', 'cash||open'], ['grill|Marcus P.|proposed', 'dish|Sam N.']],
  [['lead|Tom B.', 'prep||open', 'cash|Ana K.'], ['grill|Sarah L.', 'cash|Jordan L.|proposed'], ['grill||open', 'dish||open']],
], { holiday: 0 })

export const openShiftsThisWeek = [
  { id: 'o1', title: 'Sat Close · Grill · 8 PM – 12 AM', color: 'amber', reason: 'All 3 Grill staff are unavailable: 2 not available then, 1 already working.', suggestion: { label: 'Offer to Marcus', note: 'Cross-trained, free Saturday night' } },
  { id: 'o2', title: 'Sun Close · Grill · 8 PM – 12 AM', color: 'amber', reason: "Dev and Priya can't work Sundays. Sarah asked not to close after her afternoon shift." },
  { id: 'o3', title: 'Sun Brunch · Prep · 8 AM – 3 PM', color: 'lime', reason: 'Owen and Mia both set Sundays as unavailable this term.' },
  { id: 'o4', title: 'Sat Afternoon · Cashier · 3 – 8 PM', color: 'teal', reason: "Ana and Marcus aren't available Saturday afternoons. Kai is on Brunch." },
  { id: 'o5', title: 'Fri Close · Dish · 8 PM – 12 AM', color: 'sky', reason: "Leo has approved time off on Oct 9. Sam can't work Fridays." },
]

export const openReasonsNextWeek = [
  { title: 'Sun Close · Grill · 8 PM – 12 AM', reason: "Dev and Priya can't work Sundays. Sarah asked not to close after her afternoon shift." },
  { title: 'Sun Brunch · Prep · 8 AM – 3 PM', reason: 'Owen and Mia both set Sundays as unavailable this term.' },
  { title: 'Sat Afternoon · Cashier · 3 – 8 PM', reason: "Ana and Marcus aren't available Saturday afternoons. Kai is on Brunch." },
  { title: 'Sun Close · Dish · 8 PM – 12 AM', reason: "Leo has time off on Oct 18. Sam can't work Sundays." },
]

export const fairness: HoursRow[] = [
  { name: 'Sarah L.', scheduled: 23, target: 24 },
  { name: 'Ana K.', scheduled: 37, target: 40 },
  { name: 'Dev R.', scheduled: 20, target: 24 },
  { name: 'Priya S.', scheduled: 17, target: 20 },
  { name: 'Jordan L.', scheduled: 23, target: 24 },
  { name: 'Marcus P.', scheduled: 10, target: 12 },
]

export const strategies = [
  { value: 'fair_hours', label: 'Fair hours' },
  { value: 'lowest_cost', label: 'Lowest cost' },
  { value: 'seniority', label: 'Seniority first' },
  { value: 'fair_weekends', label: 'Fair weekends' },
  { value: 'quick_fill', label: 'Quick fill' },
] as const

export const assistantExamples = ['Fill the open shifts', "Dev can't work Sunday", 'Give Sarah Friday off and keep the grill covered']

export const assistantPreview: AssistantPreview = {
  understood: 'Sarah Lee off Friday Oct 9 and Sunday Oct 11; refill her Grill spots.',
  changes: [
    { shift_id: 's1', day: 'Fri', time: '2:00 PM', title: 'Mid · Grill', from: 'Sarah Lee', to: 'Dev Rao' },
    { shift_id: 's2', day: 'Sun', time: '3:00 PM', title: 'Afternoon · Grill', from: 'Sarah Lee', to: null },
  ],
  problems: ["No one else on Grill is free Sunday afternoon. Dev and Priya can't work Sundays."],
}

export const activity = [
  { id: 'a1', when: '7:02 AM', text: 'Jordan called out sick. Ana Kim accepted his Cashier shift.' },
  { id: 'a2', when: 'Tue 9:40 PM', text: 'Swap approved automatically: Dev and Sarah, Mon Grill. All rules passed.' },
  { id: 'a3', when: 'Tue 2:00 PM', text: 'Next week drafted with Fair hours: 45 of 49 spots filled.' },
  { id: 'a4', when: 'Tue 8:00 AM', text: 'Reminded 4 people whose availability ends Oct 20.' },
  { id: 'a5', when: 'Thu, Oct 1', text: 'Minimum wage is now $17.95/h. 2 pay rates are below it.' },
]

// ─── Schedule · By person (week of Oct 5). Same week as calendarThisWeek, one row per person, sorted by name for now. ───
const TPL: Record<string, [string, number, number]> = {
  open: ['Opening', 6, 14], mid: ['Mid', 14, 20], close: ['Close', 20, 24],
  brunch: ['Brunch', 8, 15], aft: ['Afternoon', 15, 20],
}
/** 'role|template|state' → PersonShift ('-' = off, 'U' = unavailable, 'T' = time off) */
function ps(spec: string): PersonShift {
  const [r, t, state] = spec.split('|')
  const [role, roleColor] = ROLE[r!]!
  const [template, start, end] = TPL[t!]!
  return { role, roleColor, template, start, end, state: (state || 'assigned') as PersonShift['state'] }
}
function pday(spec: string): PersonDay {
  if (spec === '-') return { shifts: [] }
  if (spec === 'U') return { shifts: [], status: 'unavailable' }
  if (spec === 'T') return { shifts: [], status: 'time-off' }
  return { shifts: spec.split(',').map(ps) }
}
function person(name: string, privilege: string | null, roles: string, maxHours: number, days: string[]): SchedulePerson {
  return { id: name, name, privilege, roles: roles.split(' · '), maxHours, days: days.map(pday) }
}

export const personDaysThisWeek: PersonScheduleDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  .map((label, i) => ({ label, date: 5 + i, isToday: i === 2 }))

export const peopleThisWeek: SchedulePerson[] = [
  person('Ana Kim', 'Key holder', 'Cashier', 44, ['cash|open', 'cash|open', 'cash|mid|cover', 'cash|mid', 'cash|open', '-', 'cash|brunch']),
  person('Dev Rao', null, 'Grill · Prep', 24, ['grill|close', 'grill|close', 'grill|close', 'grill|mid', '-', '-', 'U']),
  person('Jordan Lee', null, 'Cashier', 24, ['-', 'cash|mid', 'cash|mid|callout', '-', 'cash|mid', '-', '-']),
  person('Kai Wong', null, 'Cashier · Dish', 32, ['-', '-', 'cash|open', 'cash|open', '-', 'cash|brunch', '-']),
  person('Lena Ortiz', 'Shift lead', 'Shift lead · Prep · Cashier', 32, ['-', '-', 'lead|open', 'lead|open', '-', 'lead|brunch', '-']),
  person('Leo Fischer', null, 'Dish', 16, ['dish|close', '-', 'dish|close', '-', 'T', '-', 'dish|close']),
  person('Marcus Patel', null, 'Cashier · Grill', 24, ['cash|mid', '-', '-', '-', '-', 'grill|close|proposed', 'cash|aft']),
  person('Mia Tran', null, 'Prep', 32, ['-', '-', 'prep|open', '-', 'prep|open', 'prep|brunch', 'U']),
  person('Owen Clarke', null, 'Prep · Dish', 32, ['prep|open', 'prep|open', '-', 'prep|open', '-', '-', 'U']),
  person('Priya Shah', null, 'Grill', 20, ['-', '-', '-', 'grill|close', 'grill|close', 'grill|aft|asked-off', 'U']),
  person('Sam Nair', null, 'Dish', 16, ['-', 'dish|close', '-', 'dish|close', 'U', 'dish|close', '-']),
  person('Sarah Lee', 'Shift lead', 'Grill · Cashier', 32, ['grill|mid', 'grill|mid', 'grill|mid', '-', 'grill|mid', '-', 'grill|aft']),
  person('Tom Brooks', 'Supervisor', 'Shift lead · Cashier · Prep', 40, ['lead|open', 'lead|open', '-', '-', 'lead|open', '-', 'lead|brunch']),
]

export const openSpotsByDayThisWeek: PersonShift[][] = [
  [], [], [], [], [ps('dish|close')], [ps('cash|aft'), ps('grill|close')], [ps('prep|brunch'), ps('grill|close')],
]
