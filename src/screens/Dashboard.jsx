import React, { useEffect, useState } from 'react'
import { Icon, Kpi, Badge, Empty } from '../components/ui.jsx'
import { fmtDate, money, monthLabel, todayISO, statusTone, AR_DAYS, EN_DAYS, dow } from '../lib/format.js'

export default function Dashboard({ t, lang, settings, go }) {
  const [d, setD] = useState(null)
  const today = todayISO()

  useEffect(() => {
    const q = (sql, p = []) => window.api.query(sql, p)
    ;(async () => {
      const [head, todayAtt, depts, trend, pending, expiring, lastRun, monthRun, absentWeek] = await Promise.all([
        q("SELECT COUNT(*) c FROM employees WHERE status='active'"),
        q("SELECT status, COUNT(*) c FROM attendance WHERE date=? GROUP BY status", [today]),
        q(`SELECT d.name_ar, d.name_en, COUNT(e.id) c FROM departments d LEFT JOIN employees e ON e.department_id=d.id AND e.status='active' GROUP BY d.id ORDER BY c DESC`),
        q(`SELECT date, SUM(CASE WHEN status='present' THEN 1 ELSE 0 END) p, SUM(CASE WHEN status='absent' THEN 1 ELSE 0 END) a
             FROM attendance WHERE date<=? GROUP BY date ORDER BY date DESC LIMIT 10`, [today]),
        q(`SELECT lr.id, lr.from_date, lr.to_date, lr.days, e.name_ar, e.name_en, lt.name_ar tn_ar, lt.name_en tn_en
             FROM leave_requests lr JOIN employees e ON e.id=lr.employee_id JOIN leave_types lt ON lt.id=lr.leave_type_id
            WHERE lr.status='pending' ORDER BY lr.from_date LIMIT 5`),
        q(`SELECT c.end_date, e.name_ar, e.name_en, e.code FROM contracts c JOIN employees e ON e.id=c.employee_id
            WHERE c.status='active' AND c.end_date IS NOT NULL AND c.end_date BETWEEN date('now') AND date('now','+90 day')
            ORDER BY c.end_date LIMIT 5`),
        q(`SELECT r.* FROM payroll_runs r ORDER BY r.month DESC LIMIT 1`),
        q(`SELECT COALESCE(SUM(total_net),0) net, COALESCE(SUM(total_gross),0) gross, COUNT(*) c FROM payroll_runs WHERE month=?`, [today.slice(0, 7)]),
        q(`SELECT COALESCE(SUM(total_net),0) net FROM payroll_runs WHERE month=?`, [(() => { const dt = new Date(); dt.setMonth(dt.getMonth() - 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}` })()])
      ])
      setD({ head: head[0].c, todayAtt, depts, trend: trend.reverse(), pending, expiring, lastRun: lastRun[0], monthRun: monthRun[0], prevNet: absentWeek[0].net })
    })()
  }, [today])

  if (!d) return <div className="card"><div className="card-b"><div className="skeleton" style={{ width: '40%' }} /></div></div>

  const present = d.todayAtt.find((r) => r.status === 'present')?.c || 0
  const onLeave = d.todayAtt.find((r) => r.status === 'leave')?.c || 0
  const absent = d.todayAtt.find((r) => r.status === 'absent')?.c || 0
  const maxDept = Math.max(1, ...d.depts.map((x) => x.c))
  const maxTrend = Math.max(1, ...d.trend.map((x) => x.p))
  const runLabel = d.lastRun ? `${monthLabel(d.lastRun.month, lang)}` : '—'

  return (
    <>
      <section className="hero">
        <div className="hero-main">
          <h2>{lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en}</h2>
          <p>{lang === 'ar' ? 'ملخص الموارد البشرية والرواتب لشهر' : 'HR & payroll summary for'} {monthLabel(today.slice(0, 7), lang)}</p>
          <div className="hero-stats">
            <div><b>{d.head}</b><span>{t('headcount')}</span></div>
            <div><b>{present}</b><span>{t('presentToday')}</span></div>
            <div><b>{money(d.monthRun.net)}</b><span>{t('netPayroll')}</span></div>
            <div><b>{money(d.prevNet)}</b><span>{t('lastMonth')}</span></div>
          </div>
        </div>
        <div className="hero-side">
          <div className="mini" onClick={() => go('attendance')} style={{ cursor: 'pointer' }}>
            <div className="ic"><Icon name="clock" size={17} /></div>
            <div><b>{present} / {d.head}</b><span>{t('presentToday')} · {fmtDate(today, lang)}</span></div>
          </div>
          <div className="mini" onClick={() => go('leave')} style={{ cursor: 'pointer' }}>
            <div className="ic"><Icon name="calendar" size={17} /></div>
            <div><b>{d.pending.length}</b><span>{t('pendingLeaves')}</span></div>
          </div>
          <div className="mini" onClick={() => go('payroll')} style={{ cursor: 'pointer' }}>
            <div className="ic"><Icon name="wallet" size={17} /></div>
            <div><b>{runLabel}</b><span>{t('recentPayroll')} · {d.lastRun ? t(d.lastRun.status === 'paid' ? 'paid' : d.lastRun.status === 'approved' ? 'approvedRun' : 'draft') : '—'}</span></div>
          </div>
        </div>
      </section>

      <div className="grid-kpi">
        <Kpi label={t('presentToday')} value={present} sub={`${t('absentToday')}: ${absent}`} icon="check" />
        <Kpi label={t('onLeaveToday')} value={onLeave} sub={`${t('pendingLeaves')}: ${d.pending.length}`} icon="calendar" />
        <Kpi label={t('payrollCost')} value={money(d.lastRun?.total_gross || 0)} sub={runLabel} tone="gold" icon="wallet" />
        <Kpi label={t('netPayroll')} value={money(d.lastRun?.total_net || 0)} sub={d.lastRun ? t(d.lastRun.status === 'paid' ? 'paid' : 'approvedRun') : '—'} tone="accent" icon="coins" />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-h">
            <h3>{t('attendanceTrend')}</h3>
            <span className="hint">{d.trend.length} {lang === 'ar' ? 'أيام' : 'days'}</span>
          </div>
          <div className="card-b">
            <div className="cols">
              {d.trend.map((r) => {
                const h = Math.max(4, Math.round((r.p / maxTrend) * 100))
                return (
                  <div className="col" key={r.date}>
                    <div className="stack" style={{ height: `${h}%` }} title={`${r.date}: ${r.p}`} />
                    <div className="lb">{String(Number(r.date.slice(8, 10)))}</div>
                  </div>
                )
              })}
            </div>
            <div className="row-between" style={{ marginTop: 10, fontSize: 11, color: 'var(--muted)' }}>
              <span>{lang === 'ar' ? 'عدد الحاضرين في آخر ١٠ أيام عمل' : 'Present headcount, last 10 workdays'}</span>
              <span className="tab">{present} / {d.head}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h3>{t('deptDistribution')}</h3></div>
          <div className="card-b">
            <div className="bars">
              {d.depts.map((x) => (
                <div className="bar-row" key={x.name_ar}>
                  <span className="nm">{lang === 'ar' ? x.name_ar : x.name_en}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(x.c / maxDept) * 100}%` }} /></div>
                  <span className="v">{x.c}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-h">
            <h3>{t('alerts')}</h3>
            <span className="hint">{d.pending.length + d.expiring.length} {lang === 'ar' ? 'بند' : 'items'}</span>
          </div>
          <div className="card-b" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {d.pending.length === 0 && d.expiring.length === 0 && <Empty text={t('noAlerts')} icon="check" />}
            {d.pending.map((p) => (
              <div key={p.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px dashed var(--line-2)' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{lang === 'ar' ? p.name_ar : p.name_en}</div>
                  <div className="mono-sm">{lang === 'ar' ? p.tn_ar : p.tn_en} · {fmtDate(p.from_date, lang)} → {fmtDate(p.to_date, lang)}</div>
                </div>
                <Badge tone="warn">{p.days} {t('days')}</Badge>
              </div>
            ))}
            {d.expiring.map((c) => (
              <div key={c.code} className="row-between" style={{ padding: '8px 0', borderBottom: '1px dashed var(--line-2)' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{lang === 'ar' ? c.name_ar : c.name_en}</div>
                  <div className="mono-sm">{t('expiringContracts')} · {fmtDate(c.end_date, lang)}</div>
                </div>
                <Badge tone="info">{c.code}</Badge>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h"><h3>{t('recentPayroll')}</h3><span className="hint">{runLabel}</span></div>
          <div className="card-b">
            {!d.lastRun ? (
              <Empty text={t('noRun')} icon="wallet" />
            ) : (
              <>
                <div className="line-item"><span>{t('gross')}</span><span className="num">{money(d.lastRun.total_gross)}</span></div>
                <div className="line-item"><span>{t('totalDeductions')}</span><span className="num amount-neg">{money(d.lastRun.total_deductions)}</span></div>
                <div className="line-item total"><span>{t('netPayroll')}</span><span className="num">{money(d.lastRun.total_net)}</span></div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => go('payroll')}>
                    <Icon name="arrow" size={14} /> {t('payroll')}
                  </button>
                  <button className="btn btn-gold btn-sm" onClick={() => go('reports')}>
                    <Icon name="chart" size={14} /> {t('reports')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
