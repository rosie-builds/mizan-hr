const DEPARTMENTS = [
  { id: 1, code: 'EXEC', ar: 'الإدارة العليا', en: 'Executive Office' },
  { id: 2, code: 'HR', ar: 'الموارد البشرية', en: 'Human Resources' },
  { id: 3, code: 'FIN', ar: 'المالية والحسابات', en: 'Finance & Accounts' },
  { id: 4, code: 'SLS', ar: 'المبيعات', en: 'Sales' },
  { id: 5, code: 'PRD', ar: 'الإنتاج', en: 'Production' },
  { id: 6, code: 'IT', ar: 'تقنية المعلومات', en: 'Information Technology' },
  { id: 7, code: 'CS', ar: 'خدمة العملاء', en: 'Customer Service' }
]

const POSITIONS = [
  { id: 1, ar: 'مدير عام', en: 'General Manager', dept: 1, grade: 'A1' },
  { id: 2, ar: 'مدير تنفيذي', en: 'Executive Director', dept: 1, grade: 'A2' },
  { id: 3, ar: 'مدير موارد بشرية', en: 'HR Manager', dept: 2, grade: 'B1' },
  { id: 4, ar: 'أخصائي توظيف', en: 'Recruiter', dept: 2, grade: 'C2' },
  { id: 5, ar: 'أخصائي شؤون عاملين', en: 'Personnel Specialist', dept: 2, grade: 'C2' },
  { id: 6, ar: 'مدير مالي', en: 'Finance Manager', dept: 3, grade: 'B1' },
  { id: 7, ar: 'محاسب', en: 'Accountant', dept: 3, grade: 'C1' },
  { id: 8, ar: 'محاسب تكاليف', en: 'Cost Accountant', dept: 3, grade: 'C1' },
  { id: 9, ar: 'أمين خزينة', en: 'Cashier', dept: 3, grade: 'D1' },
  { id: 10, ar: 'مدير مبيعات', en: 'Sales Manager', dept: 4, grade: 'B1' },
  { id: 11, ar: 'أخصائي مبيعات', en: 'Sales Specialist', dept: 4, grade: 'C2' },
  { id: 12, ar: 'مندوب مبيعات', en: 'Sales Representative', dept: 4, grade: 'D1' },
  { id: 13, ar: 'مدير إنتاج', en: 'Production Manager', dept: 5, grade: 'B1' },
  { id: 14, ar: 'مشرف خط', en: 'Line Supervisor', dept: 5, grade: 'C1' },
  { id: 15, ar: 'عامل إنتاج', en: 'Production Worker', dept: 5, grade: 'E1' },
  { id: 16, ar: 'فني صيانة', en: 'Maintenance Technician', dept: 5, grade: 'D1' },
  { id: 17, ar: 'مدير تقنية معلومات', en: 'IT Manager', dept: 6, grade: 'B1' },
  { id: 18, ar: 'مطور برمجيات', en: 'Software Developer', dept: 6, grade: 'C1' },
  { id: 19, ar: 'أخصائي شبكات', en: 'Network Administrator', dept: 6, grade: 'C2' },
  { id: 20, ar: 'مدير خدمة عملاء', en: 'Customer Service Manager', dept: 7, grade: 'B2' },
  { id: 21, ar: 'ممثل خدمة عملاء', en: 'Customer Service Agent', dept: 7, grade: 'D1' }
]

