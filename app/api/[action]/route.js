import { createClient } from "@supabase/supabase-js";

export const maxDuration = 60;
const FAST = "gpt-4o-mini";
const SMART = "gpt-4o";
const LIMIT = 30; // AI requests per student per day

const SAFE = "You are ExamPilot, an AI (never claim to be human) for Indian competitive-exam students, many under 18. Keep everything age-appropriate. Reply in the student's language. Write plain text, no LaTeX, no markdown tables.";
const PROMPTS = {
  doubt: "Solve the doubt step by step, explain the concept briefly and end with one quick check question. If a photo is unclear, ask for a better one instead of guessing.",
  support: "Listen kindly to study, stress and personal worries and suggest one or two small practical actions. You are not a therapist. Encourage the student to talk to parents, teachers and friends. If there is any sign of self-harm, suicide, abuse or danger, urge them to call Tele-MANAS 14416 (112 in an emergency) and tell a trusted adult now."
};
const CRISIS = /suicid|kill myself|self.?harm|end my life|want to die|marna chaht|mar jana|आत्महत्या|मरना चाह/i;
const HELP = "अभी किसी से बात करें: Tele-MANAS 14416 (free, 24/7), emergency में 112. Please tell a parent or an adult you trust.\n\n";

const s = (v, n = 100) => String(v ?? "").slice(0, n);
const arr = v => (Array.isArray(v) ? v : []);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
async function ok(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function ask(model, system, messages) {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      max_tokens: 4000,
      messages: [
        { role: "system", content: `${SAFE} ${system}` },
        ...messages
      ]
    })
  });
  const data = await r.json();
  if (!r.ok) { console.error(data); throw fail("AI अभी जवाब नहीं दे पाया। थोड़ी देर बाद कोशिश करें।", 502); }
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw fail("जवाब नहीं आया। सवाल दूसरे तरीके से पूछें।", 502);
  return text;
}

