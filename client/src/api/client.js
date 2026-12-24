// One axios instance for every API call (HMS-05 section 3: client/src/api).
import axios from 'axios';

const api = axios.create({ baseURL: '/api/v1', withCredentials: true });

// Any 401 means the session ended: tell AuthContext to return to the login page.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/')) {
      window.dispatchEvent(new Event('hms:session-expired'));
    }
    return Promise.reject(err);
  }
);

// Standard message from the API's error body (HMS-05 section 4).
export const errorMessage = (err) =>
  err.response?.data?.message || 'Cannot reach the server. Check that it is running.';
export const fieldErrors = (err) =>
  Object.fromEntries((err.response?.data?.errors || []).map((e) => [e.field, e.message]));

export default api;
