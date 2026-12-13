import React, { useEffect, useState } from 'react'
import { Badge, Field, Icon, Kpi, useSql, useToast } from '../components/ui.jsx'
import { fmtDate, money, todayISO } from '../lib/format.js'

export default function EndOfService({ t, lang, settings, toast }) {
  const { rows: emps } = useSql(
    `SELECT e.id, e.code, e.name_ar, e.name_en, e.hire_date, c.basic_salary, c.housing_allowance, c.transport_allowance, c.other_allowance
       FROM employees e LEFT JOIN contracts c ON c.employee_id=e.id AND c.status='active' ORDER BY e.code`, [])
  const [form, setForm] = useState({ employee_id: '', end_date: todayISO(), reason: 'resignation', wage: '' })
  const [result, setResult] = useState(null)
  const [table, setTable] = useState([])

  const emp = emps.find((e) => String(e.id) === String(form.employee_id))

  useEffect(() => {
    if (emp) {
      const wage = (emp.basic_salary || 0) + (emp.housing_allowance || 0) + (emp.transport_allowance || 0) + (emp.other_allowance || 0)
      setForm((f) => ({ ...f, wage }))
    }
  }, [form.employee_id])

  const compute = async () => {
    if (!emp) { toast(t('requiredFields'), 'err'); return }
    const res = await window.api.eosCompute({
      hire_date: emp.hire_date, end_date: form.end_date, monthly_wage: Number(form.wage) || 0, reason: form.reason
    })
    setResult({ ...res, name: lang === 'ar' ? emp.name_ar : emp.name_en, code: emp.code })
  }

  useEffect(() => {
    ;(async () => {
      const out = []
      for (const e of emps.slice(0, 12)) {
        const wage = (e.basic_salary || 0) + (e.housing_allowance || 0) + (e.transport_allowance || 0) + (e.other_allowance || 0)
        const r = await window.api.eosCompute({ hire_date: e.hire_date, end_date: todayISO(), monthly_wage: wage, reason: 'resignation' })
        out.push({ ...e, ...r, wage })
      }
      setTable(out)
    })()
  }, [emps.length])

  return (
    <>
      <div className="grid-kpi">
        <Kpi label={t('eosAmount')} value={money(result?.amount || 0)} sub={result?.name || t('eosTitle')} tone="accent" icon="award" />
        <Kpi label={t('yearsOfService')} value={result?.years ?? '—'} sub={t('endOfService')} icon="clock" />
        <Kpi label={t('eosBase')} value={money(result?.base || 0)} sub={t('monthlyWage')} tone="gold" icon="coins" />
        <Kpi label={t('reasonLabel')} value={t(form.reason === 'resignation' ? 'resignation' : form.reason === 'dismissal' ? 'dismissal' : 'contractEnd')} sub={result?.factor_note || '—'} icon="file" />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-h"><h3>{t('eosTitle')}</h3><span className="hint">{t('eosNote')}</span></div>
          <div className="card-b">
            <div className="form-grid">
              <Field label={t('employee')} full>
                <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                  <option value="">—</option>
                  {emps.map((e) => <option key={e.id} value={e.id}>{e.code} — {lang === 'ar' ? e.name_ar : e.name_en}</option>)}
                </select>
              </Field>
              <Field label={t('endOfService')}><input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></Field>
              <Field label={t('monthlyWage')}><input type="number" value={form.wage} onChange={(e) => setForm({ ...form, wage: e.target.value })} /></Field>
              <Field label={t('reasonLabel')}>
                <select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
                  <option value="resignation">{t('resignation')}</option>
                  <option value="dismissal">{t('dismissal')}</option>
                  <option value="contract_end">{t('contractEnd')}</option>
                </select>
              </Field>
              <Field label={t('hireDate')}><input value={emp ? fmtDate(emp.hire_date, lang) : '—'} disabled /></Field>
            </div>
            <div className="divider" />
            <div className="row-between">
              <span className="hint-line" style={{ maxWidth: 420 }}>{t('eosRule')}</span>
              <button className="btn" onClick={compute}><Icon name="award" size={14} /> {t('compute')}</button>
            </div>
            {result && (
              <>
                <div className="divider" />
                <div className="line-item"><span>{t('yearsOfService')}</span><span className="num">{result.years}</span></div>
                <div className="line-item"><span>{t('eosBase')}</span><span className="num">{money(result.base)}</span></div>
                <div className="line-item"><span>{result.factor_note}</span><span className="num">× {Math.round(result.factor * 100) / 100}</span></div>
                <div className="net-box"><span className="l">{t('eosAmount')}</span><span className="v">{money(result.amount)} {settings?.currency}</span></div>
              </>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h3>{lang === 'ar' ? 'تقدير لو استقال النهاردة' : 'Estimate if they resigned today'}</h3></div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t('employee')}</th><th className="num">{t('yearsOfService')}</th><th className="num">{t('eosAmount')}</th></tr></thead>
              <tbody>{table.map((r) => (
                <tr key={r.id}><td><div className="nm">{lang === 'ar' ? r.name_ar : r.name_en}</div><div className="cd">{r.code}</div></td>
                  <td className="num">{r.years}</td><td className="num strong">{money(r.amount)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="tbl-foot"><span className="mono-sm">{t('eosNote')}</span></div>
        </div>
      </div>
    </>
  )
}
