import axios from 'axios';
import { Capacitor } from '@capacitor/core';

const DEFAULT_SERVER_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const envBaseUrl = import.meta.env.VITE_API_URL;
const isNative = Capacitor.isNativePlatform();

const isAbsoluteHttpUrl = (raw?: string): boolean => {
  const v = String(raw || '').trim();
  return /^https?:\/\//i.test(v);
};

const normalizeApiBaseUrl = (raw?: string): string => {
  const v = String(raw || '').trim();
  if (!v) return '/api';
  const noTrailingSlash = v.endsWith('/') ? v.slice(0, -1) : v;
  if (noTrailingSlash.endsWith('/api')) return noTrailingSlash;
  return `${noTrailingSlash}/api`;
};

let BASE_URL = normalizeApiBaseUrl(envBaseUrl);

if (isNative) {
  const v = String(envBaseUrl || '').trim();
  if (!v || v.startsWith('/') || !isAbsoluteHttpUrl(v)) {
    BASE_URL = DEFAULT_SERVER_BASE_URL;
  } else {
    BASE_URL = normalizeApiBaseUrl(v);
  }
} else if (import.meta.env.PROD) {
  BASE_URL = envBaseUrl ? normalizeApiBaseUrl(envBaseUrl) : DEFAULT_SERVER_BASE_URL;
}

export const API_BASE_URL = BASE_URL;

// 鸿蒙用 hash 路由且页面在 resource://rawfile 下，绝对路径 /auth 会 404 白屏。
const useHashRouter = import.meta.env.VITE_TARGET === 'harmony';

const redirectToAuth = () => {
  if (useHashRouter) {
    if (!window.location.hash.startsWith('#/auth')) {
      window.location.hash = '#/auth';
    }
    return;
  }
  if (!window.location.pathname.includes('/auth')) {
    window.location.href = '/auth';
  }
};

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: Attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Prevent infinite loops
    if (error.response?.status === 401 && !originalRequest._retry) {
      // Don't intercept 401 for login requests - let the component handle "Wrong Password"
      if (originalRequest.url?.includes('/auth/login')) {
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      
      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken });
          
          if (data.success && data.data.accessToken) {
            localStorage.setItem('access_token', data.data.accessToken);
            localStorage.setItem('refresh_token', data.data.refreshToken);
            
            // Update authorization header and retry original request
            api.defaults.headers.common['Authorization'] = `Bearer ${data.data.accessToken}`;
            originalRequest.headers['Authorization'] = `Bearer ${data.data.accessToken}`;
            
            return api(originalRequest);
          }
        } catch (refreshError) {
          console.error('Token refresh failed:', refreshError);
          // Logout user if refresh fails
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('user_info');
          localStorage.removeItem('hi_brain_authed');
          redirectToAuth();
        }
      } else {
        // No refresh token available
        localStorage.removeItem('access_token');
        localStorage.removeItem('user_info');
        localStorage.removeItem('hi_brain_authed');
        redirectToAuth();
      }
    }

    // Global Error Translation for C-End UX
    if (!error.response) {
      error.message = '网络开小差了，请检查网络连接或稍后再试';
    } else if (error.response.status >= 500) {
      error.message = '服务器打了个盹，请稍后再试';
    } else if (error.response.data && error.response.data.error) {
      // If the backend provided a specific error string, we can optionally use it,
      // but ensure it's not a raw SQL/JSON error by keeping it simple
      const backendError = String(error.response.data.error);
      if (backendError.includes('SQL') || backendError.includes('JSON') || backendError.includes('not defined')) {
        error.message = '系统遇到一点小问题，请稍后重试';
      } else {
        error.message = backendError;
      }
    }

    return Promise.reject(error);
  }
);
