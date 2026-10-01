/** Initials from a full name: "Sarah Lee" → "SL". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

/** CSS custom property for a job-role colour. Accepts a role token name ("amber") or any hex from worker_type_color. */
export function roleColor(color?: string | null): string {
  if (!color) return 'var(--role-indigo)'
  if (color.startsWith('#') || color.startsWith('rgb') || color.startsWith('var(')) return color
  return `var(--role-${color})`
}
