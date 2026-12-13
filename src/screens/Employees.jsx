import React, { useMemo, useState } from 'react'
import { Badge, Empty, Field, Icon, Kpi, Modal, useSql, useToast } from '../components/ui.jsx'
import { fmtDate, initials, money, statusTone, todayISO } from '../lib/format.js'

const emptyForm = {
  code: '', name_ar: '', name_en: '', national_id: '', phone: '', email: '', gender: 'M',
  birth_date: '', marital_status: 'single', city: '', address: '', department_id: '', position_id: '',
  hire_date: todayISO(), status: 'active', insurance_number: '', tax_card: '', bank_name: '', bank_account: '',
  basic_salary: '', housing_allowance: '0', transport_allowance: '0', other_allowance: '0',
  contract_type: 'open', contract_end: '', notes: ''
}

export default function Employees({ t, lang, go, toast }) {
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('')
  const [status, setStatus] = useState('active')
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  const { rows: employees, reload } = useSql(
    `SELECT e.*, d.name_ar d_ar, d.name_en d_en, p.name_ar p_ar, p.name_en p_en, c.basic_salary, c.housing_allowance,
            c.transport_allowance, c.other_allowance
       FROM employees e LEFT JOIN departments d ON d.id=e.department_id LEFT JOIN positions p ON p.id=e.position_id
       LEFT JOIN contracts c ON c.employee_id=e.id AND c.status='active'
      ORDER BY e.code`,
    []
  )
  const { rows: depts } = useSql('SELECT * FROM departments ORDER BY id')
  const { rows: positions } = useSql('SELECT * FROM positions ORDER BY department_id, id')

  const filtered = useMemo(
    () =>
      employees.filter((e) => {
        if (status !== 'all' && e.status !== status) return false
        if (dept && String(e.department_id) !== dept) return false
        if (q) {
          const s = q.toLowerCase()
          if (!(`${e.name_ar} ${e.name_en} ${e.code} ${e.phone || ''}`.toLowerCase().includes(s))) return false
        }
        return true
      }),
    [employees, q, dept, status]
  )

  const totals = useMemo(() => {
    const active = employees.filter((e) => e.status === 'active')
    const gross = active.reduce((a, e) => a + (e.basic_salary || 0) + (e.housing_allowance || 0) + (e.transport_allowance || 0) + (e.other_allowance || 0), 0)
    return { count: active.length, avg: active.length ? gross / active.length : 0, gross }
  }, [employees])

  const openNew = () => {
    const next = String(employees.length + 1).padStart(3, '0')
    setForm({ ...emptyForm, code: `MZ-${next}` })
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async () => {
    if (!form.name_ar || !form.basic_salary || !form.hire_date || !form.department_id) {
      toast(t('requiredFields'), 'err')
      return
    }
    setSaving(true)
    try {
      const res = await window.api.run(
        `INSERT INTO employees(code,name_ar,name_en,national_id,phone,email,gender,birth_date,marital_status,city,address,
            department_id,position_id,hire_date,status,insurance_number,tax_card,bank_name,bank_account,notes)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [form.code, form.name_ar, form.name_en, form.national_id, form.phone, form.email, form.gender, form.birth_date,
          form.marital_status, form.city, form.address, Number(form.department_id), form.position_id ? Number(form.position_id) : null,
          form.hire_date, form.status, form.insurance_number, form.tax_card, form.bank_name, form.bank_account, form.notes]
      )
      await window.api.run(
        `INSERT INTO contracts(employee_id,contract_no,type,start_date,end_date,basic_salary,housing_allowance,transport_allowance,other_allowance,annual_leave_days,signed_date,status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [res.id, `CT-${form.hire_date.slice(0, 4)}-${String(res.id).padStart(3, '0')}`, form.contract_type, form.hire_date,
          form.contract_end || null, Number(form.basic_salary), Number(form.housing_allowance || 0),
          Number(form.transport_allowance || 0), Number(form.other_allowance || 0), 21, form.hire_date, 'active']
      )
      await window.api.query('SELECT 1')
      for (const lt of [1, 2, 3, 4, 5]) {
        await window.api.run(
          'INSERT OR IGNORE INTO leave_balances(employee_id, year, leave_type_id, entitled, used, carried) VALUES (?,?,?,?,0,0)',
          [res.id, Number(todayISO().slice(0, 4)), lt, lt === 1 ? 21 : lt === 2 ? 7 : lt === 3 ? 6 : lt === 5 ? 90 : 0]
        )
      }
      toast(t('employeeSaved'))
      setForm(null)
      reload()
    } catch (e) {
      toast(String(e.message || e), 'err')
    } finally {
      setSaving(false)
    }
  }

  const posForDept = positions.filter((p) => String(p.department_id) === String(form?.department_id))

  return (
    <>
      <div className="grid-kpi">
        <Kpi label={t('headcount')} value={totals.count} sub={`${employees.length} ${t('employeesCount')}`} icon="users" />
        <Kpi label={t('avgSalary')} value={money(totals.avg)} sub={t('grossSalary')} icon="coins" />
        <Kpi label={t('payrollCost')} value={money(totals.gross)} sub={lang === 'ar' ? 'إجمالي شهري' : 'monthly gross'} tone="gold" icon="wallet" />
        <Kpi label={t('activeContracts')} value={employees.filter((e) => e.status === 'active').length} sub={t('active')} tone="accent" icon="briefcase" />
      </div>

      <div className="card">
        <div className="card-h">
          <div className="toolbar" style={{ flex: 1 }}>
            <div className="searchbox" style={{ minWidth: 240 }}>
              <Icon name="search" size={15} />
              <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="field" style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }} value={dept} onChange={(e) => setDept(e.target.value)}>
              <option value="">{t('allDepts')}</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{lang === 'ar' ? d.name_ar : d.name_en}</option>)}
            </select>
            <select className="field" style={{ height: 36, border: '1px solid var(--line)', borderRadius: 9, padding: '0 10px', background: '#fff' }} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">{t('active')}</option>
              <option value="terminated">{t('terminated')}</option>
              <option value="all">{t('all')}</option>
            </select>
          </div>
          <button className="btn" onClick={openNew}><Icon name="plus" size={15} /> {t('addEmployee')}</button>
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('employee')}</th>
                <th>{t('department')}</th>
                <th>{t('position')}</th>
                <th>{t('hireDate')}</th>
                <th className="num">{t('basic')}</th>
                <th className="num">{t('gross')}</th>
                <th>{t('status')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div className="emp-cell">
                      <div className="avatar">{initials(lang === 'ar' ? e.name_ar : e.name_en)}</div>
                      <div>
                        <div className="nm">{lang === 'ar' ? e.name_ar : e.name_en}</div>
                        <div className="cd">{e.code} · {e.phone || '—'}</div>
                      </div>
                    </div>
                  </td>
                  <td>{lang === 'ar' ? e.d_ar : e.d_en}</td>
                  <td>{lang === 'ar' ? e.p_ar : e.p_en}</td>
                  <td className="num">{fmtDate(e.hire_date, lang)}</td>
                  <td className="num">{money(e.basic_salary)}</td>
                  <td className="num">{money((e.basic_salary || 0) + (e.housing_allowance || 0) + (e.transport_allowance || 0) + (e.other_allowance || 0))}</td>
                  <td><Badge tone={statusTone(e.status)}>{t(e.status)}</Badge></td>
                  <td className="num">
                    <button className="btn btn-ghost btn-sm" onClick={() => go('employee', { id: e.id })}>{t('viewProfile')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <Empty text={t('noData')} icon="users" />}
        </div>
        <div className="tbl-foot">
          <span>{filtered.length} / {employees.length} {t('employeesCount')}</span>
          <span className="tab">{t('payrollCost')}: {money(filtered.reduce((a, e) => a + (e.basic_salary || 0), 0))}</span>
        </div>
      </div>

      {form && (
        <Modal
          title={t('addEmployee')}
          sub={lang === 'ar' ? 'البيانات الأساسية والعقد الأول' : 'Basic data and first contract'}
          onClose={() => setForm(null)}
          size="wide"
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setForm(null)}>{t('cancel')}</button>
              <button className="btn" disabled={saving} onClick={save}>{saving ? '...' : t('save')}</button>
            </>
          }
        >
          <div className="form-grid three">
            <Field label={t('code')}><input value={form.code} onChange={set('code')} /></Field>
            <Field label={`${t('name')} (AR)`}><input value={form.name_ar} onChange={set('name_ar')} placeholder="محمد أحمد" /></Field>
            <Field label={`${t('name')} (EN)`}><input value={form.name_en} onChange={set('name_en')} placeholder="Mohamed Ahmed" /></Field>
            <Field label={t('nationalId')}><input value={form.national_id} onChange={set('national_id')} maxLength={14} /></Field>
            <Field label={t('phone')}><input value={form.phone} onChange={set('phone')} placeholder="01xxxxxxxxx" /></Field>
            <Field label={t('email')}><input value={form.email} onChange={set('email')} /></Field>
            <Field label={t('gender')}>
              <select value={form.gender} onChange={set('gender')}><option value="M">{t('male')}</option><option value="F">{t('female')}</option></select>
            </Field>
            <Field label={t('birthDate')}><input type="date" value={form.birth_date} onChange={set('birth_date')} /></Field>
            <Field label={t('marital')}>
              <select value={form.marital_status} onChange={set('marital_status')}>
                <option value="single">{t('single')}</option><option value="married">{t('married')}</option>
              </select>
            </Field>
            <Field label={t('department')}>
              <select value={form.department_id} onChange={set('department_id')}>
                <option value="">—</option>
                {depts.map((d) => <option key={d.id} value={d.id}>{lang === 'ar' ? d.name_ar : d.name_en}</option>)}
              </select>
            </Field>
            <Field label={t('position')}>
              <select value={form.position_id} onChange={set('position_id')}>
                <option value="">—</option>
                {posForDept.map((p) => <option key={p.id} value={p.id}>{lang === 'ar' ? p.name_ar : p.name_en}</option>)}
              </select>
            </Field>
            <Field label={t('hireDate')}><input type="date" value={form.hire_date} onChange={set('hire_date')} /></Field>
            <Field label={t('city')}><input value={form.city} onChange={set('city')} /></Field>
            <Field label={t('address')} full><input value={form.address} onChange={set('address')} /></Field>
            <Field label={t('insuranceNo')}><input value={form.insurance_number} onChange={set('insurance_number')} /></Field>
            <Field label={t('taxCard')}><input value={form.tax_card} onChange={set('tax_card')} /></Field>
            <Field label={t('bankName')}><input value={form.bank_name} onChange={set('bank_name')} /></Field>
            <Field label={t('bankAccount')}><input value={form.bank_account} onChange={set('bank_account')} /></Field>
          </div>
          <div className="divider" />
          <div className="form-grid three">
            <Field label={t('basic')}><input type="number" value={form.basic_salary} onChange={set('basic_salary')} /></Field>
            <Field label={t('housing')}><input type="number" value={form.housing_allowance} onChange={set('housing_allowance')} /></Field>
            <Field label={t('transport')}><input type="number" value={form.transport_allowance} onChange={set('transport_allowance')} /></Field>
            <Field label={t('otherAllow')}><input type="number" value={form.other_allowance} onChange={set('other_allowance')} /></Field>
            <Field label={t('contractType')}>
              <select value={form.contract_type} onChange={set('contract_type')}>
                <option value="open">{t('open')}</option><option value="fixed">{t('fixed')}</option>
              </select>
            </Field>
            <Field label={t('endDate')}><input type="date" value={form.contract_end} onChange={set('contract_end')} disabled={form.contract_type !== 'fixed'} /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}
