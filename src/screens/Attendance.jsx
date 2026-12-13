import React, { useMemo, useState } from 'react'
import { Badge, Empty, Field, Icon, Modal, Segmented, useSql, useToast } from '../components/ui.jsx'
import { currentMonth, dayName, dayShort, daysInMonth, dow, fmtDate, hoursFromMinutes, money, monthLabel, monthOptions, todayISO } from '../lib/format.js'

function calc(inT, outT, settings) {
  let late = 0, overtime = 0, worked = 0
  if (inT) {
    const [h, m] = inT.split(':').map(Number)
    late = Math.max(0, h * 60 + m - 9 * 60)
  }
  if (inT && outT) {
    const [h1, m1] = inT.split(':').map(Number)
    const [h2, m2] = outT.split(':').map(Number)
    worked = Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1))
    overtime = Math.max(0, h2 * 60 + m2 - 17 * 60)
  }
  return { late, overtime, worked }
}

export default function Attendance({ t, lang, settings, toast }) {
  const [month, setMonth] = useState(currentMonth())
  const [view, setView] = useState('daily')
  const [date, setDate] = useState(todayISO())
  const [importOpen, setImportOpen] = useState(false)
  const [importData, setImportData] = useState(null)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState({})

  const { rows: emps } = useSql("SELECT id, code, name_ar, name_en, department_id FROM employees WHERE status='active' ORDER BY code")
  const { rows: att, reload } = useSql('SELECT * FROM attendance WHERE date BETWEEN ? AND ?', [`${month}-01`, `${month}-31`])
  const { rows: holidays } = useSql('SELECT * FROM holidays WHERE date BETWEEN ? AND ?', [`${month}-01`, `${month}-31`])

  const attMap = useMemo(() => {
    const m = new Map()
    for (const a of att) m.set(`${a.employee_id}|${a.date}`, a)
    return m
  }, [att])
  const holidaySet = useMemo(() => new Set(holidays.map((h) => h.date)), [holidays])
  const weekend = settings?.weekend || [5, 6]
  const dim = daysInMonth(month)
  const days = Array.from({ length: dim }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)

  const saveRow = async (empId, inT, outT, status = 'present') => {
    const c = calc(inT, outT, settings)
    await window.api.run(
      `INSERT INTO attendance(employee_id,date,check_in,check_out,status,source,late_minutes,overtime_minutes,worked_minutes)
       VALUES (?,?,?,?,?,'manual',?,?,?)
       ON CONFLICT(employee_id,date) DO UPDATE SET check_in=excluded.check_in, check_out=excluded.check_out,
         status=excluded.status, late_minutes=excluded.late_minutes, overtime_minutes=excluded.overtime_minutes, worked_minutes=excluded.worked_minutes`,
      [empId, editing?.date || date, inT || null, outT || null, status, c.late, c.overtime, c.worked]
    )
    reload()
  }

  const saveDaily = async () => {
    for (const [empId, v] of Object.entries(draft)) {
      if (!v || (!v.in && !v.out && !v.status)) continue
      await saveRow(Number(empId), v.in, v.out, v.status || 'present')
    }
    setDraft({})
    toast(t('savedOk'))
  }

  const doImport = async () => {
    const res = await window.api.importSheet({ path: importData?.path })
    if (res.canceled) return
    setImportData(res)
  }

  const applyImport = async () => {
    const rows = importData.rows
    if (!rows.length) return
    let start = 0
    const header = rows[0].map((c) => String(c).toLowerCase())
    if (header.some((h) => /كود|code|تاريخ|date/.test(h))) start = 1
    let ok = 0, skipped = 0
    const byCode = new Map(emps.map((e) => [String(e.code).toLowerCase(), e]))
    for (let i = start; i < rows.length; i++) {
      const r = rows[i]
      if (!r || r.length < 2) { skipped++; continue }
      const code = String(r[0] || '').trim().toLowerCase()
      const emp = byCode.get(code) || byCode.get(code.replace(/^0+/, ''))
      const rawDate = String(r[1] || '').trim()
      const date = /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : rawDate.split(/[/.-]/).reverse().join('-')
      if (!emp || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped++; continue }
      const inT = String(r[2] || '').trim().slice(0, 5)
      const outT = String(r[3] || '').trim().slice(0, 5)
      const c = calc(inT, outT, settings)
      await window.api.run(
        `INSERT INTO attendance(employee_id,date,check_in,check_out,status,source,late_minutes,overtime_minutes,worked_minutes)
         VALUES (?,?,?,?,'present','import',?,?,?)
         ON CONFLICT(employee_id,date) DO UPDATE SET check_in=excluded.check_in, check_out=excluded.check_out,
           status='present', source='import', late_minutes=excluded.late_minutes, overtime_minutes=excluded.overtime_minutes, worked_minutes=excluded.worked_minutes`,
        [emp.id, date, inT || null, outT || null, c.late, c.overtime, c.worked]
      )
      ok++
    }
    setImportOpen(false)
    setImportData(null)
    reload()
    toast(`${t('importDone')}: ${ok} · ${skipped} ${t('rowsSkipped')}`, ok ? 'ok' : 'err')
  }

  const exportCsv = async () => {
    const columns = [
      { key: 'code', label: t('code') }, { key: 'name', label: t('name') }, { key: 'date', label: t('date') },
      { key: 'in', label: t('checkIn') }, { key: 'out', label: t('checkOut') }, { key: 'status', label: t('status') },
      { key: 'late', label: t('late') }, { key: 'ot', label: t('overtime') }
    ]
    const rows = att.map((a) => {
      const e = emps.find((x) => x.id === a.employee_id)
      return { code: e?.code, name: lang === 'ar' ? e?.name_ar : e?.name_en, date: a.date, in: a.check_in || '', out: a.check_out || '', status: t(a.status), late: a.late_minutes || 0, ot: hoursFromMinutes(a.overtime_minutes) }
    })
    const res = await window.api.exportCsv({ filename: `attendance-${month}.csv`, columns, rows })
    if (res.path) toast(t('exportDone'))
  }

  const dayRows = emps.map((e) => ({ e, a: attMap.get(`${e.id}|${date}`) }))
  const presentCount = dayRows.filter((r) => r.a && r.a.status === 'present').length

  return (
    <>
      <div className="card">
        <div className="card-h">
          <div className="toolbar">
            <select value={month} onChange={(e) => setMonth(e.target.value)} style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }}>
              {monthOptions().map((m) => <option key={m} value={m}>{monthLabel(m, lang)}</option>)}
            </select>
            <Segmented value={view} onChange={setView} options={[{ value: 'daily', label: t('dailyLog') }, { value: 'grid', label: t('monthlyGrid') }]} />
            {view === 'daily' && (
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }} />
            )}
          </div>
          <div className="btn-group">
            <button className="btn btn-ghost btn-sm" onClick={() => setImportOpen(true)}><Icon name="upload" size={14} /> {t('importExcel')}</button>
            <button className="btn btn-ghost btn-sm" onClick={exportCsv}><Icon name="download" size={14} /> {t('exportCsv')}</button>
          </div>
        </div>

        {view === 'daily' ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t('employee')}</th><th>{t('status')}</th><th>{t('checkIn')}</th><th>{t('checkOut')}</th><th className="num">{t('late')}</th><th className="num">{t('overtime')}</th></tr></thead>
              <tbody>
                {dayRows.map(({ e, a }) => {
                  const d = draft[e.id] || { in: a?.check_in || '', out: a?.check_out || '', status: a?.status || 'present' }
                  const setD = (k, v) => setDraft((s) => ({ ...s, [e.id]: { ...d, [k]: v } }))
                  return (
                    <tr key={e.id}>
                      <td><div className="emp-cell"><div className="avatar" style={{ width: 27, height: 27, fontSize: 10 }}>{e.code.slice(-2)}</div>
                        <div><div className="nm">{lang === 'ar' ? e.name_ar : e.name_en}</div><div className="cd">{e.code}</div></div></div></td>
                      <td>
                        <select value={d.status} onChange={(ev) => setD('status', ev.target.value)} style={{ height: 30, border: '1px solid var(--line)', borderRadius: 8, padding: '0 6px', background: '#fff', fontSize: 12 }}>
                          <option value="present">{t('present')}</option><option value="absent">{t('absent')}</option>
                          <option value="leave">{t('leaveStatus')}</option><option value="remote">{t('remote')}</option>
                        </select>
                      </td>
                      <td><input type="time" value={d.in} onChange={(ev) => setD('in', ev.target.value)} style={{ height: 30, border: '1px solid var(--line)', borderRadius: 8, padding: '0 6px', width: 110 }} /></td>
                      <td><input type="time" value={d.out} onChange={(ev) => setD('out', ev.target.value)} style={{ height: 30, border: '1px solid var(--line)', borderRadius: 8, padding: '0 6px', width: 110 }} /></td>
                      <td className="num">{calc(d.in, d.out, settings).late}</td>
                      <td className="num">{hoursFromMinutes(calc(d.in, d.out, settings).overtime)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tbl-wrap" style={{ padding: '10px 12px 16px' }}>
            <table className="grid-att">
              <thead>
                <tr>
                  <th style={{ textAlign: 'start', minWidth: 130 }}>{t('employee')}</th>
                  {days.map((d) => {
                    const w = weekend.includes(dow(d)) || holidaySet.has(d)
                    return <th key={d} style={{ opacity: w ? 0.4 : 1 }}>{Number(d.slice(8, 10))}<div style={{ fontSize: 8 }}>{dayShort(d, lang)}</div></th>
                  })}
                </tr>
              </thead>
              <tbody>
                {emps.map((e) => (
                  <tr key={e.id}>
                    <td style={{ textAlign: 'start', fontSize: 11.5, whiteSpace: 'nowrap', paddingInlineEnd: 6 }}>
                      {lang === 'ar' ? e.name_ar : e.name_en}
                    </td>
                    {days.map((d) => {
                      const a = attMap.get(`${e.id}|${d}`)
                      const off = weekend.includes(dow(d)) || holidaySet.has(d)
                      const future = d > todayISO()
                      const cls = future ? 'future' : off && !a ? 'w' : !a ? 'miss' : a.status === 'present' || a.status === 'remote' ? 'p' : a.status === 'absent' ? 'a' : 'l'
                      const label = future ? '' : !a ? (off ? '·' : '') : a.status === 'present' ? '✓' : a.status === 'absent' ? '✕' : 'إ'
                      return (
                        <td key={d}>
                          <div className={`att-cell ${cls}`} title={`${d} ${a ? a.check_in || '' : ''}`}
                            onClick={() => !future && (setEditing({ emp: e, date: d, row: a }), setDraft({}))}>{label}</div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row-between" style={{ marginTop: 10, fontSize: 11, color: 'var(--muted)' }}>
              <span>{lang === 'ar' ? 'اضغط على أي خلية عشان تعدلها' : 'Click any cell to edit'}</span>
              <span className="pill-row">
                <Badge tone="ok">{t('present')}</Badge><Badge tone="bad">{t('absent')}</Badge><Badge tone="warn">{t('leaveStatus')}</Badge>
              </span>
            </div>
          </div>
        )}
        <div className="tbl-foot">
          <span>{fmtDate(date, lang)} · {dayName(date, lang)}</span>
          <span className="tab">{t('presentToday')}: {presentCount} / {emps.length}</span>
        </div>
      </div>

      {view === 'daily' && (
        <div className="row-between">
          <span className="hint-line">{lang === 'ar' ? 'التعديلات بتتحسب تلقائيًا (تأخير بعد ٩:٠٠، إضافي بعد ٥:٠٠).' : 'Lateness after 09:00 and overtime after 17:00 are computed automatically.'}</span>
          <button className="btn" onClick={saveDaily}><Icon name="check" size={14} /> {t('saveAttendance')}</button>
        </div>
      )}

      {editing && (
        <Modal title={`${lang === 'ar' ? editing.emp.name_ar : editing.emp.name_en} · ${fmtDate(editing.date, lang)}`} onClose={() => setEditing(null)} size="slim"
          footer={<>
            <button className="btn btn-ghost" onClick={() => setEditing(null)}>{t('cancel')}</button>
            <button className="btn" onClick={async () => {
              const v = draft[editing.emp.id] || { in: editing.row?.check_in || '', out: editing.row?.check_out || '', status: editing.row?.status || 'present' }
              await saveRow(editing.emp.id, v.in, v.out, v.status)
              setEditing(null)
              toast(t('savedOk'))
            }}>{t('save')}</button>
          </>}>
          {(() => {
            const v = draft[editing.emp.id] || { in: editing.row?.check_in || '', out: editing.row?.check_out || '', status: editing.row?.status || 'present' }
            const set = (k, val) => setDraft({ [editing.emp.id]: { ...v, [k]: val } })
            return (
              <div className="form-grid">
                <Field label={t('status')}>
                  <select value={v.status} onChange={(e) => set('status', e.target.value)}>
                    <option value="present">{t('present')}</option><option value="absent">{t('absent')}</option>
                    <option value="leave">{t('leaveStatus')}</option><option value="remote">{t('remote')}</option>
                  </select>
                </Field>
                <Field label={t('checkIn')}><input type="time" value={v.in} onChange={(e) => set('in', e.target.value)} /></Field>
                <Field label={t('checkOut')}><input type="time" value={v.out} onChange={(e) => set('out', e.target.value)} /></Field>
                <Field label={t('late')}><input value={calc(v.in, v.out, settings).late} disabled /></Field>
              </div>
            )
          })()}
        </Modal>
      )}

      {importOpen && (
        <Modal title={t('importExcel')} sub={t('importHelp')} onClose={() => { setImportOpen(false); setImportData(null) }} size="wide"
          footer={<>
            <button className="btn btn-ghost" onClick={() => { setImportOpen(false); setImportData(null) }}>{t('cancel')}</button>
            <button className="btn" onClick={doImport}><Icon name="upload" size={14} /> {t('chooseFile')}</button>
            <button className="btn btn-gold" disabled={!importData} onClick={applyImport}>{t('importExcel')}</button>
          </>}>
          {!importData ? (
            <div className="empty"><div className="big"><Icon name="upload" size={28} /></div><div>{t('importHelp')}</div></div>
          ) : (
            <>
              <div className="row-between" style={{ marginBottom: 10 }}>
                <b>{importData.name}</b>
                <span className="mono-sm">{importData.rows.length} {lang === 'ar' ? 'صف' : 'rows'}</span>
              </div>
              <div className="tbl-wrap" style={{ maxHeight: 320, border: '1px solid var(--line)', borderRadius: 10 }}>
                <table className="tbl">
                  <tbody>{importData.rows.slice(0, 12).map((r, i) => <tr key={i}>{r.slice(0, 5).map((c, j) => <td key={j} className="mono-sm">{String(c)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}
