import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import api from "../../services/api";
import adminApi from "../../services/adminApi";
import "./community.css";

const boards = {
  lost: {
    name: "Lost & Found",
    action: "Report an item",
    title: "Item name",
    empty: "No items reported.",
  },
  doubts: {
    name: "Doubt Board",
    action: "Ask a question",
    title: "Question",
    empty: "No questions yet.",
  },
  papers: {
    name: "Previous Year Papers",
    action: "Share a paper",
    title: "Paper title",
    empty: "No papers match.",
  },
};
function BoardIcon({ kind }) {
  const shapes = {
    lost: (
      <>
        <path d="M5 8h14l1 12H4L5 8Z" />
        <path d="M9 9V6a3 3 0 0 1 6 0v3" />
      </>
    ),
    doubts: (
      <>
        <path d="M20 11a8 8 0 0 1-8 8H8l-5 3 1.5-6A8 8 0 1 1 20 11Z" />
        <path d="M9.5 8.5a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2.5" />
        <circle cx="12" cy="15.5" r=".45" />
      </>
    ),
    papers: (
      <>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v5h4M9 12h6M9 16h5" />
      </>
    ),
  };
  return (
    <span className="community-icon" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {shapes[kind]}
      </svg>
    </span>
  );
}
const root = "/community/";
function Field({ label, name, required, ...rest }) {
  return (
    <label>
      {label}
      <input name={name} required={required} {...rest} />
    </label>
  );
}
function Compose({ kind, student, publish, busy }) {
  const paper = kind === "papers";
  return (
    <form className="community-form" onSubmit={publish}>
      {!student && (
        <Field label="Your public name" name="name" required maxLength={80} />
      )}
      <Field label={boards[kind].title} name="title" required maxLength={150} />
      {kind === "lost" && (
        <>
          <label>
            Report type
            <select name="tag">
              <option>Lost</option>
              <option>Found</option>
            </select>
          </label>
          <Field label="Location" name="place" required maxLength={100} />
          <Field label="Date" name="day" type="date" required />
        </>
      )}
      {paper && (
        <>
          <Field label="Exam" name="exam" required maxLength={100} />
          <Field
            label="Year"
            name="year"
            pattern="[0-9]{4}"
            inputMode="numeric"
            required
            maxLength={4}
          />
        </>
      )}
      {kind !== "lost" && (
        <Field label="Subject" name="subject" required maxLength={100} />
      )}
      {paper && (
        <>
          <Field label="Shift (optional)" name="shift" maxLength={100} />
          <Field label="Language (optional)" name="language" maxLength={100} />
          <Field
            label="Official paper link (or upload a PDF below)"
            name="link"
            type="url"
            placeholder="https://"
          />
          <Field
            label="Answer key link (optional)"
            name="answerKey"
            type="url"
            placeholder="https://"
          />
        </>
      )}
      <label>
        Details (optional)
        <textarea name="detail" maxLength={2000} rows={3} />
      </label>
      <Field
        label={
          paper ? "Paper PDF (up to 10 MB)" : "Photo (optional, up to 10 MB)"
        }
        name="attachment"
        type="file"
        accept={paper ? "application/pdf" : "image/jpeg,image/png,image/webp"}
      />
      <small>
        Your name, post and attachment will be public.{" "}
        {paper
          ? "Share papers you have permission to distribute."
          : "Keep personal contact details out of posts and photos."}
      </small>
      <button disabled={busy}>{busy ? "Publishing…" : "Publish"}</button>
    </form>
  );
}
function Card({ row, kind, manage, student, act, busy }) {
  const file =
    api.defaults.baseURL.replace(/\/$/, "") +
    root +
    kind +
    "/" +
    row._id +
    "/file";
  const path = root + kind + "/" + row._id;
  const del = () =>
    window.confirm("Delete this post and its attachment?") &&
    act("delete", path);
  return (
    <article className="community-card">
      <small>
        {[
          row.tag,
          row.exam,
          row.year,
          row.subject,
          row.shift,
          row.language,
          row.status,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      <h3>{row.title}</h3>
      {row.place && (
        <p>
          {row.place} · {row.day}
        </p>
      )}
      {row.detail && <p className="community-detail">{row.detail}</p>}
      {row.hasAttachment &&
        (kind === "papers" ? (
          <a href={file} target="_blank" rel="noreferrer">
            Open PDF
          </a>
        ) : (
          <a href={file} target="_blank" rel="noreferrer">
            <img loading="lazy" src={file} alt={row.title} />
          </a>
        ))}
      {row.link && (
        <a target="_blank" rel="noreferrer" href={row.link}>
          Open paper source
        </a>
      )}
      {row.answerKey && (
        <a target="_blank" rel="noreferrer" href={row.answerKey}>
          Open answer key
        </a>
      )}
      <small>
        {row.author} · {new Date(row.createdAt).toLocaleDateString("en-IN")}
      </small>
      {kind === "lost" && row.status === "Open" && (
        <small>Contact library reception to claim or return this item.</small>
      )}
      {row.mine && kind === "lost" && row.status === "Open" && (
        <button
          disabled={busy}
          onClick={() => act("patch", path + "/returned")}
        >
          Mark returned
        </button>
      )}
      {kind === "doubts" && (
        <details>
          <summary>Answers ({row.answers.length})</summary>
          {row.answers.map((answer) => (
            <div className="community-answer" key={answer._id}>
              <strong>{answer.author}</strong>
              <p>{answer.text}</p>
              {row.helpful === answer._id && <small>Selected answer</small>}
              {row.mine && row.status === "Open" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    act("patch", path + "/solved", { answer: answer._id })
                  }
                >
                  Mark helpful &amp; solved
                </button>
              )}
              {manage && (
                <button
                  disabled={busy}
                  onClick={() =>
                    window.confirm("Delete this answer?") &&
                    act("delete", path + "/answers/" + answer._id)
                  }
                >
                  Delete answer
                </button>
              )}
            </div>
          ))}
          {row.status === "Open" &&
            !manage &&
            (student ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  if (
                    await act("post", path + "/answers", {
                      text: new FormData(form).get("text"),
                    })
                  )
                    form.reset();
                }}
              >
                <label>
                  Your answer
                  <textarea required name="text" maxLength={2000} />
                </label>
                <button disabled={busy}>Post answer</button>
              </form>
            ) : (
              <Link to="/login">Sign in to answer</Link>
            ))}
        </details>
      )}
      {manage && (
        <button disabled={busy} className="community-delete" onClick={del}>
          Delete post
        </button>
      )}
    </article>
  );
}
function Section({ kind, manage, preview }) {
  const { student } = useAuth(),
    cfg = boards[kind];
  const [items, setItems] = useState([]),
    [next, setNext] = useState(null),
    [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [filters, setFilters] = useState({});
  const controller = useRef(null),
    requestId = useRef(null);
  const fetchPage = useCallback(
    async (before) => {
      controller.current?.abort();
      const active = new AbortController();
      controller.current = active;
      setLoading(true);
      setError("");
      try {
        const client = manage || !student ? adminApi : api;
        const headers = manage
          ? {
              Authorization:
                "Bearer " + localStorage.getItem("library_admin_token"),
            }
          : {};
        const { data } = await client.get(root + kind, {
          signal: active.signal,
          headers,
          params: {
            ...filters,
            manage: manage ? "1" : undefined,
            before: before || undefined,
            preview: preview ? "1" : undefined,
          },
        });
        if (!active.signal.aborted) {
          setItems((prev) => (before ? [...prev, ...data.items] : data.items));
          setNext(data.next);
        }
      } catch (err) {
        if (!active.signal.aborted)
          setError(
            err.response?.data?.message || "Could not load posts. Try Refresh.",
          );
      } finally {
        if (!active.signal.aborted) setLoading(false);
      }
    },
    [kind, manage, filters, student, preview],
  );
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) fetchPage();
    });
    return () => {
      mounted = false;
      controller.current?.abort();
    };
  }, [fetchPage]);
  async function act(method, url, data) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (manage)
        await adminApi.request({
          method,
          url,
          data,
          headers: {
            Authorization:
              "Bearer " + localStorage.getItem("library_admin_token"),
          },
        });
      else await api.request({ method, url, data, timeout: 90000 });
      setNotice(
        method === "delete"
          ? "Deleted."
          : method === "post"
            ? "Published."
            : "Updated.",
      );
      await fetchPage();
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Request failed. Please retry.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function publish(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = new FormData(form);
    if (!body.get("attachment")?.size) body.delete("attachment");
    if (body.get("attachment")?.size > 10485760) {
      setError("Choose a file up to 10 MB.");
      return;
    }
    if (
      kind === "papers" &&
      !body.has("attachment") &&
      !String(body.get("link")).trim()
    ) {
      setError("Add a paper link or upload a PDF.");
      return;
    }
    requestId.current ??= crypto.randomUUID();
    body.set("requestId", requestId.current);
    if (await act("post", root + kind, body)) {
      requestId.current = null;
      setOpen(false);
      setFilters({});
    }
  }
  return (
    <section className="community-board" id={"community-" + kind}>
      <header className="community-heading">
        <BoardIcon kind={kind} />
        <h2>{cfg.name}</h2>
        <button
          className="community-refresh"
          aria-label={"Refresh " + cfg.name}
          title={"Refresh " + cfg.name}
          disabled={busy || loading}
          onClick={() => fetchPage()}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 4v6h-6" />
            <path d="M19.5 10a8 8 0 1 0-.8 6" />
          </svg>
        </button>
      </header>
      {!manage &&
        (kind === "doubts" && !student ? (
          <Link className="community-add" to="/login">
            Sign in to ask a question
          </Link>
        ) : (
          <button
            className="community-add"
            disabled={busy}
            onClick={() => setOpen(!open)}
          >
            {open ? "Close form" : cfg.action}
          </button>
        ))}
      {open && (
        <div
          onChange={() => {
            requestId.current = null;
          }}
        >
          <Compose
            kind={kind}
            student={student}
            busy={busy}
            publish={publish}
          />
        </div>
      )}
      {kind !== "lost" && (
        <details>
          <summary>Filter {kind === "papers" ? "papers" : "questions"}</summary>
          <form
            className="community-form"
            onSubmit={(e) => {
              e.preventDefault();
              setFilters(
                Object.fromEntries(
                  [...new FormData(e.currentTarget)].filter(([, v]) =>
                    v.trim(),
                  ),
                ),
              );
            }}
          >
            {(kind === "papers"
              ? ["exam", "year", "subject", "shift"]
              : ["subject"]
            ).map((k) => (
              <Field
                key={k}
                label={k[0].toUpperCase() + k.slice(1)}
                name={k}
                maxLength={100}
              />
            ))}
            <button>Apply filters</button>
            <button type="reset" onClick={() => setFilters({})}>
              Clear filters
            </button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">Loading…</p>}
      {!loading && !items.length && !error && (
        <p className="community-empty">{cfg.empty}</p>
      )}
      {(preview ? items.slice(0, 3) : items).map((row) => (
        <Card key={row._id} {...{ row, kind, manage, student, act, busy }} />
      ))}
      {preview && (
        <Link className="board-directory-link" to={"/community/" + kind}>
          View all{" "}
          {kind === "lost"
            ? "items"
            : kind === "doubts"
              ? "questions"
              : "papers"}{" "}
          →
        </Link>
      )}
      {!preview && next && (
        <button disabled={busy || loading} onClick={() => fetchPage(next)}>
          Show more
        </button>
      )}
    </section>
  );
}
export default function Community({ manage = false, only, preview = false }) {
  return (
    <div className="community-wrap">
      {(only ? [only] : Object.keys(boards)).map((kind) => (
        <Section key={kind} kind={kind} manage={manage} preview={preview} />
      ))}
    </div>
  );
}
