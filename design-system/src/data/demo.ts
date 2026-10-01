/**
 * Fictional demo data for stories (a restaurant, "Main St"). Consistent across screens so hours and
 * rule reasons add up. In the app these come from the API — see IMPLEMENTATION.md for the mapping.
 */
import type { WeekDay, WeekRole } from '../components/WeekGrid'
import type { ShiftBlockProps } from '../components/ShiftBlock'
import type { AssistantPreview } from '../components/AssistantPanel'
import type { HoursRow } from '../components/HoursList'

type S = Omit<ShiftBlockProps, 'roleColor'>
const a = (time: string, who: string): S => ({ time, who })
const open = (time: string): S => ({ time, state: 'open' })
const prop = (time: string, who: string): S => ({ time, who, state: 'proposed' })
const out = (time: string, who: string): S => ({ time, who, state: 'callout', tag: 'Out' })

export const thisWeekDays: WeekDay[] = [
  { label: 'Mon', date: 5 }, { label: 'Tue', date: 6 }, { label: 'Wed', date: 7, isToday: true },
  { label: 'Thu', date: 8 }, { label: 'Fri', date: 9 }, { label: 'Sat', date: 10 }, { label: 'Sun', date: 11 },
]

export const thisWeek: WeekRole[] = [
  { id: 'lead', name: 'Shift lead', color: 'indigo', subtitle: '1 per day', days: [
    [a('7–3', 'Tom B.')], [a('7–3', 'Tom B.')], [a('7–3', 'Lena O.')], [a('7–3', 'Lena O.')], [a('7–3', 'Tom B.')], [a('8–4', 'Lena O.')], [a('8–4', 'Tom B.')],
  ] },
  { id: 'grill', name: 'Grill', color: 'amber', subtitle: '2 per day', days: [
    [a('9–5', 'Sarah L.'), a('5–11', 'Dev R.')], [a('9–5', 'Sarah L.'), a('5–11', 'Dev R.')], [a('9–5', 'Sarah L.'), a('5–11', 'Dev R.')],
    [a('9–5', 'Dev R.'), a('5–11', 'Priya S.')], [a('9–5', 'Sarah L.'), a('5–11', 'Priya S.')], [a('10–6', 'Priya S.'), open('5–11')], [a('10–6', 'Sarah L.'), open('4–10')],
  ] },
  { id: 'prep', name: 'Prep', color: 'lime', subtitle: '1 per day', days: [
    [a('6–2', 'Owen C.')], [a('6–2', 'Owen C.')], [a('6–2', 'Mia T.')], [a('6–2', 'Owen C.')], [a('6–2', 'Mia T.')], [a('6–2', 'Mia T.')], [open('6–2')],
  ] },
  { id: 'cashier', name: 'Cashier', color: 'teal', subtitle: '2 per day', days: [
    [a('8–4', 'Ana K.'), a('11–7', 'Marcus P.')], [a('8–4', 'Ana K.'), a('11–7', 'Jordan L.')],
    [a('8–4', 'Kai W.'), out('11–7', 'Jordan L.'), { time: '11–7', who: 'Ana K.', tag: 'Cover' }], [a('8–4', 'Kai W.'), a('11–7', 'Ana K.')],
    [a('8–4', 'Ana K.'), a('11–7', 'Jordan L.')], [a('8–4', 'Kai W.'), open('11–7')], [a('8–4', 'Ana K.'), a('11–7', 'Marcus P.')],
  ] },
  { id: 'dish', name: 'Dish', color: 'sky', subtitle: '1 per day', days: [
    [a('4–12', 'Leo F.')], [a('4–12', 'Sam N.')], [a('4–12', 'Leo F.')], [a('4–12', 'Sam N.')], [open('4–12')], [a('4–12', 'Sam N.')], [a('4–12', 'Leo F.')],
  ] },
]

export const openShiftsThisWeek = [
  { id: 'o1', title: 'Sat 5:00 – 11:00 PM · Grill', color: 'amber', reason: 'All 3 Grill staff are unavailable: 2 not available then, 1 already working.', suggestion: { label: 'Offer to Marcus', note: 'Cross-trained, free after 5 PM' } },
  { id: 'o2', title: 'Sun 4:00 – 10:00 PM · Grill', color: 'amber', reason: "Sarah would pass 48 h this week. Dev and Priya can't work Sundays." },
  { id: 'o3', title: 'Sun 6:00 AM – 2:00 PM · Prep', color: 'lime', reason: 'Owen and Mia each need one day off this week.' },
  { id: 'o4', title: 'Sat 11:00 AM – 7:00 PM · Cashier', color: 'teal', reason: "Ana is at the 48 h weekly limit. Marcus isn't free until 5 PM." },
  { id: 'o5', title: 'Fri 4:00 PM – 12:00 AM · Dish', color: 'sky', reason: 'Leo has approved time off on Oct 9. Sam is at his 32 h max.' },
]

