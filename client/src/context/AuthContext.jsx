import { stopPhoneAlerts } from "../notifications/phone";
import { createContext } from "react";

import { useSession } from "./useSession";
import api from "../services/api";

const TOKEN_KEY = "library_token";
const STUDENT_KEY = "library_student";

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const session = useSession();
  const adminSession = useSession(true);
  const student = session.profile;
  const loading = session.loading;
  const isAuthenticated = Boolean(student);
  function clearAuthState() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(STUDENT_KEY);
    window.dispatchEvent(new Event("auth-changed"));
  }
  function saveAuthState(data) {
    if (!data?.token || data.student?.role !== "student") throw new Error("Invalid student login.");
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(STUDENT_KEY, JSON.stringify(data.student));
    sessionStorage.setItem("drishtiDashboardRole", "student");
    window.dispatchEvent(new Event("auth-changed"));
  }

  const login = async (email, password) => {
    if (!email?.trim()) {
      throw new Error("Email is required.");
    }

    if (!password) {
      throw new Error("Password is required.");
    }

    const response = await api.post("/students/login", {
      email: email.trim(),
      password,
    });

    if (!response.data?.success) {
      throw new Error(response.data?.message || "Login failed.");
    }

    saveAuthState(response.data);

    return response.data;
  };

  /*
   * =====================================================
   * REGISTER
   * =====================================================
   *
   * Registration uses FormData because it contains:
   *
   * - Student information
   * - Profile photo
   * - Aadhaar document
   *
   * Aadhaar NUMBER is NOT used here.
   *
   * IMPORTANT:
   * We do not manually set multipart Content-Type.
   * Axios/browser creates the boundary automatically.
   */

  const register = async (formData) => {
    /*
     * Verify FormData.
     */

    if (!(formData instanceof FormData)) {
      throw new Error("Registration data must be submitted using FormData.");
    }

    /*
     * Make sure the required files
     * actually exist before sending.
     */

    const photo = formData.get("photo");

    const aadhaarDocument = formData.get("aadhaarDocument");

    if (!photo || !(photo instanceof File) || photo.size === 0) {
      throw new Error("Profile photo is required. Please select a photo.");
    }

    if (
      !aadhaarDocument ||
      !(aadhaarDocument instanceof File) ||
      aadhaarDocument.size === 0
    ) {
      throw new Error(
        "Aadhaar document is required. Please select your document.",
      );
    }

    /*
     * IMPORTANT:
     *
     * Do NOT send:
     *
     * Content-Type:
     * application/json
     *
     * for this request.
     *
     * The api interceptor will remove
     * the JSON header for FormData.
     */

    const response = await api.post("/students/register", formData);

    /*
     * Backend failure
     */

    if (!response.data?.success) {
      throw new Error(response.data?.message || "Registration failed.");
    }

    /*
     * Save returned login state.
     */

    saveAuthState(response.data);

    return response.data;
  };

  /*
   * =====================================================
   * LOGOUT
   * =====================================================
   */

  const logout = async () => {
    await stopPhoneAlerts("student").catch(() => {});
    if (localStorage.getItem("drishtiPushOwner") && "serviceWorker" in navigator) {
      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const device = await registration?.pushManager?.getSubscription();
        if (device) {
          await device.unsubscribe();
          await api.delete("/updates/push", { data: { endpoint: device.endpoint }, timeout: 2000 });
        }
      } catch {
        // The expired subscription is also removed by the delivery job.
      }
      localStorage.removeItem("drishtiPushOwner");
    }
    clearAuthState();

    window.location.href = "/login";
  };

  /*
   * =====================================================
   * CONTEXT VALUE
   * =====================================================
   */

  const value = {
    adminSession, session,
    student,

    loading,

    login,

    register,

    logout,

    isAuthenticated,
  };

  /*
   * =====================================================
   * PROVIDER
   * =====================================================
   */

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
