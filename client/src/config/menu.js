// Left menu per role, from the permission matrix in HMS-03 section 3.
// "day" = build day in HMS-04; pages not built yet show a placeholder.
export const MENU = [
  { path: '/dashboard', label: 'Dashboard', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'], ready: true },
  { path: '/users', label: 'Users', roles: ['Admin'], ready: true },
  { path: '/audit-logs', label: 'Audit log', roles: ['Admin'], ready: true },
  { path: '/patients', label: 'Patients', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'], ready: true },
  { path: '/departments', label: 'Departments', roles: ['Admin'], ready: true },
  { path: '/doctors', label: 'Doctors', roles: ['Admin'], ready: true },
  { path: '/appointments', label: 'Appointments', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist'], ready: true },
  { path: '/visits', label: 'Consultations', roles: ['Doctor', 'Nurse'], ready: true },
  { path: '/laboratory', label: 'Laboratory', roles: ['Admin', 'Doctor', 'Nurse', 'LabStaff'], ready: true },
  { path: '/pharmacy', label: 'Pharmacy', roles: ['Admin', 'Pharmacist'], ready: true },
  { path: '/billing', label: 'Billing', roles: ['Admin', 'Receptionist', 'Accountant'], ready: true },
  { path: '/wards', label: 'Wards', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist'], ready: true },
  { path: '/staff', label: 'Staff', roles: ['Admin'], ready: true },
  { path: '/reports', label: 'Reports', roles: ['Admin', 'Doctor', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'], ready: true },
  { path: '/change-password', label: 'Change password', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'], ready: true },
];

export const ROLE_LABELS = {
  Admin: 'Administrator',
  Doctor: 'Doctor',
  Nurse: 'Nurse',
  Receptionist: 'Receptionist',
  LabStaff: 'Laboratory staff',
  Pharmacist: 'Pharmacist',
  Accountant: 'Accountant',
};

export const menuFor = (role) => MENU.filter((m) => m.roles.includes(role));