export const nextWeekDays: WeekDay[] = [
  { label: 'Mon', date: 12 }, { label: 'Tue', date: 13 }, { label: 'Wed', date: 14 }, { label: 'Thu', date: 15 },
  { label: 'Fri', date: 16 }, { label: 'Sat', date: 17 }, { label: 'Sun', date: 18 },
]

/** Draft built with "Fair hours": 45 of 49 filled, 4 open, 9 changes from last week (proposed). */
export const nextWeekDraft: WeekRole[] = [
  { id: 'lead', name: 'Shift lead', color: 'indigo', subtitle: '1 per day', days: [
    [prop('8–4', 'Lena O.')], [a('7–3', 'Tom B.')], [prop('7–3', 'Tom B.')], [a('7–3', 'Lena O.')], [a('7–3', 'Tom B.')], [a('8–4', 'Lena O.')], [a('8–4', 'Tom B.')],
  ] },
  { id: 'grill', name: 'Grill', color: 'amber', subtitle: '2 per day', days: [
    [a('9–5', 'Sarah L.'), a('5–11', 'Dev R.')], [a('9–5', 'Sarah L.'), a('5–11', 'Dev R.')], [prop('9–5', 'Dev R.'), a('5–11', 'Priya S.')],
    [a('9–5', 'Dev R.'), a('5–11', 'Priya S.')], [a('9–5', 'Sarah L.'), prop('5–11', 'Priya S.')], [a('10–6', 'Priya S.'), prop('5–11', 'Marcus P.')], [a('10–6', 'Sarah L.'), open('4–10')],
  ] },
  { id: 'prep', name: 'Prep', color: 'lime', subtitle: '1 per day', days: [
    [a('6–2', 'Owen C.')], [prop('6–2', 'Mia T.')], [a('6–2', 'Mia T.')], [a('6–2', 'Owen C.')], [a('6–2', 'Mia T.')], [prop('6–2', 'Owen C.')], [open('6–2')],
  ] },
  { id: 'cashier', name: 'Cashier', color: 'teal', subtitle: '2 per day', days: [
    [a('8–4', 'Ana K.'), a('11–7', 'Marcus P.')], [a('8–4', 'Ana K.'), a('11–7', 'Jordan L.')], [a('8–4', 'Kai W.'), a('11–7', 'Jordan L.')],
    [a('8–4', 'Kai W.'), a('11–7', 'Ana K.')], [a('8–4', 'Ana K.'), a('11–7', 'Jordan L.')], [a('8–4', 'Kai W.'), open('11–7')], [a('8–4', 'Ana K.'), prop('11–7', 'Jordan L.')],
  ] },
  { id: 'dish', name: 'Dish', color: 'sky', subtitle: '1 per day', days: [
    [a('4–12', 'Leo F.')], [a('4–12', 'Sam N.')], [a('4–12', 'Leo F.')], [a('4–12', 'Sam N.')], [prop('4–12', 'Leo F.')], [a('4–12', 'Sam N.')], [open('4–12')],
  ] },
]

export const openReasonsNextWeek = [
  { title: 'Sun 4–10 PM · Grill', reason: "Dev and Priya can't work Sundays. Sarah would pass 48 h." },
  { title: 'Sun 6 AM–2 PM · Prep', reason: 'Owen and Mia each need one day off.' },
  { title: 'Sat 11 AM–7 PM · Cashier', reason: 'Filling it means overtime for Ana or Kai.' },
  { title: 'Sun 4 PM–12 AM · Dish', reason: 'Leo and Sam both set Sundays as unavailable this term.' },
]

export const fairness: HoursRow[] = [
  { name: 'Sarah L.', scheduled: 40, target: 40 },
  { name: 'Ana K.', scheduled: 40, target: 40 },
  { name: 'Dev R.', scheduled: 30, target: 32 },
  { name: 'Priya S.', scheduled: 32, target: 32 },
  { name: 'Jordan L.', scheduled: 32, target: 32 },
  { name: 'Marcus P.', scheduled: 18, target: 24 },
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
  understood: 'Sarah Lee off Friday Oct 9; refill her Grill shift.',
  changes: [
    { shift_id: 's1', day: 'Fri', time: '9:00 AM', title: 'Grill', from: 'Sarah Lee', to: 'Dev Rao' },
    { shift_id: 's2', day: 'Sun', time: '10:00 AM', title: 'Grill', from: 'Sarah Lee', to: null },
  ],
  problems: ['No one else on Grill is free Sunday morning without passing 44 h.'],
}

export const activity = [
  { id: 'a1', when: '7:02 AM', text: 'Jordan called out sick. Ana Kim accepted his Cashier shift.' },
  { id: 'a2', when: 'Tue 9:40 PM', text: 'Swap approved automatically: Dev and Sarah, Mon Grill. All rules passed.' },
  { id: 'a3', when: 'Tue 2:00 PM', text: 'Next week drafted with Fair hours: 45 of 49 shifts filled.' },
  { id: 'a4', when: 'Tue 8:00 AM', text: 'Reminded 4 people whose availability ends Oct 20.' },
  { id: 'a5', when: 'Thu, Oct 1', text: 'Minimum wage is now $17.95/h. 2 pay rates are below it.' },
]
