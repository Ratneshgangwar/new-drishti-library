import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { membership } from "./membership";

export default function MembershipLink() {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/member-services/coverage", { signal: controller.signal })
      .then(({ data }) => setLabel(membership(data.periods, data.today).label))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <Link className="profile-view-button" to="/member-services">
      Fees &amp; student services{label && <span> · {label}</span>}
    </Link>
  );
}
