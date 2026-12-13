/* Mizan HR — payroll engine (main process).
   All money math lives here so the UI never re-implements a rule. */

const pad = (n) => String(n).padStart(2, '0')
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const DEFAULT_SETTINGS = {
  company_name_ar: 'شركة ميزان للتجارة والتوزيع',
  company_name_en: 'Mizan Trading & Distribution',
  company_address_ar: '١٤ شارع الجلاء، المنصورة، الدقهلية',
  company_address_en: '14 El Galaa St., Mansoura, Dakahlia',
  company_phone: '0100 123 4567',
  company_tax_id: '512-345-678',
  currency: 'EGP',
  day_divisor: 30,
  working_hours: 8,
  weekend: [5, 6],
  late_grace_minutes: 15,
  overtime_multiplier: 1.5,
  insurance_employee_rate: 0.11,
  insurance_employer_rate: 0.1875,
  insurance_min_wage: 2000,
  insurance_max_wage: 15600,
  tax_exemption_annual: 40000,
  tax_brackets: [
    { upTo: 55000, rate: 0.1 },
    { upTo: 70000, rate: 0.15 },
    { upTo: 200000, rate: 0.2 },
    { upTo: 400000, rate: 0.225 },
    { upTo: 1200000, rate: 0.25 },
    { upTo: null, rate: 0.275 }
  ],
  eos_half_month_years: 5,
  lang: 'ar'
}

function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const out = { ...DEFAULT_SETTINGS }
  for (const row of rows) {
    try {
      out[row.key] = JSON.parse(row.value)
    } catch {
      out[row.key] = row.value
    }
  }
  return out
}

function taxFor(annualTaxable, brackets) {
  let prev = 0
  let tax = 0
  for (const b of brackets || []) {
    const top = b.upTo == null ? Infinity : Number(b.upTo)
    if (annualTaxable <= prev) break
    const band = Math.min(annualTaxable, top) - prev
    if (band > 0) tax += band * Number(b.rate)
    prev = top
  }
  return tax
}

function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

function monthRange(month) {
  return { first: `${month}-01`, last: `${month}-${pad(daysInMonth(month))}` }
}

function dowOf(dateStr) {
  return new Date(dateStr + 'T00:00:00Z').getUTCDay()
}

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function workingDaysOf(month, weekend, holidaySet) {
  const total = daysInMonth(month)
  const out = []
  for (let d = 1; d <= total; d++) {
    const date = `${month}-${pad(d)}`
    if (weekend.includes(dowOf(date))) continue
    if (holidaySet.has(date)) continue
    out.push(date)
  }
  return out
}

function minutesBetween(t1, t2) {
  if (!t1 || !t2) return 0
  const [h1, m1] = t1.split(':').map(Number)
  const [h2, m2] = t2.split(':').map(Number)
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1))
}

