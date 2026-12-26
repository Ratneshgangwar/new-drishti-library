import { useState } from "react";
import "./personal-details.css";

const fields = [
  ["fullName", "Full name"], ["email", "Email address", "email"],
  ["mobile", "Student mobile", "tel"], ["parentMobile", "Guardian mobile", "tel"],
  ["fatherName", "Father’s name"], ["motherName", "Mother’s name"],
  ["course", "Course"], ["address", "Address"]
];

export default function PersonalDetailsEditor({student, save}) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!draft) return <div className="personal-edit-actions">
    <button type="button" onClick={() => {setDraft({}); setMessage("");}}>Edit personal details</button>
    <span role="status">{message}</span>
  </div>;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await save(draft);
      setDraft(null);
      setMessage("Personal details saved.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to save. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <form className="personal-edit-form" onSubmit={submit}>
    {fields.map(([key, label, type = "text"]) => <label key={key}>{label}
      <input type={type} disabled={busy} required={Boolean(student[key]) || key in draft}
        pattern={type === "tel" ? "[0-9]{10}" : undefined}
        value={draft[key] ?? student[key] ?? ""} onChange={event => setDraft({...draft, [key]:event.target.value})}/>
    </label>)}
    <div className="personal-edit-actions">
      <button type="submit" disabled={busy || !Object.keys(draft).length}>{busy ? "Saving…" : "Save changes"}</button>
      <button type="button" disabled={busy} onClick={() => {setDraft(null); setMessage("");}}>Cancel</button>
    </div>
    {message && <p role="alert">{message}</p>}
  </form>;
}
