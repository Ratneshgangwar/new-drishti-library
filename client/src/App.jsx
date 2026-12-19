import PasswordRecovery from "./pages/auth/PasswordRecovery";
import PortalWelcome from "./notifications/PortalWelcome";
import LibraryCard from "./pages/student/LibraryCard";
import { ExamHub } from "./pages/exams/ExamHub";
import { useAuth } from "./context/useAuth";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import MemberServices from "./pages/memberServices/MemberServices";
import ProtectedRoute from "./components/ProtectedRoute";
import { AttendancePage } from "./pages/attendance/Attendance";
import LanguageBar, { LanguageSwitch } from "./language/LanguageBar";
import DashboardLink from "./components/DashboardLink";
import { StudentUpdates } from "./pages/updates/Updates";
import FeedbackPage, { Reviews } from "./pages/feedback/Feedback";
import Home from "./pages/Home";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";

import { lazy, Suspense } from "react";
const Dashboard = lazy(() => import("./pages/student/Dashboard"));
import Profile from "./pages/student/Profile";

import AdminLogin from "./pages/admin/AdminLogin";
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));

function StudentProfileRoute() {
  const { hash } = useLocation();
  return hash === "#my-fees" ? <Navigate to="/dashboard/fees" replace /> : <Profile />;
}

function StudentServicesRoute() {
  const { search } = useLocation();
  const tab = new URLSearchParams(search).get("tab");
  return ["waiting", "leave", "issues"].includes(tab)
    ? <MemberServices key={tab} />
    : <Navigate to="/dashboard/fees" replace />;
}

function AuthLanguage() {
  const { pathname } = useLocation();
  return ["/login", "/register", "/admin/login"].includes(pathname) ? <LanguageSwitch /> : null;
}

function StudentLoginRoute() {
  const { state } = useLocation();
  const target = state?.returnTo;
  const afterLogin = typeof target === "string" && ["/dashboard","/dashboard/fees","/profile","/dashboard/updates","/member-services","/my-exams"].includes(target.split(/[?#]/)[0]) ? target : "/dashboard";
  const { loading, isAuthenticated, student } = useAuth();

  if (loading) {
    return <p className="portal-session-note" role="status">Checking your session...</p>;
  }

  if (isAuthenticated && student?.role === "student") {
    return <Navigate to={afterLogin} replace />;
  }

  return <Login afterLogin={afterLogin} />;
}

function AdminSessionRoute({ login = false }) {
  const {search,state} = useLocation();
  const returnSearch = typeof state?.adminSearch === "string" && state.adminSearch.startsWith("?") ? state.adminSearch : "";
  const afterLogin = "/admin/dashboard" + returnSearch;
  const { adminSession } = useAuth();
  if (adminSession.loading) return <p className="admin-route-loading" role="status">Checking admin session…</p>;
  if (adminSession.error) return <p className="portal-session-note" role="alert">{adminSession.error} <button onClick={adminSession.retry}>Retry</button></p>;
  const active = Boolean(adminSession.profile);
  if (login) return active ? <Navigate to={afterLogin} replace /> : <AdminLogin afterLogin={afterLogin} />;
  return active ? <Suspense fallback={<p className="admin-route-loading" role="status">Loading admin dashboard...</p>}><AdminDashboard /></Suspense> : <Navigate to="/admin/login" replace state={{adminSearch:search}} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <LanguageBar>
      <AuthProvider>
        <AuthLanguage />
        <Suspense fallback={<p className="portal-session-note" role="status">Loading page…</p>}>
        <Routes>
          <Route path="/forgot-password" element={<PasswordRecovery key="request" />} />
          <Route path="/reset-password" element={<PasswordRecovery key="reset" reset />} />
          {/* PUBLIC */}

          <Route path="/" element={<Home page="home" />} />
          {["about", "features", "courses", "pricing", "gallery", "faq", "contact", "motivation", "shifts"].map(page =>
            <Route key={page} path={"/"+page} element={<Home key={page} page={page} />} />
          )}
          <Route path="/services" element={<Navigate to="/features" replace />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />

          <Route path="/login" element={<StudentLoginRoute />} />

          {["lost","doubts","papers"].map(kind => <Route key={kind} path={"/community/"+kind} element={<Home key={kind} page={kind} />} />)}
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/feedback" element={<FeedbackPage />} />
          <Route path="/register" element={<Register />} />

          {/* STUDENT */}

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard/fees" element={<main className="dashboard-content student-fees-page"><DashboardLink /><LanguageSwitch /><MemberServices section="Fees" /></main>} />
            <Route path="/dashboard/library-card" element={<LibraryCard />} />
            <Route path="/my-exams" element={<ExamHub />} />
            <Route path="/member-services" element={<StudentServicesRoute />} />
            <Route path="/dashboard/updates" element={<main className="dashboard-content"><DashboardLink /><LanguageSwitch /><StudentUpdates /></main>} />
            <Route path="/dashboard" element={<Dashboard />} />

            <Route path="/profile" element={<StudentProfileRoute />} />
          </Route>

          {/* ADMIN */}

          <Route path="/admin/login" element={<AdminSessionRoute login />} />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/admin/dashboard" element={<AdminSessionRoute />} />

          {/* FALLBACK */}

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      <PortalWelcome />
</AuthProvider>
      </LanguageBar>
    </BrowserRouter>
  );
}
