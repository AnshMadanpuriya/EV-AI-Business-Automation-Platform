// Relative URLs work behind the development proxy, on phones, and on the hosted app.
export const API_URL = (import.meta.env.REACT_APP_API_URL || '/api').replace(/\/$/, '');
export const RAG_API_URL = (import.meta.env.REACT_APP_RAG_API_URL || '').replace(/\/$/, '');
export const indiaDate = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