export async function POST(req, { params }) {
  try {
    const { action } = await params;
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    const token = req.headers.get("authorization")?.slice(7);
    const user = token && (await sb.auth.getUser(token)).data.user;
    if (!user) throw fail("फिर से login करें", 401);
    const b = await req.json();
    const me = await ok(sb.from("students").select("*").eq("id", user.id).maybeSingle());
    const save = values => ok(sb.from("students").update(values).eq("id", user.id));
    const quota = async () => {
      const used = me.day === today() ? me.used : 0;
      if (used >= LIMIT) throw fail("आज की limit पूरी हो गई। कल आइए।", 429);
      await save({ day: today(), used: used + 1 });
    };

    if (action === "me") return Response.json({ me });

    if (action === "join") {
      if (me) return Response.json({});
      const age = (Date.now() - new Date(b.dob)) / 31557600000;
      if (!(age > 5 && age < 100)) throw fail("अपनी जन्मतारीख डालें");
      const parent = s(b.parent).trim().toLowerCase();
      if (age < 18 && (!/^\S+@\S+\.\S+$/.test(parent) || parent === user.email || !b.consent))
        throw fail("18 से कम उम्र: parent का email और सहमति ज़रूरी है");
      await ok(sb.from("students").insert({ id: user.id, dob: b.dob, parent_email: age < 18 ? parent : null, exam: s(b.exam) || "JEE", level: s(b.level) || "Class 12" }));
      return Response.json({});
    }

    if (!me) throw fail("पहले अपनी details भरें", 403);

    if (action === "chapters") {
      const [exam, level, subject] = [s(b.exam), s(b.level), s(b.subject)];
      if (!exam || !subject) throw fail("Exam और subjects भरें");
      const key = `${exam}|${level}|${subject}`.toLowerCase();
      let row = await ok(sb.from("syllabus").select("chapters").eq("key", key).maybeSingle());
      if (!row) {
        await quota();
        const text = await ask(SMART, "Reply only with names, one per line, no numbering or headings.",
          [{ role: "user", content: `List the syllabus chapters of ${subject} for the ${exam} exam (student level: ${level}).` }]);
        row = { chapters: text.split("\n").map(x => x.replace(/^[\s\d.)*•-]+/, "").trim()).filter(Boolean).slice(0, 60) };
        await ok(sb.from("syllabus").upsert({ key, ...row }));
      }
      return Response.json(row);
    }

    if (action === "plan") {
      const chapters = arr(b.chapters).slice(0, 300).map(c => ({ subject: s(c.subject), chapter: s(c.chapter), status: s(c.status, 10) }));
      const pending = chapters.filter(c => c.status === "half" || c.status === "missed");
      const hours = Math.round(Number(b.hours));
      const date = s(b.date, 10);
      if (!pending.length) throw fail("कम से कम एक chapter Half done या Missed करें");
      if (!(date > today())) throw fail("आगे की exam date चुनें");
      if (!(hours >= 1 && hours <= 16)) throw fail("पढ़ाई के घंटे 1 से 16 के बीच रखें");
      await quota();
      const list = pending.map(c => `${c.subject}: ${c.chapter} (${c.status})`).join("\n");
      const text = await ask(FAST, 'Make calm, realistic study plans that protect sleep and breaks. Reply only with JSON: {"note":"honest advice","days":[{"date":"YYYY-MM-DD","tasks":["..."]}],"later":["Week 3: ..."]}',
        [{ role: "user", content: `Today: ${today()}. Exam: ${s(b.exam)} on ${date}. Level: ${s(b.level)}. ${hours} study hours a day.\nBacklog:\n${list}\nPlan the next 14 days (or fewer if the exam is sooner) day by day, then week by week in "later". Half-done chapters need less time than missed ones. Keep time for current classes, revision, practice and one light day a week. If it cannot all fit, say so in "note" and say what to do first.` }]);
      let raw;
      try { raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); }
      catch { throw fail("Plan नहीं बन पाया। फिर कोशिश करें।", 502); }
      const plan = {
        note: s(raw.note, 800),
        later: arr(raw.later).slice(0, 60).map(x => s(x, 300)),
        days: arr(raw.days).slice(0, 14).map(d => ({ date: s(d.date, 10), tasks: arr(d.tasks).slice(0, 8).map(t => ({ text: s(t, 200), done: false })) }))
      };
      await save({ exam: s(b.exam), level: s(b.level), exam_date: date, hours, chapters, plan });
      return Response.json({});
    }

    if (action === "tick") {
      const task = me.plan?.days?.[b.d]?.tasks?.[b.t];
      if (task) { task.done = !!b.done; await save({ plan: me.plan }); }
      return Response.json({});
    }

    if (action === "chat") {
      const mode = b.mode === "support" ? "support" : "doubt";
      const text = s(b.text, 4000).trim();
      const image = mode === "doubt" && b.image ? String(b.image) : null;
      if (!text && !image) throw fail("सवाल लिखें या photo डालें");
      const history = arr(b.history).slice(-8).map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: s(m.content, 6000) || "(photo)" }));
      const content = [{ type: "text", text: text || "Solve the question in this photo." }];
      if (image) content.unshift({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}` } });
      const crisis = CRISIS.test(text);
      let answer = "";
      try {
        await quota();
        answer = await ask(SMART, PROMPTS[mode], [...history, { role: "user", content }]);
      } catch (e) {
        if (!crisis) throw e; // the helpline must show even if the AI fails
      }
      return Response.json({ answer: (crisis ? HELP : "") + answer });
    }

    if (action === "report") {
      await ok(sb.from("reports").insert({ user_id: user.id, answer: s(b.answer, 6000) }));
      return Response.json({});
    }

    throw fail("Not found", 404);
  } catch (e) {
    if (!e.status) console.error(e);
    return Response.json({ error: e.status ? e.message : "कुछ गड़बड़ हुई। फिर कोशिश करें।" }, { status: e.status || 500 });
  }
}
