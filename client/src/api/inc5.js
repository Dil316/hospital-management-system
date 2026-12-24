// API calls for wards and admissions, staff, reports and the dashboard.
import api from './client';

const data = (r) => r.data.data;

export const wardsApi = {
  list: (includeInactive) => api.get('/wards', { params: includeInactive ? { includeInactive: true } : {} }).then(data),
  get: (id) => api.get(`/wards/${id}`).then(data),
  create: (d) => api.post('/wards', d).then(data),
  update: (id, d) => api.put(`/wards/${id}`, d).then(data),
  addBed: (id, bedNo) => api.post(`/wards/${id}/beds`, { bedNo }).then(data),
  bedStatus: (bedId, status) => api.patch(`/wards/beds/${bedId}/status`, { status }).then(data),
  availableBeds: () => api.get('/wards/available-beds').then(data),
};

export const admissionsApi = {
  list: (params) => api.get('/admissions', { params }).then((r) => r.data),
  get: (id) => api.get(`/admissions/${id}`).then(data),
  admit: (d) => api.post('/admissions', d).then(data),
  charges: (id) => api.post(`/admissions/${id}/charges`).then(data),
  discharge: (id, d) => api.post(`/admissions/${id}/discharge`, d).then(data),
};

export const staffApi = {
  list: (params) => api.get('/staff/employees', { params }).then((r) => r.data),
  get: (id) => api.get(`/staff/employees/${id}`).then(data),
  linkableUsers: (employeeId) => api.get('/staff/employees/linkable-users', { params: { employeeId } }).then(data),
  create: (d) => api.post('/staff/employees', d).then(data),
  update: (id, d) => api.put(`/staff/employees/${id}`, d).then(data),
  setActive: (id, isActive) => api.patch(`/staff/employees/${id}/status`, { isActive }).then(data),
  attendance: (date) => api.get('/staff/attendance', { params: { date } }).then(data),
  saveAttendance: (d) => api.put('/staff/attendance', d).then(data),
  leaves: (params) => api.get('/staff/leaves', { params }).then(data),
  createLeave: (d) => api.post('/staff/leaves', d).then(data),
  decideLeave: (id, status) => api.patch(`/staff/leaves/${id}`, { status }).then(data),
};

export const reportsApi = {
  available: () => api.get('/reports').then(data),
  run: (type, params) => api.get(`/reports/${type}`, { params }).then(data),
  dashboard: () => api.get('/dashboard').then(data),
};
