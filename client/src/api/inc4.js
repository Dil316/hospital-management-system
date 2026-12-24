// API calls for pharmacy and billing.
import api from './client';

const data = (r) => r.data.data;

export const pharmacyApi = {
  medicines: (params) => api.get('/pharmacy/medicines', { params }).then((r) => r.data),
  medicine: (id) => api.get(`/pharmacy/medicines/${id}`).then(data),
  createMedicine: (d) => api.post('/pharmacy/medicines', d).then(data),
  updateMedicine: (id, d) => api.put(`/pharmacy/medicines/${id}`, d).then(data),
  receive: (id, d) => api.post(`/pharmacy/medicines/${id}/batches`, d).then(data),
  adjust: (batchId, d) => api.post(`/pharmacy/batches/${batchId}/adjustments`, d).then(data),
  queue: (params) => api.get('/pharmacy/prescriptions', { params }).then((r) => r.data),
  prescription: (id) => api.get(`/pharmacy/prescriptions/${id}`).then(data),
  dispense: (id, items) => api.post(`/pharmacy/prescriptions/${id}/dispense`, { items }).then(data),
  alerts: () => api.get('/pharmacy/alerts').then(data),
};

export const billsApi = {
  list: (params) => api.get('/bills', { params }).then((r) => r.data),
  get: (id) => api.get(`/bills/${id}`).then(data),
  addItem: (id, d) => api.post(`/bills/${id}/items`, d).then(data),
  discount: (id, d) => api.put(`/bills/${id}/discount`, d).then(data),
  invoice: (id) => api.post(`/bills/${id}/invoice`).then(data),
  pay: (id, d) => api.post(`/bills/${id}/payments`, d).then(data),
  cancel: (id, reason) => api.patch(`/bills/${id}/cancel`, { reason }).then(data),
  receipt: (paymentId) => api.get(`/bills/payments/${paymentId}`).then(data),
};
