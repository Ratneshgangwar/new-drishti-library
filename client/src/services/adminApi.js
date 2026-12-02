import axios from "axios";

const adminApi = axios.create({
  baseURL: import.meta.env.DEV
    ? "http://localhost:5000/api"
    : (import.meta.env.VITE_API_URL || "https://new-drishti-library.onrender.com/api"),

  timeout: 15000,

  headers: {
    "Content-Type": "application/json",
  },
});

export default adminApi;