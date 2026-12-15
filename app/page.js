"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const sb =
  typeof window === "undefined"
    ? null
    : createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      );

const EXAM_CATALOG = {
  "CBSE Class 9": {
    category: "CBSE School Board",
    defaultLevel: "Class 9",
    subjects: ["Mathematics", "Science", "Social Science", "English"]
  },
  "CBSE Class 10": {
    category: "CBSE School Board",
    defaultLevel: "Class 10",
    subjects: ["Mathematics", "Science", "Social Science", "English"]
  },
  "CBSE Class 11": {
    category: "CBSE School Board",
    defaultLevel: "Class 11",
    subjects: ["Physics", "Chemistry", "Mathematics", "Biology", "English"]
  },
  "CBSE Class 12": {
    category: "CBSE School Board",
    defaultLevel: "Class 12",
    subjects: ["Physics", "Chemistry", "Mathematics", "Biology", "English"]
  },
  JEE: {
    category: "Entrance Exam",
    defaultLevel: "Class 11",
    subjects: ["Physics", "Chemistry", "Mathematics"]
  },
  NEET: {
    category: "Entrance Exam",
    defaultLevel: "Class 11",
    subjects: ["Physics", "Chemistry", "Biology"]
  },
  "MHT-CET": {
    category: "Entrance Exam",
    defaultLevel: "Class 12",
    subjects: ["Physics", "Chemistry", "Mathematics"]
  },
  CLAT: {
    category: "Entrance Exam",
    defaultLevel: "Class 12",
    subjects: [
      "English Language",
      "Current Affairs & GK",
      "Legal Reasoning",
      "Logical Reasoning",
      "Quantitative Techniques"
    ]
  },
  GATE: {
    category: "Entrance Exam",
    defaultLevel: "Graduate",
    subjects: ["Engineering Mathematics", "General Aptitude", "Core Technical Subject"]
  },
  NDA: {
    category: "Government & Defence",
    defaultLevel: "Class 12",
    subjects: ["Mathematics", "General Ability Test (English & GK)"]
  },
  UPSC: {
    category: "Government & Defence",
    defaultLevel: "Graduate",
    subjects: ["History", "Geography", "Indian Polity", "Economy", "Environment & Science", "CSAT"]
  },
  MPSC: {
    category: "Government & Defence",
    defaultLevel: "Graduate",
    subjects: [
      "History (with Maharashtra)",
      "Geography",
      "Polity & Governance",
      "Economy",
      "General Science",
      "CSAT"
    ]
  }
};

const LEVELS = [
  "Class 9",
  "Class 10",
  "Class 11",
  "Class 12",
  "Dropper",
  "Undergraduate",
  "Graduate"
];

const DAILY_HOURS = [1, 1.5, 2, 3, 4];
const TABS = {
  planner: "Backlog Planner",
  plan: "My Study Plan",
  doubt: "Doubt Solver",
  support: "AI Mentor"
};

const localDay = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString("en-CA");
};

function calcAvailableHours(startStr, endStr, dailyHours, examFrom, examTo, duringExam) {
  if (!startStr || !endStr || endStr <= startStr) return { studyDays: 0, totalHours: 0 };
  const start = new Date(startStr + "T00:00:00");
  const end = new Date(endStr + "T00:00:00");
  let studyDays = 0;
  let totalHours = 0;

  for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
    if (cur.getDay() === 0) continue; // Sunday reserved for timed test & revision
    const iso = cur.toLocaleDateString("en-CA");
    const inSchoolExam = examFrom && examTo && iso >= examFrom && iso <= examTo;
    if (inSchoolExam && duringExam === "no_backlog") continue;
    studyDays += 1;
    totalHours += inSchoolExam && duringExam === "half_time" ? dailyHours * 0.5 : dailyHours;
  }
  return { studyDays, totalHours: Math.round(totalHours) };
}

