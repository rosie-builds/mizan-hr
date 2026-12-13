import React, { useState } from 'react'
import { Badge, Empty, Field, Icon, Kpi, Modal, Segmented, useSql, useToast } from '../components/ui.jsx'
import { currentMonth, fmtDate, money, monthLabel, monthOptions, statusTone } from '../lib/format.js'

export default function Loans({ t, lang, toast }) {
  const [tab, setTab] = useState('loans')
  const [month, setMonth] = useState(currentMonth())
  const [loanForm, setLoanForm] = useState(null)
  const [dedForm, setDedForm] = useState(null)
  const [bonusForm, setBonusForm] = useState(null)

  const { rows: loans, reload: rl } = useSql(
    `SELECT l.*, e.code, e.name_ar, e.name_en,
            COALESCE((SELECT SUM(amount) FROM loan_payments p WHERE p.loan_id=l.id),0) paid
       FROM loans l JOIN employees e ON e.id=l.employee_id ORDER BY l.id DESC`, [])
  const { rows: deds, reload: rd } = useSql(
    `SELECT d.*, e.code, e.name_ar, e.name_en FROM deductions d JOIN employees e ON e.id=d.employee_id ORDER BY d.month DESC, d.id DESC`, [])
  const { rows: bonuses, reload: rb } = useSql(
    `SELECT b.*, e.code, e.name_ar, e.name_en FROM bonuses b JOIN employees e ON e.id=b.employee_id ORDER BY b.month DESC, b.id DESC`, [])
  const { rows: emps } = useSql("SELECT id, code, name_ar, name_en FROM employees WHERE status='active' ORDER BY code")

  const outstanding = loans.reduce((a, l) => a + Math.max(0, l.amount - l.paid), 0)
  const monthDeds = deds.filter((d) => d.month === month).reduce((a, d) => a + d.amount, 0)
  const monthBonuses = bonuses.filter((b) => b.month === month).reduce((a, b) => a + b.amount, 0)

  const saveLoan = async () => {
    const amt = Number(loanForm.amount)
    const n = Number(loanForm.installments) || 1
    if (!loanForm.employee_id || !amt || !n) { toast(t('requiredFields'), 'err'); return }
    await window.api.run(
      'INSERT INTO loans(employee_id, amount, installments, installment_amount, start_month, reason, status) VALUES (?,?,?,?,?,?,?)',
      [Number(loanForm.employee_id), amt, n, Math.round((amt / n) * 100) / 100, loanForm.start_month, loanForm.reason, 'active']
    )
    setLoanForm(null); rl(); toast(t('savedOk'))
  }
  const saveDed = async () => {
    if (!dedForm.employee_id || !dedForm.amount) { toast(t('requiredFields'), 'err'); return }
    await window.api.run('INSERT INTO deductions(employee_id, month, kind, amount, note) VALUES (?,?,?,?,?)',
      [Number(dedForm.employee_id), dedForm.month, dedForm.kind || t('deduction'), Number(dedForm.amount), dedForm.note])
    setDedForm(null); rd(); toast(t('savedOk'))
  }
  const saveBonus = async () => {
    if (!bonusForm.employee_id || !bonusForm.amount) { toast(t('requiredFields'), 'err'); return }
    await window.api.run('INSERT INTO bonuses(employee_id, month, kind, amount, note) VALUES (?,?,?,?,?)',
      [Number(bonusForm.employee_id), bonusForm.month, bonusForm.kind || t('bonus'), Number(bonusForm.amount), bonusForm.note])
    setBonusForm(null); rb(); toast(t('savedOk'))
  }

  return (
    <>
      <div className="grid-kpi">
        <Kpi label={t('remainingAmount')} value={money(outstanding)} sub={`${loans.filter((l) => l.amount - l.paid > 0).length} ${t('loan')}`} tone="accent" icon="coins" />
        <Kpi label={t('deductionsLabel')} value={money(monthDeds)} sub={monthLabel(month, lang)} icon="wallet" />
        <Kpi label={t('bonusAmount')} value={money(monthBonuses)} sub={monthLabel(month, lang)} tone="gold" icon="award" />
        <Kpi label={t('installment')} value={money(loans.reduce((a, l) => a + (l.amount - l.paid > 0 ? l.installment_amount : 0), 0))} sub={lang === 'ar' ? 'إجمالي الأقساط الشهرية' : 'monthly installments'} icon="coins" />
      </div>

      <div className="card">
        <div className="card-h">
          <Segmented value={tab} onChange={setTab} options={[
            { value: 'loans', label: t('loansTab') }, { value: 'deds', label: t('deductionsLabel') }, { value: 'bonuses', label: t('bonusAmount') }
          ]} />
          <div className="btn-group">
            <select value={month} onChange={(e) => setMonth(e.target.value)} style={{ height: 32, border: '1px solid var(--line)', borderRadius: 9, padding: '0 8px', background: '#fff', fontSize: 12 }}>
              {monthOptions().map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
            </select>
            {tab === 'loans' && <button className="btn btn-sm" onClick={() => setLoanForm({ employee_id: '', amount: '', installments: 6, start_month: month, reason: '' })}><Icon name="plus" size={14} /> {t('newLoan')}</button>}
            {tab === 'deds' && <button className="btn btn-sm" onClick={() => setDedForm({ employee_id: '', month, kind: t('deduction'), amount: '', note: '' })}><Icon name="plus" size={14} /> {t('addDeduction')}</button>}
            {tab === 'bonuses' && <button className="btn btn-sm" onClick={() => setBonusForm({ employee_id: '', month, kind: t('bonus'), amount: '', note: '' })}><Icon name="plus" size={14} /> {t('addBonus')}</button>}
          </div>
        </div>

        {tab === 'loans' && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('employee')}</th><th className="num">{t('amount')}</th><th className="num">{t('installment')}</th><th className="num">{t('paidTotal')}</th><th className="num">{t('remainingAmount')}</th><th>{t('startMonth')}</th><th style={{ width: 140 }}> </th></tr></thead>
            <tbody>{loans.map((l) => {
              const pct = Math.min(100, Math.round((l.paid / l.amount) * 100))
              return (
                <tr key={l.id}>
                  <td><div className="emp-cell"><div className="avatar" style={{ width: 27, height: 27, fontSize: 10 }}>{l.code.slice(-2)}</div>
                    <div><div className="nm">{lang === 'ar' ? l.name_ar : l.name_en}</div><div className="cd">{l.reason || l.code}</div></div></div></td>
                  <td className="num">{money(l.amount)}</td>
                  <td className="num">{money(l.installment_amount)} × {l.installments}</td>
                  <td className="num amount-pos">{money(l.paid)}</td>
                  <td className="num amount-neg">{money(Math.max(0, l.amount - l.paid))}</td>
                  <td className="num">{monthLabel(l.start_month, lang)}</td>
                  <td>
                    <div className="bar-track" style={{ height: 6 }}><div className="bar-fill gold" style={{ width: `${pct}%` }} /></div>
                    <div className="mono-sm" style={{ marginTop: 3 }}>{pct}%</div>
                  </td>
                </tr>
              )
            })}</tbody>
          </table>{loans.length === 0 && <Empty text={t('noData')} icon="coins" />}</div>
        )}

        {tab === 'deds' && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('employee')}</th><th>{t('month')}</th><th>{t('kind')}</th><th className="num">{t('amount')}</th><th>{t('notes')}</th></tr></thead>
            <tbody>{deds.map((d) => (
              <tr key={d.id}><td>{lang === 'ar' ? d.name_ar : d.name_en} <span className="mono-sm">{d.code}</span></td>
                <td className="num">{monthLabel(d.month, lang)}</td><td>{d.kind}</td>
                <td className="num amount-neg">{money(d.amount)}</td><td className="mono-sm">{d.note || '—'}</td></tr>
            ))}</tbody>
          </table>{deds.length === 0 && <Empty text={t('noData')} icon="wallet" />}</div>
        )}

        {tab === 'bonuses' && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>{t('employee')}</th><th>{t('month')}</th><th>{t('kind')}</th><th className="num">{t('amount')}</th><th>{t('notes')}</th></tr></thead>
            <tbody>{bonuses.map((b) => (
              <tr key={b.id}><td>{lang === 'ar' ? b.name_ar : b.name_en} <span className="mono-sm">{b.code}</span></td>
                <td className="num">{monthLabel(b.month, lang)}</td><td>{b.kind}</td>
                <td className="num amount-pos">{money(b.amount)}</td><td className="mono-sm">{b.note || '—'}</td></tr>
            ))}</tbody>
          </table>{bonuses.length === 0 && <Empty text={t('noData')} icon="award" />}</div>
        )}
        <div className="tbl-foot">
          <span>{tab === 'loans' ? `${loans.length} ${t('loan')}` : tab === 'deds' ? `${deds.length} ${t('deduction')}` : `${bonuses.length} ${t('bonus')}`}</span>
          <span className="tab">{monthLabel(month, lang)}</span>
        </div>
      </div>

      {loanForm && (
        <Modal title={t('newLoan')} onClose={() => setLoanForm(null)} size="slim"
          footer={<><button className="btn btn-ghost" onClick={() => setLoanForm(null)}>{t('cancel')}</button><button className="btn" onClick={saveLoan}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('employee')} full>
              <select value={loanForm.employee_id} onChange={(e) => setLoanForm({ ...loanForm, employee_id: e.target.value })}>
                <option value="">—</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.code} — {lang === 'ar' ? e.name_ar : e.name_en}</option>)}
              </select>
            </Field>
            <Field label={t('amount')}><input type="number" value={loanForm.amount} onChange={(e) => setLoanForm({ ...loanForm, amount: e.target.value })} /></Field>
            <Field label={t('installments')}><input type="number" value={loanForm.installments} onChange={(e) => setLoanForm({ ...loanForm, installments: e.target.value })} /></Field>
            <Field label={t('installment')}><input value={money(Number(loanForm.amount || 0) / Number(loanForm.installments || 1))} disabled /></Field>
            <Field label={t('startMonth')}><input type="month" value={loanForm.start_month} onChange={(e) => setLoanForm({ ...loanForm, start_month: e.target.value })} /></Field>
            <Field label={t('loanReason')} full><input value={loanForm.reason} onChange={(e) => setLoanForm({ ...loanForm, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {(dedForm || bonusForm) && (
        <Modal title={dedForm ? t('addDeduction') : t('addBonus')} onClose={() => { setDedForm(null); setBonusForm(null) }} size="slim"
          footer={<><button className="btn btn-ghost" onClick={() => { setDedForm(null); setBonusForm(null) }}>{t('cancel')}</button>
            <button className="btn" onClick={dedForm ? saveDed : saveBonus}>{t('save')}</button></>}>
          {(() => {
            const f = dedForm || bonusForm
            const set = (k) => (e) => (dedForm ? setDedForm({ ...f, [k]: e.target.value }) : setBonusForm({ ...f, [k]: e.target.value }))
            return (
              <div className="form-grid">
                <Field label={t('employee')} full>
                  <select value={f.employee_id} onChange={set('employee_id')}><option value="">—</option>
                    {emps.map((e) => <option key={e.id} value={e.id}>{e.code} — {lang === 'ar' ? e.name_ar : e.name_en}</option>)}</select>
                </Field>
                <Field label={t('month')}><input type="month" value={f.month} onChange={set('month')} /></Field>
                <Field label={t('amount')}><input type="number" value={f.amount} onChange={set('amount')} /></Field>
                <Field label={t('kind')} full><input value={f.kind} onChange={set('kind')} /></Field>
                <Field label={t('notes')} full><input value={f.note} onChange={set('note')} /></Field>
              </div>
            )
          })()}
        </Modal>
      )}
    </>
  )
}
