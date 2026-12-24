/**
 * Florra Web API Client
 * Connects the web frontend to the shared Django (8001) and FastAPI AI (8000) backends.
 */
(function (window) {
    const HOST = window.location.hostname || '127.0.0.1';
    const API_BASE_URL = `http://${HOST}:8001`;
    const AI_BASE_URL = `http://${HOST}:8000`;

    const TOKEN_KEY = 'florra_token';
    const USER_KEY = 'florra_user';

    function getToken() {
        return localStorage.getItem(TOKEN_KEY);
    }

    function getUser() {
        try {
            return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
        } catch {
            return null;
        }
    }

    function setSession(data) {
        if (data && data.token) {
            localStorage.setItem(TOKEN_KEY, data.token);
            localStorage.setItem('ah_session_active', 'true');
        }
        if (data) {
            const existing = getUser() || {};
            const user = {
                email: data.email !== undefined ? data.email : existing.email,
                full_name: data.full_name !== undefined ? data.full_name : existing.full_name,
                mobile: data.mobile !== undefined ? data.mobile : existing.mobile,
                profile_image: data.profile_image !== undefined ? data.profile_image : existing.profile_image,
                user_type: data.user_type || existing.user_type || 'customer'
            };
            localStorage.setItem(USER_KEY, JSON.stringify(user));
        }
    }

    function clearSession() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        localStorage.removeItem('ah_session_active');
    }

    function isLoggedIn() {
        return Boolean(getToken());
    }

    function requireAuth() {
        if (!isLoggedIn()) {
            const next = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
            window.location.href = `login.html?next=${next}`;
            return false;
        }
        return true;
    }

    function getImageUrl(path, fallback = 'assets/marble.png') {
        if (!path) return fallback;
        const s = String(path).trim();
        if (!s) return fallback;
        if (s.startsWith('assets/') || s.startsWith('data:') || s.startsWith('blob:')) return s;
        if (s.startsWith('http://') || s.startsWith('https://')) {
            return s.replace('127.0.0.1', HOST).replace('localhost', HOST);
        }
        if (s.startsWith('/media/')) return `${API_BASE_URL}${s}`;
        if (s.startsWith('media/')) return `${API_BASE_URL}/${s}`;
        if (s.startsWith('/')) return `${API_BASE_URL}${s}`;
        return `${API_BASE_URL}/media/${s}`;
    }

    async function request(baseUrl, endpoint, options = {}) {
        const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint}`;
        const headers = Object.assign({}, options.headers || {});
        const token = getToken();

        if (token && options.auth !== false && !headers['Authorization']) {
            headers['Authorization'] = `Token ${token}`;
        }

        let body = options.body;
        if (body && !(body instanceof FormData) && typeof body === 'object') {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const res = await fetch(url, {
            method: options.method || 'GET',
            headers,
            body
        });

        const text = await res.text();
        let data = null;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            data = { message: text };
        }

        if (!res.ok) {
            let errMsg = `Request failed (${res.status})`;
            if (data) {
                if (typeof data.message === 'string') errMsg = data.message;
                else if (typeof data.error === 'string') errMsg = data.error;
                else if (typeof data.detail === 'string') errMsg = data.detail;
                else if (typeof data === 'object') {
                    const firstVal = Object.values(data)[0];
                    if (Array.isArray(firstVal)) errMsg = firstVal[0];
                    else if (typeof firstVal === 'string') errMsg = firstVal;
                }
            }
            const err = new Error(errMsg);
            err.status = res.status;
            err.data = data;
            throw err;
        }

        return data;
    }

    function apiFetch(endpoint, options) {
        return request(API_BASE_URL, endpoint, options);
    }

    function aiFetch(endpoint, options) {
        return request(AI_BASE_URL, endpoint, options);
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(message, type = 'info') {
        let container = document.getElementById('florra-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'florra-toast-container';
            container.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:10px;max-width:360px;';
            document.body.appendChild(container);
        }
        const colors = {
            success: '#16a34a',
            error: '#dc2626',
            info: '#111827'
        };
        const toast = document.createElement('div');
        toast.style.cssText = `background:${colors[type] || colors.info};color:#fff;padding:12px 18px;border-radius:10px;font-size:0.9rem;font-weight:500;box-shadow:0 10px 25px rgba(0,0,0,0.2);opacity:0;transform:translateY(10px);transition:all 0.25s ease;`;
        toast.textContent = message;
        container.appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateY(0)';
        });
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(10px)';
            setTimeout(() => toast.remove(), 250);
        }, 3200);
    }

    window.FlorraAPI = {
        API_BASE_URL,
        AI_BASE_URL,
        getToken,
        getUser,
        setSession,
        clearSession,
        isLoggedIn,
        requireAuth,
        getImageUrl,
        apiFetch,
        aiFetch,
        escapeHtml,
        showToast
    };
})(window);
