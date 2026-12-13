import React, { useMemo, useState } from 'react'
import { Badge, Empty, Field, Icon, Kpi, Modal, Segmented, useSql, useToast } from '../components/ui.jsx'
import { fmtDate, statusTone, todayISO } from '../lib/format.js'

export default function Leave({ t, lang, toast }) {
  const [tab, setTab] = useState('requests')
  const [form, setForm] = useState(null)
  const year = new Date().getFullYear()
  const { rows: requests, reload } = useSql(
    `SELECT lr.*, e.name_ar, e.name_en, e.code, lt.name_ar tn_ar, lt.name_en tn_en, lt.color
       FROM leave_requests lr JOIN employees e ON e.id=lr.employee_id JOIN leave_types lt ON lt.id=lr.leave_type_id
      ORDER BY CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END, lr.from_date DESC`, [])
  const { rows: types } = useSql('SELECT * FROM leave_types ORDER BY id')
  const { rows: emps } = useSql("SELECT id, code, name_ar, name_en FROM employees WHERE status='active' ORDER BY code")
  const { rows: balances, reload: reloadBal } = useSql(
    `SELECT lb.*, e.code, e.name_ar, e.name_en, lt.name_ar tn_ar, lt.name_en tn_en FROM leave_balances lb
       JOIN employees e ON e.id=lb.employee_id JOIN leave_types lt ON lt.id=lb.leave_type_id WHERE lb.year=? ORDER BY e.code, lt.id`, [year])

  const pending = requests.filter((r) => r.status === 'pending')
  const matrix = useMemo(() => {
    const map = new Map()
    for (const b of balances) {
      if (!map.has(b.employee_id)) map.set(b.employee_id, { code: b.code, name_ar: b.name_ar, name_en: b.name_en, items: {} })
      map.get(b.employee_id).items[b.leave_type_id] = b
    }
    return [...map.values()]
  }, [balances])

  const daysBetween = (a, b) => {
    if (!a || !b) return 0
    const d1 = new Date(a + 'T00:00:00')
    const d2 = new Date(b + 'T00:00:00')
    let n = 0
    for (let d = new Date(d1); d <= d2; d.setDate(d.getDate() + 1)) {
      if (![5, 6].includes(d.getDay())) n++
    }
    return n
  }

  const decide = async (r, status) => {
    await window.api.run("UPDATE leave_requests SET status=?, decided_at=datetime('now'), decided_by='HR' WHERE id=?", [status, r.id])
    if (status === 'approved') {
      await window.api.run(
        `UPDATE leave_balances SET used = used + ? WHERE employee_id=? AND year=? AND leave_type_id=?`,
        [r.days, r.employee_id, Number(r.from_date.slice(0, 4)), r.leave_type_id]
      )
      const start = new Date(r.from_date + 'T00:00:00')
      const end = new Date(r.to_date + 'T00:00:00')
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const iso = d.toISOString().slice(0, 10)
        if ([5, 6].includes(d.getDay())) continue
        await window.api.run(
          `INSERT INTO attendance(employee_id,date,status,source,notes) VALUES (?,?,'leave','manual','إجازة معتمدة')
           ON CONFLICT(employee_id,date) DO UPDATE SET status='leave'`,
          [r.employee_id, iso]
        )
      }
    }
    toast(status === 'approved' ? t('approved') : t('rejected'))
    reload(); reloadBal()
  }

  const save = async () => {
    if (!form?.employee_id || !form?.from_date || !form?.to_date) { toast(t('requiredFields'), 'err'); return }
    const days = daysBetween(form.from_date, form.to_date)
    await window.api.run(
      `INSERT INTO leave_requests(employee_id, leave_type_id, from_date, to_date, days, reason, status)
       VALUES (?,?,?,?,?,?, 'pending')`,
      [Number(form.employee_id), Number(form.leave_type_id), form.from_date, form.to_date, days, form.reason]
    )
    setForm(null)
    reload()
    toast(t('savedOk'))
  }

  return (
    <>
      <div className="grid-kpi">
        <Kpi label={t('pendingLeaves')} value={pending.length} sub={t('leaveRequests')} icon="calendar" />
        <Kpi label={t('approved')} value={requests.filter((r) => r.status === 'approved').length} sub={`${year}`} icon="check" />
        <Kpi label={t('days')} value={requests.filter((r) => r.status === 'approved').reduce((a, r) => a + r.days, 0)} sub={t('used')} tone="gold" icon="clock" />
        <Kpi label={t('balances')} value={matrix.length} sub={t('employeesCount')} tone="accent" icon="users" />
      </div>

      <div className="card">
        <div className="card-h">
          <Segmented value={tab} onChange={setTab} options={[{ value: 'requests', label: t('leaveRequests') }, { value: 'balances', label: t('balances') }]} />
          <button className="btn btn-sm" onClick={() => setForm({ employee_id: '', leave_type_id: 1, from_date: todayISO(), to_date: todayISO(), reason: '' })}>
            <Icon name="plus" size={14} /> {t('newRequest')}
          </button>
        </div>

        {tab === 'requests' ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t('employee')}</th><th>{t('leaveType')}</th><th>{t('from')}</th><th>{t('to')}</th><th className="num">{t('days')}</th><th>{t('reason')}</th><th>{t('status')}</th><th /></tr></thead>
              <tbody>{requests.map((r) => (
                <tr key={r.id}>
                  <td><div className="emp-cell"><div className="avatar" style={{ width: 27, height: 27, fontSize: 10 }}>{r.code.slice(-2)}</div>
                    <div><div className="nm">{lang === 'ar' ? r.name_ar : r.name_en}</div><div className="cd">{r.code}</div></div></div></td>
                  <td><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 3, background: r.color, marginInlineEnd: 6 }} />{lang === 'ar' ? r.tn_ar : r.tn_en}</td>
                  <td className="num">{fmtDate(r.from_date, lang)}</td>
                  <td className="num">{fmtDate(r.to_date, lang)}</td>
                  <td className="num">{r.days}</td>
                  <td className="mono-sm">{r.reason}</td>
                  <td><Badge tone={statusTone(r.status)}>{t(r.status)}</Badge></td>
                  <td className="num">
                    {r.status === 'pending' && (
                      <span style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn btn-sm" onClick={() => decide(r, 'approved')}>{t('approve')}</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => decide(r, 'rejected')}>{t('reject')}</button>
                      </span>
                    )}
                  </td>
                </tr>))}</tbody>
            </table>
            {requests.length === 0 && <Empty text={t('noData')} icon="calendar" />}
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t('employee')}</th>{types.map((ty) => <th key={ty.id} className="num">{lang === 'ar' ? ty.name_ar : ty.name_en}</th>)}</tr></thead>
              <tbody>{matrix.map((m) => (
                <tr key={m.code}>
                  <td><div className="emp-cell"><div className="avatar" style={{ width: 27, height: 27, fontSize: 10 }}>{m.code.slice(-2)}</div>
                    <div><div className="nm">{lang === 'ar' ? m.name_ar : m.name_en}</div><div className="cd">{m.code}</div></div></div></td>
                  {types.map((ty) => {
                    const b = m.items[ty.id]
                    const rem = b ? b.entitled + b.carried - b.used : 0
                    return <td key={ty.id} className="num">
                      <span style={{ color: rem <= 2 && ty.id === 1 ? 'var(--clay)' : 'inherit', fontWeight: 600 }}>{rem}</span>
                      <span className="mono-sm"> / {b ? b.entitled + b.carried : 0}</span>
                    </td>
                  })}
                </tr>))}</tbody>
            </table>
          </div>
        )}
        <div className="tbl-foot"><span>{t('balances')} · {year}</span><span className="mono-sm">{lang === 'ar' ? 'المتبقي / المستحق' : 'remaining / entitled'}</span></div>
      </div>

      {form && (
        <Modal title={t('newRequest')} onClose={() => setForm(null)} size="slim"
          footer={<><button className="btn btn-ghost" onClick={() => setForm(null)}>{t('cancel')}</button><button className="btn" onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label={t('employee')} full>
              <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                <option value="">—</option>
                {emps.map((e) => <option key={e.id} value={e.id}>{e.code} — {lang === 'ar' ? e.name_ar : e.name_en}</option>)}
              </select>
            </Field>
            <Field label={t('leaveType')} full>
              <select value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}>
                {types.map((ty) => <option key={ty.id} value={ty.id}>{lang === 'ar' ? ty.name_ar : ty.name_en}</option>)}
              </select>
            </Field>
            <Field label={t('from')}><input type="date" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} /></Field>
            <Field label={t('to')}><input type="date" value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} /></Field>
            <Field label={t('days')}><input value={daysBetween(form.from_date, form.to_date)} disabled /></Field>
            <Field label={t('reason')} full><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}
