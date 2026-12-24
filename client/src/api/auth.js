import api from './client';

export const login = (username, password) => api.post('/auth/login', { username, password }).then((r) => r.data.data);
export const logout = () => api.post('/auth/logout');
export const me = () => api.get('/auth/me').then((r) => r.data.data);
export const changePassword = (currentPassword, newPassword) =>
  api.put('/auth/password', { currentPassword, newPassword });
