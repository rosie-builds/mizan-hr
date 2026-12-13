export const pad = (n) => String(n).padStart(2, '0')

export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function currentMonth() {
  return todayISO().slice(0, 7)
}

export function money(n, dash = '0.00') {
  const v = Number(n || 0)
  if (!Number.isFinite(v)) return dash
  return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function int(n) {
  return Number(n || 0).toLocaleString('en-US')
}

export function fmtDate(iso, lang = 'ar') {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  if (!y || !m || !d) return iso
  return lang === 'ar' ? `${d}/${m}/${y}` : `${d}/${m}/${y}`
}

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function monthLabel(month, lang = 'ar') {
  if (!month) return ''
  const [y, m] = month.split('-').map(Number)
  return `${lang === 'ar' ? AR_MONTHS[m - 1] : EN_MONTHS[m - 1]} ${y}`
}

export function monthOptions(count = 14) {
  const out = []
  const now = new Date()
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`)
  }
  return out
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function dow(dateStr) {
  return new Date(dateStr + 'T00:00:00').getDay()
}

export function dayName(dateStr, lang = 'ar') {
  return (lang === 'ar' ? AR_DAYS : EN_DAYS)[dow(dateStr)]
}

const AR_DAYS_SHORT = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت']
export function dayShort(dateStr, lang = 'ar') {
  return (lang === 'ar' ? AR_DAYS_SHORT : EN_DAYS)[dow(dateStr)]
}

export function hoursFromMinutes(m) {
  const v = Number(m || 0)
  return `${Math.floor(v / 60)}:${pad(Math.round(v % 60))}`
}

export function initials(name) {
  if (!name) return '؟'
  const parts = name.trim().split(/\s+/)
  return (parts[0]?.[0] || '') + (parts[1]?.[0] || '')
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

export function statusTone(status) {
  return {
    active: 'ok', present: 'ok', approved: 'ok', paid: 'ok',
    leave: 'warn', pending: 'warn', draft: 'warn', probation: 'warn',
    absent: 'bad', terminated: 'bad', rejected: 'bad',
    weekend: 'muted', holiday: 'muted', remote: 'info'
  }[status] || 'muted'
}
