"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const sb = typeof window === "undefined" ? null : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const SUBJECTS = { JEE: "Physics, Chemistry, Maths", NEET: "Physics, Chemistry, Biology", UPSC: "History, Geography, Polity, Economy, Environment, Science and Tech, CSAT", CUET: "English, General Test", "MHT-CET": "Physics, Chemistry, Maths" };
const LEVELS = ["Class 11", "Class 12", "Dropper", "Graduate"];
const TABS = { home: "Home", route: "Route", doubt: "Doubts", support: "दिल की बात" };
const localDay = () => new Date().toLocaleDateString("en-CA");

async function api(action, body = {}) {
  const { data } = await sb.auth.getSession();
  const r = await fetch("/api/" + action, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + data.session?.access_token },
    body: JSON.stringify(body)
  });
  const json = await r.json();
  if (!r.ok) throw new Error(json.error);
  return json;
}

export default function Page() {
  const [session, setSession] = useState(undefined);
  const [me, setMe] = useState(undefined);
  const [tab, setTab] = useState("home");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(job) {
    setBusy(true);
    setMsg("");
    try { await job(); } catch (e) { setMsg(e.message); }
    setBusy(false);
  }
  const load = async () => setMe((await api("me")).me);

  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session) run(load); }, [session?.user.id]);

  if (session === null) return (
    <main className="sky">
      <p className="big">✈</p>
      <h1>Exam तक की उड़ान</h1>
      <p>Backlog साफ़ करें, doubts पूछें, मन हल्का करें।</p>
      <button onClick={() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin } })}>Google से शुरू करें</button>
    </main>
  );
  const toast = (busy || msg) && <p className="toast" role="status">{busy ? "एक पल…" : msg}</p>;
  if (!session || me === undefined) return <main>{toast}</main>;
  const shared = { me, run, busy, load };
  if (!me) return <main><Join {...shared} />{toast}</main>;

  return (
    <main>
      <nav>
        {Object.entries(TABS).map(([key, name]) => <button key={key} className={tab === key ? "on" : ""} onClick={() => setTab(key)}>{name}</button>)}
      </nav>
      <div hidden={tab !== "home"}><Home {...shared} setMe={setMe} go={setTab} /></div>
      <div hidden={tab !== "route"}><Route {...shared} done={() => setTab("home")} /></div>
      <div hidden={tab !== "doubt"}><Chat {...shared} mode="doubt" /></div>
      <div hidden={tab !== "support"}><Chat {...shared} mode="support" /></div>
      {toast}
    </main>
  );
}

function Join({ run, busy, load }) {
  const [form, setForm] = useState({ exam: "JEE", level: "Class 12", dob: "", parent: "", consent: false });
  const field = key => ({ value: form[key], onChange: e => setForm({ ...form, [key]: e.target.value }) });
  return (
    <div className="card">
      <h1>उड़ान से पहले</h1>
      <label>Exam<input list="exams" {...field("exam")} /></label>
      <datalist id="exams">{Object.keys(SUBJECTS).map(x => <option key={x} value={x} />)}</datalist>
      <label>Class<select {...field("level")}>{LEVELS.map(x => <option key={x}>{x}</option>)}</select></label>
      <label>जन्मतारीख<input type="date" {...field("dob")} /></label>
      <p>18 से कम? यह हिस्सा parent या guardian भरें।</p>
      <input type="email" placeholder="Parent का email" {...field("parent")} />
      <label><input type="checkbox" checked={form.consent} onChange={e => setForm({ ...form, consent: e.target.checked })} />मैं parent/guardian हूँ और सहमत हूँ</label>
      <button disabled={busy} onClick={() => run(async () => { await api("join", form); await load(); })}>शुरू करें</button>
    </div>
  );
}

function Home({ me, setMe, run, go }) {
  const left = me.exam_date ? Math.max(0, Math.ceil((new Date(me.exam_date) - Date.now()) / 86400000)) : null;
  const days = me.plan?.days || [];
  const tasks = days.flatMap(d => d.tasks);
  const tick = (d, t, value) => {
    const plan = structuredClone(me.plan);
    plan.days[d].tasks[t].done = value;
    setMe({ ...me, plan });
    run(() => api("tick", { d, t, done: value }));
  };
  const dayList = (day, d) => (
    <div className="card" key={d}>
      <h2>{day.date === localDay() ? "आज के काम" : day.date}</h2>
      {day.tasks.map((task, t) => <label key={t}><input type="checkbox" checked={task.done} onChange={e => tick(d, t, e.target.checked)} />{task.text}</label>)}
    </div>
  );
  return (
    <>
      <div className="card horizon">
        <p className="big">{left ?? "✈"}</p>
        <p>{left === null ? "अपना route बनाइए" : `दिन बाकी, ${me.exam} landing तक`}</p>
        {tasks.length > 0 && <progress aria-label="Progress" max={tasks.length} value={tasks.filter(t => t.done).length} />}
      </div>
      {!days.length && <button onClick={() => go("route")}>Backlog route बनाएँ</button>}
      {me.plan?.note && <p>{me.plan.note}</p>}
      {days.map((day, d) => day.date === localDay() && dayList(day, d))}
      {days.length > 0 && <details><summary>बाकी दिन</summary>{days.map((day, d) => day.date !== localDay() && dayList(day, d))}{me.plan.later.map(x => <p key={x}>{x}</p>)}</details>}
      <button onClick={() => sb.auth.signOut().then(() => location.reload())}>Log out</button>
    </>
  );
}

