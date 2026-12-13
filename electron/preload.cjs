const { contextBridge, ipcRenderer } = require('electron')

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args)

contextBridge.exposeInMainWorld('api', {
  meta: () => invoke('app:meta'),
  query: (sql, params) => invoke('db:query', sql, params || []),
  run: (sql, params) => invoke('db:run', sql, params || []),
  tx: (ops) => invoke('db:tx', ops),
  settingsAll: () => invoke('settings:all'),
  settingSet: (key, value) => invoke('settings:set', key, value),
  payrollPreview: (month) => invoke('payroll:preview', month),
  payrollGenerate: (month, opts) => invoke('payroll:generate', month, opts || {}),
  payrollApprove: (runId) => invoke('payroll:approve', runId),
  payrollMarkPaid: (runId) => invoke('payroll:markPaid', runId),
  payrollRun: (runId) => invoke('payroll:run', runId),
  eosCompute: (payload) => invoke('eos:compute', payload),
  exportCsv: (payload) => invoke('export:csv', payload),
  exportPdf: (payload) => invoke('export:pdf', payload),
  importSheet: (payload) => invoke('import:sheet', payload || {}),
  backup: (payload) => invoke('db:backup', payload || {}),
  restore: (payload) => invoke('db:restore', payload || {}),
  reseed: () => invoke('db:seed', { force: true }),
  audit: (payload) => invoke('audit:log', payload),
  openPath: (p) => invoke('shell:open', p)
})
