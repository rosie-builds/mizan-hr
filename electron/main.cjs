const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const Database = require('better-sqlite3')
const { SCHEMA } = require('./schema.cjs')
const { seed } = require('./seed.cjs')
const { computePayroll, savePayrollRun, computeEos, getSettings } = require('./payroll.cjs')

const isDev = process.argv.includes('--dev') || process.env.MIZAN_DEV === '1'
const dbPath = process.env.MIZAN_DB || path.join(app.getPath('userData'), 'mizan.db')
let db = null
let win = null

function openDb() {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)
  const count = db.prepare('SELECT COUNT(*) c FROM employees').get().c
  if (count === 0) seed(db)
  return db
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#F6F3EC',
    show: false,
    title: 'Mizan HR — ميزان',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  })
  Menu.setApplicationMenu(null)
  if (isDev) win.loadURL('http://localhost:5273')
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  win.once('ready-to-show', () => win.show())
}

function fontsDir() {
  const prod = path.join(__dirname, '..', 'dist', 'assets', 'fonts')
  if (fs.existsSync(prod)) return prod
  return path.join(__dirname, '..', 'src', 'assets', 'fonts')
}

function printHtml(html) {
  const dir = fontsDir()
  const faces = [
    ['El Messiri', 'el-messiri-arabic.woff2'],
    ['El Messiri', 'el-messiri-latin.woff2'],
    ['Inter', 'inter-latin.woff2']
  ]
    .filter(([, f]) => fs.existsSync(path.join(dir, f)))
    .map(([fam, f]) => `@font-face{font-family:'${fam}';src:url('${path.join(dir, f).replace(/\\/g, '/')}') format('woff2');font-weight:400 700;}`)
    .join('')
  return html.replace('/*FONTS*/', faces)
}

async function renderPdf({ html, filePath, landscape = false, pageSize = 'A4' }) {
  const tmp = path.join(os.tmpdir(), `mizan-print-${Date.now()}.html`)
  fs.writeFileSync(tmp, printHtml(html), 'utf8')
  const printer = new BrowserWindow({ show: false, webPreferences: { sandbox: false, offscreen: false } })
  await printer.loadFile(tmp)
  try {
    await printer.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
  } catch {}
  await new Promise((r) => setTimeout(r, 250))
  const data = await printer.webContents.printToPDF({
    printBackground: true,
    landscape,
    pageSize,
    margins: { top: 0.4, bottom: 0.4, left: 0.35, right: 0.35 }
  })
  printer.destroy()
  fs.writeFileSync(filePath, data)
  fs.unlinkSync(tmp)
  return filePath
}

function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function writeCsv({ filePath, columns, rows }) {
  const head = columns.map((c) => csvEscape(c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => csvEscape(r[c.key])).join(',')).join('\r\n')
  fs.writeFileSync(filePath, '\uFEFF' + head + '\r\n' + body + '\r\n', 'utf8')
  return filePath
}

async function askSave(defaultName, filters) {
  if (process.env.MIZAN_EXPORT_DIR) {
    fs.mkdirSync(process.env.MIZAN_EXPORT_DIR, { recursive: true })
    return path.join(process.env.MIZAN_EXPORT_DIR, defaultName)
  }
  const res = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), defaultName), filters })
  return res.canceled ? null : res.filePath
}

