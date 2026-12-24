// API calls for consultations, medicines and the laboratory.
import api from './client';

const data = (r) => r.data.data;

export const visitsApi = {
  queue: (date) => api.get('/visits/queue', { params: date ? { date } : {} }).then(data),
  open: (appointmentId) => api.post('/visits', { appointmentId }).then(data),
  get: (id) => api.get(`/visits/${id}`).then(data),
  saveNotes: (id, d) => api.put(`/visits/${id}/notes`, d).then(data),
  addVitals: (id, d) => api.post(`/visits/${id}/vitals`, d).then(data),
  prescribe: (id, items) => api.post(`/visits/${id}/prescriptions`, { items }).then(data),
  deletePrescription: (id, pid) => api.delete(`/visits/${id}/prescriptions/${pid}`).then(data),
  requestLab: (id, testIds) => api.post(`/visits/${id}/lab-requests`, { testIds }).then(data),
  complete: (id) => api.patch(`/visits/${id}/complete`).then(data),
  amend: (id, d) => api.post(`/visits/${id}/amendments`, d).then(data),
};

export const medicinesApi = {
  search: (search) => api.get('/medicines', { params: { search } }).then(data),
};

export const labApi = {
  tests: (all) => api.get('/lab-tests', { params: all ? { all: true } : {} }).then(data),
  createTest: (d) => api.post('/lab-tests', d).then(data),
  updateTest: (id, d) => api.put(`/lab-tests/${id}`, d).then(data),
  list: (params) => api.get('/lab-requests', { params }).then((r) => r.data),
  get: (id) => api.get(`/lab-requests/${id}`).then(data),
  collect: (id) => api.patch(`/lab-requests/${id}/sample`).then(data),
  saveResults: (id, results) => api.post(`/lab-requests/${id}/results`, { results }).then(data),
};
