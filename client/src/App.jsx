import { useAuth } from "./context/useAuth";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import MemberServices from "./pages/memberServices/MemberServices";
import ProtectedRoute from "./components/ProtectedRoute";
import { AttendancePage } from "./pages/attendance/Attendance";
import Home from "./pages/Home";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";

import Dashboard from "./pages/student/Dashboard";
import Profile from "./pages/student/Profile";

import AdminLogin from "./pages/admin/AdminLogin";
import AdminDashboard from "./pages/admin/AdminDashboard";

function StudentLoginRoute() {
  const { loading, isAuthenticated, student } = useAuth();

  if (loading) {
    return <p role="status">Checking your session...</p>;
  }

  if (isAuthenticated && student?.role === "student") {
    return <Navigate to="/dashboard" replace />;
  }

  return <Login />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* PUBLIC */}

          <Route path="/" element={<Home />} />

          <Route path="/login" element={<StudentLoginRoute />} />

          <Route path="/register" element={<Register />} />

          {/* STUDENT */}

          <Route element={<ProtectedRoute />}>
            <Route path="/member-services" element={<MemberServices />} />
            <Route path="/dashboard" element={<Dashboard />} />

            <Route path="/profile" element={<Profile />} />
          </Route>

          {/* ADMIN */}

          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />

          {/* FALLBACK */}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
