import api from './client';

export const listAuditLogs = (params) => api.get('/audit-logs', { params }).then((r) => r.data);
