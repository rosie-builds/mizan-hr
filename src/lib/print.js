import { money, fmtDate, monthLabel } from './format.js'

const CSS = `
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'El Messiri','Inter',sans-serif;color:#16211E;background:#fff;font-size:11.5px;line-height:1.5}
  .page{padding:26px 30px 40px}
  .band{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #12403C;padding-bottom:12px}
  .brand{display:flex;gap:10px;align-items:center}
  .mono{width:38px;height:38px;border:1.5px solid #C8A24A;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:700;color:#12403C;background:#F6F3EC}
  .brand h1{font-size:16px;letter-spacing:.2px}
  .brand p{font-size:9.5px;color:#6E7A74;letter-spacing:.4px}
  .doc{text-align:end}
  .doc h2{font-size:15px;color:#12403C}
  .doc p{font-size:9.5px;color:#6E7A74}
  .meta{display:flex;flex-wrap:wrap;gap:6px 26px;margin:12px 0 14px;font-size:10px;color:#42504B}
  .meta b{color:#16211E;font-weight:600}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  th{font-size:9px;text-transform:uppercase;letter-spacing:.6px;color:#5A6660;text-align:start;padding:6px 7px;border-bottom:1.5px solid #12403C;background:#F6F3EC}
  td{padding:5px 7px;border-bottom:1px solid #E7E0CE;font-size:10.5px}
  tr:nth-child(even) td{background:#FBFAF6}
  td.num,th.num{text-align:end;font-variant-numeric:tabular-nums}
  tfoot td{border-top:1.5px solid #12403C;border-bottom:none;font-weight:700;background:#F6F3EC}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px}
  .card{border:1px solid #E3DCCB;border-radius:9px;padding:10px 12px}
  .card h3{font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:#6E7A74;margin-bottom:7px}
  .row{display:flex;justify-content:space-between;padding:3.5px 0;border-bottom:1px dashed #EFEADA;font-size:10.5px}
  .row:last-child{border-bottom:none}
  .row.total{border-top:1.5px solid #12403C;border-bottom:none;margin-top:4px;padding-top:6px;font-weight:700;font-size:12px}
  .netbar{margin-top:14px;background:#12403C;color:#fff;border-radius:10px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center}
  .netbar .v{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
  .netbar .l{font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#D9C892}
  .sign{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:34px;font-size:10px;color:#42504B}
  .sign div{border-top:1px solid #B9B2A0;padding-top:6px;text-align:center}
  .foot{margin-top:22px;border-top:1px solid #E3DCCB;padding-top:7px;font-size:8.5px;color:#8A948F;display:flex;justify-content:space-between}
  .note{font-size:9px;color:#6E7A74;margin-top:8px;line-height:1.6}
  h4.sec{font-size:11px;margin:16px 0 4px;color:#12403C}
`

