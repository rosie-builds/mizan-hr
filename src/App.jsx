import React, { useEffect, useMemo, useState } from 'react'
import { dict } from './i18n.js'
import { Icon, ToastProvider, useSettings, useToast } from './components/ui.jsx'
import { fmtDate, monthLabel, todayISO } from './lib/format.js'
import Dashboard from './screens/Dashboard.jsx'
import Employees from './screens/Employees.jsx'
import EmployeeFile from './screens/EmployeeFile.jsx'
import Attendance from './screens/Attendance.jsx'
import Leave from './screens/Leave.jsx'
import Loans from './screens/Loans.jsx'
import Payroll from './screens/Payroll.jsx'
import EndOfService from './screens/EndOfService.jsx'
import Reports from './screens/Reports.jsx'
import Settings from './screens/Settings.jsx'

const NAV = [
  { group: 'navMain', items: [{ id: 'dashboard', icon: 'dashboard' }, { id: 'employees', icon: 'users' }] },
  {
    group: 'navOps',
    items: [{ id: 'attendance', icon: 'clock' }, { id: 'leave', icon: 'calendar' }, { id: 'payroll', icon: 'wallet' }]
  },
  { group: 'navAdmin', items: [{ id: 'loans', icon: 'coins' }, { id: 'eos', icon: 'award' }, { id: 'reports', icon: 'chart' }, { id: 'settings', icon: 'settings' }] }
]

const TITLES = {
  dashboard: 'dashboard', employees: 'employees', employee: 'employeeFile', attendance: 'attendance',
  leave: 'leave', payroll: 'payroll', loans: 'loans', eos: 'eosTitle', reports: 'reportsTitle', settings: 'settings'
}

function Shell() {
  const [lang, setLang] = useState(localStorage.getItem('mizan.lang') || 'ar')
  const [route, setRoute] = useState({ name: 'dashboard' })
  const [counts, setCounts] = useState({ leaves: 0, draft: 0, employees: 0 })
  const { settings } = useSettings()
  const toast = useToast()

  const t = (k) => dict[lang][k] || k
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
    localStorage.setItem('mizan.lang', lang)
  }, [lang, dir])

  useEffect(() => {
    const load = async () => {
      const [l, d, e] = await Promise.all([
        window.api.query("SELECT COUNT(*) c FROM leave_requests WHERE status='pending'"),
        window.api.query("SELECT COUNT(*) c FROM payroll_runs WHERE status='draft'"),
        window.api.query("SELECT COUNT(*) c FROM employees WHERE status='active'")
      ])
      setCounts({ leaves: l[0].c, draft: d[0].c, employees: e[0].c })
    }
    load()
  }, [route.name])

  const go = (name, params = {}) => setRoute({ name, ...params })
  const page = TITLES[route.name] || 'dashboard'
  const company = lang === 'ar' ? settings?.company_name_ar : settings?.company_name_en

  const screen = useMemo(() => {
    const p = { t, lang, settings, go, toast, reloadCounts: () => setCounts((c) => ({ ...c })) }
    switch (route.name) {
      case 'employees': return <Employees {...p} />
      case 'employee': return <EmployeeFile {...p} employeeId={route.id} />
      case 'attendance': return <Attendance {...p} />
      case 'leave': return <Leave {...p} />
      case 'payroll': return <Payroll {...p} />
      case 'loans': return <Loans {...p} />
      case 'eos': return <EndOfService {...p} />
      case 'reports': return <Reports {...p} />
      case 'settings': return <Settings {...p} setLang={setLang} />
      default: return <Dashboard {...p} />
    }
  }, [route, lang, settings])

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="mono">م</div>
          <div className="txt">
            <b>{t('app')}</b>
            <span>{t('appSub')}</span>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="nav-group">{t(g.group)}</div>
              {g.items.map((it) => (
                <div
                  key={it.id}
                  className={`nav-item ${route.name === it.id || (it.id === 'employees' && route.name === 'employee') ? 'active' : ''}`}
                  onClick={() => go(it.id)}
                >
                  <span className="ic"><Icon name={it.icon} size={17} /></span>
                  <span>{t(it.id === 'eos' ? 'eos' : it.id)}</span>
                  {it.id === 'leave' && counts.leaves > 0 && <span className="badge-count">{counts.leaves}</span>}
                  {it.id === 'payroll' && counts.draft > 0 && <span className="badge-count">{counts.draft}</span>}
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span><span className="dot-live" />{counts.employees} {t('employeesCount')}</span>
          <span style={{ fontSize: 10, letterSpacing: 1 }}>v1.0</span>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="titles">
            <h1>{t(page)}</h1>
            <div className="sub">{company || '—'} · {monthLabel(todayISO().slice(0, 7), lang)}</div>
          </div>
          <div className="grow" />
          <div className="top-actions">
            <span className="mono-sm" style={{ marginInlineEnd: 4 }}>{fmtDate(todayISO(), lang)}</span>
            <div className="seg">
              <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}>عربي</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
            </div>
          </div>
        </header>
        <div className="content">
          <div className="content-inner">{screen}</div>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  )
}
