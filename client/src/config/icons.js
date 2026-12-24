// One icon per module, used by the menu and by each page header.
import {
  BedDouble, Building2, CalendarClock, ChartColumn, ClipboardPlus, FlaskConical, IdCard,
  KeyRound, LayoutDashboard, Pill, Receipt, ScrollText, Stethoscope, UserCog, Users,
} from 'lucide-react';

export const ICONS = {
  '/dashboard': LayoutDashboard, '/users': UserCog, '/audit-logs': ScrollText, '/patients': Users,
  '/departments': Building2, '/doctors': Stethoscope, '/appointments': CalendarClock, '/visits': ClipboardPlus,
  '/laboratory': FlaskConical, '/pharmacy': Pill, '/billing': Receipt, '/wards': BedDouble, '/staff': IdCard,
  '/reports': ChartColumn, '/change-password': KeyRound,
};

// "/patients/12/edit" -> the Patients icon.
export const iconFor = (pathname) => ICONS[`/${pathname.split('/')[1]}`] || null;
