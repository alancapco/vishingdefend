export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
export const SSE_BASE_URL = import.meta.env.VITE_SSE_BASE_URL || 'http://localhost:3000/api';
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'ThreatDefend Demo';
export const ENVIRONMENT = import.meta.env.VITE_ENVIRONMENT || 'development';

export const ROUTES = {
  DASHBOARD: '/dashboard',
  CASES: '/cases',
  MISSIONS: '/missions',
  ADJUDICATION: '/adjudication',
  EXPORT: '/export',
} as const;
