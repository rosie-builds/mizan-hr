import React, { useCallback, useEffect, useState } from 'react'
import { Badge, Empty, Icon, Kpi, Modal, useToast } from '../components/ui.jsx'
import { currentMonth, money, monthLabel, monthOptions, statusTone, fmtDate } from '../lib/format.js'
import { printDoc, payslipBody, reportTable } from '../lib/print.js'

export default function Payroll({ t, lang, settings, toast }) {
  const [month, setMonth] = useState(currentMonth())
  const [run, setRun] = useState(null)
  const [slips, setSlips] = useState([])
  const [busy, setBusy] = useState(false)
  const [slip, setSlip] = useState(null)
  const [preview, setPreview] = useState(null)

  const load = useCallback(async () => {
    const r = await window.api.query('SELECT * FROM payroll_runs WHERE month=?', [month])
    if (r.length) {
      const full = await window.api.payrollRun(r[0].id)
      setRun(full.run)
      setSlips(full.slips)
    } else {
      setRun(null)
      setSlips([])
    }
  }, [month])

  useEffect(() => { load() }, [load])

  const generate = async () => {
    setBusy(true)
    try {
      await window.api.payrollGenerate(month)
      await load()
      toast(t('savedOk'))
    } catch (e) {
      toast(String(e.message || e), 'err')
    } finally {
      setBusy(false)
    }
  }

  const approve = async () => {
    if (!run) return
    await window.api.payrollApprove(run.id)
    await load()
    toast(t('approvedRun'))
  }

  const markPaid = async () => {
    if (!run) return
    await window.api.payrollMarkPaid(run.id)
    await load()
    toast(t('paid'))
  }

  const totals = slips.reduce((a, s) => ({
    gross: a.gross + s.gross, net: a.net + s.net, tax: a.tax + s.tax,
    ins: a.ins + s.insurance_employee, empIns: a.empIns + s.insurance_employer,
    deds: a.deds + s.absence_deduction + s.late_deduction + s.loan_deduction + s.other_deduction
  }), { gross: 0, net: 0, tax: 0, ins: 0, empIns: 0, deds: 0 })

  const slipHtml = (s) => printDoc({
    title: `${t('payslip')} — ${monthLabel(s.month, lang)}`,
    subtitle: `${s.code} · ${lang === 'ar' ? s.name_ar : s.name_en}`,
    company: { name: lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en, address: lang === 'ar' ? settings?.company_address_ar : settings?.company_address_en, phone: settings?.company_phone },
    lang, body: payslipBody({ slip: s, lang, settings })
  })

  const registerHtml = () => {
    const columns = [
      { key: 'code', label: t('code') }, { key: 'name', label: t('name') },
      { key: 'basic', label: t('basic'), num: true }, { key: 'allow', label: t('allowances'), num: true },
      { key: 'ot', label: t('overtime'), num: true }, { key: 'bonus', label: t('bonusAmount'), num: true },
      { key: 'gross', label: t('gross'), num: true }, { key: 'ins', label: t('insuranceEmployee'), num: true },
      { key: 'tax', label: t('tax'), num: true }, { key: 'loan', label: t('loanDeduction'), num: true },
      { key: 'other', label: t('otherDeduction'), num: true }, { key: 'net', label: t('net'), num: true }
    ]
    const rows = slips.map((s) => ({
      code: s.code, name: lang === 'ar' ? s.name_ar : s.name_en,
      basic: money(s.basic), allow: money(s.housing + s.transport + s.other_allowance), ot: money(s.overtime_amount),
      bonus: money(s.bonus_amount), gross: money(s.gross), ins: money(s.insurance_employee), tax: money(s.tax),
      loan: money(s.loan_deduction), other: money(s.other_deduction + s.absence_deduction + s.late_deduction), net: money(s.net)
    }))
    const tot = { gross: money(totals.gross), ins: money(totals.ins), tax: money(totals.tax), net: money(totals.net) }
    return printDoc({
      title: t('reportPayroll'), subtitle: monthLabel(month, lang),
      company: { name: lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en, address: lang === 'ar' ? settings?.company_address_ar : settings?.company_address_en, phone: settings?.company_phone },
      lang, landscape: true, body: reportTable({ columns, rows, totals: tot, lang })
    })
  }

  const openRegister = () => setPreview({ title: t('reportPayroll'), html: registerHtml() })
  const openSlip = (s) => setPreview({ title: `${t('payslip')} — ${s.code}`, html: slipHtml(s) })

  const exportRegister = async () => {
    const columns = [
      { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'basic', label: t('basic') },
      { key: 'housing', label: t('housing') }, { key: 'transport', label: t('transport') }, { key: 'other', label: t('otherAllow') },
      { key: 'ot', label: t('overtime') }, { key: 'bonus', label: t('bonusAmount') }, { key: 'gross', label: t('gross') },
      { key: 'absence', label: t('absenceDeduction') }, { key: 'late', label: t('lateDeduction') },
      { key: 'ins', label: t('insuranceEmployee') }, { key: 'tax', label: t('tax') }, { key: 'loan', label: t('loanDeduction') },
      { key: 'net', label: t('net') }
    ]
    const rows = slips.map((s) => ({
      code: s.code, name: lang === 'ar' ? s.name_ar : s.name_en, basic: s.basic, housing: s.housing, transport: s.transport,
      other: s.other_allowance, ot: s.overtime_amount, bonus: s.bonus_amount, gross: s.gross, absence: s.absence_deduction,
      late: s.late_deduction, ins: s.insurance_employee, tax: s.tax, loan: s.loan_deduction, net: s.net
    }))
    const res = await window.api.exportCsv({ filename: `payroll-${month}.csv`, columns, rows })
    if (res.path) toast(t('exportDone'))
  }

  return (
    <>
      <div className="card">
        <div className="card-h">
          <div className="toolbar">
            <select value={month} onChange={(e) => setMonth(e.target.value)} style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }}>
              {monthOptions().map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
            </select>
            {run && <Badge tone={statusTone(run.status)}>{t(run.status === 'approved' ? 'approvedRun' : run.status)}</Badge>}
          </div>
          <div className="btn-group">
            {run && <button className="btn btn-ghost btn-sm" onClick={openRegister}><Icon name="printer" size={14} /> {t('preview')}</button>}
            {run && <button className="btn btn-ghost btn-sm" onClick={exportRegister}><Icon name="download" size={14} /> {t('exportCsv')}</button>}
            {run && run.status === 'draft' && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={generate}><Icon name="refresh" size={14} /> {t('regenerate')}</button>}
            {run && run.status === 'draft' && <button className="btn btn-gold btn-sm" onClick={approve}><Icon name="check" size={14} /> {t('approveRun')}</button>}
            {run && run.status === 'approved' && <button className="btn btn-sm" onClick={markPaid}><Icon name="wallet" size={14} /> {t('markPaid')}</button>}
            {!run && <button className="btn" disabled={busy} onClick={generate}><Icon name="refresh" size={14} /> {busy ? '...' : t('generate')}</button>}
          </div>
        </div>

        {!run ? (
          <div className="card-b">
            <div className="empty">
              <div className="big"><Icon name="wallet" size={30} /></div>
              <div style={{ fontWeight: 600 }}>{t('noRun')}</div>
              <div className="hint-line" style={{ maxWidth: 420 }}>{t('runHint')}</div>
              <button className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={generate}><Icon name="refresh" size={14} /> {t('generate')}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="card-b" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 12, borderBottom: '1px solid var(--line-2)' }}>
              <div><div className="mono-sm">{t('gross')}</div><b className="tab" style={{ fontSize: 18 }}>{money(totals.gross)}</b></div>
              <div><div className="mono-sm">{t('insuranceEmployee')}</div><b className="tab" style={{ fontSize: 18 }}>{money(totals.ins)}</b></div>
              <div><div className="mono-sm">{t('tax')}</div><b className="tab" style={{ fontSize: 18 }}>{money(totals.tax)}</b></div>
              <div><div className="mono-sm">{t('totalDeductions')}</div><b className="tab amount-neg" style={{ fontSize: 18 }}>{money(totals.deds)}</b></div>
              <div><div className="mono-sm">{t('netPayroll')}</div><b className="tab" style={{ fontSize: 20, color: 'var(--deep)' }}>{money(totals.net)}</b></div>
              <div><div className="mono-sm">{t('employerCost')}</div><b className="tab" style={{ fontSize: 18 }}>{money(totals.gross + totals.empIns)}</b></div>
            </div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr>
                  <th>{t('employee')}</th><th>{t('department')}</th><th className="num">{t('workingDays')}</th><th className="num">{t('presentDays')}</th>
                  <th className="num">{t('gross')}</th><th className="num">{t('insuranceEmployee')}</th><th className="num">{t('tax')}</th>
                  <th className="num">{t('loanDeduction')}</th><th className="num">{t('otherDeduction')}</th><th className="num">{t('net')}</th><th />
                </tr></thead>
                <tbody>{slips.map((s) => (
                  <tr key={s.id}>
                    <td><div className="emp-cell"><div className="avatar" style={{ width: 27, height: 27, fontSize: 10 }}>{s.code.slice(-2)}</div>
                      <div><div className="nm">{lang === 'ar' ? s.name_ar : s.name_en}</div><div className="cd">{s.code}</div></div></div></td>
                    <td className="mono-sm">{lang === 'ar' ? s.dept_ar : s.dept_en}</td>
                    <td className="num">{s.working_days}</td>
                    <td className="num">{s.present_days}</td>
                    <td className="num">{money(s.gross)}</td>
                    <td className="num">{money(s.insurance_employee)}</td>
                    <td className="num">{money(s.tax)}</td>
                    <td className="num">{money(s.loan_deduction)}</td>
                    <td className="num">{money(s.other_deduction + s.absence_deduction + s.late_deduction)}</td>
                    <td className="num strong">{money(s.net)}</td>
                    <td className="num"><button className="btn btn-ghost btn-sm" onClick={() => openSlip(s)}>{t('payslip')}</button></td>
                  </tr>))}</tbody>
                <tfoot><tr>
                  <td colSpan={4}>{t('total')} · {slips.length}</td>
                  <td className="num">{money(totals.gross)}</td><td className="num">{money(totals.ins)}</td>
                  <td className="num">{money(totals.tax)}</td><td className="num">—</td><td className="num">{money(totals.deds)}</td>
                  <td className="num">{money(totals.net)}</td><td />
                </tr></tfoot>
              </table>
            </div>
            <div className="tbl-foot">
              <span>{monthLabel(month, lang)} · {slips.length} {t('payslips')}</span>
              <span className="mono-sm">{run.approved_at ? `${t('approved')} ${fmtDate(run.approved_at, lang)}` : t('draft')}</span>
            </div>
          </>
        )}
      </div>

      {preview && (
        <Modal title={preview.title} sub={t('previewTitle')} onClose={() => setPreview(null)} size="wide"
          footer={<>
            <button className="btn btn-ghost" onClick={() => setPreview(null)}>{t('close')}</button>
            <button className="btn btn-gold" onClick={async () => {
              const res = await window.api.exportPdf({ filename: `mizan-${month}.pdf`, html: preview.html, landscape: preview.html.includes('landscape') })
              if (res.path) toast(t('pdfDone'))
            }}><Icon name="printer" size={14} /> {t('exportPdf')}</button>
          </>}>
          <iframe className="preview-frame" srcDoc={preview.html} title="preview" />
        </Modal>
      )}
    </>
  )
}
