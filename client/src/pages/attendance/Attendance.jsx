import { LanguageSwitch } from "../../language/LanguageBar";
import DashboardLink from "../../components/DashboardLink";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import QRCode from "qrcode";
import { useAuth } from "../../context/useAuth";
import Login from "../auth/Login";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./attendance.css";

const istDate = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const clock = (value) =>
  new Date(value).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
const headers = () => ({
  headers: {
    Authorization: "Bearer " + localStorage.getItem("library_admin_token"),
  },
});
const errorText = (err) =>
  err.response?.data?.message || "Could not reach the server. Please retry.";
const adminPost = (path, body) =>
  adminApi.post("/attendance/" + path, body, headers());

function useReport(month, admin, refresh) {
  const [report, setReport] = useState(null);
  const key = JSON.stringify([month, admin, refresh]);
  useEffect(() => {
    let live = true;
    const request = admin
      ? adminApi.get("/attendance/report", { ...headers(), params: { month } })
      : api.get("/attendance/mine", { params: { month } });
    request
      .then((r) => {
        if (live) setReport({ key, data: r.data, error: "" });
      })
      .catch((e) => {
        if (live) setReport({ key, data: null, error: errorText(e) });
      });
    return () => {
      live = false;
    };
  }, [month, admin, refresh, key]);
  return report?.key === key
    ? { data: report.data, error: report.error }
    : { data: null, error: "" };
}

export function AttendancePage() {
  const { loading, student } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <main className="att">
        <p>Loading account…</p>
      </main>
    );
  if (!student) return <><LanguageSwitch /><Login afterLogin={"/attendance" + location.hash} /></>;
  if (student.role === "admin")
    return <Link to="/admin/dashboard">Open Admin Dashboard</Link>;
  return (
    <StudentAttendance
      token={new URLSearchParams(location.hash.slice(1)).get("qr")}
    />
  );
}

function StudentAttendance({ token }) {
  const [month, setMonth] = useState(istDate().slice(0, 7));
  const [revision, refresh] = useState(0);
  const { data, error } = useReport(month, false, revision);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const cells = data?.rows[0]?.cells || [];
  async function checkIn(useLocationFix) {
    setBusy(true);
    try {
      let result;
      if (useLocationFix) {
        setMessage("Getting your current location…");
        if (!navigator.geolocation) throw new Error("Location unavailable. Open this page in your phone browser or use the reception QR.");
        const fix = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
          err => reject(new Error(err.code === 1 ? "Allow precise location in your browser settings and retry." : "Could not get a fresh location. Please retry.")),
          {enableHighAccuracy:true, maximumAge:0, timeout:20000}));
        const {latitude, longitude, accuracy} = fix.coords;
        setMessage("Checking distance from the library…");
        result = (await api.post("/attendance/location", {location:{latitude, longitude, accuracy, timestamp:fix.timestamp}})).data;
      } else {
        result = (await api.post("/attendance/check-in", {token})).data;
      }
      setMessage(
        (result.already ? "Already present" : "Attendance saved") +
          " · " +
          result.day +
          " · " +
          clock(result.at) +
          " IST · " + result.shift,
      );
      setMonth(result.day.slice(0, 7));
      refresh((v) => v + 1);
    } catch (e) {
      setMessage(e.response?.data?.message || e.message || errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="att">
      <DashboardLink />
      <LanguageSwitch />
      <h1>My Attendance</h1>
      <div className="attendance-workspace">
      <aside className="attendance-check-in">
      <section className="att-location-card"><h2>Check in from your seat</h2>
        <p>Your phone’s location is saved with this check-in. Allow precise location within 15 metres of the library.</p>
        <button type="button" disabled={busy} onClick={() => checkIn(true)}>Mark attendance with location</button>
      </section>
      {token ? (
        <button disabled={busy} onClick={() => checkIn(false)}>
          Mark my attendance
        </button>
      ) : (
        <p>You can also scan the reception QR.</p>
      )}
      <p role="status">{message}</p>
      </aside>
      <section className="attendance-history" aria-label="Attendance history">
      <div className="att-tools">
      <label>
        Month{" "}
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
      </label>
      <button type="button" disabled={!data && !error} onClick={() => refresh(v => v + 1)}>{!data && !error ? "Refreshing…" : "Refresh"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            <b>{cells.filter((c) => c?.status === "Present").length} present</b>{" "}
            · {cells.filter((c) => c?.status === "Absent").length} absent · {cells.filter((c) => c?.status === "Leave").length} leave
          </p>
          {!cells.some(Boolean) ? (
            <p>No allocated attendance days this month.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Date (IST)</th>
                  <th>Shift</th>
                  <th>Attendance</th>
                </tr>
              </thead>
              <tbody>
                {data.days.map(
                  (day, i) =>
                    cells[i] && (
                      <tr key={day}>
                        <td>{day}</td>
                        <td>{cells[i].shift}</td>
                        <td>
                          <span className="att-state" data-value={cells[i].status}>{cells[i].status}</span>
                          {cells[i].at &&
                            (cells[i].manual
                              ? " · staff entry"
                              : " · " + clock(cells[i].at))}
                          <CheckInLocation cell={cells[i]} />
                        </td>
                      </tr>
                    ),
                )}
              </tbody>
            </table>
          )}
        </>
      )}
      </section>
      </div>
    </main>
  );
}