function registerIpc() {
  ipcMain.handle('app:meta', () => ({
    version: app.getVersion(),
    name: 'Mizan HR',
    dbPath,
    platform: process.platform,
    year: new Date().getFullYear(),
    downloads: app.getPath('downloads')
  }))
  ipcMain.handle('db:query', (_e, sql, params) => db.prepare(sql).all(...(params || [])))
  ipcMain.handle('db:run', (_e, sql, params) => {
    const info = db.prepare(sql).run(...(params || []))
    return { changes: info.changes, id: Number(info.lastInsertRowid) }
  })
  ipcMain.handle('db:tx', (_e, ops) => {
    const run = db.transaction((list) => list.map((op) => (op.type === 'run' ? db.prepare(op.sql).run(...(op.params || [])) : db.prepare(op.sql).all(...(op.params || [])))))
    return run(ops)
  })
  ipcMain.handle('settings:all', () => getSettings(db))
  ipcMain.handle('settings:set', (_e, key, value) => {
    db.prepare('INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)').run(key, JSON.stringify(value))
    return true
  })
  ipcMain.handle('payroll:preview', (_e, month) => computePayroll(db, month))
  ipcMain.handle('payroll:generate', (_e, month) => {
    const result = computePayroll(db, month)
    const runId = savePayrollRun(db, month, result, 'draft')
    return { runId, result }
  })
  ipcMain.handle('payroll:approve', (_e, runId) => {
    db.prepare("UPDATE payroll_runs SET status='approved', approved_at=? WHERE id=?").run(new Date().toISOString(), runId)
    return true
  })
  ipcMain.handle('payroll:markPaid', (_e, runId) => {
    db.prepare("UPDATE payroll_runs SET status='paid' WHERE id=?").run(runId)
    return true
  })
  ipcMain.handle('payroll:run', (_e, runId) => {
    const run = db.prepare('SELECT * FROM payroll_runs WHERE id=?').get(runId)
    const slips = db.prepare('SELECT * FROM payslips WHERE run_id=? ORDER BY code').all(runId).map((s) => ({ ...s, month: run?.month }))
    return { run, slips }
  })
  ipcMain.handle('eos:compute', (_e, payload) => computeEos(payload))
  ipcMain.handle('audit:log', (_e, { action, entity, entityId, detail }) => {
    db.prepare('INSERT INTO audit_log(action, entity, entity_id, detail) VALUES (?,?,?,?)').run(action, entity, entityId || null, detail || null)
    return true
  })
  ipcMain.handle('export:csv', async (_e, payload) => {
    let filePath = payload.path
    if (!filePath) filePath = await askSave(payload.filename || 'export.csv', [{ name: 'CSV', extensions: ['csv'] }])
    if (!filePath) return { canceled: true }
    writeCsv({ filePath, columns: payload.columns, rows: payload.rows })
    return { path: filePath }
  })
  ipcMain.handle('export:pdf', async (_e, payload) => {
    let filePath = payload.path
    if (!filePath) filePath = await askSave(payload.filename || 'export.pdf', [{ name: 'PDF', extensions: ['pdf'] }])
    if (!filePath) return { canceled: true }
    await renderPdf({ html: payload.html, filePath, landscape: payload.landscape, pageSize: payload.pageSize })
    return { path: filePath }
  })
  ipcMain.handle('import:sheet', async (_e, payload) => {
    let filePath = payload.path || process.env.MIZAN_IMPORT_PATH
    if (!filePath) {
      const res = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Excel / CSV', extensions: ['xlsx', 'xls', 'csv'] }] })
      if (res.canceled) return { canceled: true }
      filePath = res.filePaths[0]
    }
    return parseSheet(filePath)
  })
  ipcMain.handle('db:backup', async (_e, payload) => {
    let filePath = payload.path
    if (!filePath) filePath = await askSave(`mizan-backup-${new Date().toISOString().slice(0, 10)}.db`, [{ name: 'Database', extensions: ['db'] }])
    if (!filePath) return { canceled: true }
    db.pragma('wal_checkpoint(TRUNCATE)')
    fs.copyFileSync(dbPath, filePath)
    return { path: filePath }
  })
  ipcMain.handle('db:restore', async (_e, payload) => {
    let filePath = payload.path
    if (!filePath) {
      const res = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Database', extensions: ['db'] }] })
      if (res.canceled) return { canceled: true }
      filePath = res.filePaths[0]
    }
    db.close()
    fs.copyFileSync(filePath, dbPath)
    openDb()
    return { path: filePath }
  })
  ipcMain.handle('db:seed', () => {
    const tables = ['payslips', 'payroll_runs', 'loan_payments', 'loans', 'bonuses', 'deductions', 'attendance', 'leave_balances', 'leave_requests', 'documents', 'contracts', 'employees', 'positions', 'departments', 'holidays', 'leave_types', 'settings', 'audit_log']
    const tx = db.transaction(() => {
      for (const t of tables) db.prepare(`DELETE FROM ${t}`).run()
      seed(db)
    })
    tx()
    return true
  })
  ipcMain.handle('shell:open', (_e, p) => shell.openPath(p))
}

async function parseSheet(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const rows = []
  if (ext === '.csv') {
    const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    for (const line of lines) {
      const cells = []
      let cur = ''
      let q = false
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]
        if (q) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ }
          else if (ch === '"') q = false
          else cur += ch
        } else if (ch === '"') q = true
        else if (ch === ',') { cells.push(cur); cur = '' }
        else cur += ch
      }
      cells.push(cur)
      rows.push(cells)
    }
  } else {
    const ExcelJS = require('exceljs')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(filePath)
    const ws = wb.worksheets[0]
    ws.eachRow((row) => {
      const cells = []
      row.eachCell({ includeEmpty: true }, (cell) => {
        let v = cell.value
        if (v && typeof v === 'object' && v.result !== undefined) v = v.result
        if (v instanceof Date) v = v.toISOString().slice(0, 10)
        cells.push(v === null || v === undefined ? '' : String(v).trim())
      })
      if (cells.some((c) => c !== '')) rows.push(cells)
    })
  }
  return { file: filePath, name: path.basename(filePath), rows }
}

app.whenReady().then(() => {
  openDb()
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
