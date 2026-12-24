// Routes: login is public; everything else sits inside the shared layout and checks the role.
import { Navigate, Route, Routes } from 'react-router-dom';
import DemoNotice from './components/DemoNotice.jsx';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import { MENU } from './config/menu.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Users from './pages/Users.jsx';
import AuditLog from './pages/AuditLog.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import Departments from './pages/Departments.jsx';
import Doctors from './pages/Doctors.jsx';
import DoctorDetail from './pages/DoctorDetail.jsx';
import Patients from './pages/Patients.jsx';
import PatientForm from './pages/PatientForm.jsx';
import PatientProfile from './pages/PatientProfile.jsx';
import Appointments from './pages/Appointments.jsx';
import BookAppointment from './pages/BookAppointment.jsx';
import Consultations from './pages/Consultations.jsx';
import Visit from './pages/Visit.jsx';
import Laboratory from './pages/Laboratory.jsx';
import LabRequest from './pages/LabRequest.jsx';
import PrintPrescription from './pages/PrintPrescription.jsx';
import PrintLabReport from './pages/PrintLabReport.jsx';
import Pharmacy from './pages/Pharmacy.jsx';
import Dispense from './pages/Dispense.jsx';
import MedicineDetail from './pages/MedicineDetail.jsx';
import Billing from './pages/Billing.jsx';
import BillDetail from './pages/BillDetail.jsx';
import PrintInvoice from './pages/PrintInvoice.jsx';
import PrintReceipt from './pages/PrintReceipt.jsx';
import Wards from './pages/Wards.jsx';
import Admission from './pages/Admission.jsx';
import Staff from './pages/Staff.jsx';
import Reports from './pages/Reports.jsx';
import PrintReport from './pages/PrintReport.jsx';
import NotFound from './pages/NotFound.jsx';

const PAGES = {
  '/dashboard': Dashboard,
  '/users': Users,
  '/audit-logs': AuditLog,
  '/change-password': ChangePassword,
  '/departments': Departments,
  '/doctors': Doctors,
  '/patients': Patients,
  '/appointments': Appointments,
  '/visits': Consultations,
  '/laboratory': Laboratory,
  '/pharmacy': Pharmacy,
  '/billing': Billing,
  '/wards': Wards,
  '/staff': Staff,
  '/reports': Reports,
};

// Pages reached from inside a module, not from the menu.
const ALL = ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant'];
const SUB_PAGES = [
  { path: '/doctors/:id', roles: ['Admin'], Page: DoctorDetail },
  { path: '/patients/new', roles: ['Admin', 'Receptionist'], Page: PatientForm },
  { path: '/patients/:id/edit', roles: ['Admin', 'Receptionist'], Page: PatientForm },
  { path: '/patients/:id', roles: ALL, Page: PatientProfile },
  { path: '/appointments/book', roles: ['Admin', 'Receptionist'], Page: BookAppointment },
  { path: '/visits/:id', roles: ['Doctor', 'Nurse'], Page: Visit },
  { path: '/laboratory/:id', roles: ['Admin', 'Doctor', 'Nurse', 'LabStaff'], Page: LabRequest },
  { path: '/pharmacy/prescriptions/:id', roles: ['Pharmacist'], Page: Dispense },
  { path: '/pharmacy/medicines/:id', roles: ['Admin', 'Pharmacist'], Page: MedicineDetail },
  { path: '/billing/:id', roles: ['Admin', 'Receptionist', 'Accountant'], Page: BillDetail },
  { path: '/wards/admissions/:id', roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'Accountant'], Page: Admission },
];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<><DemoNotice /><Login /></>} />
      {/* Print pages: no menu, A4 layout */}
      <Route path="/print/prescription/:id" element={<ProtectedRoute roles={['Doctor', 'Nurse']}><PrintPrescription /></ProtectedRoute>} />
      <Route path="/print/invoice/:id" element={<ProtectedRoute roles={['Admin', 'Accountant', 'Receptionist']}><PrintInvoice /></ProtectedRoute>} />
      <Route path="/print/report/:type" element={<ProtectedRoute roles={['Admin', 'Doctor', 'Receptionist', 'LabStaff', 'Pharmacist', 'Accountant']}><PrintReport /></ProtectedRoute>} />
      <Route path="/print/receipt/:id" element={<ProtectedRoute roles={['Admin', 'Accountant']}><PrintReceipt /></ProtectedRoute>} />
      <Route path="/print/lab/:id" element={<ProtectedRoute roles={['Admin', 'Doctor', 'Nurse', 'LabStaff']}><PrintLabReport /></ProtectedRoute>} />
      <Route element={<ProtectedRoute><DemoNotice /><Layout /></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        {MENU.map((item) => {
          const Page = PAGES[item.path];
          return (
            <Route
              key={item.path}
              path={item.path}
              element={
                <ProtectedRoute roles={item.roles}>
                  {Page ? <Page /> : <ComingSoon label={item.label} day={item.day} />}
                </ProtectedRoute>
              }
            />
          );
        })}
        {SUB_PAGES.map(({ path, roles, Page }) => (
          <Route key={path} path={path} element={<ProtectedRoute roles={roles}><Page /></ProtectedRoute>} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