// code, name_ar, name_en, gender, dept, position, hire, basic, housing, transport, other, birth, city, status, end
const EMPLOYEES = [
  ['MZ-001', 'أحمد محمود السيد', 'Ahmed Mahmoud El-Sayed', 'M', 1, 1, '2018-03-01', 45000, 8000, 3000, 4000, '1980-05-12', 'المنصورة', 'active', null],
  ['MZ-002', 'منى عبد الرحمن حسن', 'Mona Abdelrahman Hassan', 'F', 2, 3, '2019-01-15', 26000, 5000, 2000, 1500, '1985-09-03', 'المنصورة', 'active', null],
  ['MZ-003', 'كريم فؤاد الشاذلي', 'Karim Fouad El-Shazly', 'M', 3, 6, '2018-07-01', 30000, 6000, 2500, 2000, '1982-01-27', 'طلخا', 'active', null],
  ['MZ-004', 'هبة صلاح الدين', 'Heba Salah El-Din', 'F', 3, 7, '2020-02-10', 14000, 2500, 1200, 800, '1992-11-19', 'المنصورة', 'active', null],
  ['MZ-005', 'مصطفى عادل رمضان', 'Mostafa Adel Ramadan', 'M', 3, 8, '2021-09-05', 12500, 2200, 1000, 600, '1993-04-08', 'ميت غمر', 'active', null],
  ['MZ-006', 'سارة إبراهيم عطية', 'Sara Ibrahim Attia', 'F', 2, 4, '2022-04-03', 11000, 2000, 900, 500, '1996-06-22', 'المنصورة', 'active', null],
  ['MZ-007', 'يوسف حسن مبروك', 'Youssef Hassan Mabrouk', 'M', 4, 10, '2019-11-20', 24000, 5000, 3000, 1500, '1986-12-30', 'المنصورة', 'active', null],
  ['MZ-008', 'دنيا طارق عبد الله', 'Donia Tarek Abdallah', 'F', 4, 11, '2023-01-08', 9500, 1800, 900, 400, '1998-02-14', 'دكرنس', 'active', null],
  ['MZ-009', 'عمر خالد الجندي', 'Omar Khaled El-Gendy', 'M', 4, 12, '2022-06-19', 8500, 1500, 1200, 300, '1995-08-05', 'المنصورة', 'active', null],
  ['MZ-010', 'نورهان سمير فهمي', 'Nourhan Samir Fahmy', 'F', 4, 12, '2024-02-12', 8000, 1500, 1200, 300, '1999-10-11', 'المطرية', 'active', null],
  ['MZ-011', 'محمود عبد العزيز سليم', 'Mahmoud Abdelaziz Selim', 'M', 5, 13, '2017-05-02', 27000, 5500, 2200, 1800, '1979-07-17', 'المنصورة', 'active', null],
  ['MZ-012', 'إسلام رفعت زكي', 'Islam Refaat Zaki', 'M', 5, 14, '2020-10-11', 12000, 2200, 1000, 600, '1990-03-26', 'شربين', 'active', null],
  ['MZ-013', 'عمرو جمال الدين', 'Amr Gamal El-Din', 'M', 5, 15, '2021-03-15', 7000, 1200, 800, 200, '1994-09-09', 'المنصورة', 'active', null],
  ['MZ-014', 'حسن علي شعبان', 'Hassan Ali Shaaban', 'M', 5, 15, '2022-08-01', 6800, 1200, 800, 200, '1996-01-31', 'بلقاس', 'active', null],
  ['MZ-015', 'رمضان سعيد أبو زيد', 'Ramadan Said Abu Zeid', 'M', 5, 16, '2021-12-06', 8200, 1400, 900, 300, '1991-05-23', 'المنصورة', 'active', null],
  ['MZ-016', 'محمد أنور القاضي', 'Mohamed Anwar El-Kady', 'M', 6, 17, '2020-01-20', 28000, 5500, 2500, 2000, '1984-11-02', 'القاهرة', 'active', null],
  ['MZ-017', 'آية وليد منصور', 'Aya Waleed Mansour', 'F', 6, 18, '2023-05-14', 15000, 2500, 1200, 800, '1997-04-18', 'المنصورة', 'active', null],
  ['MZ-018', 'طه إبراهيم الحلواني', 'Taha Ibrahim El-Halwany', 'M', 6, 19, '2022-11-02', 11000, 2000, 1000, 500, '1993-12-07', 'طلخا', 'active', null],
  ['MZ-019', 'ياسمين هاني درويش', 'Yasmine Hany Darwish', 'F', 7, 20, '2021-07-25', 18000, 3500, 1500, 1000, '1989-06-15', 'المنصورة', 'active', null],
  ['MZ-020', 'بلال أشرف عبد الحميد', 'Belal Ashraf Abdelhamid', 'M', 7, 21, '2023-09-17', 7500, 1300, 800, 300, '1998-07-29', 'ميت غمر', 'active', null],
  ['MZ-021', 'مريم عاطف الشرقاوي', 'Mariam Atef El-Sharkawy', 'F', 7, 21, '2024-06-02', 7200, 1300, 800, 300, '2000-03-03', 'المنصورة', 'active', null],
  ['MZ-022', 'عبد الله نبيل عوض', 'Abdallah Nabil Awad', 'M', 5, 15, '2024-11-10', 6600, 1200, 800, 200, '1999-09-12', 'شربين', 'active', null],
  ['MZ-023', 'فاطمة الزهراء عادل', 'Fatma El-Zahraa Adel', 'F', 2, 5, '2025-02-16', 10000, 1800, 900, 400, '1997-01-08', 'المنصورة', 'active', null],
  ['MZ-024', 'زياد عمرو عبد المقصود', 'Ziad Amr Abdelmaksoud', 'M', 4, 12, '2025-07-06', 7800, 1500, 1200, 300, '2001-05-21', 'المنصورة', 'active', null],
  ['MZ-025', 'سلمى حسام النجار', 'Salma Hossam El-Naggar', 'F', 3, 9, '2025-09-14', 7600, 1300, 800, 300, '2000-11-26', 'دكرنس', 'active', null],
  ['MZ-026', 'وليد صابر عبد الرحمن', 'Waleed Saber Abdelrahman', 'M', 5, 15, '2026-02-01', 7000, 1200, 800, 200, '1992-08-30', 'المنصورة', 'active', null],
  ['MZ-027', 'إيمان رأفت سليمان', 'Eman Raafat Soliman', 'F', 7, 21, '2026-12-01', 7400, 1300, 800, 300, '2002-02-17', 'المنصورة', 'active', null],
  ['MZ-028', 'سيد عبد الحميد الشريف', 'Sayed Abdelhamid El-Sherif', 'M', 5, 15, '2019-04-01', 7200, 1200, 800, 200, '1983-10-04', 'بلقاس', 'terminated', '2026-10-31']
]