async function api(action, body = {}) {
  const { data } = await sb.auth.getSession();
  const r = await fetch("/api/" + action, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + data.session?.access_token
    },
    body: JSON.stringify(body)
  });
  const rawText = await r.text();
  let json = {};
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error(
      r.status === 504
        ? "Server took a bit long. Click the button once more—already fetched subjects load instantly!"
        : "Server returned an unexpected response. Please try again."
    );
  }
  if (!r.ok) throw new Error(json.error || "Request failed");
  return json;
}

export default function Page() {
  const [session, setSession] = useState(undefined);
  const [me, setMe] = useState(undefined);
  const [tab, setTab] = useState("planner");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(job) {
    setBusy(true);
    setMsg("");
    try {
      await job();
    } catch (e) {
      setMsg(e.message || "Something went wrong.");
    }
    setBusy(false);
  }

  const load = async () => {
    const res = await api("me");
    setMe(res.me);
    if (res.me?.plan?.weeks?.length) {
      setTab(prev => (prev === "planner" ? "plan" : prev));
    }
  };

  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) run(load);
  }, [session?.user.id]);

  if (session === null) {
    return (
      <div className="landing">
        <div className="landing-box">
          <div className="brand-pill">ExamPilot · AI Study Companion</div>
          <h1>Clear Your Backlog Without Falling Behind</h1>
          <p>
            Built for CBSE (Class 9–12), JEE, NEET, MHT-CET, NDA, GATE, CLAT, UPSC & MPSC
            aspirants. Map your missed chapters, get a week-by-week schedule, and solve doubts
            anytime.
          </p>
          <div className="feature-list">
            <div>✓ Chapter-by-chapter backlog tracker with priority tags</div>
            <div>✓ Realistic Monday–Saturday study & Sunday test planner</div>
            <div>✓ Step-by-step AI Doubt Solver (text + photo) & Stress Mentor</div>
          </div>
          <button
            className="btn-primary"
            style={{ width: "100%", padding: "13px 20px", fontSize: "16px" }}
            onClick={() =>
              sb.auth.signInWithOAuth({
                provider: "google",
                options: { redirectTo: location.origin }
              })
            }
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const toast = (busy || msg) && (
    <div className="toast" role="status">
      {busy ? "Working on it..." : msg}
    </div>
  );

  if (!session || me === undefined) {
    return (
      <div className="container">
        <p className="hint">Loading your workspace...</p>
        {toast}
      </div>
    );
  }

  const shared = { me, setMe, run, busy, load, setMsg };

  if (!me) {
    return (
      <div className="container" style={{ maxWidth: 580, paddingTop: 40 }}>
        <Join {...shared} />
        {toast}
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            ExamPilot <span>AI</span>
          </div>
          <nav className="nav-tabs">
            {Object.entries(TABS).map(([key, label]) => (
              <button
                key={key}
                className={tab === key ? "active" : ""}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>
          <button
            className="logout-btn"
            onClick={() => sb.auth.signOut().then(() => location.reload())}
          >
            Log out
          </button>
        </div>
      </header>

      <main className="container">
        {tab === "planner" && (
          <BacklogPlanner {...shared} onPlanReady={() => setTab("plan")} />
        )}
        {tab === "plan" && (
          <StudyPlan {...shared} onEditBacklog={() => setTab("planner")} />
        )}
        {tab === "doubt" && <ChatPanel {...shared} mode="doubt" />}
        {tab === "support" && <ChatPanel {...shared} mode="support" />}
      </main>
      {toast}
    </>
  );
}

function Join({ run, busy, load }) {
  const [form, setForm] = useState({
    exam: "JEE",
    level: "Class 11",
    dob: "",
    parent: "",
    consent: false
  });

  const handleSelectExam = ex => {
    setForm({
      ...form,
      exam: ex,
      level: EXAM_CATALOG[ex]?.defaultLevel || form.level
    });
  };

  return (
    <div className="card">
      <span className="section-step">Quick Setup</span>
      <h1>Welcome to ExamPilot</h1>
      <p className="hint">Select your CBSE class or target competitive/government exam.</p>

      <label className="field-label">Select Exam / CBSE Class</label>
      <div className="pill-group">
        {Object.keys(EXAM_CATALOG).map(ex => (
          <button
            type="button"
            key={ex}
            className={`pill ${form.exam === ex ? "selected" : ""}`}
            onClick={() => handleSelectExam(ex)}
          >
            {ex}
          </button>
        ))}
      </div>

      <label className="field-label">Current Class / Stage</label>
      <select
        value={form.level}
        onChange={e => setForm({ ...form, level: e.target.value })}
      >
        {LEVELS.map(lvl => (
          <option key={lvl} value={lvl}>
            {lvl}
          </option>
        ))}
      </select>

      <label className="field-label">Date of Birth</label>
      <input
        type="date"
        value={form.dob}
        onChange={e => setForm({ ...form, dob: e.target.value })}
      />

      <div className="alert-box" style={{ marginTop: 16 }}>
        <strong>Under 18?</strong> Please enter a parent or guardian email below and confirm consent.
        <input
          type="email"
          placeholder="Parent / Guardian email address"
          style={{ marginTop: 8, background: "#fff" }}
          value={form.parent}
          onChange={e => setForm({ ...form, parent: e.target.value })}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            style={{ width: "auto" }}
            checked={form.consent}
            onChange={e => setForm({ ...form, consent: e.target.checked })}
          />
          I am a parent/guardian and consent to creating this study account.
        </label>
      </div>

      <button
        className="btn-primary"
        style={{ width: "100%", marginTop: 8 }}
        disabled={busy}
        onClick={() =>
          run(async () => {
            await api("join", form);
            await load();
          })
        }
      >
        Start Planning →
      </button>
    </div>
  );
}

function BacklogPlanner({ me, run, busy, load, onPlanReady }) {
  const initialExam = EXAM_CATALOG[me.exam] ? me.exam : "JEE";
  const defaultEnd = me.exam_date && me.exam_date > localDay() ? me.exam_date : localDay(90);

  const [exam, setExam] = useState(initialExam);
  const [level, setLevel] = useState(me.level || EXAM_CATALOG[initialExam].defaultLevel);
  const [subjectsText, setSubjectsText] = useState(
    [...new Set((me.chapters || []).map(c => c.subject))].join(", ") ||
      EXAM_CATALOG[initialExam].subjects.join(", ")
  );
  const [dailyHours, setDailyHours] = useState(me.hours || 2);
  const [startDate, setStartDate] = useState(me.plan?.startDate || localDay());
  const [endDate, setEndDate] = useState(defaultEnd);
  const [examFrom, setExamFrom] = useState("");
  const [examTo, setExamTo] = useState("");
  const [duringExam, setDuringExam] = useState("no_backlog");
  const [chapters, setChapters] = useState(me.chapters || []);

  const chooseExam = ex => {
    setExam(ex);
    if (EXAM_CATALOG[ex]) {
      setLevel(EXAM_CATALOG[ex].defaultLevel);
      setSubjectsText(EXAM_CATALOG[ex].subjects.join(", "));
    }
  };

  const loadSyllabus = () =>
    run(async () => {
      const subjectList = subjectsText
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
      if (!subjectList.length) {
        throw new Error("Please enter at least one subject.");
      }

      // Fetch all subjects in parallel so Vercel never times out
      const results = await Promise.all(
        subjectList.map(async subject => {
          const res = await api("chapters", { exam, level, subject });
          return { subject, list: res.chapters || [] };
        })
      );

      const collected = [];
      for (const { subject, list } of results) {
        for (const ch of list) {
          const existing = chapters.find(
            c => c.subject === subject && c.chapter === ch.name
          );
          collected.push({
            subject,
            chapter: ch.name,
            hours: ch.hours || 10,
            tag: ch.tag || "Do now",
            note: ch.note || "",
            status: existing?.status || "not_taught"
          });
        }
      }
      setChapters(collected);
    });

  const updateChapterStatus = (idx, status) => {
    setChapters(prev => prev.map((c, i) => (i === idx ? { ...c, status } : c)));
  };

  const bulkMarkSubject = (subject, status) => {
    setChapters(prev =>
      prev.map(c => (c.subject === subject ? { ...c, status } : c))
    );
  };

  const backlogHours = Math.round(
    chapters.reduce((sum, c) => {
      if (c.tag === "School exam only") return sum;
      if (c.status === "missed") return sum + (c.hours || 10);
      if (c.status === "half") return sum + Math.ceil((c.hours || 10) * 0.5);
      return sum;
    }, 0)
  );

  const { totalHours: availableHours } = calcAvailableHours(
    startDate,
    endDate,
    dailyHours,
    examFrom,
    examTo,
    duringExam
  );

  const overHours = backlogHours - availableHours;
  const subjectsGrouped = [...new Set(chapters.map(c => c.subject))];

  const tagBadge = tag => {
    if (tag === "Do now") return <span className="badge badge-donow">Do now</span>;
    if (tag === "Pair with Class 12")
      return <span className="badge badge-pair">Pair with Class 12</span>;
    if (tag === "Can wait") return <span className="badge badge-wait">Can wait</span>;
    return <span className="badge badge-school">School exam only</span>;
  };

  return (
    <>
      <div className="hero-banner">
        <div className="step-tag">ExamPilot · AI Backlog & Study Planner</div>
        <h1>Your preparation can still be saved.</h1>
        <p>
          Tell the planner what you missed. It builds a week-by-week plan to clear your backlog
          while your current classes keep moving.
        </p>
      </div>

      {/* STEP 1 */}
      <div className="card">
        <span className="section-step">Step 1 · Exam, Subjects & Schedule</span>
        <h2>Choose your CBSE class or competitive/government exam</h2>

        <label className="field-label">CBSE School Boards (Class 9–12)</label>
        <div className="pill-group">
          {["CBSE Class 9", "CBSE Class 10", "CBSE Class 11", "CBSE Class 12"].map(st => (
            <button
              type="button"
              key={st}
              className={`pill ${exam === st ? "selected" : ""}`}
              onClick={() => chooseExam(st)}
            >
              {st}
            </button>
          ))}
        </div>

        <label className="field-label">Competitive Entrance Exams</label>
        <div className="pill-group">
          {["JEE", "NEET", "MHT-CET", "CLAT", "GATE"].map(st => (
            <button
              type="button"
              key={st}
              className={`pill ${exam === st ? "selected" : ""}`}
              onClick={() => chooseExam(st)}
            >
              {st}
            </button>
          ))}
        </div>

        <label className="field-label">Government & Defence Exams</label>
        <div className="pill-group">
          {["NDA", "UPSC", "MPSC"].map(st => (
            <button
              type="button"
              key={st}
              className={`pill ${exam === st ? "selected" : ""}`}
              onClick={() => chooseExam(st)}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="grid-2" style={{ marginTop: 8 }}>
          <div>
            <label className="field-label">Current Class / Stage</label>
            <select value={level} onChange={e => setLevel(e.target.value)}>
              {LEVELS.map(lvl => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Subjects (edit if needed, comma-separated)</label>
            <input
              type="text"
              value={subjectsText}
              onChange={e => setSubjectsText(e.target.value)}
              placeholder="e.g. Physics, Chemistry, Mathematics"
            />
          </div>
        </div>

        <label className="field-label">Extra time for backlog every day (Monday to Saturday)</label>
        <div className="pill-group">
          {DAILY_HOURS.map(h => (
            <button
              type="button"
              key={h}
              className={`pill ${dailyHours === h ? "selected" : ""}`}
              onClick={() => setDailyHours(h)}
            >
              {h} {h === 1 ? "hour" : "hours"}
            </button>
          ))}
        </div>
        <p className="hint">
          This is extra time after today&apos;s class and homework. Sunday is kept for a timed test
          and revision.
        </p>

        <div className="grid-2" style={{ marginTop: 8 }}>
          <div>
            <label className="field-label">Plan starts</label>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Plan ends</label>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid-3" style={{ marginTop: 4 }}>
          <div>
            <label className="field-label">School / College exams from (optional)</label>
            <input
              type="date"
              value={examFrom}
              onChange={e => setExamFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Exams to</label>
            <input
              type="date"
              value={examTo}
              onChange={e => setExamTo(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">During exams</label>
            <select
              value={duringExam}
              onChange={e => setDuringExam(e.target.value)}
            >
              <option value="no_backlog">No backlog on exam days</option>
              <option value="half_time">Half time on exam days</option>
            </select>
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <button
            type="button"
            className="btn-navy"
            disabled={busy}
            onClick={loadSyllabus}
          >
            {chapters.length
              ? `Reload ${exam} (${level}) Syllabus Chapters`
              : `Load ${exam} (${level}) Syllabus Chapters →`}
          </button>
        </div>
      </div>

      {/* STEP 2 */}
      <div className="card">
        <span className="section-step">Step 2 · Chapter Status</span>
        <h2>Mark every chapter honestly</h2>
        <p className="hint">
          <strong>Missed</strong> means your class/syllabus covered it and you have not.{" "}
          <strong>Not taught yet</strong> is not counted as backlog.
        </p>

        <div className="legend-grid">
          <div className="legend-item">
            <span className="badge badge-donow">Do now</span>
            <div style={{ marginTop: 4 }}>Later chapters stand on this one. Highest priority.</div>
          </div>
          <div className="legend-item">
            <span className="badge badge-pair">Pair with Class 12</span>
            <div style={{ marginTop: 4 }}>Can be done next year with its partner chapter.</div>
          </div>
          <div className="legend-item">
            <span className="badge badge-wait">Can wait</span>
            <div style={{ marginTop: 4 }}>Stands alone. Take it up after foundation is clear.</div>
          </div>
          <div className="legend-item">
            <span className="badge badge-school">School exam only</span>
            <div style={{ marginTop: 4 }}>Prepare only for school now. Not counted as backlog.</div>
          </div>
        </div>

        {!chapters.length ? (
          <div className="alert-box">
            Click <strong>Load {exam} ({level}) Syllabus Chapters</strong> above to fetch your
            subject-wise chapters.
          </div>
        ) : (
          subjectsGrouped.map(subject => {
            const subItems = chapters
              .map((c, idx) => ({ ...c, idx }))
              .filter(c => c.subject === subject);
            const inBacklogCount = subItems.filter(
              c =>
                (c.status === "missed" || c.status === "half") &&
                c.tag !== "School exam only"
            ).length;

            return (
              <div className="subject-block" key={subject}>
                <div className="subject-header">
                  <div>
                    <span className="subject-title">{subject}</span>
                    <span className="subject-meta">
                      {inBacklogCount} of {subItems.length} in backlog
                    </span>
                  </div>
                  <div className="bulk-actions">
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => bulkMarkSubject(subject, "done")}
                    >
                      Mark all done
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => bulkMarkSubject(subject, "missed")}
                    >
                      Mark all missed
                    </button>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => bulkMarkSubject(subject, "not_taught")}
                    >
                      Reset
                    </button>
                  </div>
                </div>

                {subItems.map(c => {
                  const neededHrs =
                    c.tag === "School exam only" ||
                    c.status === "done" ||
                    c.status === "not_taught"
                      ? 0
                      : c.status === "half"
                      ? Math.ceil((c.hours || 10) * 0.5)
                      : c.hours || 10;

                  return (
                    <div className="chapter-row" key={c.idx}>
                      <div className="chapter-info">
                        <div className="chapter-name">
                          <span>{c.chapter}</span>
                          {tagBadge(c.tag)}
                        </div>
                        <div className="chapter-sub">
                          {neededHrs > 0
                            ? `${neededHrs} h to do · ${c.note}`
                            : c.tag === "School exam only"
                            ? `School-level NCERT only · Not counted as backlog`
                            : `0 h, not backlog · ${c.note}`}
                        </div>
                      </div>

                      <div className="status-pills">
                        {[
                          ["done", "Done"],
                          ["half", "Half done"],
                          ["missed", "Missed"],
                          ["not_taught", "Not taught yet"]
                        ].map(([stKey, stLabel]) => (
                          <button
                            type="button"
                            key={stKey}
                            className={`st-btn ${c.status === stKey ? stKey : ""}`}
                            onClick={() => updateChapterStatus(c.idx, stKey)}
                          >
                            {stLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* STICKY BOTTOM SUMMARY BAR */}
      {chapters.length > 0 && (
        <div className="sticky-summary">
          <div className="sticky-inner">
            <div style={{ fontSize: 14 }}>
              <strong>Backlog {backlogHours} h</strong> ·{" "}
              <strong>Time {availableHours} h</strong>{" "}
              {overHours > 0 ? (
                <span style={{ color: "var(--red)", fontWeight: 700 }}>
                  · {overHours} h over
                </span>
              ) : (
                <span style={{ color: "var(--green)", fontWeight: 700 }}>
                  · Fits in schedule
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || backlogHours === 0}
              onClick={() =>
                run(async () => {
                  await api("plan", {
                    exam,
                    level,
                    hours: dailyHours,
                    startDate,
                    endDate,
                    examFrom,
                    examTo,
                    duringExam,
                    chapters
                  });
                  await load();
                  onPlanReady();
                })
              }
            >
              Generate My Weekly Plan →
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function StudyPlan({ me, setMe, run, onEditBacklog, setMsg }) {
  const plan = me.plan;
  const weeks = plan?.weeks || [];

  if (!weeks.length) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 36 }}>
        <h2>No Backlog Plan Generated Yet</h2>
        <p className="hint">
          Select your exam, mark your missed or half-done chapters, and generate your custom
          week-by-week plan.
        </p>
        <button className="btn-primary" style={{ marginTop: 12 }} onClick={onEditBacklog}>
          Open Backlog Planner →
        </button>
      </div>
    );
  }

  const backlogHours = Math.round(
    (me.chapters || []).reduce((sum, c) => {
      if (c.tag === "School exam only") return sum;
      if (c.status === "missed") return sum + (c.hours || 10);
      if (c.status === "half") return sum + Math.ceil((c.hours || 10) * 0.5);
      return sum;
    }, 0)
  );

  const { studyDays, totalHours: availableHours } = calcAvailableHours(
    plan.startDate,
    plan.endDate,
    plan.dailyHours || me.hours || 2
  );

  const totalPlannedHours = weeks.reduce((s, w) => s + (w.totalHours || 0), 0);
  const completedHours = Math.round(
    weeks.reduce((s, w) => {
      if (w.status === "done") return s + (w.totalHours || 0);
      if (w.status === "half") return s + (w.totalHours || 0) * 0.5;
      return s;
    }, 0)
  );
  const pct = totalPlannedHours
    ? Math.min(100, Math.round((completedHours / totalPlannedHours) * 100))
    : 0;

  const markWeek = (wIdx, status) => {
    const updatedPlan = structuredClone(plan);
    updatedPlan.weeks[wIdx].status = status;
    setMe({ ...me, plan: updatedPlan });
    run(() => api("tick", { w: wIdx, status }));
  };

  const copyPlanText = () => {
    const lines = [
      `ExamPilot Backlog Recovery Plan (${me.exam} - ${me.level})`,
      `Schedule: ${plan.startDate} to ${plan.endDate} | ${plan.dailyHours} h/day (Mon-Sat)`,
      plan.advice ? `Advice: ${plan.advice}` : "",
      "",
      ...weeks.map(w => {
        const itemsTxt = w.items
          .map(it => `  - [${it.subject}] ${it.chapter}: ${it.breakdown}`)
          .join("\n");
        return `${w.weekLabel} (${w.totalHours} h)\n${itemsTxt}\n  * ${w.sundayTask}`;
      })
    ].filter(Boolean);
    navigator.clipboard.writeText(lines.join("\n"));
    setMsg("Plan copied to clipboard!");
  };

  return (
    <>
      <div className="card">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            marginBottom: 14
          }}
        >
          <div>
            <span className="section-step">Step 3 · Your Plan</span>
            <h2>
              {me.exam} ({me.level}) Recovery Roadmap
            </h2>
          </div>
          <div className="bulk-actions no-print">
            <button className="btn-outline" onClick={copyPlanText}>
              Copy plan as text
            </button>
            <button className="btn-outline" onClick={() => window.print()}>
              Print or save as PDF
            </button>
            <button className="btn-navy" onClick={onEditBacklog}>
              Edit Backlog
            </button>
          </div>
        </div>

        <div className="grid-3">
          <div className="stat-card">
            <div className="stat-num">{studyDays}</div>
            <div className="stat-label">Study days left in plan</div>
          </div>
          <div className="stat-card">
            <div className="stat-num">{availableHours} h</div>
            <div className="stat-label">Time you have ({plan.dailyHours} h/day)</div>
          </div>
          <div className="stat-card">
            <div className="stat-num">{backlogHours} h</div>
            <div className="stat-label">Your total backlog</div>
          </div>
        </div>

        {plan.advice && (
          <div className={`alert-box ${backlogHours <= availableHours ? "ok" : ""}`}>
            {plan.advice}
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 13.5,
              fontWeight: 600,
              marginBottom: 6
            }}
          >
            <span>
              Finished {completedHours} h of {totalPlannedHours} h planned ({pct}%)
            </span>
            <span className="hint" style={{ margin: 0 }}>
              Answer each week below when it ends
            </span>
          </div>
          <progress max={100} value={pct} />
        </div>
      </div>

      {weeks.map((w, idx) => (
        <div className="week-card" key={idx}>
          <div className="week-head">
            <strong style={{ fontSize: 16, color: "var(--navy)" }}>{w.weekLabel}</strong>
            <span className="badge badge-pair">{w.totalHours} h</span>
          </div>

          {w.items.map((it, j) => (
            <div className="week-item" key={j}>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                <span style={{ color: "var(--accent-hover)", marginRight: 6 }}>
                  {it.subject} ·
                </span>
                {it.chapter}
              </div>
              <div className="hint" style={{ marginTop: 3 }}>
                {it.breakdown}
              </div>
            </div>
          ))}

          {w.sundayTask && <div className="sunday-box">{w.sundayTask}</div>}

          <div className="week-check no-print">
            <span>When this week ends: did you finish its target?</span>
            <div className="status-pills">
              {[
                ["done", "Done"],
                ["half", "Half done"],
                ["not_done", "Not done"]
              ].map(([st, lbl]) => (
                <button
                  key={st}
                  className={`st-btn ${
                    w.status === st ? (st === "not_done" ? "missed" : st) : ""
                  }`}
                  onClick={() => markWeek(idx, st)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}

      {plan.canWait?.length > 0 && (
        <div className="card">
          <h3>Can wait / Remaining chapters</h3>
          <p className="hint">
            These stand alone or exceeded your available hours. Cover them in the gap before your
            next term picks up speed:
          </p>
          <div className="pill-group" style={{ marginTop: 10 }}>
            {plan.canWait.map((item, i) => (
              <span key={i} className="badge badge-wait" style={{ fontSize: 13, padding: "5px 10px" }}>
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {plan.schoolOnly?.length > 0 && (
        <div className="card">
          <h3>Only for your school exam, for now</h3>
          <p className="hint">
            Entrance coaching covers these in Class 12. Read NCERT and solve school-level questions
            for now—do not spend backlog hours on them:
          </p>
          <div className="pill-group" style={{ marginTop: 10 }}>
            {plan.schoolOnly.map((item, i) => (
              <span key={i} className="badge badge-school" style={{ fontSize: 13, padding: "5px 10px" }}>
                {item}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

async function shrink(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = img.width * k;
  canvas.height = img.height * k;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

function ChatPanel({ mode, run, busy, setMsg }) {
  const [log, setLog] = useState([]);
  const [text, setText] = useState("");
  const fileRef = useRef(null);
  const imageRef = useRef(null);
  const isDoubt = mode === "doubt";

  const send = () =>
    run(async () => {
      let history = log;
      const picked = fileRef.current?.files[0];
      if (picked) {
        imageRef.current = await shrink(picked);
        fileRef.current.value = "";
        history = [];
      }
      const promptText = text.trim();
      const { answer } = await api("chat", {
        mode,
        text: promptText,
        image: imageRef.current,
        history
      });
      setLog([
        ...history,
        { role: "user", content: promptText || "(Uploaded question photo)" },
        { role: "assistant", content: answer }
      ]);
      setText("");
    });

  return (
    <div className="card">
      <span className="section-step">
        {isDoubt ? "Step-by-Step AI Tutor" : "24/7 Study & Stress Support"}
      </span>
      <h2>{isDoubt ? "Doubt Solver Room" : "AI Mentor & Emotional Support"}</h2>
      <p className="hint">
        {isDoubt
          ? "Type any question from CBSE, JEE, NEET, MHT-CET, NDA, GATE, CLAT, UPSC, or MPSC—or upload a clear photo for a step-by-step solution."
          : "Feeling overwhelmed by backlog, mock test scores, or exam pressure? Share what is on your mind."}
      </p>

      {!isDoubt && (
        <div className="alert-box">
          <strong>Safety Note:</strong> ExamPilot is an AI mentor, not a human counselor. If you
          ever feel unsafe or have thoughts of self-harm, please call{" "}
          <strong>Tele-MANAS at 14416</strong> (free, 24/7) or <strong>112</strong>, and talk to a
          parent or trusted adult immediately.
        </div>
      )}

      <div className="chat-box">
        {!log.length && (
          <p className="hint" style={{ textAlign: "center", margin: "40px 0" }}>
            {isDoubt
              ? "No doubts asked yet. Type a question or attach an image below to begin."
              : "Hi! How is your preparation going today? Tell me what is stressing you out."}
          </p>
        )}
        {log.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div>{m.content}</div>
            {m.role === "assistant" && (
              <button
                className="report-link"
                onClick={e => {
                  e.target.disabled = true;
                  run(async () => {
                    await api("report", { answer: m.content });
                    setMsg("Response flagged for review.");
                  });
                }}
              >
                Report this answer
              </button>
            )}
          </div>
        ))}
      </div>

      {isDoubt && (
        <div style={{ marginBottom: 10 }}>
          <label className="field-label" style={{ marginTop: 0 }}>
            Upload Question Photo (optional)
          </label>
          <input type="file" accept="image/*" ref={fileRef} />
        </div>
      )}

      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={
          isDoubt
            ? "Type your question or ask a follow-up..."
            : "Share what is troubling you in studies or daily routine..."
        }
      />

      <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
        <button className="btn-primary" disabled={busy} onClick={send}>
          {isDoubt ? "Solve Doubt →" : "Send Message →"}
        </button>
        <button
          type="button"
          className="btn-outline"
          onClick={() => {
            setLog([]);
            imageRef.current = null;
            if (fileRef.current) fileRef.current.value = "";
          }}
        >
          Clear Chat
        </button>
      </div>
    </div>
  );
}