function Route({ me, run, busy, load, done }) {
  const [form, setForm] = useState({
    exam: me.exam,
    level: me.level,
    subjects: [...new Set(me.chapters.map(c => c.subject))].join(", ") || SUBJECTS[me.exam] || "",
    date: me.exam_date || "",
    hours: me.hours || 4
  });
  const [chapters, setChapters] = useState(me.chapters);
  const field = key => ({ value: form[key], onChange: e => setForm({ ...form, [key]: e.target.value }) });

  const show = () => run(async () => {
    const next = [];
    for (const subject of form.subjects.split(",").map(x => x.trim()).filter(Boolean)) {
      const data = await api("chapters", { exam: form.exam, level: form.level, subject });
      for (const chapter of data.chapters) {
        const old = chapters.find(c => c.subject === subject && c.chapter === chapter);
        next.push({ subject, chapter, status: old?.status || "" });
      }
    }
    setChapters(next);
  });

  return (
    <>
      <h1>आपका flight route</h1>
      <label>Exam<input list="exams2" value={form.exam} onChange={e => setForm({ ...form, exam: e.target.value, subjects: SUBJECTS[e.target.value] || form.subjects })} /></label>
      <datalist id="exams2">{Object.keys(SUBJECTS).map(x => <option key={x} value={x} />)}</datalist>
      <label>Class<select {...field("level")}>{LEVELS.map(x => <option key={x}>{x}</option>)}</select></label>
      <label>Subjects (comma से अलग करें)<input {...field("subjects")} /></label>
      <button disabled={busy} onClick={show}>Chapters दिखाएँ</button>
      <ol className="route">
        {chapters.map((c, i) => (
          <li key={i} className={c.status}>
            <span>{c.chapter}<small>{c.subject}</small></span>
            <select aria-label={c.chapter} value={c.status} onChange={e => setChapters(chapters.map((x, j) => (j === i ? { ...x, status: e.target.value } : x)))}>
              <option value="">Mark</option><option value="done">Done</option><option value="half">Half done</option><option value="missed">Missed</option>
            </select>
          </li>
        ))}
      </ol>
      <label>Exam date<input type="date" {...field("date")} /></label>
      <label>रोज़ पढ़ाई के घंटे<input type="number" min="1" max="16" {...field("hours")} /></label>
      <button disabled={busy} onClick={() => run(async () => { await api("plan", { ...form, chapters }); await load(); done(); })}>मेरा plan बनाएँ</button>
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

function Chat({ mode, run, busy }) {
  const [log, setLog] = useState([]);
  const [text, setText] = useState("");
  const file = useRef(null);
  const image = useRef(null);
  const doubt = mode === "doubt";

  const send = () => run(async () => {
    let history = log;
    const picked = file.current?.files[0];
    if (picked) { image.current = await shrink(picked); file.current.value = ""; history = []; }
    const { answer } = await api("chat", { mode, text, image: image.current, history });
    setLog([...history, { role: "user", content: text || "(photo)" }, { role: "assistant", content: answer }]);
    setText("");
  });

  return (
    <>
      <h1>{doubt ? "Doubt room" : "दिल की बात"}</h1>
      <p>यह AI है, इंसान नहीं। इससे गलती हो सकती है।</p>
      {!doubt && <p className="card">खतरे में हैं या खुद को नुकसान पहुँचाने का ख्याल आ रहा है? अभी Tele-MANAS 14416 या 112 पर call करें, और किसी भरोसेमंद बड़े को बताएँ।</p>}
      {log.map((m, i) => (
        <div key={i} className={"msg " + m.role}>
          {m.content}
          {m.role === "assistant" && <button onClick={e => { e.target.disabled = true; run(() => api("report", { answer: m.content })); }}>Report this answer</button>}
        </div>
      ))}
      {doubt && <label>Question की photo<input type="file" accept="image/*" ref={file} /></label>}
      <textarea value={text} onChange={e => setText(e.target.value)} placeholder={doubt ? "अपना doubt लिखें" : "पढ़ाई या जीवन में क्या परेशान कर रहा है?"} />
      <button disabled={busy} onClick={send}>भेजें</button>
      <button onClick={() => { setLog([]); image.current = null; if (file.current) file.current.value = ""; }}>नया सवाल</button>
    </>
  );
}