export function printDoc({ title, subtitle, company, lang, body, landscape }) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
  <style>/*FONTS*/${CSS}</style></head><body><div class="page">
    <div class="band">
      <div class="brand">
        <div class="mono">م</div>
        <div>
          <h1>${company?.name || 'Mizan'}</h1>
          <p>${company?.address || ''} · ${company?.phone || ''}</p>
        </div>
      </div>
      <div class="doc">
        <h2>${title}</h2>
        <p>${subtitle || ''}</p>
        <p>${lang === 'ar' ? 'تاريخ الطباعة' : 'Printed'}: ${fmtDate(new Date().toISOString(), lang)}</p>
      </div>
    </div>
    ${body}
    <div class="foot"><span>${company?.name || 'Mizan HR'}</span><span>${lang === 'ar' ? 'نظام ميزان للموارد البشرية' : 'Mizan HR system'}</span></div>
  </div></body></html>`
}

export function payslipBody({ slip, employee, company, lang, settings }) {
  const t = (ar, en) => (lang === 'ar' ? ar : en)
  const row = (l, v, cls = '') => `<div class="row ${cls}"><span>${l}</span><span>${v}</span></div>`
  const earnings =
    row(t('الراتب الأساسي', 'Basic'), money(slip.basic)) +
    row(t('بدل سكن', 'Housing'), money(slip.housing)) +
    row(t('بدل مواصلات', 'Transport'), money(slip.transport)) +
    row(t('بدلات أخرى', 'Other allowances'), money(slip.other_allowance)) +
    row(t('إضافي', 'Overtime'), money(slip.overtime_amount)) +
    row(t('مكافآت', 'Bonuses'), money(slip.bonus_amount)) +
    row(t('إجمالي المستحقات', 'Total earnings'), money(slip.gross), 'total')
  const deduct =
    row(t('خصم غياب', 'Absence'), money(slip.absence_deduction)) +
    row(t('خصم تأخير', 'Lateness'), money(slip.late_deduction)) +
    row(t('تأمينات اجتماعية', 'Social insurance'), money(slip.insurance_employee)) +
    row(t('ضريبة كسب العمل', 'Income tax'), money(slip.tax)) +
    row(t('خصم سلفة', 'Loan'), money(slip.loan_deduction)) +
    row(t('خصومات أخرى', 'Other'), money(slip.other_deduction)) +
    row(t('إجمالي الاستقطاعات', 'Total deductions'), money(
      slip.absence_deduction + slip.late_deduction + slip.insurance_employee + slip.tax + slip.loan_deduction + slip.other_deduction
    ), 'total')
  return `
  <div class="meta">
    <span>${t('الموظف', 'Employee')}: <b>${lang === 'ar' ? slip.name_ar : slip.name_en}</b></span>
    <span>${t('الكود', 'Code')}: <b>${slip.code}</b></span>
    <span>${t('القسم', 'Department')}: <b>${lang === 'ar' ? slip.dept_ar : slip.dept_en}</b></span>
    <span>${t('الشهر', 'Month')}: <b>${monthLabel(slip.month, lang)}</b></span>
    ${employee?.national_id ? `<span>${t('الرقم القومي', 'National ID')}: <b>${employee.national_id}</b></span>` : ''}
  </div>
  <div class="grid">
    <div class="card"><h3>${t('المستحقات', 'Earnings')}</h3>${earnings}</div>
    <div class="card"><h3>${t('الاستقطاعات', 'Deductions')}</h3>${deduct}</div>
  </div>
  <div class="grid" style="margin-top:10px">
    <div class="card"><h3>${t('بيانات الحضور', 'Attendance')}</h3>
      ${row(t('أيام العمل', 'Work days'), slip.working_days)}
      ${row(t('أيام الحضور', 'Present'), slip.present_days)}
      ${row(t('أيام الغياب', 'Absent'), slip.absent_days)}
      ${row(t('إجازة مدفوعة', 'Paid leave'), slip.paid_leave_days)}
      ${row(t('ساعات إضافي', 'Overtime hours'), Number(slip.overtime_hours || 0).toFixed(1))}
    </div>
    <div class="card"><h3>${t('حصة الشركة', 'Employer side')}</h3>
      ${row(t('تأمينات الشركة', 'Employer insurance'), money(slip.insurance_employer))}
      ${row(t('تكلفة الشركة الإجمالية', 'Total employer cost'), money(slip.gross + slip.insurance_employer), 'total')}
    </div>
  </div>
  <div class="netbar"><span class="l">${t('صافي الراتب المستحق', 'Net payable')}</span><span class="v">${money(slip.net)} ${settings?.currency || 'EGP'}</span></div>
  <div class="sign">
    <div>${t('توقيع الموظف', 'Employee signature')}</div>
    <div>${t('المدير المالي / الموارد البشرية', 'Finance / HR')}</div>
  </div>
  <div class="note">${t('هذه القسيمة صادرة إلكترونيًا من نظام ميزان. أي تعديل يدوي يحتاج اعتماد الموارد البشرية.', 'This payslip was generated by Mizan HR. Manual changes require HR approval.')}</div>`
}

export function reportTable({ columns, rows, totals, lang }) {
  const head = columns.map((c) => `<th class="${c.num ? 'num' : ''}">${c.label}</th>`).join('')
  const body = rows
    .map((r) => `<tr>${columns.map((c) => `<td class="${c.num ? 'num' : ''}">${r[c.key] ?? ''}</td>`).join('')}</tr>`)
    .join('')
  const foot = totals
    ? `<tfoot><tr>${columns.map((c, i) => `<td class="${c.num ? 'num' : ''}">${i === 0 ? (lang === 'ar' ? 'الإجمالي' : 'Total') : totals[c.key] ?? ''}</td>`).join('')}</tr></tfoot>`
    : ''
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table>`
}
