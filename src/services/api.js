import axios from "axios";
import { getToken, logout, getRefreshToken, setToken, setRefreshToken, isTokenExpired } from "../utils/auth";

/* ========================
   BASE URL
======================== */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

/* ========================
   AXIOS INSTANCE
======================== */
const api = axios.create({
  baseURL: API_BASE_URL,
});

/* ========================
   TOKEN REFRESH FLAG
======================== */
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

/* ========================
   REQUEST INTERCEPTOR
======================== */

api.interceptors.request.use(
  async (config) => {
    const token = getToken();

    // Check if token is about to expire (within 60 seconds)
    if (token && isTokenExpired()) {
      const refreshToken = getRefreshToken();

      if (refreshToken && !isRefreshing) {
        isRefreshing = true;

        try {
          // Call refresh endpoint
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken: refreshToken,
          });

          // Update tokens
          setToken(data.accessToken);
          setRefreshToken(data.refreshToken);

          // Update config with new token
          config.headers.Authorization = `Bearer ${data.accessToken}`;

          isRefreshing = false;
          processQueue(null, data.accessToken);
        } catch (error) {
          isRefreshing = false;
          processQueue(error, null);
          logout();
          window.location.href = "/login";
          return Promise.reject(error);
        }
      }
    } else if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);


