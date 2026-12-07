import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import MembershipLink from "../memberServices/MembershipLink";

export default function StudentTabs({ onLogout }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const menu = useRef(null);
  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!menu.current?.contains(event.target) && !toggle.current?.contains(event.target)) setOpen(false);
    }
    function escape(event) {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <>
      <div className="student-nav-actions">
        <button type="button" className="student-nav-toggle" ref={toggle}
          aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}
          aria-controls="student-services-nav" onClick={() => setOpen(value => !value)}>
          <span aria-hidden="true">☰</span>
        </button>
      <button className="student-signout" type="button" onClick={onLogout}>Logout</button>
      </div>
      <nav id="student-services-nav" data-open={open} ref={menu} onClick={e => { if (e.target.closest("a")) setOpen(false); }} className="student-service-tabs" aria-label="Student services">
<div className="student-menu-section"><strong>Account</strong>
<Link to="/dashboard/library-card">My library card</Link>
<Link to="/profile">My profile</Link>
</div>
<div className="student-menu-section"><strong>Seat &amp; membership</strong>
<MembershipLink />
<Link to="/dashboard/updates#seat-change">Request seat change</Link>
</div>
<div className="student-menu-section"><strong>Activity</strong>
<Link to="/attendance">My attendance</Link>
<Link to="/dashboard/updates">Requests &amp; updates</Link>
</div>
<div className="student-menu-section"><strong>Study &amp; community</strong>
<Link to="/feedback">Write a review</Link>
<Link to="/my-exams">Exams &amp; travel</Link>
</div>
</nav>
    </>
  );
}
