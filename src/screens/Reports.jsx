import React, { useMemo, useState } from 'react'
import { Empty, Icon, Modal, useToast } from '../components/ui.jsx'
import { currentMonth, fmtDate, money, monthLabel, monthOptions, todayISO } from '../lib/format.js'
import { printDoc, reportTable } from '../lib/print.js'

export default function Reports({ t, lang, settings, toast }) {
  const [type, setType] = useState('payroll')
  const [month, setMonth] = useState(currentMonth())
  const [data, setData] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)

  const types = [
    { value: 'payroll', label: t('reportPayroll'), icon: 'wallet' },
    { value: 'attendance', label: t('reportAttendance'), icon: 'clock' },
    { value: 'leave', label: t('reportLeave'), icon: 'calendar' },
    { value: 'loans', label: t('reportLoans'), icon: 'coins' },
    { value: 'cost', label: t('reportCost'), icon: 'chart' },
    { value: 'headcount', label: t('reportHeadcount'), icon: 'users' },
    { value: 'eos', label: t('reportEos'), icon: 'award' }
  ]

  const build = async () => {
    setBusy(true)
    try {
      const q = (sql, p = []) => window.api.query(sql, p)
      let columns = [], rows = [], totals = null, landscape = true, title = ''
      if (type === 'payroll') {
        const run = await q('SELECT * FROM payroll_runs WHERE month=?', [month])
        const slips = run.length ? await q('SELECT * FROM payslips WHERE run_id=? ORDER BY code', [run[0].id]) : []
        title = `${t('reportPayroll')} — ${monthLabel(month, lang)}`
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') },
          { key: 'basic', label: t('basic'), num: true }, { key: 'allow', label: t('allowances'), num: true },
          { key: 'gross', label: t('gross'), num: true }, { key: 'ins', label: t('insuranceEmployee'), num: true },
          { key: 'tax', label: t('tax'), num: true }, { key: 'net', label: t('net'), num: true }
        ]
        rows = slips.map((s) => ({
          code: s.code, name: lang === 'ar' ? s.name_ar : s.name_en, basic: money(s.basic),
          allow: money(s.housing + s.transport + s.other_allowance + s.overtime_amount + s.bonus_amount),
          gross: money(s.gross), ins: money(s.insurance_employee), tax: money(s.tax), net: money(s.net)
        }))
        totals = {
          gross: money(run[0]?.total_gross ?? slips.reduce((a, s) => a + s.gross, 0)),
          ins: money(slips.reduce((a, s) => a + s.insurance_employee, 0)),
          tax: money(slips.reduce((a, s) => a + s.tax, 0)),
          net: money(run[0]?.total_net ?? slips.reduce((a, s) => a + s.net, 0))
        }
      } else if (type === 'attendance') {
        title = `${t('reportAttendance')} — ${monthLabel(month, lang)}`
        const rowsRaw = await q(
          `SELECT e.code, e.name_ar, e.name_en, d.name_ar d_ar, d.name_en d_en,
                  SUM(CASE WHEN a.status='present' THEN 1 ELSE 0 END) present,
                  SUM(CASE WHEN a.status='absent' THEN 1 ELSE 0 END) absent,
                  SUM(CASE WHEN a.status='leave' THEN 1 ELSE 0 END) leaves,
                  SUM(a.late_minutes) late, SUM(a.overtime_minutes) ot
             FROM attendance a JOIN employees e ON e.id=a.employee_id LEFT JOIN departments d ON d.id=e.department_id
            WHERE a.date BETWEEN ? AND ? GROUP BY e.id ORDER BY e.code`, [`${month}-01`, `${month}-31`])
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'dept', label: t('department') },
          { key: 'present', label: t('presentDays'), num: true }, { key: 'absent', label: t('absentDays'), num: true },
          { key: 'leaves', label: t('leaveStatus'), num: true }, { key: 'late', label: t('totalLate'), num: true },
          { key: 'ot', label: t('overtimeHours'), num: true }
        ]
        rows = rowsRaw.map((r) => ({
          code: r.code, name: lang === 'ar' ? r.name_ar : r.name_en, dept: lang === 'ar' ? r.d_ar : r.d_en,
          present: r.present, absent: r.absent, leaves: r.leaves, late: r.late || 0, ot: Math.round(((r.ot || 0) / 60) * 10) / 10
        }))
      } else if (type === 'leave') {
        title = `${t('reportLeave')} — ${todayISO().slice(0, 4)}`
        const rowsRaw = await q(
          `SELECT e.code, e.name_ar, e.name_en, lt.name_ar tn_ar, lt.name_en tn_en, lb.entitled, lb.carried, lb.used
             FROM leave_balances lb JOIN employees e ON e.id=lb.employee_id JOIN leave_types lt ON lt.id=lb.leave_type_id
            WHERE lb.year=? ORDER BY e.code, lt.id`, [Number(todayISO().slice(0, 4))])
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'type', label: t('leaveType') },
          { key: 'ent', label: t('entitled'), num: true }, { key: 'used', label: t('used'), num: true }, { key: 'rem', label: t('remaining'), num: true }
        ]
        rows = rowsRaw.map((r) => ({
          code: r.code, name: lang === 'ar' ? r.name_ar : r.name_en, type: lang === 'ar' ? r.tn_ar : r.tn_en,
          ent: r.entitled + r.carried, used: r.used, rem: r.entitled + r.carried - r.used
        }))
      } else if (type === 'loans') {
        title = t('reportLoans')
        const rowsRaw = await q(
          `SELECT l.*, e.code, e.name_ar, e.name_en, COALESCE((SELECT SUM(amount) FROM loan_payments p WHERE p.loan_id=l.id),0) paid
             FROM loans l JOIN employees e ON e.id=l.employee_id ORDER BY e.code`)
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'amount', label: t('amount'), num: true },
          { key: 'inst', label: t('installment'), num: true }, { key: 'paid', label: t('paidTotal'), num: true },
          { key: 'rem', label: t('remainingAmount'), num: true }, { key: 'start', label: t('startMonth') }
        ]
        rows = rowsRaw.map((r) => ({
          code: r.code, name: lang === 'ar' ? r.name_ar : r.name_en, amount: money(r.amount), inst: money(r.installment_amount),
          paid: money(r.paid), rem: money(r.amount - r.paid), start: monthLabel(r.start_month, lang)
        }))
        totals = { amount: money(rowsRaw.reduce((a, r) => a + r.amount, 0)), rem: money(rowsRaw.reduce((a, r) => a + (r.amount - r.paid), 0)) }
      } else if (type === 'cost') {
        title = `${t('reportCost')} — ${monthLabel(month, lang)}`
        const run = await q('SELECT * FROM payroll_runs WHERE month=?', [month])
        const slips = run.length ? await q('SELECT * FROM payslips WHERE run_id=?', [run[0].id]) : []
        const byDept = new Map()
        for (const s of slips) {
          const k = lang === 'ar' ? s.dept_ar : s.dept_en
          const cur = byDept.get(k) || { count: 0, gross: 0, ins: 0, net: 0 }
          byDept.set(k, { count: cur.count + 1, gross: cur.gross + s.gross, ins: cur.ins + s.insurance_employer, net: cur.net + s.net })
        }
        const totalGross = [...byDept.values()].reduce((a, v) => a + v.gross, 0) || 1
        columns = [
          { key: 'dept', label: t('department') }, { key: 'count', label: t('empCount'), num: true },
          { key: 'gross', label: t('gross'), num: true }, { key: 'ins', label: t('employerInsurance'), num: true },
          { key: 'cost', label: t('employerCost'), num: true }, { key: 'share', label: t('costShare'), num: true }
        ]
        rows = [...byDept.entries()].map(([dept, v]) => ({
          dept, count: v.count, gross: money(v.gross), ins: money(v.ins), cost: money(v.gross + v.ins),
          share: `${Math.round((v.gross / totalGross) * 100)}%`
        }))
      } else if (type === 'headcount') {
        title = t('reportHeadcount')
        const rowsRaw = await q(
          `SELECT e.*, d.name_ar d_ar, d.name_en d_en, p.name_ar p_ar, p.name_en p_en, c.basic_salary, c.housing_allowance, c.transport_allowance, c.other_allowance
             FROM employees e LEFT JOIN departments d ON d.id=e.department_id LEFT JOIN positions p ON p.id=e.position_id
             LEFT JOIN contracts c ON c.employee_id=e.id AND c.status='active' ORDER BY e.code`)
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'dept', label: t('department') },
          { key: 'pos', label: t('position') }, { key: 'hire', label: t('hireDate') }, { key: 'gross', label: t('gross'), num: true },
          { key: 'status', label: t('status') }
        ]
        rows = rowsRaw.map((r) => ({
          code: r.code, name: lang === 'ar' ? r.name_ar : r.name_en, dept: lang === 'ar' ? r.d_ar : r.d_en,
          pos: lang === 'ar' ? r.p_ar : r.p_en, hire: fmtDate(r.hire_date, lang),
          gross: money((r.basic_salary || 0) + (r.housing_allowance || 0) + (r.transport_allowance || 0) + (r.other_allowance || 0)),
          status: t(r.status)
        }))
      } else {
        title = t('reportEos')
        const rowsRaw = await q(
          `SELECT e.*, c.basic_salary, c.housing_allowance, c.transport_allowance, c.other_allowance
             FROM employees e LEFT JOIN contracts c ON c.employee_id=e.id AND c.status='active' WHERE e.status='active' ORDER BY e.code`)
        columns = [
          { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'hire', label: t('hireDate') },
          { key: 'years', label: t('yearsOfService'), num: true }, { key: 'wage', label: t('monthlyWage'), num: true },
          { key: 'amount', label: t('eosAmount'), num: true }
        ]
        for (const r of rowsRaw) {
          const wage = (r.basic_salary || 0) + (r.housing_allowance || 0) + (r.transport_allowance || 0) + (r.other_allowance || 0)
          const res = await window.api.eosCompute({ hire_date: r.hire_date, end_date: todayISO(), monthly_wage: wage, reason: 'resignation' })
          rows.push({ code: r.code, name: lang === 'ar' ? r.name_ar : r.name_en, hire: fmtDate(r.hire_date, lang), years: res.years, wage: money(wage), amount: money(res.amount) })
        }
      }
      setData({ columns, rows, totals, landscape, title })
    } finally {
      setBusy(false)
    }
  }

  const html = useMemo(() => {
    if (!data) return ''
    return printDoc({
      title: data.title, subtitle: `${data.rows.length} ${lang === 'ar' ? 'سجل' : 'records'}`,
      company: { name: lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en, address: lang === 'ar' ? settings?.company_address_ar : settings?.company_address_en, phone: settings?.company_phone },
      lang, landscape: data.landscape,
      body: reportTable({ columns: data.columns, rows: data.rows, totals: data.totals, lang })
    })
  }, [data, lang, settings])

  const exportPdf = async () => {
    if (!data) return
    const res = await window.api.exportPdf({ filename: `report-${type}-${month}.pdf`, html, landscape: data.landscape })
    if (res.path) toast(t('pdfDone'))
  }
  const exportCsv = async () => {
    if (!data) return
    const res = await window.api.exportCsv({ filename: `report-${type}-${month}.csv`, columns: data.columns, rows: data.rows })
    if (res.path) toast(t('exportDone'))
  }

  return (
    <>
      <div className="card">
        <div className="card-h">
          <div className="toolbar">
            <select value={type} onChange={(e) => { setType(e.target.value); setData(null) }} style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }}>
              {types.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <select value={month} onChange={(e) => setMonth(e.target.value)} style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }}>
              {monthOptions().map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
            </select>
            <button className="btn" disabled={busy} onClick={build}><Icon name="chart" size={14} /> {busy ? '...' : t('generateReport')}</button>
          </div>
          <div className="btn-group">
            <button className="btn btn-ghost btn-sm" disabled={!data} onClick={() => setPreview(true)}><Icon name="printer" size={14} /> {t('preview')}</button>
            <button className="btn btn-ghost btn-sm" disabled={!data} onClick={exportCsv}><Icon name="download" size={14} /> {t('exportCsv')}</button>
            <button className="btn btn-gold btn-sm" disabled={!data} onClick={exportPdf}><Icon name="printer" size={14} /> {t('exportPdf')}</button>
          </div>
        </div>
        {!data ? (
          <div className="card-b"><Empty text={t('generateReport')} icon="chart" /></div>
        ) : (
          <div className="tbl-wrap" style={{ maxHeight: '58vh' }}>
            <table className="tbl">
              <thead><tr>{data.columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''}>{c.label}</th>)}</tr></thead>
              <tbody>{data.rows.map((r, i) => <tr key={i}>{data.columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{r[c.key]}</td>)}</tr>)}</tbody>
              {data.totals && <tfoot><tr>{data.columns.map((c, i) => <td key={c.key} className={c.num ? 'num' : ''}>{i === 0 ? t('total') : data.totals[c.key] || ''}</td>)}</tr></tfoot>}
            </table>
          </div>
        )}
        <div className="tbl-foot"><span>{data ? `${data.rows.length} ${lang === 'ar' ? 'سجل' : 'records'}` : '—'}</span><span className="mono-sm">{data?.title || ''}</span></div>
      </div>

      {preview && (
        <Modal title={data.title} sub={t('previewTitle')} onClose={() => setPreview(false)} size="wide"
          footer={<>
            <button className="btn btn-ghost" onClick={() => setPreview(false)}>{t('close')}</button>
            <button className="btn btn-gold" onClick={exportPdf}><Icon name="printer" size={14} /> {t('exportPdf')}</button>
          </>}>
          <iframe className="preview-frame" srcDoc={html} title="report" />
        </Modal>
      )}
    </>
  )
}
