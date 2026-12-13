const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS departments(
  id INTEGER PRIMARY KEY, code TEXT UNIQUE, name_ar TEXT NOT NULL, name_en TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS positions(
  id INTEGER PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT NOT NULL,
  department_id INTEGER, grade TEXT);

CREATE TABLE IF NOT EXISTS employees(
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL,
  name_ar TEXT NOT NULL, name_en TEXT,
  national_id TEXT, phone TEXT, email TEXT, gender TEXT, birth_date TEXT,
  marital_status TEXT, address TEXT, city TEXT,
  hire_date TEXT NOT NULL, end_date TEXT,
  department_id INTEGER, position_id INTEGER, manager_id INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  insurance_number TEXT, tax_card TEXT, bank_name TEXT, bank_account TEXT,
  notes TEXT, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS contracts(
  id INTEGER PRIMARY KEY, employee_id INTEGER NOT NULL, contract_no TEXT,
  type TEXT DEFAULT 'open', start_date TEXT, end_date TEXT,
  basic_salary REAL NOT NULL DEFAULT 0, housing_allowance REAL DEFAULT 0,
  transport_allowance REAL DEFAULT 0, other_allowance REAL DEFAULT 0,
  probation_months INTEGER DEFAULT 3, annual_leave_days INTEGER DEFAULT 21,
  notice_days INTEGER DEFAULT 30, status TEXT DEFAULT 'active', signed_date TEXT, notes TEXT);

CREATE TABLE IF NOT EXISTS attendance(
  id INTEGER PRIMARY KEY, employee_id INTEGER NOT NULL, date TEXT NOT NULL,
  check_in TEXT, check_out TEXT, status TEXT DEFAULT 'present',
  source TEXT DEFAULT 'manual', late_minutes INTEGER DEFAULT 0,
  overtime_minutes INTEGER DEFAULT 0, worked_minutes INTEGER DEFAULT 0, notes TEXT,
  UNIQUE(employee_id, date));

CREATE TABLE IF NOT EXISTS leave_types(
  id INTEGER PRIMARY KEY, name_ar TEXT, name_en TEXT, annual_quota INTEGER DEFAULT 0,
  paid INTEGER DEFAULT 1, color TEXT);

CREATE TABLE IF NOT EXISTS leave_balances(
  id INTEGER PRIMARY KEY, employee_id INTEGER, year INTEGER, leave_type_id INTEGER,
  entitled REAL DEFAULT 0, used REAL DEFAULT 0, carried REAL DEFAULT 0,
  UNIQUE(employee_id, year, leave_type_id));

CREATE TABLE IF NOT EXISTS leave_requests(
  id INTEGER PRIMARY KEY, employee_id INTEGER, leave_type_id INTEGER,
  from_date TEXT, to_date TEXT, days REAL, reason TEXT, status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT (datetime('now')), decided_at TEXT, decided_by TEXT, notes TEXT);

CREATE TABLE IF NOT EXISTS loans(
  id INTEGER PRIMARY KEY, employee_id INTEGER, amount REAL, installments INTEGER,
  installment_amount REAL, start_month TEXT, reason TEXT, status TEXT DEFAULT 'active',
  created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS loan_payments(
  id INTEGER PRIMARY KEY, loan_id INTEGER, month TEXT, amount REAL, run_id INTEGER);

CREATE TABLE IF NOT EXISTS deductions(
  id INTEGER PRIMARY KEY, employee_id INTEGER, month TEXT, kind TEXT, amount REAL,
  note TEXT, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS bonuses(
  id INTEGER PRIMARY KEY, employee_id INTEGER, month TEXT, kind TEXT, amount REAL,
  note TEXT, created_at TEXT DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS payroll_runs(
  id INTEGER PRIMARY KEY, month TEXT UNIQUE, status TEXT DEFAULT 'draft',
  created_at TEXT, approved_at TEXT, total_gross REAL, total_deductions REAL, total_net REAL, notes TEXT);

CREATE TABLE IF NOT EXISTS payslips(
  id INTEGER PRIMARY KEY, run_id INTEGER, employee_id INTEGER, code TEXT,
  name_ar TEXT, name_en TEXT, dept_ar TEXT, dept_en TEXT,
  basic REAL, housing REAL, transport REAL, other_allowance REAL,
  overtime_amount REAL, bonus_amount REAL, gross REAL,
  absence_deduction REAL, late_deduction REAL, loan_deduction REAL, other_deduction REAL,
  insurance_employee REAL, insurance_employer REAL, tax REAL, net REAL,
  working_days INTEGER, present_days INTEGER, absent_days INTEGER,
  paid_leave_days INTEGER, unpaid_leave_days INTEGER, late_minutes INTEGER,
  overtime_hours REAL, breakdown TEXT);

CREATE TABLE IF NOT EXISTS documents(
  id INTEGER PRIMARY KEY, employee_id INTEGER, title TEXT, type TEXT,
  issue_date TEXT, expiry_date TEXT, note TEXT);

CREATE TABLE IF NOT EXISTS holidays(date TEXT PRIMARY KEY, name_ar TEXT, name_en TEXT);

CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY, ts TEXT DEFAULT (datetime('now')), action TEXT,
  entity TEXT, entity_id INTEGER, detail TEXT);

CREATE INDEX IF NOT EXISTS idx_att_emp_date ON attendance(employee_id, date);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_emp_dept ON employees(department_id);
CREATE INDEX IF NOT EXISTS idx_slip_run ON payslips(run_id);
CREATE INDEX IF NOT EXISTS idx_leave_emp ON leave_requests(employee_id, status);
`
module.exports = { SCHEMA }
