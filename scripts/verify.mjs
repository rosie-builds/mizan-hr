import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const OUT = process.env.SHOTS || '/downloads/screenshots'
const DB = '/tmp/mizan-verify/mizan.db'
const EXPORTS = '/tmp/mizan-exports'
fs.rmSync('/tmp/mizan-verify', { recursive: true, force: true })
fs.rmSync(EXPORTS, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const errors = []
const app = await electron.launch({
  args: ['.', '--no-sandbox'],
  cwd: ROOT,
  env: {
    ...process.env,
    MIZAN_DB: DB,
    MIZAN_EXPORT_DIR: EXPORTS,
    MIZAN_IMPORT_PATH: path.join(ROOT, 'samples', 'attendance-sample.xlsx')
  }
})
const page = await app.firstWindow()
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
await page.setViewportSize({ width: 1500, height: 950 })
await page.waitForSelector('.nav-item', { timeout: 30000 })
await page.evaluate(() => localStorage.setItem('mizan.lang', 'ar'))
await page.reload()
await page.waitForSelector('.nav-item', { timeout: 30000 })

const shot = async (name) => {
  await page.waitForTimeout(600)
  await page.screenshot({ path: path.join(OUT, `${name}.png`) })
  console.log('shot', name)
}
const nav = async (label) => {
  await page.locator('.nav-item', { hasText: label }).first().click()
  await page.waitForTimeout(700)
}
const clickText = async (text, opts = {}) => {
  const loc = page.getByText(text, { exact: false }).first()
  await loc.click(opts)
  await page.waitForTimeout(600)
}

const report = {}

// 1 dashboard
await page.waitForTimeout(1200)
await shot('01-dashboard-ar')
report.headcount = await page.evaluate(() => window.api.query("SELECT COUNT(*) c FROM employees WHERE status='active'"))

// 2 employees
await nav('الموظفين')
await shot('02-employees')
const rowsBefore = await page.evaluate(() => window.api.query('SELECT COUNT(*) c FROM employees'))

// 3 add employee
await page.getByText('موظف جديد').first().click()
await page.waitForTimeout(400)
await page.locator('.modal .field', { hasText: 'الاسم (AR)' }).locator('input').fill('طارق سامي عبد الفتاح')
await page.locator('.modal .field', { hasText: 'الاسم (EN)' }).locator('input').fill('Tarek Samy Abdelfattah')
await page.locator('.modal .field', { hasText: 'الموبايل' }).locator('input').fill('01234567890')
await page.locator('.modal .field', { hasText: 'القسم' }).locator('select').selectOption({ index: 2 })
await page.waitForTimeout(300)
await page.locator('.modal .field', { hasText: 'الوظيفة' }).locator('select').selectOption({ index: 1 })
await page.locator('.modal .field', { hasText: 'الراتب الأساسي' }).locator('input').fill('9800')
await page.locator('.modal .field', { hasText: 'بدل سكن' }).locator('input').fill('1500')
await page.locator('.modal .field', { hasText: 'بدل مواصلات' }).locator('input').fill('900')
await shot('03-employee-new-modal')
await page.locator('.modal-f .btn:not(.btn-ghost)').click()
await page.waitForTimeout(1200)
report.rowsAfterInsert = await page.evaluate(() => window.api.query('SELECT COUNT(*) c FROM employees'))

// 4 employee file
await nav('الموظفين')
await page.locator('table.tbl tbody tr').nth(3).locator('button').click()
await page.waitForTimeout(900)
await shot('04-employee-file')
await page.locator('.tabs button', { hasText: 'العقد' }).click()
await page.waitForTimeout(500)
await shot('05-employee-contract')

// 5 attendance
await nav('الحضور والانصراف')
await shot('06-attendance-daily')
await page.locator('.seg button', { hasText: 'شبكة الشهر' }).click()
await page.waitForTimeout(800)
await shot('07-attendance-grid')

// import excel
await page.getByText('استيراد من Excel').first().click()
await page.waitForTimeout(400)
await page.getByText('اختار الملف').first().click()
await page.waitForTimeout(1200)
await shot('08-attendance-import')
await page.locator('.modal-f .btn-gold').click()
await page.waitForTimeout(1500)
report.importToast = await page.locator('.toast').first().textContent().catch(() => null)

// 6 leave
await nav('الإجازات')
await shot('09-leave')
const pendingBefore = await page.evaluate(() => window.api.query("SELECT COUNT(*) c FROM leave_requests WHERE status='pending'"))
await page.locator('table.tbl tbody tr').filter({ hasText: 'بلال' }).first().locator('button', { hasText: 'موافقة' }).click()
await page.waitForTimeout(1000)
report.pendingBefore = pendingBefore
report.pendingAfter = await page.evaluate(() => window.api.query("SELECT COUNT(*) c FROM leave_requests WHERE status='pending'"))
await shot('10-leave-approved')

// 7 loans
await nav('السلف والخصومات')
await shot('11-loans')

// 8 payroll: generate for current month
await nav('الرواتب')
await shot('12-payroll-empty')
await page.getByText('احتساب الشهر').first().click()
await page.waitForTimeout(2500)
await shot('13-payroll-run')
report.payrollRows = await page.locator('table.tbl tbody tr').count()
const totals = await page.evaluate(() => window.api.query("SELECT month,status,total_gross,total_net FROM payroll_runs ORDER BY month"))
report.runs = totals

// payslip modal
await page.locator('table.tbl tbody tr').first().locator('button', { hasText: 'قسيمة الراتب' }).click()
await page.waitForTimeout(700)
await shot('14-payslip')
await page.locator('.modal-f .btn-gold').click()
await page.waitForTimeout(1500)
await page.locator('.modal-h .btn-icon').click()
await page.waitForTimeout(400)

// register preview
await page.locator('.btn-ghost', { hasText: 'معاينة' }).first().click()
await page.waitForTimeout(1200)
await shot('15-payroll-register')
await page.locator('.modal-h .btn-icon').click()
await page.waitForTimeout(300)

// 9 reports
await nav('التقارير')
await page.getByText('تكوين التقرير').first().click()
await page.waitForTimeout(1500)
await shot('16-reports')
await page.locator('.btn-ghost', { hasText: 'معاينة' }).first().click()
await page.waitForTimeout(1200)
await shot('17-report-preview')
await page.locator('.modal-f .btn-gold').click()
await page.waitForTimeout(1800)
await page.locator('.modal-h .btn-icon').click()

// 10 eos
await nav('نهاية الخدمة')
await page.locator('.card select').first().selectOption({ index: 5 })
await page.waitForTimeout(600)
await page.getByText('احسب').first().click()
await page.waitForTimeout(900)
await shot('18-eos')

// 11 settings
await nav('الإعدادات')
await shot('19-settings')

// 12 english
await page.locator('.seg button', { hasText: 'EN' }).first().click()
await page.waitForTimeout(700)
await page.locator('.nav-item', { hasText: 'Dashboard' }).first().click()
await page.waitForTimeout(1200)
await shot('20-dashboard-en')
await page.locator('.nav-item', { hasText: 'Payroll' }).first().click()
await page.waitForTimeout(1200)
await shot('21-payroll-en')

report.exports = fs.existsSync(EXPORTS) ? fs.readdirSync(EXPORTS) : []
report.errors = errors
console.log('REPORT ' + JSON.stringify(report, null, 2))
await app.close()
