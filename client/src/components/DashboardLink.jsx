import { Link } from "react-router-dom";

export default function DashboardLink() {
  return <Link className="student-dashboard-link" to="/dashboard">
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M1 1h6v6H1zm8 0h6v6H9zM1 9h6v6H1zm8 0h6v6H9z"/>
    </svg>
    <span>Dashboard</span>
  </Link>;
}
