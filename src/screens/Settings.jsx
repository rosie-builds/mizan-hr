import React, { useEffect, useState } from 'react'
import { Field, Icon, useToast } from '../components/ui.jsx'

export default function Settings({ t, lang, settings, setLang }) {
  const toast = useToast()
  const [s, setS] = useState(null)
  const [brackets, setBrackets] = useState([])
  const [meta, setMeta] = useState(null)

  useEffect(() => { if (settings && !s) setS({ ...settings }) }, [settings, s])
  useEffect(() => { if (settings && brackets.length === 0) setBrackets(settings.tax_brackets || []) }, [settings])
  useEffect(() => { window.api.meta().then(setMeta) }, [])

  if (!s) return null
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value })

  const save = async (keys) => {
    for (const k of keys) {
      const v = s[k]
      const val = ['day_divisor', 'working_hours', 'late_grace_minutes', 'overtime_multiplier', 'insurance_employee_rate',
        'insurance_employer_rate', 'insurance_min_wage', 'insurance_max_wage', 'tax_exemption_annual'].includes(k) ? Number(v) : v
      await window.api.settingSet(k, val)
    }
    toast(t('savedOk'))
  }

  const saveBrackets = async () => {
    const clean = brackets.map((b) => ({ upTo: b.upTo === '' || b.upTo == null ? null : Number(b.upTo), rate: Number(b.rate) }))
    await window.api.settingSet('tax_brackets', clean)
    toast(t('savedOk'))
  }

  return (
    <div className="stack-col">
      <div className="two-col">
        <div className="settings-section">
          <h3><Icon name="briefcase" size={16} /> {t('company')}</h3>
          <div className="form-grid">
            <Field label={`${t('companyName')} (AR)`}><input value={s.company_name_ar} onChange={set('company_name_ar')} /></Field>
            <Field label={`${t('companyName')} (EN)`}><input value={s.company_name_en} onChange={set('company_name_en')} /></Field>
            <Field label={`${t('addressLabel')} (AR)`} full><input value={s.company_address_ar} onChange={set('company_address_ar')} /></Field>
            <Field label={`${t('addressLabel')} (EN)`} full><input value={s.company_address_en} onChange={set('company_address_en')} /></Field>
            <Field label={t('phone')}><input value={s.company_phone} onChange={set('company_phone')} /></Field>
            <Field label={t('taxId')}><input value={s.company_tax_id} onChange={set('company_tax_id')} /></Field>
            <Field label={t('currency')}><input value={s.currency} onChange={set('currency')} /></Field>
          </div>
          <div className="divider" />
          <button className="btn btn-sm" onClick={() => save(['company_name_ar', 'company_name_en', 'company_address_ar', 'company_address_en', 'company_phone', 'company_tax_id', 'currency'])}>
            <Icon name="check" size={14} /> {t('saveSettings')}
          </button>
        </div>

        <div className="settings-section">
          <h3><Icon name="clock" size={16} /> {t('workRules')}</h3>
          <div className="form-grid">
            <Field label={t('dayDivisor')}><input type="number" value={s.day_divisor} onChange={set('day_divisor')} /></Field>
            <Field label={t('workingHours')}><input type="number" value={s.working_hours} onChange={set('working_hours')} /></Field>
            <Field label={t('grace')}><input type="number" value={s.late_grace_minutes} onChange={set('late_grace_minutes')} /></Field>
            <Field label={t('overtimeRate')}><input type="number" step="0.1" value={s.overtime_multiplier} onChange={set('overtime_multiplier')} /></Field>
          </div>
          <div className="divider" />
          <h3><Icon name="shield" size={16} /> {t('insurance')}</h3>
          <div className="form-grid">
            <Field label={t('empRate')}><input type="number" step="0.01" value={s.insurance_employee_rate} onChange={set('insurance_employee_rate')} /></Field>
            <Field label={t('erRate')}><input type="number" step="0.01" value={s.insurance_employer_rate} onChange={set('insurance_employer_rate')} /></Field>
            <Field label={t('minWage')}><input type="number" value={s.insurance_min_wage} onChange={set('insurance_min_wage')} /></Field>
            <Field label={t('maxWage')}><input type="number" value={s.insurance_max_wage} onChange={set('insurance_max_wage')} /></Field>
          </div>
          <div className="divider" />
          <button className="btn btn-sm" onClick={() => save(['day_divisor', 'working_hours', 'late_grace_minutes', 'overtime_multiplier', 'insurance_employee_rate', 'insurance_employer_rate', 'insurance_min_wage', 'insurance_max_wage'])}>
            <Icon name="check" size={14} /> {t('saveSettings')}
          </button>
        </div>
      </div>

      <div className="settings-section">
        <h3><Icon name="wallet" size={16} /> {t('taxSettings')}</h3>
        <div className="warn-note" style={{ marginBottom: 12 }}>{t('taxNote')}</div>
        <div className="form-grid" style={{ maxWidth: 420 }}>
          <Field label={t('exemption')}><input type="number" value={s.tax_exemption_annual} onChange={set('tax_exemption_annual')} /></Field>
          <Field label={t('currency')}><input value={s.currency} disabled /></Field>
        </div>
        <div className="tbl-wrap" style={{ marginTop: 12 }}>
          <table className="tbl">
            <thead><tr><th>{t('upTo')}</th><th>{t('rate')}</th></tr></thead>
            <tbody>{brackets.map((b, i) => (
              <tr key={i}>
                <td><input type="number" value={b.upTo ?? ''} placeholder={lang === 'ar' ? 'بلا حد' : 'no limit'}
                  onChange={(e) => setBrackets(brackets.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)))}
                  style={{ height: 30, border: '1px solid var(--line)', borderRadius: 8, padding: '0 8px', width: 140 }} /></td>
                <td><input type="number" step="0.005" value={b.rate}
                  onChange={(e) => setBrackets(brackets.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))}
                  style={{ height: 30, border: '1px solid var(--line)', borderRadius: 8, padding: '0 8px', width: 100 }} /></td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="divider" />
        <button className="btn btn-sm" onClick={async () => { await save(['tax_exemption_annual']); await saveBrackets() }}><Icon name="check" size={14} /> {t('saveSettings')}</button>
      </div>

      <div className="two-col">
        <div className="settings-section">
          <h3><Icon name="settings" size={16} /> {t('language')}</h3>
          <div className="seg">
            <button className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}>{t('arabic')}</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>{t('english')}</button>
          </div>
          <div className="divider" />
          <div className="kv">
            <dt>Version</dt><dd className="tab">{meta?.version || '1.0.0'}</dd>
            <dt>Database</dt><dd className="mono-sm" style={{ wordBreak: 'break-all' }}>{meta?.dbPath}</dd>
          </div>
        </div>

        <div className="settings-section">
          <h3><Icon name="shield" size={16} /> {t('backup')}</h3>
          <div className="btn-group">
            <button className="btn btn-ghost btn-sm" onClick={async () => { const r = await window.api.backup({}); if (r.path) toast(t('exportDone')) }}>
              <Icon name="download" size={14} /> {t('backup')}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={async () => { const r = await window.api.restore({}); if (r.path) toast(t('savedOk')) }}>
              <Icon name="upload" size={14} /> {t('restore')}
            </button>
            <button className="btn btn-clay btn-sm" onClick={async () => {
              if (!confirm(t('resetWarn'))) return
              await window.api.reseed()
              toast(t('savedOk'))
              location.reload()
            }}><Icon name="refresh" size={14} /> {t('resetDemo')}</button>
          </div>
          <div className="hint-line" style={{ marginTop: 10 }}>{lang === 'ar' ? 'النسخة الاحتياطية بتحفظ ملف قاعدة البيانات كامل. الاسترجاع بيستبدل البيانات الحالية.' : 'Backup saves the full database file. Restore replaces current data.'}</div>
        </div>
      </div>
    </div>
  )
}