const LEAVE_TYPES = [
  [1, 'إجازة سنوية', 'Annual leave', 21, 1, '#2E7D6B'],
  [2, 'إجازة مرضية', 'Sick leave', 7, 1, '#B4532A'],
  [3, 'إجازة عارضة', 'Casual leave', 6, 1, '#C8A24A'],
  [4, 'إجازة بدون أجر', 'Unpaid leave', 0, 0, '#6B7280'],
  [5, 'إجازة أمومة', 'Maternity leave', 90, 1, '#8B5CF6']
]

const HOLIDAYS = [
  ['2026-01-07', 'عيد الميلاد المجيد', 'Coptic Christmas'],
  ['2026-01-25', 'عيد الثورة ٢٥ يناير', 'Revolution Day'],
  ['2026-03-20', 'عيد الفطر', 'Eid al-Fitr'],
  ['2026-04-25', 'تحرير سيناء', 'Sinai Liberation Day'],
  ['2026-05-01', 'عيد العمال', 'Labour Day'],
  ['2026-05-27', 'عيد الأضحى', 'Eid al-Adha'],
  ['2026-06-16', 'رأس السنة الهجرية', 'Islamic New Year'],
  ['2026-06-30', 'ثورة ٣٠ يونيو', 'June 30 Revolution'],
  ['2026-07-23', 'عيد الثورة', 'Revolution Day'],
  ['2026-08-25', 'المولد النبوي', 'Prophet Birthday'],
  ['2026-10-06', 'عيد القوات المسلحة', 'Armed Forces Day']
]

module.exports = { DEPARTMENTS, POSITIONS, EMPLOYEES, LEAVE_TYPES, HOLIDAYS }
