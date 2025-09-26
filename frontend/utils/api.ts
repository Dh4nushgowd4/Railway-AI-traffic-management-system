const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';

const api = {
  get: async (endpoint: string, options?: RequestInit): Promise<Response> => {
    const url = `${BACKEND_URL}${endpoint}`;
    
    const defaultOptions: RequestInit = {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
    };

    const finalOptions = {
      ...defaultOptions,
      ...options,
      headers: {
        ...defaultOptions.headers,
        ...options?.headers,
      },
    };

    return await fetch(url, finalOptions);
  },

  post: async (endpoint: string, data: any, options?: RequestInit): Promise<Response> => {
    const url = `${BACKEND_URL}${endpoint}`;
    
    const defaultOptions: RequestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(data),
    };

    const finalOptions = {
      ...defaultOptions,
      ...options,
      headers: {
        ...defaultOptions.headers,
        ...options?.headers,
      },
    };

    return await fetch(url, finalOptions);
  },

  put: async (endpoint: string, data: any, options?: RequestInit): Promise<Response> => {
    const url = `${BACKEND_URL}${endpoint}`;
    
    const defaultOptions: RequestInit = {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(data),
    };

    const finalOptions = {
      ...defaultOptions,
      ...options,
      headers: {
        ...defaultOptions.headers,
        ...options?.headers,
      },
    };

    return await fetch(url, finalOptions);
  },

  delete: async (endpoint: string, options?: RequestInit): Promise<Response> => {
    const url = `${BACKEND_URL}${endpoint}`;
    
    const defaultOptions: RequestInit = {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
    };

    const finalOptions = {
      ...defaultOptions,
      ...options,
      headers: {
        ...defaultOptions.headers,
        ...options?.headers,
      },
    };

    return await fetch(url, finalOptions);
  },
};

export default api;