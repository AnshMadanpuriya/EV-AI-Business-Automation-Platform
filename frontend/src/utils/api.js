import axios from 'axios';
import { API_URL } from './config';
const API = axios.create({ baseURL: API_URL, timeout: 15000, headers: { 'Content-Type': 'application/json' } });
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('ev_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
API.interceptors.response.use((res) => res, (err) => {
  if (err.response?.status === 401 && !/\/auth\/(login|register)$/.test(err.config?.url || '')) {
    localStorage.removeItem('ev_token');
    localStorage.removeItem('ev_user');
    window.dispatchEvent(new Event('ev:session-expired'));
  }
  return Promise.reject(err);
});
export default API;
