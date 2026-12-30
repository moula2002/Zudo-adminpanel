import toast from 'react-hot-toast';
import axios from 'axios';

export const isLocal = window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname.startsWith('192.168.') ||
  window.location.hostname.startsWith('10.') ||
  window.location.hostname.endsWith('.local');

const envProductionDomain = import.meta.env.VITE_PRODUCTION_DOMAIN || 'https://snbtradingco.in';
const PRODUCTION_DOMAIN = envProductionDomain.endsWith('/') ? envProductionDomain.slice(0, -1) : envProductionDomain;

export const BASE_DOMAIN = isLocal ? window.location.origin : PRODUCTION_DOMAIN;
export const BASE_URL = `${BASE_DOMAIN}/api`;
export const UPLOAD_URL = BASE_URL;
export const IMAGE_BASE_URL = PRODUCTION_DOMAIN;
export const SOCKET_URL = isLocal ? (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000') : PRODUCTION_DOMAIN;

const api = axios.create({
  baseURL: BASE_URL,
});

export const uploadApi = axios.create({
  baseURL: UPLOAD_URL,
});

export const notificationApi = axios.create({
  baseURL: BASE_URL,
});

let globalApiQueue = Promise.resolve();
const GLOBAL_REQUEST_DELAY = 1200; // Increased to 1200ms to definitively bypass strict hostinger rate limits

let globalAbortController = new AbortController();
const apiCache = new Map(); // Global memory cache for API requests

let activeRequests = 0;
let apiLoadingTimeout;
const emitLoadState = () => {
  if (apiLoadingTimeout) clearTimeout(apiLoadingTimeout);
  apiLoadingTimeout = setTimeout(() => {
    window.dispatchEvent(new CustomEvent('apiLoadingChange', { detail: activeRequests }));
  }, 100);
};

export const getActiveRequests = () => activeRequests;

export const clearApiCache = (urlPattern) => {
  if (urlPattern) {
    for (const key of apiCache.keys()) {
      if (key.includes(urlPattern)) {
        apiCache.delete(key);
      }
    }
  } else {
    apiCache.clear();
  }
};

export const cancelAllPendingRequests = () => {
  globalAbortController.abort(); // Abort all inflight requests
  globalAbortController = new AbortController(); // Create a fresh controller for new requests
  apiCache.clear();
  // Reset the delay queue, but enforce a wait to prevent instant 429s from the just-aborted requests hitting the server
  globalApiQueue = new Promise(resolve => setTimeout(resolve, GLOBAL_REQUEST_DELAY)); 
};

const setupInterceptors = (instance) => {
  instance.interceptors.request.use(async (config) => {
    const isAuthRequest = config.url && (
      config.url.includes('/auth/') || 
      config.url.includes('/locations/active')
    );

    // Attach global abort signal to background data requests only
    if (!isAuthRequest) {
      config.signal = globalAbortController.signal;
    }

    // Determine the expected location header for the cache key
    const currentDbName = localStorage.getItem('zudo_admin_db_name') || localStorage.getItem('zudo_admin_location') || 'global';

    // Check if explicit refresh/skipCache requested
    const shouldSkipCache = config.skipCache || 
      config.headers?.['Cache-Control'] === 'no-cache' || 
      config.headers?.['pragma'] === 'no-cache';

    if (shouldSkipCache) {
      const cacheKey = `${config.url}-${currentDbName}`;
      apiCache.delete(cacheKey);
    }
    if (config.method === 'get' && !shouldSkipCache) {
      const cacheKey = `${config.url}-${currentDbName}`;
      const cached = apiCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 120000) { // 2 minute cache
        config.adapter = () => Promise.resolve({
          data: cached.data,
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          request: {}
        });
        return config;
      }
    }

    // Queue data requests to avoid 429 Rate Limiting (bypass for auth)
    if (!isAuthRequest) {
      const currentQueue = globalApiQueue;
      globalApiQueue = currentQueue
        .catch(() => {})
        .then(() => new Promise(resolve => setTimeout(resolve, GLOBAL_REQUEST_DELAY)));
      await currentQueue.catch(() => {});
    }

    // Admin panel uses admin token
    const token = localStorage.getItem('zudo_admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Check if there is a location header needed (never attach stale x-location to login requests)
    if (!isAuthRequest) {
      const dbName = localStorage.getItem('zudo_admin_db_name');
      const location = localStorage.getItem('zudo_admin_location');
      
      if (!config.headers['x-location']) {
        if (dbName === 'global' || location === 'global') {
          config.headers['x-location'] = 'global';
        } else if (dbName) {
          config.headers['x-location'] = dbName;
        } else if (location) {
          config.headers['x-location'] = location;
        }
      }
    }

    activeRequests++;
    emitLoadState();
    
    return config;
  });

  instance.interceptors.response.use(
    (response) => {
      // Cache successful GET responses
      if (response.config.method === 'get') {
        const cacheKey = `${response.config.url}-${response.config.headers['x-location'] || 'global'}`;
        apiCache.set(cacheKey, {
          data: response.data,
          timestamp: Date.now()
        });
      } else {
        // Automatically invalidate related GET cache on mutations (POST, PUT, DELETE, PATCH)
        const rawUrl = response.config?.url || '';
        const cleanUrl = rawUrl.split('?')[0];
        const segments = cleanUrl.split('/').filter(Boolean);
        const rootSegment = segments[0] ? `/${segments[0]}` : '';
        if (rootSegment) {
          clearApiCache(rootSegment);
        } else {
          clearApiCache();
        }
      }
      activeRequests = Math.max(0, activeRequests - 1);
      emitLoadState();
      if (typeof window !== 'undefined' && navigator.onLine) {
        window.dispatchEvent(new Event('zudo:network-online'));
      }
      return response;
    },
    async (error) => {
      const config = error.config;
      
      // Handle 429 Too Many Requests (Rate Limiting) with exponential backoff
      if (error.response && error.response.status === 429 && config) {
        config.retryCount = config.retryCount || 0;
        
        if (config.retryCount < 3) {
          config.retryCount += 1;
          
          // Exponential backoff: 1s, 2s, 4s
          const delay = Math.pow(2, config.retryCount - 1) * 1000;
          await new Promise(resolve => setTimeout(resolve, delay));
          
          return instance(config);
        }
      }

      if (error.response && error.response.status === 401) {
        const isLoginRequest = config?.url && (
          config.url.includes('/auth/login') ||
          config.url.includes('/auth/user-login') ||
          config.url.includes('/auth/driver-login') ||
          config.url.includes('/auth/cash-collector-login')
        );
        if (!isLoginRequest) {
          if (error.response.data && error.response.data.code === 'SESSION_INVALIDATED') {
            toast.error('Session expired. You have logged in from another device.');
          } else {
            toast.error('Session expired. Please log in again.');
          }
          localStorage.removeItem('zudo_admin_token');
          localStorage.removeItem('zudo_admin_user');
          localStorage.removeItem('zudo_admin_location');
          localStorage.removeItem('zudo_admin_db_name');
          window.location.href = '/login';
        }
      }
      activeRequests = Math.max(0, activeRequests - 1);
      emitLoadState();
      if (
        typeof window !== 'undefined' &&
        !axios.isCancel(error) &&
        !error.response &&
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        window.dispatchEvent(new Event('zudo:network-offline'));
      }
      return Promise.reject(error);
    }
  );
};

setupInterceptors(api);
setupInterceptors(uploadApi);
setupInterceptors(notificationApi);

export const getImageUrl = (url) => {
  if (!url) return 'https://placehold.co/150';

  let finalUrl = url;

  if (Array.isArray(finalUrl) && finalUrl.length > 0) {
    finalUrl = finalUrl[0];
  }

  // Dynamically rewrite legacy placeholder URLs to the modern placehold.co service
  if (typeof finalUrl === 'string') {
    if (finalUrl.includes('via.placeholder.com')) {
      finalUrl = finalUrl.replace('via.placeholder.com', 'placehold.co');
    }
    // Fix connection refused for hardcoded localhost URLs saved in DB (only when in production)
    if (!isLocal && finalUrl.includes('localhost:5000')) {
      finalUrl = finalUrl.replace(/https?:\/\/localhost:5000/g, IMAGE_BASE_URL);
    }
    // Fix old production domain saved in DB
    if (finalUrl.includes('zudo.co.in')) {
      finalUrl = finalUrl.replace(/(https?:\/\/)?zudo\.co\.in/g, IMAGE_BASE_URL);
    }
    if (finalUrl.includes('lightgreen-trout-176417.hostingersite.com')) {
      finalUrl = finalUrl.replace(/(https?:)?(\/\/)?lightgreen-trout-176417\.hostingersite\.com/g, IMAGE_BASE_URL);
    }
    // Fix corrupted URLs where the domain was prepended twice
    if (finalUrl.includes('snbtradingco.inhttps')) {
      finalUrl = finalUrl.replace('https://snbtradingco.inhttps//snbtradingco.in', 'https://snbtradingco.in');
      finalUrl = finalUrl.replace('https://snbtradingco.inhttps://snbtradingco.in', 'https://snbtradingco.in');
      finalUrl = finalUrl.replace('snbtradingco.inhttps//snbtradingco.in', 'snbtradingco.in');
    }
  }

  // Ensure the URL uses the production domain for consistency if it's already a full URL
  if (finalUrl.startsWith('http')) {
    if (!isLocal && finalUrl.includes('http://localhost:5000')) {
      finalUrl = finalUrl.replace('http://localhost:5000', PRODUCTION_DOMAIN);
    }
  } else {
    // If it's a relative path, prepend IMAGE_BASE_URL
    const cleanUrl = finalUrl.startsWith('/') ? finalUrl : `/${finalUrl}`;
    finalUrl = `${IMAGE_BASE_URL}${cleanUrl}`;
  }

  // Standardize on /uploads/ and clean up double slashes or double /api
  return finalUrl
    .replace('/api/uploads/', '/uploads/')
    .replace('/api/upload/', '/uploads/')
    .replace('//uploads/', '/uploads/')
    .replace('/api/api/', '/api/');
};

export default api;
