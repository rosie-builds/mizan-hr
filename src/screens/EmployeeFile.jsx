import React, { useEffect, useState } from 'react'
import { Badge, Empty, Field, Icon, Modal, Tabs, useSql, useToast } from '../components/ui.jsx'
import { fmtDate, initials, money, monthLabel, statusTone, hoursFromMinutes } from '../lib/format.js'
import { printDoc, payslipBody, reportTable } from '../lib/print.js'

export default function EmployeeFile({ t, lang, settings, go, toast, employeeId }) {
  const [tab, setTab] = useState('info')
  const [slip, setSlip] = useState(null)
  const { rows: empRows, reload } = useSql(
    `SELECT e.*, d.name_ar d_ar, d.name_en d_en, p.name_ar p_ar, p.name_en p_en,
            c.id c_id, c.type c_type, c.start_date c_start, c.end_date c_end, c.basic_salary, c.housing_allowance,
            c.transport_allowance, c.other_allowance, c.contract_no, c.annual_leave_days, c.notice_days
       FROM employees e LEFT JOIN departments d ON d.id=e.department_id LEFT JOIN positions p ON p.id=e.position_id
       LEFT JOIN contracts c ON c.employee_id=e.id AND c.status='active' WHERE e.id=?`,
    [employeeId]
  )
  const emp = empRows[0]
  const [contract, setContract] = useState(null)

  useEffect(() => {
    if (emp && !contract)
      setContract({
        basic_salary: emp.basic_salary || 0, housing_allowance: emp.housing_allowance || 0,
        transport_allowance: emp.transport_allowance || 0, other_allowance: emp.other_allowance || 0,
        c_type: emp.c_type || 'open', c_end: emp.c_end || '', annual_leave_days: emp.annual_leave_days || 21
      })
  }, [emp, contract])

  const { rows: att } = useSql('SELECT * FROM attendance WHERE employee_id=? ORDER BY date DESC LIMIT 40', [employeeId])
  const { rows: balances } = useSql(
    `SELECT lb.*, lt.name_ar tn_ar, lt.name_en tn_en, lt.color FROM leave_balances lb JOIN leave_types lt ON lt.id=lb.leave_type_id
      WHERE lb.employee_id=? AND lb.year=? ORDER BY lt.id`, [employeeId, new Date().getFullYear()]
  )
  const { rows: requests } = useSql(
    `SELECT lr.*, lt.name_ar tn_ar, lt.name_en tn_en FROM leave_requests lr JOIN leave_types lt ON lt.id=lr.leave_type_id
      WHERE lr.employee_id=? ORDER BY lr.from_date DESC LIMIT 10`, [employeeId]
  )
  const { rows: loans } = useSql(
    `SELECT l.*, COALESCE((SELECT SUM(amount) FROM loan_payments p WHERE p.loan_id=l.id),0) paid FROM loans l WHERE l.employee_id=? ORDER BY l.id DESC`,
    [employeeId]
  )
  const { rows: slips } = useSql(
    `SELECT s.*, r.month, r.status run_status FROM payslips s JOIN payroll_runs r ON r.id=s.run_id WHERE s.employee_id=? ORDER BY r.month DESC LIMIT 14`,
    [employeeId]
  )
  const { rows: docs } = useSql('SELECT * FROM documents WHERE employee_id=? ORDER BY id', [employeeId])

  if (!emp) return <Empty text={t('notFound')} icon="users" />

  const name = lang === 'ar' ? emp.name_ar : emp.name_en
  const gross = (emp.basic_salary || 0) + (emp.housing_allowance || 0) + (emp.transport_allowance || 0) + (emp.other_allowance || 0)

  const saveContract = async () => {
    await window.api.run(
      `UPDATE contracts SET basic_salary=?, housing_allowance=?, transport_allowance=?, other_allowance=?, type=?, end_date=?, annual_leave_days=? WHERE id=?`,
      [Number(contract.basic_salary), Number(contract.housing_allowance), Number(contract.transport_allowance),
        Number(contract.other_allowance), contract.c_type, contract.c_end || null, Number(contract.annual_leave_days), emp.c_id]
    )
    toast(t('contractSaved'))
    reload()
  }

  const exportFile = async () => {
    const rows = [
      [t('code'), emp.code], [t('name'), name], [t('nationalId'), emp.national_id || '—'], [t('phone'), emp.phone || '—'],
      [t('department'), lang === 'ar' ? emp.d_ar : emp.d_en], [t('position'), lang === 'ar' ? emp.p_ar : emp.p_en],
      [t('hireDate'), fmtDate(emp.hire_date, lang)], [t('basic'), money(emp.basic_salary)], [t('gross'), money(gross)],
      [t('insuranceNo'), emp.insurance_number || '—'], [t('taxCard'), emp.tax_card || '—'], [t('bankAccount'), emp.bank_account || '—']
    ]
    const table = `<table><tbody>${rows.map((r) => `<tr><td style="width:180px;color:#6E7A74">${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table>`
    const attRows = att.slice(0, 15).map((a) => ({
      d: fmtDate(a.date, lang), i: a.check_in || '—', o: a.check_out || '—', s: t(a.status), l: a.late_minutes || 0
    }))
    const html = printDoc({
      title: t('employeeFile'), subtitle: `${emp.code} · ${name}`,
      company: { name: lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en, address: lang === 'ar' ? settings?.company_address_ar : settings?.company_address_en, phone: settings?.company_phone },
      lang,
      body: table + `<h4 class="sec">${t('attendanceTitle')}</h4>` + reportTable({
        columns: [{ key: 'd', label: t('date') }, { key: 'i', label: t('checkIn') }, { key: 'o', label: t('checkOut') }, { key: 's', label: t('status') }, { key: 'l', label: t('late'), num: true }],
        rows: attRows, lang
      })
    })
    const res = await window.api.exportPdf({ filename: `${emp.code}-file.pdf`, html })
    if (res.path) toast(t('pdfDone'))
  }

  const exportPayslip = async (s) => {
    const html = printDoc({
      title: `${t('payslip')} — ${monthLabel(s.month, lang)}`,
      subtitle: `${s.code} · ${lang === 'ar' ? s.name_ar : s.name_en}`,
      company: { name: lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en, address: lang === 'ar' ? settings?.company_address_ar : settings?.company_address_en, phone: settings?.company_phone },
      lang, body: payslipBody({ slip: s, employee: emp, lang, settings })
    })
    const res = await window.api.exportPdf({ filename: `payslip-${s.code}-${s.month}.pdf`, html })
    if (res.path) toast(t('pdfDone'))
  }

  return (
    <>
      <div className="card">
        <div className="card-b" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div className="avatar lg">{initials(name)}</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ fontSize: 19 }}>{name}</h2>
              <Badge tone={statusTone(emp.status)}>{t(emp.status)}</Badge>
            </div>
            <div className="mono-sm" style={{ marginTop: 2 }}>
              {emp.code} · {lang === 'ar' ? emp.d_ar : emp.d_en} · {lang === 'ar' ? emp.p_ar : emp.p_en} · {t('hireDate')}: {fmtDate(emp.hire_date, lang)}
            </div>
          </div>
          <div style={{ textAlign: 'end' }}>
            <div className="mono-sm">{t('grossSalary')}</div>
            <div style={{ fontSize: 22, fontWeight: 600 }} className="tab">{money(gross)}</div>
          </div>
          <div className="btn-group">
            <button className="btn btn-ghost btn-sm" onClick={() => go('employees')}><Icon name="arrow" size={14} /> {t('employees')}</button>
            <button className="btn btn-ghost btn-sm" onClick={exportFile}><Icon name="printer" size={14} /> PDF</button>
          </div>
        </div>
        <Tabs
          value={tab} onChange={setTab}
          items={[
            { value: 'info', label: t('personal') }, { value: 'contract', label: t('contract') },
            { value: 'att', label: t('attendance') }, { value: 'leave', label: t('leave') },
            { value: 'loans', label: t('loansTab') }, { value: 'slips', label: t('payslipsTab') }, { value: 'docs', label: t('documents') }
          ]}
        />
      </div>

      {tab === 'info' && (
        <div className="two-col">
          <div className="card"><div className="card-h"><h3>{t('personal')}</h3></div><div className="card-b">
            <dl className="kv">
              <dt>{t('nationalId')}</dt><dd className="tab">{emp.national_id || '—'}</dd>
              <dt>{t('phone')}</dt><dd className="tab">{emp.phone || '—'}</dd>
              <dt>{t('email')}</dt><dd>{emp.email || '—'}</dd>
              <dt>{t('birthDate')}</dt><dd className="tab">{fmtDate(emp.birth_date, lang)}</dd>
              <dt>{t('gender')}</dt><dd>{emp.gender === 'F' ? t('female') : t('male')}</dd>
              <dt>{t('marital')}</dt><dd>{t(emp.marital_status === 'married' ? 'married' : 'single')}</dd>
              <dt>{t('city')}</dt><dd>{emp.city || '—'}</dd>
              <dt>{t('address')}</dt><dd>{emp.address || '—'}</dd>
              <dt>{t('insuranceNo')}</dt><dd className="tab">{emp.insurance_number || '—'}</dd>
              <dt>{t('taxCard')}</dt><dd className="tab">{emp.tax_card || '—'}</dd>
              <dt>{t('bankName')}</dt><dd>{emp.bank_name || '—'}</dd>
              <dt>{t('bankAccount')}</dt><dd className="tab">{emp.bank_account || '—'}</dd>
            </dl>
          </div></div>
          <div className="card"><div className="card-h"><h3>{t('leave')}</h3></div><div className="card-b">
            {balances.map((b) => (
              <div className="line-item" key={b.id}>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 3, background: b.color, marginInlineEnd: 7 }} />{lang === 'ar' ? b.tn_ar : b.tn_en}</span>
                <span className="num">{b.used} / {b.entitled + b.carried}</span>
              </div>
            ))}
          </div></div>
        </div>
      )}

      {tab === 'contract' && contract && (
        <div className="card"><div className="card-h"><h3>{t('contract')} · {emp.contract_no}</h3>
          <button className="btn btn-sm" onClick={saveContract}><Icon name="check" size={14} /> {t('save')}</button></div>
          <div className="card-b">
            <div className="form-grid three">
              <Field label={t('basic')}><input type="number" value={contract.basic_salary} onChange={(e) => setContract({ ...contract, basic_salary: e.target.value })} /></Field>
              <Field label={t('housing')}><input type="number" value={contract.housing_allowance} onChange={(e) => setContract({ ...contract, housing_allowance: e.target.value })} /></Field>
              <Field label={t('transport')}><input type="number" value={contract.transport_allowance} onChange={(e) => setContract({ ...contract, transport_allowance: e.target.value })} /></Field>
              <Field label={t('otherAllow')}><input type="number" value={contract.other_allowance} onChange={(e) => setContract({ ...contract, other_allowance: e.target.value })} /></Field>
              <Field label={t('contractType')}>
                <select value={contract.c_type} onChange={(e) => setContract({ ...contract, c_type: e.target.value })}>
                  <option value="open">{t('open')}</option><option value="fixed">{t('fixed')}</option>
                </select>
              </Field>
              <Field label={t('endDate')}><input type="date" value={contract.c_end} onChange={(e) => setContract({ ...contract, c_end: e.target.value })} /></Field>
              <Field label={t('annualLeave')}><input type="number" value={contract.annual_leave_days} onChange={(e) => setContract({ ...contract, annual_leave_days: e.target.value })} /></Field>
              <Field label={t('startDate')}><input value={fmtDate(emp.c_start, lang)} disabled /></Field>
              <Field label={t('noticeDays')}><input value={emp.notice_days || 30} disabled /></Field>
            </div>
            <div className="divider" />
            <div className="row-between"><span className="hint-line">{t('grossSalary')}</span><b className="tab" style={{ fontSize: 18 }}>{money(gross)}</b></div>
          </div>
        </div>
      )}

      {tab === 'att' && (
        <div className="card"><div className="card-h"><h3>{t('attendanceTitle')}</h3><span className="hint">{t('lastMonth')} + {t('thisMonth')}</span></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('date')}</th><th>{t('day')}</th><th>{t('checkIn')}</th><th>{t('checkOut')}</th><th className="num">{t('late')}</th><th className="num">{t('overtime')}</th><th>{t('status')}</th></tr></thead>
            <tbody>{att.map((a) => (
              <tr key={a.id}>
                <td className="num">{fmtDate(a.date, lang)}</td>
                <td className="mono-sm">{a.date}</td>
                <td className="num">{a.check_in || '—'}</td>
                <td className="num">{a.check_out || '—'}</td>
                <td className="num">{a.late_minutes || 0}</td>
                <td className="num">{hoursFromMinutes(a.overtime_minutes)}</td>
                <td><Badge tone={statusTone(a.status)}>{t(a.status === 'leave' ? 'leaveStatus' : a.status)}</Badge></td>
              </tr>))}</tbody>
          </table></div>
        </div>
      )}

      {tab === 'leave' && (
        <div className="card"><div className="card-h"><h3>{t('leaveRequests')}</h3></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('leaveType')}</th><th>{t('from')}</th><th>{t('to')}</th><th className="num">{t('days')}</th><th>{t('reason')}</th><th>{t('status')}</th></tr></thead>
            <tbody>{requests.map((r) => (
              <tr key={r.id}><td>{lang === 'ar' ? r.tn_ar : r.tn_en}</td><td className="num">{fmtDate(r.from_date, lang)}</td>
                <td className="num">{fmtDate(r.to_date, lang)}</td><td className="num">{r.days}</td><td>{r.reason}</td>
                <td><Badge tone={statusTone(r.status)}>{t(r.status)}</Badge></td></tr>))}</tbody>
          </table></div>
        </div>
      )}

      {tab === 'loans' && (
        <div className="card"><div className="card-h"><h3>{t('loansTab')}</h3></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('amount')}</th><th className="num">{t('installment')}</th><th className="num">{t('paidTotal')}</th><th className="num">{t('remainingAmount')}</th><th>{t('startMonth')}</th><th>{t('status')}</th></tr></thead>
            <tbody>{loans.map((l) => (
              <tr key={l.id}><td className="num">{money(l.amount)}</td><td className="num">{money(l.installment_amount)}</td>
                <td className="num">{money(l.paid)}</td><td className="num amount-neg">{money(l.amount - l.paid)}</td>
                <td className="num">{monthLabel(l.start_month, lang)}</td>
                <td><Badge tone={l.amount - l.paid <= 0 ? 'ok' : 'warn'}>{l.amount - l.paid <= 0 ? t('paid') : t('active')}</Badge></td></tr>))}</tbody>
          </table>{loans.length === 0 && <Empty text={t('noData')} icon="coins" />}</div>
        </div>
      )}

      {tab === 'slips' && (
        <div className="card"><div className="card-h"><h3>{t('payslipsTab')}</h3></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('month')}</th><th className="num">{t('gross')}</th><th className="num">{t('tax')}</th><th className="num">{t('insuranceEmployee')}</th><th className="num">{t('net')}</th><th>{t('status')}</th><th /></tr></thead>
            <tbody>{slips.map((s) => (
              <tr key={s.id}><td>{monthLabel(s.month, lang)}</td><td className="num">{money(s.gross)}</td><td className="num">{money(s.tax)}</td>
                <td className="num">{money(s.insurance_employee)}</td><td className="num strong">{money(s.net)}</td>
                <td><Badge tone={statusTone(s.run_status)}>{t(s.run_status === 'approved' ? 'approvedRun' : s.run_status)}</Badge></td>
                <td className="num"><button className="btn btn-ghost btn-sm" onClick={() => setSlip(s)}>{t('view')}</button></td></tr>))}</tbody>
          </table>{slips.length === 0 && <Empty text={t('noData')} icon="wallet" />}</div>
        </div>
      )}

      {tab === 'docs' && (
        <div className="card"><div className="card-h"><h3>{t('documents')}</h3></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('name')}</th><th>{t('kind')}</th><th>{t('from')}</th><th>{t('to')}</th></tr></thead>
            <tbody>{docs.map((d) => (
              <tr key={d.id}><td>{d.title}</td><td className="mono-sm">{d.type}</td><td className="num">{fmtDate(d.issue_date, lang)}</td>
                <td className="num">{d.expiry_date ? fmtDate(d.expiry_date, lang) : '—'}</td></tr>))}</tbody>
          </table>{docs.length === 0 && <Empty text={t('noData')} icon="doc" />}</div>
        </div>
      )}

      {slip && (
        <Modal title={`${t('payslip')} — ${monthLabel(slip.month, lang)}`} sub={`${slip.code} · ${lang === 'ar' ? slip.name_ar : slip.name_en}`} onClose={() => setSlip(null)} size="wide"
          footer={<>
            <button className="btn btn-ghost" onClick={() => setSlip(null)}>{t('close')}</button>
            <button className="btn btn-gold" onClick={() => exportPayslip(slip)}><Icon name="printer" size={14} /> {t('exportPdf')}</button>
          </>}>
          <div className="payslip-grid">
            <div>
              <div className="line-item"><span>{t('basic')}</span><span className="num">{money(slip.basic)}</span></div>
              <div className="line-item"><span>{t('housing')}</span><span className="num">{money(slip.housing)}</span></div>
              <div className="line-item"><span>{t('transport')}</span><span className="num">{money(slip.transport)}</span></div>
              <div className="line-item"><span>{t('otherAllow')}</span><span className="num">{money(slip.other_allowance)}</span></div>
              <div className="line-item"><span>{t('overtime')}</span><span className="num">{money(slip.overtime_amount)}</span></div>
              <div className="line-item"><span>{t('bonusAmount')}</span><span className="num">{money(slip.bonus_amount)}</span></div>
              <div className="line-item total"><span>{t('gross')}</span><span className="num">{money(slip.gross)}</span></div>
            </div>
            <div>
              <div className="line-item"><span>{t('absenceDeduction')}</span><span className="num">{money(slip.absence_deduction)}</span></div>
              <div className="line-item"><span>{t('lateDeduction')}</span><span className="num">{money(slip.late_deduction)}</span></div>
              <div className="line-item"><span>{t('insuranceEmployee')}</span><span className="num">{money(slip.insurance_employee)}</span></div>
              <div className="line-item"><span>{t('tax')}</span><span className="num">{money(slip.tax)}</span></div>
              <div className="line-item"><span>{t('loanDeduction')}</span><span className="num">{money(slip.loan_deduction)}</span></div>
              <div className="line-item"><span>{t('otherDeduction')}</span><span className="num">{money(slip.other_deduction)}</span></div>
              <div className="line-item total"><span>{t('totalDeductions')}</span><span className="num">{money(slip.absence_deduction + slip.late_deduction + slip.insurance_employee + slip.tax + slip.loan_deduction + slip.other_deduction)}</span></div>
            </div>
          </div>
          <div className="net-box"><span className="l">{t('net')}</span><span className="v">{money(slip.net)} {settings?.currency}</span></div>
        </Modal>
      )}
    </>
  )
}