function mapUrl(location) {
  return "https://www.google.com/maps?q=" + location.latitude + "," + location.longitude;
}

function CheckInLocation({cell}) {
  if (cell.status !== "Present") return null;
  const fix = cell.location;
  return <small style={{display:"block"}}>{cell.method || (cell.manual ? "Staff" : "QR")} · {fix
    ? <>{fix.distance} m from library · ±{fix.accuracy} m · <a href={mapUrl(fix)} target="_blank" rel="noreferrer">View on map</a></>
    : "Location not recorded"}</small>;
}

function Reception({ close }) {
  const [image, setImage] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true,
      timer,
      expiry,
      previous;
    async function poll() {
      try {
        const { data } = await adminApi.get("/attendance/reception", headers());
        if (!live) return;
        if (previous !== data.token) {
          const url = location.origin + "/attendance#qr=" + data.token;
          const src = await QRCode.toDataURL(url, { width: 560, margin: 4 });
          if (!live) return;
          previous = data.token;
          setImage(src);
          clearTimeout(expiry);
          expiry = setTimeout(
            () => {
              setImage(null);
              previous = null;
            },
            Math.max(0, Date.parse(data.expires) - Date.now()),
          );
        }
        setError("");
      } catch (e) {
        if (live) {
          setImage(null);
          previous = null;
          setError(errorText(e));
        }
      } finally {
        if (live) timer = setTimeout(poll, 2000);
      }
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(expiry);
    };
  }, []);
  return (
    <section className="att-reception">
      <h1>Scan to mark attendance</h1>
      <p>One student at a time</p>
      {image ? (
        <img alt="Reception check-in QR" src={image} />
      ) : (
        <p role="status">{error || "Preparing next QR…"}</p>
      )}
      <button onClick={close}>Close reception display</button>
    </section>
  );
}

