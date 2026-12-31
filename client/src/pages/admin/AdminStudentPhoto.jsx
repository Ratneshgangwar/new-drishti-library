import { useState } from "react";

export default function AdminStudentPhoto({ save }) {
  const [selected, setSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.photo.files[0];
    if (!file || !file.size || file.size > 5 * 1024 * 1024) {
      setMessage("Choose an image up to 5 MB.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await save(file);
      form.reset();
      setSelected(false);
      setMessage("Student photo updated.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to confirm the upload. Reopen the profile to check.");
    } finally {
      setBusy(false);
    }
  }
  return <form className="admin-document-detail-card admin-photo-editor" onSubmit={submit}>
    <label>Replace profile photo
      <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required disabled={busy} onChange={e => {setSelected(Boolean(e.target.files?.length)); setMessage("");}} />
    </label>
    <small>JPG, PNG or WebP · Up to 5 MB</small>
    <button type="submit" disabled={busy || !selected}>{busy ? "Saving…" : "Save photo"}</button>
    <span role="status">{message}</span>
  </form>;
}
