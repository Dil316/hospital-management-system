import api from './client';

export const listUsers = (params) => api.get('/users', { params }).then((r) => r.data);
export const listRoles = () => api.get('/users/roles').then((r) => r.data.data);
export const createUser = (data) => api.post('/users', data).then((r) => r.data.data);
export const updateUser = (id, data) => api.put(`/users/${id}`, data).then((r) => r.data.data);
export const setUserStatus = (id, isActive) => api.patch(`/users/${id}/status`, { isActive }).then((r) => r.data.data);
export const resetUserPassword = (id, newPassword) => api.put(`/users/${id}/reset-password`, { newPassword });
