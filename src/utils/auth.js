import { jwtDecode } from "jwt-decode";

export const setToken = (token) => {
  localStorage.setItem("token", token);
};

export const getToken = () => {
  return localStorage.getItem("token");
};

export const setRefreshToken = (refreshToken) => {
  localStorage.setItem("refreshToken", refreshToken);
};

export const getRefreshToken = () => {
  return localStorage.getItem("refreshToken");
};

export const setUserId = (userId) => {
  localStorage.setItem("userId", userId);
};

export const getUserFromToken = () => {
  const token = getToken();
  if (!token) return null;

  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
};

export const getRole = () => {
  const user = getUserFromToken();
  return user?.role || null;
};
 
export const getUserId = () => {
  const user = getUserFromToken();
  return user?.id || null;
};

export const isTokenExpired = () => {
  const user = getUserFromToken();
  if (!user || !user.exp) return true;
  
  // Check if token expires in next 5 seconds
  return Date.now() >= (user.exp * 1000) - 5000;
};

export const logout = () => {87
  localStorage.removeItem("token");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("userId");
};
  