// API calls for departments, doctors, patients and appointments.
import api from './client';

const data = (r) => r.data.data;

export const departmentsApi = {
  list: (activeOnly) => api.get('/departments', { params: activeOnly ? { activeOnly: true } : {} }).then(data),
  create: (d) => api.post('/departments', d).then(data),
  update: (id, d) => api.put(`/departments/${id}`, d).then(data),
};

export const doctorsApi = {
  list: (params) => api.get('/doctors', { params }).then((r) => r.data),
  get: (id) => api.get(`/doctors/${id}`).then(data),
  me: () => api.get('/doctors/me').then(data),
  create: (d) => api.post('/doctors', d).then(data),
  update: (id, d) => api.put(`/doctors/${id}`, d).then(data),
  setStatus: (id, isActive) => api.patch(`/doctors/${id}/status`, { isActive }).then(data),
  setSchedule: (id, sessions) => api.put(`/doctors/${id}/schedule`, { sessions }).then(data),
  addLeave: (id, d) => api.post(`/doctors/${id}/leaves`, d).then(data),
  deleteLeave: (id, leaveId) => api.delete(`/doctors/${id}/leaves/${leaveId}`),
  slots: (id, date) => api.get(`/doctors/${id}/slots`, { params: { date } }).then(data),
};

export const patientsApi = {
  list: (params) => api.get('/patients', { params }).then((r) => r.data),
  get: (id) => api.get(`/patients/${id}`).then(data),
  create: (d) => api.post('/patients', d).then(data),
  update: (id, d) => api.put(`/patients/${id}`, d).then(data),
  setStatus: (id, isActive) => api.patch(`/patients/${id}/status`, { isActive }).then(data),
  history: (id) => api.get(`/patients/${id}/history`).then(data),
  documents: (id) => api.get(`/patients/${id}/documents`).then(data),
  upload: (id, file, title) => {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    return api.post(`/patients/${id}/documents`, form).then(data);
  },
  uploadForVisit: (id, file, visitId) => {
    const form = new FormData();
    form.append('file', file);
    form.append('visitId', String(visitId));
    return api.post(`/patients/${id}/documents`, form).then(data);
  },
  documentUrl: (id, docId) => `/api/v1/patients/${id}/documents/${docId}`,
};

export const appointmentsApi = {
  list: (params) => api.get('/appointments', { params }).then((r) => r.data),
  week: (params) => api.get('/appointments/week', { params }).then(data),
  book: (d) => api.post('/appointments', d).then(data),
  walkIn: (d) => api.post('/appointments/walk-in', d).then(data),
  setStatus: (id, status, reason) => api.patch(`/appointments/${id}/status`, { status, reason }).then(data),
  reschedule: (id, d) => api.put(`/appointments/${id}/reschedule`, d).then(data),
};