/* ========================
   RESPONSE INTERCEPTOR
======================== */
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If 401 and we haven't retried yet
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // Queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      const refreshToken = getRefreshToken();

      if (refreshToken) {
        isRefreshing = true;

        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken: refreshToken,
          });

          setToken(data.accessToken);
          setRefreshToken(data.refreshToken);

          api.defaults.headers.common["Authorization"] = `Bearer ${data.accessToken}`;
          originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;

          isRefreshing = false;
          processQueue(null, data.accessToken);

          return api(originalRequest);
        } catch (refreshError) {
          isRefreshing = false;
          processQueue(refreshError, null);
          logout();
          window.location.href = "/login";
          return Promise.reject(refreshError);
        }
      } else {
        // No refresh token, logout
        logout();
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

export default api;

/* ========================
   PRODUCTS
======================== */
export const fetchProducts = async (categoryId) => {
  const url = categoryId
    ? `/products?categoryId=${categoryId}`
    : "/products";

  const { data } = await api.get(url);
  return data;
};
export const fetchProductById = async (id) => {
  const { data } = await api.get(`/products/${id}`);
  return data;
};

// 🔹 ADD PRODUCT
export const addProduct = async (formData) => {
  const { data } = await api.post("/products", formData);
  console.log("products", data);
  return data;
};
// 🔹 UPDATE PRODUCT
export const updateProduct = async (id, formData) => {
  const { data } = await api.put(`/products/${id}`, formData);
  return data;
};
export const deleteProduct = async (id) => {
  await api.delete(`/products/${id}`);
};

/* ========================
   CATEGORIES
======================== */

export const fetchCategories = async () => {
  const { data } = await api.get("/categories");
  return data;
};

export const addCategory = async (payload) => {
  const { data } = await api.post("/categories", payload);
  return data;
};

export const updateCategory = async (id, payload) => {
  const { data } = await api.put(`/categories/${id}`, payload);
  return data;
};

export const deleteCategory = async (id) => {
  await api.delete(`/categories/${id}`);
};


/* ========================
   AUTH
======================== */

// 1️⃣ AUTH REGISTER (JSON ONLY)
export const registerAuthUser = async ({ email, password }) => {
  const { data } = await api.post("/auth/register", {
    email,
    password,
  });
  return data; // { authUserId }
};

// 2️⃣ LOGIN (Legacy - returns only access token)
export const loginUser = async (credentials) => {
  const { data } = await api.post("/auth/login", credentials);
  return data; // { token }
};

// 2️⃣ LOGIN V2 (With Refresh Token)
export const loginUserV2 = async (credentials) => {
  const { data } = await api.post("/auth/login/v2", credentials);
  return data; // { accessToken, refreshToken, tokenType }
};

// 2️⃣ REFRESH TOKEN
export const refreshAccessToken = async (refreshToken) => {
  const { data } = await api.post("/auth/refresh", { refreshToken });
  return data; // { accessToken, refreshToken, tokenType }
};

// 2️⃣ LOGOUT
export const logoutUser = async () => {
  const { data } = await api.post("/auth/logout");
  return data;
};

// 3️⃣ PROMOTE USER TO ADMIN
export const promoteUserToAdmin = async (email) => {
  const { data } = await api.put("/admin/promote", { email });
  return data;
};

// 4️⃣ DEMOTE ADMIN TO USER
export const demoteAdminToUser = async (email) => {
  const { data } = await api.put("/admin/demote", { email });
  return data;
};

/* ========================
   USER PROFILE
======================== */

// 🔹 CREATE USER PROFILE (IMAGE OPTIONAL)
export const createUserProfile = async (formData) => {
  const { data } = await api.post("/users", formData);
  return data;
};

// 🔹 GET MY PROFILE (BY ID)
export const fetchUserProfileById = async (userId) => {
  try {
    console.log(`[API] Fetching user profile for userId: ${userId}`);
    const response = await api.get(`/users/${userId}`);
    console.log(`[API] User profile fetch SUCCESS:`, response.data);
    return response.data;
  } catch (error) {
    console.error(`[API] User profile fetch FAILED for userId ${userId}`);
    console.error(`[API] Error status:`, error.response?.status);
    console.error(`[API] Error data:`, error.response?.data);
    console.error(`[API] Full error:`, error.message);
    throw error;
  }
};

// 🔹 UPDATE USER PROFILE (DATA + OPTIONAL IMAGE)
export const updateUserProfile = async (userId, { name, phone, address }, imageFile) => {
  const formData = new FormData();

  formData.append(
    "user",
    JSON.stringify({
      name,
      phone,
      address,
    })
  );

  if (imageFile) {
    formData.append("image", imageFile);
  }

  const { data } = await api.put(`/users/${userId}`, formData);
  return data;
};


/* ========================
   CART
======================== */

// 🔹 GET MY CART
export const fetchCart = async () => {
  try {
    const { data } = await api.get("/carts");
    console.log("Fetch cart success - Full data:", data);
    console.log("Fetch cart success - Data type:", typeof data);
    console.log("Fetch cart success - Is array:", Array.isArray(data));
    console.log("Fetch cart success - Length:", data?.length);
    if (data && data.length > 0) {
      console.log("Fetch cart success - First item:", data[0]);
      console.log("Fetch cart success - First item keys:", Object.keys(data[0]));
    }
    return data; // [{ productId, quantity }]
  } catch (error) {
    console.error("Fetch cart failed - Status:", error.response?.status);
    console.error("Fetch cart failed - Error data:", error.response?.data);
    throw error;
  }
};

// 🔹 ADD TO CART
export const addToCart = async (payload) => {
  try {
    console.log("Adding to cart with payload:", payload);
    const response = await api.post("/carts/add", payload);
    console.log("Add to cart SUCCESS - Response:", response.data);
    console.log("Add to cart SUCCESS - Status:", response.status);
    return response.data;
  } catch (error) {
    console.error("Add to cart FAILED - Status:", error.response?.status);
    console.error("Add to cart FAILED - Error data:", error.response?.data);
    console.error("Add to cart FAILED - Full error:", error);
    throw error;
  }
};

// 🔹 UPDATE QUANTITY
export const updateCartItem = async (productId, quantity) => {
  await api.put(`/carts/items/${productId}`, { quantity });
};

// 🔹 REMOVE ITEM
export const removeCartItem = async (productId) => {
  await api.delete(`/carts/items/${productId}`);
};

// ========================
// ORDERS
// ========================

export const placeOrder = async () => {
  const { data } = await api.post("/orders");
  return data;
};

export const fetchMyOrders = async () => {
  const { data } = await api.get("/orders/my");
  return data;
};