function computePayroll(db, month, options = {}) {
  const s = { ...getSettings(db), ...(options.settings || {}) }
  const { first, last } = monthRange(month)
  const dim = daysInMonth(month)
  const holidaySet = new Set(
    db.prepare('SELECT date FROM holidays WHERE date BETWEEN ? AND ?').all(first, last).map((r) => r.date)
  )
  const workingDays = workingDaysOf(month, s.weekend || [5, 6], holidaySet)
  const today = todayISO()
  const cutoff = month === today.slice(0, 7) ? today : last

  const employees = db
    .prepare(
      `SELECT e.id, e.code, e.name_ar, e.name_en, e.hire_date, e.end_date, e.status,
              d.name_ar AS dept_ar, d.name_en AS dept_en,
              p.name_ar AS pos_ar, p.name_en AS pos_en,
              c.basic_salary, c.housing_allowance, c.transport_allowance, c.other_allowance, c.id AS contract_id
         FROM employees e
         JOIN contracts c ON c.employee_id = e.id AND c.status = 'active'
         LEFT JOIN departments d ON d.id = e.department_id
         LEFT JOIN positions p ON p.id = e.position_id
        WHERE e.hire_date <= ? AND (e.end_date IS NULL OR e.end_date >= ?)
        ORDER BY e.code`
    )
    .all(last, first)

  const attStmt = db.prepare(
    'SELECT date, check_in, check_out, status, late_minutes, overtime_minutes FROM attendance WHERE employee_id = ? AND date BETWEEN ? AND ?'
  )
  const bonusStmt = db.prepare('SELECT COALESCE(SUM(amount),0) v FROM bonuses WHERE employee_id = ? AND month = ?')
  const dedStmt = db.prepare('SELECT COALESCE(SUM(amount),0) v FROM deductions WHERE employee_id = ? AND month = ?')
  const loansStmt = db.prepare(
    `SELECT l.id, l.amount, l.installment_amount,
            COALESCE((SELECT SUM(p.amount) FROM loan_payments p WHERE p.loan_id = l.id), 0) AS paid
       FROM loans l WHERE l.employee_id = ? AND l.status = 'active' AND l.start_month <= ?`
  )

  const lines = []
  for (const e of employees) {
    const att = attStmt.all(e.id, first, last)
    const attByDate = new Map(att.map((a) => [a.date, a]))
    let presentDays = 0
    let lateDays = 0
    let lateMinutes = 0
    let overtimeMinutes = 0
    let absentDays = 0
    let paidLeaveDays = 0
    let unpaidLeaveDays = 0

    for (const date of workingDays) {
      const row = attByDate.get(date)
      if (row) {
        if (row.status === 'present' || row.status === 'remote') presentDays++
        else if (row.status === 'leave') {
          const lr = db
            .prepare(
              `SELECT lt.paid FROM leave_requests lr JOIN leave_types lt ON lt.id = lr.leave_type_id
                WHERE lr.employee_id = ? AND lr.status = 'approved' AND ? BETWEEN lr.from_date AND lr.to_date LIMIT 1`
            )
            .get(e.id, date)
          if (lr && lr.paid) paidLeaveDays++
          else unpaidLeaveDays++
        } else if (row.status === 'absent') absentDays++
        if ((row.late_minutes || 0) > 0) lateDays++
        lateMinutes += row.late_minutes || 0
        overtimeMinutes += row.overtime_minutes || 0
      } else if (date <= cutoff && date >= e.hire_date) {
        absentDays++
      }
    }

    const basic = Number(e.basic_salary) || 0
    const housing = Number(e.housing_allowance) || 0
    const transport = Number(e.transport_allowance) || 0
    const other = Number(e.other_allowance) || 0

    const hire = e.hire_date
    const end = e.end_date
    let proration = 1
    let prorationNote = ''
    if (hire > first) {
      const startDay = Number(hire.slice(8, 10))
      proration = Math.min(proration, (dim - startDay + 1) / dim)
      prorationNote = `تعيين ${hire}`
    }
    if (end && end < last) {
      const endDay = Number(end.slice(8, 10))
      proration = Math.min(proration, endDay / dim)
      prorationNote = prorationNote ? prorationNote + ' / ' + `إنهاء ${end}` : `إنهاء ${end}`
    }

    const fixed = (basic + housing + transport + other) * proration
    const dayRate = (basic * proration) / (s.day_divisor || 30)
    const minuteRate = dayRate / ((s.working_hours || 8) * 60)
    const bonus = Number(bonusStmt.get(e.id, month).v) || 0
    const overtimeAmount = r2(overtimeMinutes * minuteRate * (s.overtime_multiplier || 1.5))
    const gross = r2(fixed + overtimeAmount + bonus)
    const absenceDeduction = r2(absentDays * dayRate)
    const deductibleLate = Math.max(0, lateMinutes - (s.late_grace_minutes || 0) * lateDays)
    const lateDeduction = r2(deductibleLate * minuteRate)

    const insuranceBase = Math.min(
      Math.max(basic * proration, s.insurance_min_wage || 0),
      s.insurance_max_wage || Infinity
    )
    const insuranceEmployee = r2(insuranceBase * (s.insurance_employee_rate || 0))
    const insuranceEmployer = r2(insuranceBase * (s.insurance_employer_rate || 0))

    const annualTaxable = Math.max(
      0,
      gross * 12 - (s.tax_exemption_annual || 0) - insuranceEmployee * 12
    )
    const tax = r2(taxFor(annualTaxable, s.tax_brackets) / 12)

    let loanDeduction = 0
    const loanRefs = []
    for (const l of loansStmt.all(e.id, month)) {
      const remaining = r2(Number(l.amount) - Number(l.paid))
      if (remaining <= 0) continue
      const take = Math.min(Number(l.installment_amount) || 0, remaining)
      loanDeduction += take
      loanRefs.push({ loan_id: l.id, amount: r2(take) })
    }
    loanDeduction = r2(loanDeduction)
    const otherDeduction = r2(Number(dedStmt.get(e.id, month).v) || 0)

    const net = r2(gross - absenceDeduction - lateDeduction - insuranceEmployee - tax - loanDeduction - otherDeduction)

    lines.push({
      employee_id: e.id,
      code: e.code,
      name_ar: e.name_ar,
      name_en: e.name_en,
      dept_ar: e.dept_ar,
      dept_en: e.dept_en,
      pos_ar: e.pos_ar,
      pos_en: e.pos_en,
      basic: r2(basic * proration),
      housing: r2(housing * proration),
      transport: r2(transport * proration),
      other_allowance: r2(other * proration),
      proration: r2(proration * 100) / 100,
      proration_note: prorationNote,
      working_days: workingDays.length,
      present_days: presentDays,
      absent_days: absentDays,
      paid_leave_days: paidLeaveDays,
      unpaid_leave_days: unpaidLeaveDays,
      late_days: lateDays,
      late_minutes: lateMinutes,
      overtime_hours: r2(overtimeMinutes / 60),
      overtime_amount: overtimeAmount,
      bonus_amount: r2(bonus),
      gross,
      absence_deduction: absenceDeduction,
      late_deduction: lateDeduction,
      insurance_employee: insuranceEmployee,
      insurance_employer: insuranceEmployer,
      tax,
      loan_deduction: loanDeduction,
      other_deduction: otherDeduction,
      net,
      loans: loanRefs
    })
  }

  const totals = lines.reduce(
    (acc, l) => {
      acc.gross = r2(acc.gross + l.gross)
      acc.net = r2(acc.net + l.net)
      acc.tax = r2(acc.tax + l.tax)
      acc.insurance = r2(acc.insurance + l.insurance_employee)
      acc.employer_insurance = r2(acc.employer_insurance + l.insurance_employer)
      acc.deductions = r2(
        acc.deductions + l.absence_deduction + l.late_deduction + l.loan_deduction + l.other_deduction
      )
      acc.bonus = r2(acc.bonus + l.bonus_amount)
      return acc
    },
    { gross: 0, net: 0, tax: 0, insurance: 0, employer_insurance: 0, deductions: 0, bonus: 0, count: lines.length }
  )
  totals.cost = r2(totals.gross + totals.employer_insurance)

  return { month, working_days: workingDays.length, lines, totals, settings: s }
}

