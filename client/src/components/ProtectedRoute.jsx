import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";

export default function ProtectedRoute() {
  const location = useLocation();
  const { loading, isAuthenticated, student, session } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-card">
          <div className="loading-spinner"></div>

          <h2>Drishti Library</h2>

          <p>Loading your account...</p>
        </div>
      </div>
    );
  }

  if (session.error) return <p className="portal-session-note" role="alert">{session.error} <button onClick={session.retry}>Retry</button></p>;

  if (!isAuthenticated || !student) {
    return <Navigate to="/login" state={{ returnTo: location.pathname + location.search + location.hash }} replace />;
  }

  if (student.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
}