async function downloadReport(report, shift, month) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  for (const timing of shift ? [shift] : report.shifts) {
    const rows = [["Student ID", "Name", ...report.days, "Present", "Absent", "Leave"]];
    for (const row of report.rows) {
      const values = row.cells.map((c) =>
        c?.shift === timing ? c.status : "",
      );
      if (values.some(Boolean))
        rows.push([
          row.studentId,
          row.name,
          ...values,
          values.filter((x) => x === "Present").length,
          values.filter((x) => x === "Absent").length,
          values.filter((x) => x === "Leave").length,
        ]);
    }
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet["!cols"] = [
      { wch: 14 },
      { wch: 24 },
      ...report.days.map(() => ({ wch: 13 })),
    ];
    XLSX.utils.book_append_sheet(book, worksheet, timing);
  }
  const details = [["Student ID", "Name", "Date (IST)", "Time (IST)", "Shift", "Method", "Latitude", "Longitude", "Distance (m)", "GPS accuracy (m)", "Location"]];
  for (const row of report.rows) {
    row.cells.forEach((cell, index) => {
      if (cell?.status !== "Present" || (shift && shift !== cell.shift)) return;
      const fix = cell.location;
      details.push([row.studentId, row.name, report.days[index], cell.at ? clock(cell.at) : "", cell.shift,
        cell.method || (cell.manual ? "Staff" : "QR"), fix?.latitude, fix?.longitude, fix?.distance, fix?.accuracy,
        fix ? {t:"s", v:"View on map", l:{Target:mapUrl(fix)}} : "Location not recorded"]);
    });
  }
  const detailSheet = XLSX.utils.aoa_to_sheet(details);
  detailSheet["!autofilter"] = {ref: detailSheet["!ref"]};
  detailSheet["!cols"] = [15,25,15,15,20,12,16,16,18,18,24].map(wch => ({wch}));
  XLSX.utils.book_append_sheet(book, detailSheet, "Check-in details");
  XLSX.writeFile(book, "Drishti-attendance-" + month + ".xlsx");
}

export function AdminAttendance() {
  const [day, setDay] = useState(istDate);
  const [shift, setShift] = useState("");
  const [revision, refresh] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [display, show] = useState(false);
  const month = day.slice(0, 7);
  const { data, error } = useReport(month, true, revision);
  async function act(fn) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      refresh((v) => v + 1);
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const index = data?.days.indexOf(day);
  const rows = (data?.rows || []).filter(
    (r) => r.cells[index] && (!shift || r.cells[index].shift === shift),
  );
  const closed = data?.closed.includes(day);
  if (display)
    return (
      <Reception
        close={() => {
          show(false);
          refresh((v) => v + 1);
        }}
      />
    );
  return (
    <section className="att">
      <h2>Daily attendance</h2>
      <button onClick={() => show(true)}>Show reception QR</button>
      <div className="att-tools">
        <label>
          Date (IST)
          <input
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        </label>
        <label>
          Study shift
          <select value={shift} onChange={(e) => setShift(e.target.value)}>
            <option value="">All shifts</option>
            {data?.shifts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={busy || (!data && !error)} onClick={() => refresh(v => v + 1)}>{!data && !error ? "Refreshing…" : "Refresh"}</button>
      </div>
      {(error || message) && <p role="alert">{error || message}</p>}
      {data && (
        <>
          <div className="att-tools">
            <button
              disabled={busy}
              onClick={() => act(() => downloadReport(data, shift, month))}
            >
              Download month (.xlsx)
            </button>
            <button
              disabled={busy}
              onClick={() =>
                window.confirm(
                  (closed ? "Reopen " : "Close ") + day + " for every shift?",
                ) &&
                act(() =>
                  adminApi.put(
                    "/attendance/closure",
                    { day, closed: !closed },
                    headers(),
                  ),
                )
              }
            >
              {closed ? "Reopen day" : "Mark library closed"}
            </button>
          </div>
          <p>
            {rows.filter((r) => r.cells[index].status === "Present").length}{" "}
            present ·{" "}
            {rows.filter((r) => r.cells[index].status === "Absent").length}{" "}
            absent · {rows.length} scheduled
          </p>
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Shift</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const cell = r.cells[index];
                return (
                  <tr key={r.id}>
                    <td>
                      {r.name}
                      <br />
                      {r.studentId}
                    </td>
                    <td>{cell.shift}</td>
                    <td>
                      {cell.status}
                      {cell.at &&
                        (cell.manual
                          ? " · staff entry"
                          : " · " + clock(cell.at))}
                      <CheckInLocation cell={cell} />
                      {["Absent", "Pending"].includes(cell.status) && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            window.confirm(
                              "Mark " + r.name + " present for " + day + "?",
                            ) &&
                            act(() =>
                              adminPost("manual", {
                                student: r.id,
                                shift: cell.shift,
                                day,
                              }),
                            )
                          }
                        >
                          Mark present
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p>No scheduled students for this selection.</p>}
        </>
      )}
    </section>
  );
}

