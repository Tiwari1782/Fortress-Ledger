import axios from 'axios';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

const api = axios.create({
    baseURL: `${API_BASE}/api`, // Points to FastAPI backend (override via VITE_API_URL)
    withCredentials: true // CRITICAL: This allows the Http-Only cookie to be saved!
});

// Automatically intercept expired JWT tokens (401 Unauthorized) and force logout
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response && error.response.status === 401) {
            localStorage.removeItem('fortress_user');
            if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default api;