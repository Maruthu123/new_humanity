import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear auth and redirect to login
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    businessName: string;
    timezone?: string;
  }) => api.post('/auth/register', data),
  
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  
  me: () => api.get('/auth/me'),
  
  updateProfile: (data: { firstName?: string; lastName?: string; phone?: string }) =>
    api.patch('/auth/profile', data),
  
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post('/auth/change-password', data),
};

// Workspace API
export const workspaceAPI = {
  get: () => api.get('/workspace'),
  
  update: (data: any) => api.patch('/workspace', data),
  
  updateOnboardingStep: (step: number) => api.patch(`/workspace/onboarding/${step}`),
  
  getSettings: () => api.get('/workspace/settings'),
  
  updateSettings: (data: any) => api.patch('/workspace/settings', data),
  
  getDashboard: () => api.get('/workspace/dashboard'),
};

// Contacts API
export const contactsAPI = {
  getAll: (params?: { status?: string; search?: string; page?: number; limit?: number }) =>
    api.get('/contacts', { params }),
  
  get: (id: string) => api.get(`/contacts/${id}`),
  
  create: (data: any) => api.post('/contacts', data),
  
  update: (id: string, data: any) => api.patch(`/contacts/${id}`, data),
  
  delete: (id: string) => api.delete(`/contacts/${id}`),
};

// Bookings API
export const bookingsAPI = {
  getAll: (params?: {
    status?: string;
    serviceId?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) => api.get('/bookings', { params }),
  
  get: (id: string) => api.get(`/bookings/${id}`),
  
  create: (data: any) => api.post('/bookings', data),
  
  updateStatus: (id: string, data: { status: string; notes?: string }) =>
    api.patch(`/bookings/${id}/status`, data),
  
  getAvailability: (serviceId: string, date: string) =>
    api.get(`/bookings/availability/${serviceId}`, { params: { date } }),
  
  cancel: (id: string) => api.delete(`/bookings/${id}`),
};

// Services API
export const servicesAPI = {
  getAll: () => api.get('/services'),
  
  get: (id: string) => api.get(`/services/${id}`),
  
  create: (data: any) => api.post('/services', data),
  
  update: (id: string, data: any) => api.patch(`/services/${id}`, data),
  
  updateAvailability: (id: string, availabilities: any[]) =>
    api.patch(`/services/${id}/availability`, { availabilities }),
  
  delete: (id: string) => api.delete(`/services/${id}`),
  
  toggleActive: (id: string) => api.patch(`/services/${id}/toggle-active`),
};

// Forms API
export const formsAPI = {
  getAll: () => api.get('/forms'),
  
  get: (id: string) => api.get(`/forms/${id}`),
  
  create: (data: any) => api.post('/forms', data),
  
  update: (id: string, data: any) => api.patch(`/forms/${id}`, data),
  
  delete: (id: string) => api.delete(`/forms/${id}`),
  
  linkService: (formId: string, data: any) =>
    api.post(`/forms/${formId}/link-service`, data),
  
  getSubmissions: (id: string, status?: string) =>
    api.get(`/forms/${id}/submissions`, { params: { status } }),
  
  updateSubmissionStatus: (id: string, status: string) =>
    api.patch(`/forms/submissions/${id}/status`, { status }),
};

// Inventory API
export const inventoryAPI = {
  getAll: (params?: { lowStock?: boolean; search?: string }) =>
    api.get('/inventory', { params }),
  
  get: (id: string) => api.get(`/inventory/${id}`),
  
  create: (data: any) => api.post('/inventory', data),
  
  update: (id: string, data: any) => api.patch(`/inventory/${id}`, data),
  
  delete: (id: string) => api.delete(`/inventory/${id}`),
  
  recordUsage: (id: string, data: { quantityUsed: number; bookingId?: string; notes?: string }) =>
    api.post(`/inventory/${id}/usage`, data),
  
  restock: (id: string, data: { quantity: number; notes?: string }) =>
    api.post(`/inventory/${id}/restock`, data),
  
  getLowStockAlerts: () => api.get('/inventory/alerts/low-stock'),
};

// Inbox API
export const inboxAPI = {
  getConversations: (params?: {
    status?: string;
    channel?: string;
    page?: number;
    limit?: number;
  }) => api.get('/inbox/conversations', { params }),
  
  getConversation: (id: string) => api.get(`/inbox/conversations/${id}`),
  
  sendMessage: (conversationId: string, data: { content: string; channel?: string }) =>
    api.post(`/inbox/conversations/${conversationId}/messages`, data),
  
  updateStatus: (id: string, data: { status: string; staffAssignedId?: string }) =>
    api.patch(`/inbox/conversations/${id}/status`, data),
  
  getUnreadCount: () => api.get('/inbox/unread-count'),
};

// Staff API
export const staffAPI = {
  getAll: () => api.get('/staff'),
  
  get: (id: string) => api.get(`/staff/${id}`),
  
  invite: (data: {
    email: string;
    firstName: string;
    lastName: string;
    phone?: string;
    role?: string;
  }) => api.post('/staff/invite', data),
  
  update: (id: string, data: any) => api.patch(`/staff/${id}`, data),
  
  resetPassword: (id: string) => api.post(`/staff/${id}/reset-password`),
  
  remove: (id: string) => api.delete(`/staff/${id}`),
  
  getPermissions: (id: string) => api.get(`/staff/${id}/permissions`),
};

// Integrations API
export const integrationsAPI = {
  getAll: () => api.get('/integrations'),
  
  get: (id: string) => api.get(`/integrations/${id}`),
  
  connect: (data: { type: string; name: string; config: Record<string, any> }) =>
    api.post('/integrations', data),
  
  test: (id: string) => api.post(`/integrations/${id}/test`),
  
  update: (id: string, data: any) => api.patch(`/integrations/${id}`, data),
  
  disconnect: (id: string) => api.delete(`/integrations/${id}`),
};

export default api;