function computeEos(payload) {
  const { hire_date, end_date, monthly_wage, reason } = payload
  const start = new Date(hire_date + 'T00:00:00Z').getTime()
  const end = new Date(end_date + 'T00:00:00Z').getTime()
  const years = Math.max(0, (end - start) / (365.25 * 24 * 3600 * 1000))
  const firstFive = Math.min(years, 5)
  const afterFive = Math.max(0, years - 5)
  const base = firstFive * 0.5 * monthly_wage + afterFive * 1 * monthly_wage
  let factor = 1
  let factorNote = ''
  if (reason === 'resignation') {
    if (years < 2) {
      factor = 0
      factorNote = 'استقالة قبل سنتين — لا استحقاق'
    } else if (years < 5) {
      factor = 1 / 3
      factorNote = 'استقالة بعد ٢ وأقل من ٥ سنوات — الثلث'
    } else if (years < 10) {
      factor = 2 / 3
      factorNote = 'استقالة بعد ٥ وأقل من ١٠ سنوات — الثلثان'
    } else {
      factor = 1
      factorNote = 'استقالة بعد ١٠ سنوات — كامل المستحق'
    }
  } else if (reason === 'contract_end') {
    factorNote = 'انتهاء عقد محدد المدة — كامل المستحق'
  } else {
    factorNote = 'إنهاء من صاحب العمل — كامل المستحق'
  }
  return {
    years: Math.round(years * 100) / 100,
    base: Math.round(base * 100) / 100,
    factor,
    factor_note: factorNote,
    amount: Math.round(base * factor * 100) / 100
  }
}

module.exports = { DEFAULT_SETTINGS, getSettings, computePayroll, computeEos, taxFor, monthRange, daysInMonth, workingDaysOf, todayISO, pad }

function savePayrollRun(db, month, result, status = 'draft') {
  const run = db.prepare('SELECT * FROM payroll_runs WHERE month = ?').get(month)
  if (run && run.status !== 'draft') throw new Error('الشهر معتمد بالفعل — لا يمكن إعادة حسابه')
  const tx = db.transaction(() => {
    if (run) {
      db.prepare('DELETE FROM payslips WHERE run_id = ?').run(run.id)
      db.prepare('DELETE FROM loan_payments WHERE run_id = ?').run(run.id)
      db.prepare('DELETE FROM payroll_runs WHERE id = ?').run(run.id)
    }
    const info = db
      .prepare(
        `INSERT INTO payroll_runs(month, status, created_at, approved_at, total_gross, total_deductions, total_net)
         VALUES (?, ?, datetime('now'), ?, ?, ?, ?)`
      )
      .run(month, status, status === 'draft' ? null : new Date().toISOString(), result.totals.gross, result.totals.deductions, result.totals.net)
    const runId = info.lastInsertRowid
    const ins = db.prepare(`INSERT INTO payslips(
        run_id, employee_id, code, name_ar, name_en, dept_ar, dept_en, basic, housing, transport, other_allowance,
        overtime_amount, bonus_amount, gross, absence_deduction, late_deduction, loan_deduction, other_deduction,
        insurance_employee, insurance_employer, tax, net, working_days, present_days, absent_days, paid_leave_days,
        unpaid_leave_days, late_minutes, overtime_hours, breakdown)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    for (const l of result.lines) {
      ins.run(
        runId, l.employee_id, l.code, l.name_ar, l.name_en, l.dept_ar, l.dept_en, l.basic, l.housing, l.transport,
        l.other_allowance, l.overtime_amount, l.bonus_amount, l.gross, l.absence_deduction, l.late_deduction,
        l.loan_deduction, l.other_deduction, l.insurance_employee, l.insurance_employer, l.tax, l.net,
        l.working_days, l.present_days, l.absent_days, l.paid_leave_days, l.unpaid_leave_days, l.late_minutes,
        l.overtime_hours, JSON.stringify(l)
      )
      for (const loan of l.loans) {
        db.prepare('INSERT INTO loan_payments(loan_id, month, amount, run_id) VALUES (?,?,?,?)').run(loan.loan_id, month, loan.amount, runId)
      }
    }
    return runId
  })
  return tx()
}

module.exports.savePayrollRun = savePayrollRun
