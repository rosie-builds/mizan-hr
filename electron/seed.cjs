const { DEPARTMENTS, POSITIONS, EMPLOYEES, LEAVE_TYPES, HOLIDAYS } = require('./seed-data.cjs')
const { DEFAULT_SETTINGS, computePayroll, savePayrollRun, pad, workingDaysOf, daysInMonth } = require('./payroll.cjs')

function mulberry32(a) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)]
const between = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1))

function addMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(':').map(Number)
  const total = h * 60 + m + mins
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`
}

function seed(db) {
  const rnd = mulberry32(20261213)
  const ins = (sql) => db.prepare(sql)

  const settings = ins('INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)')
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) settings.run(k, JSON.stringify(v))

  for (const d of DEPARTMENTS)
    ins('INSERT INTO departments(id, code, name_ar, name_en) VALUES (?,?,?,?)').run(d.id, d.code, d.ar, d.en)
  for (const p of POSITIONS)
    ins('INSERT INTO positions(id, name_ar, name_en, department_id, grade) VALUES (?,?,?,?,?)').run(p.id, p.ar, p.en, p.dept, p.grade)

  const empIns = ins(`INSERT INTO employees(code, name_ar, name_en, gender, department_id, position_id, hire_date, end_date,
      birth_date, city, status, national_id, phone, email, marital_status, address, insurance_number, tax_card, bank_name, bank_account)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  const conIns = ins(`INSERT INTO contracts(employee_id, contract_no, type, start_date, end_date, basic_salary, housing_allowance,
      transport_allowance, other_allowance, annual_leave_days, signed_date, status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)

  EMPLOYEES.forEach((e, i) => {
    const [code, ar, en, gender, dept, pos, hire, basic, housing, transport, other, birth, city, status, end] = e
    const nid = `${between(rnd, 280, 305)}${pad(between(rnd, 1, 12))}${pad(between(rnd, 1, 28))}${between(rnd, 10, 99)}${between(rnd, 1000, 9999)}`
    const phone = `01${pick(rnd, ['0', '1', '2', '5'])}${between(rnd, 10000000, 99999999)}`
    const email = `${en.split(' ')[0].toLowerCase()}.${en.split(' ').slice(-1)[0].toLowerCase().replace(/-/g, '')}@mizan-eg.com`
    empIns.run(code, ar, en, gender, dept, pos, hire, end, birth, city, status, nid, phone, email,
      rnd() > 0.45 ? 'married' : 'single', `${between(rnd, 1, 60)} شارع ${pick(rnd, ['الجيش', 'الجلاء', 'قناة السويس', 'المشاية', 'عباس العقاد'])}`, `INS-${between(rnd, 100000, 999999)}`,
      `${between(rnd, 100, 999)}-${between(rnd, 100, 999)}-${between(rnd, 100, 999)}`, 'البنك الأهلي المصري', `EG${between(rnd, 10000000, 99999999)}`)
    const contractEnd = i % 9 === 3 ? '2027-06-30' : null
    conIns.run(i + 1, `CT-${2018 + (i % 8)}-${pad(i + 1)}`, contractEnd ? 'fixed' : 'open', hire, contractEnd,
      basic, housing, transport, other, 21, hire, 'active')
  })

  for (const [date, ar, en] of HOLIDAYS) ins('INSERT INTO holidays(date, name_ar, name_en) VALUES (?,?,?)').run(date, ar, en)
  for (const [id, ar, en, q, paid, color] of LEAVE_TYPES)
    ins('INSERT INTO leave_types(id, name_ar, name_en, annual_quota, paid, color) VALUES (?,?,?,?,?,?)').run(id, ar, en, q, paid, color)

  const leaves = [
    [8, 1, '2026-11-16', '2026-11-19', 4, 'سفر عائلي', 'approved'],
    [14, 1, '2026-12-06', '2026-12-08', 3, 'ظروف عائلية', 'approved'],
    [12, 2, '2026-11-09', '2026-11-10', 2, 'نزلة برد', 'approved'],
    [17, 1, '2026-10-12', '2026-10-14', 3, 'إجازة سنوية', 'approved'],
    [20, 3, '2026-12-20', '2026-12-21', 2, 'مشوار خاص', 'pending'],
    [5, 1, '2026-12-27', '2026-12-31', 5, 'إجازة رأس السنة', 'pending'],
    [24, 1, '2026-11-02', '2026-11-03', 2, 'إجازة قصيرة', 'approved'],
    [21, 3, '2026-12-15', '2026-12-15', 1, 'ظرف طارئ', 'pending']
  ]
  const leaveIns = ins(`INSERT INTO leave_requests(employee_id, leave_type_id, from_date, to_date, days, reason, status, created_at, decided_at, decided_by)
     VALUES (?,?,?,?,?,?,?,datetime('now', ?),?,?)`)
  leaves.forEach((l, i) => {
    const [emp, type, from, to, days, reason, status] = l
    leaveIns.run(emp, type, from, to, days, reason, status, `-${i + 3} days`,
      status === 'approved' ? new Date().toISOString() : null, status === 'approved' ? 'منى عبد الرحمن حسن' : null)
  })

  const holidaySet = new Set(HOLIDAYS.map((h) => h[0]))
  const weekend = DEFAULT_SETTINGS.weekend
  const attIns = ins(`INSERT OR REPLACE INTO attendance(employee_id, date, check_in, check_out, status, source, late_minutes, overtime_minutes, worked_minutes, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?)`)
  const approvedLeaves = leaves.filter((l) => l[6] === 'approved')

  for (const month of ['2026-10', '2026-11', '2026-12']) {
    const days = workingDaysOf(month, weekend, holidaySet)
    const cutoff = month === '2026-12' ? '2026-12-13' : `${month}-${pad(daysInMonth(month))}`
    for (const e of EMPLOYEES) {
      const [code, , , , , , hire, , , , , , , status, end] = e
      const empId = EMPLOYEES.indexOf(e) + 1
      for (const date of days) {
        if (date < hire || (end && date > end) || date > cutoff) continue
        const onLeave = approvedLeaves.some((l) => l[0] === empId && date >= l[2] && date <= l[3])
        if (onLeave) {
          attIns.run(empId, date, null, null, 'leave', 'manual', 0, 0, 0, 'إجازة معتمدة')
          continue
        }
        const roll = rnd()
        if (roll < 0.035) {
          attIns.run(empId, date, null, null, 'absent', 'manual', 0, 0, 0, null)
          continue
        }
        const late = roll < 0.1
        const inTime = late ? addMinutes('09:00', between(rnd, 17, 80)) : addMinutes('08:40', between(rnd, 0, 20))
        const outTime = addMinutes('17:00', between(rnd, -10, 75))
        const lateMinutes = late ? Math.max(0, (Number(inTime.slice(0, 2)) * 60 + Number(inTime.slice(3))) - 9 * 60) : 0
        const [oh, om] = outTime.split(':').map(Number)
        const overtime = Math.max(0, oh * 60 + om - 17 * 60)
        attIns.run(empId, date, inTime, outTime, 'present', 'manual', lateMinutes, overtime, 480 + overtime - lateMinutes, null)
      }
    }
  }

  for (const e of EMPLOYEES) {
    const empId = EMPLOYEES.indexOf(e) + 1
    for (const t of LEAVE_TYPES) {
      const used = leaves.filter((l) => l[0] === empId && l[1] === t[0] && l[6] === 'approved').reduce((a, l) => a + l[4], 0)
      ins('INSERT INTO leave_balances(employee_id, year, leave_type_id, entitled, used, carried) VALUES (?,?,?,?,?,?)')
        .run(empId, 2026, t[0], t[3], used, t[0] === 1 && empId < 12 ? 3 : 0)
    }
  }

  const loans = [
    [13, 12000, 12, 1000, '2026-08', 'زواج'],
    [9, 9000, 6, 1500, '2026-10', 'مصاريف دراسة'],
    [22, 6000, 6, 1000, '2026-11', 'علاج'],
    [25, 5000, 5, 1000, '2026-12', 'إيجار'],
    [15, 8000, 8, 1000, '2026-09', 'صيانة سيارة']
  ]
  for (const l of loans) ins('INSERT INTO loans(employee_id, amount, installments, installment_amount, start_month, reason) VALUES (?,?,?,?,?,?)').run(...l)

  const bonuses = [
    [9, '2026-11', 'عمولة مبيعات', 1500, 'تحقيق هدف نوفمبر'],
    [17, '2026-11', 'مكافأة مشروع', 2000, 'تسليم نظام المخازن'],
    [12, '2026-11', 'مكافأة انتظام', 800, 'حضور كامل'],
    [4, '2026-11', 'مكافأة أداء', 1000, 'إقفال الحسابات الشهري'],
    [20, '2026-12', 'مكافأة خدمة عملاء', 600, 'أعلى تقييم رضا']
  ]
  for (const b of bonuses) ins('INSERT INTO bonuses(employee_id, month, kind, amount, note) VALUES (?,?,?,?,?)').run(...b)
  const deductions = [
    [14, '2026-11', 'جزاء', 300, 'مخالفة تعليمات السلامة'],
    [20, '2026-11', 'مخالفة', 150, 'تأخير متكرر'],
    [10, '2026-12', 'عهدة', 250, 'تلف عينة عرض']
  ]
  for (const d of deductions) ins('INSERT INTO deductions(employee_id, month, kind, amount, note) VALUES (?,?,?,?,?)').run(...d)

  const docs = [
    [1, 'نسخة بطاقة الرقم القومي', 'id', '2024-01-10', null],
    [1, 'شهادة مؤهل', 'certificate', '2010-07-01', null],
    [2, 'عقد العمل', 'contract', '2019-01-15', null],
    [4, 'شهادة خبرة سابقة', 'certificate', '2019-12-01', null],
    [16, 'رخصة مزاولة', 'license', '2024-05-01', '2027-05-01'],
    [19, 'جواز سفر', 'passport', '2022-02-01', '2027-02-01'],
    [12, 'شهادة تأمينات', 'insurance', '2023-01-01', null],
    [25, 'عقد العمل', 'contract', '2025-09-14', '2027-09-13']
  ]
  for (const d of docs) ins('INSERT INTO documents(employee_id, title, type, issue_date, expiry_date) VALUES (?,?,?,?,?)').run(...d)

  const oct = computePayroll(db, '2026-10')
  savePayrollRun(db, '2026-10', oct, 'paid')
  const nov = computePayroll(db, '2026-11')
  savePayrollRun(db, '2026-11', nov, 'approved')

  ins("INSERT INTO audit_log(action, entity, entity_id, detail) VALUES ('seed','system',0,'بيانات تجريبية أولية')").run()
}

module.exports = { seed }
