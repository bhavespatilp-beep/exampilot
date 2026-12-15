import { createClient } from "@supabase/supabase-js";

export const maxDuration = 60;
const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.8-flash";
const LIMIT = 40; // AI requests per student per day

const SAFE = "You are ExamPilot, an AI assistant (never claim to be human) for Indian competitive-exam students (JEE, NEET, UPSC, CUET, MHT-CET), many under 18. Keep everything age-appropriate, encouraging, and clear. Always reply in clean English. Write plain text, no LaTeX symbols like $ or \\frac, and no markdown tables.";
const PROMPTS = {
  doubt: "Solve the student's academic doubt step by step in simple English, briefly explain the core concept, and end with one quick check question. If an uploaded photo is blurry or unreadable, ask for a clearer photo instead of guessing.",
  support: "Listen warmly to the student's study pressure, backlog stress, or personal worries and suggest 1 or 2 small, practical steps they can take today. You are an AI mentor, not a therapist. Encourage them to talk to parents, teachers, or trusted friends. If there is any sign of self-harm, suicide, abuse, or danger, immediately urge them to call Tele-MANAS at 14416 (or 112 in an emergency) and speak to a trusted adult right away."
};
const CRISIS = /suicid|kill myself|self.?harm|end my life|want to die|marna chaht|mar jana/i;
const HELP = "Please reach out for help right now: Call Tele-MANAS at 14416 (free, 24/7) or 112 in an emergency, and talk to a parent or trusted adult immediately.\n\n";

const s = (v, n = 120) => String(v ?? "").slice(0, n);
const arr = v => (Array.isArray(v) ? v : []);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

async function ok(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function callGemini(model, system, contents) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { maxOutputTokens: 4096, temperature: 0.4 }
    })
  });
  const data = await r.json();
  if (!r.ok) {
    console.error(`Gemini (${model}) error:`, data);
    return null;
  }
  return data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim() || null;
}

async function ask(system, messages) {
  if (!process.env.GEMINI_API_KEY) throw fail("GEMINI_API_KEY is missing in server settings.", 500);
  const fullSystem = `${SAFE} ${system}`;
  const contents = messages.map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: Array.isArray(m.parts) ? m.parts : [{ text: String(m.content || "") }]
  }));

  let text = await callGemini(PRIMARY_MODEL, fullSystem, contents);
  if (!text) text = await callGemini(FALLBACK_MODEL, fullSystem, contents);
  if (!text) throw fail("AI could not respond right now. Please try again in a few seconds.", 502);
  return text;
}

export async function POST(req, { params }) {
  try {
    const { action } = await params;
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
    const token = req.headers.get("authorization")?.slice(7);
    const user = token && (await sb.auth.getUser(token)).data.user;
    if (!user) throw fail("Please log in again.", 401);

    const b = await req.json();
    const me = await ok(sb.from("students").select("*").eq("id", user.id).maybeSingle());
    const save = values => ok(sb.from("students").update(values).eq("id", user.id));
    const quota = async () => {
      const used = me.day === today() ? me.used : 0;
      if (used >= LIMIT) throw fail("Daily AI limit reached. Please come back tomorrow.", 429);
      await save({ day: today(), used: used + 1 });
    };

    if (action === "me") return Response.json({ me });

    if (action === "join") {
      if (me) return Response.json({});
      const age = (Date.now() - new Date(b.dob)) / 31557600000;
      if (!(age > 5 && age < 100)) throw fail("Please enter a valid date of birth.");
      const parent = s(b.parent).trim().toLowerCase();
      if (age < 18 && (!/^\S+@\S+\.\S+$/.test(parent) || parent === user.email || !b.consent)) {
        throw fail("Under 18: Parent/Guardian email and consent are required.");
      }
      await ok(sb.from("students").insert({
        id: user.id,
        dob: b.dob,
        parent_email: age < 18 ? parent : null,
        exam: s(b.exam) || "JEE",
        level: s(b.level) || "Class 11"
      }));
      return Response.json({});
    }

    if (!me) throw fail("Please complete your profile details first.", 403);

    if (action === "chapters") {
      const [exam, level, subject] = [s(b.exam), s(b.level), s(b.subject)];
      if (!exam || !subject) throw fail("Please select an exam and subject.");
      const key = `${exam}|${level}|${subject}`.toLowerCase();
      let row = await ok(sb.from("syllabus").select("chapters").eq("key", key).maybeSingle());
      if (!row || !Array.isArray(row.chapters) || typeof row.chapters[0] !== "object") {
        await quota();
        const text = await ask(
          'Return ONLY valid JSON array of syllabus chapters for the given exam, class level, and subject. Format: [{"name":"Chapter Name","hours":10,"tag":"Do now","note":"Short 1-line guidance"}]. "tag" must be one of: "Do now", "Pair with Class 12", "Can wait", "School exam only". "hours" must be realistic study+practice hours between 4 and 18.',
          [{ role: "user", content: `Exam: ${exam}, Level: ${level}, Subject: ${subject}. List all important syllabus chapters in order.` }]
        );
        let parsed = [];
        try {
          const jsonStr = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
          parsed = JSON.parse(jsonStr);
        } catch {
          parsed = text.split("\n").map(x => x.replace(/^[\s\d.)*•-]+/, "").trim()).filter(Boolean).map(name => ({
            name,
            hours: 10,
            tag: "Do now",
            note: "Core syllabus chapter."
          }));
        }
        const chapters = arr(parsed).slice(0, 40).map(c => ({
          name: s(c.name || c, 120),
          hours: Math.min(20, Math.max(2, Math.round(Number(c.hours) || 10))),
          tag: ["Do now", "Pair with Class 12", "Can wait", "School exam only"].includes(c.tag) ? c.tag : "Do now",
          note: s(c.note || "Important foundation chapter.", 160)
        }));
        row = { chapters };
        await ok(sb.from("syllabus").upsert({ key, ...row }));
      }
      return Response.json(row);
    }

    if (action === "plan") {
      const chapters = arr(b.chapters).slice(0, 200).map(c => ({
        subject: s(c.subject),
        chapter: s(c.chapter),
        hours: Math.max(0, Number(c.hours) || 10),
        tag: s(c.tag || "Do now", 30),
        note: s(c.note || "", 160),
        status: s(c.status || "not_taught", 20)
      }));
      const pending = chapters.filter(c => (c.status === "missed" || c.status === "half") && c.tag !== "School exam only");
      const dailyHours = Number(b.hours);
      const startDate = s(b.startDate, 10) || today();
      const endDate = s(b.endDate, 10);

      if (!pending.length) throw fail("Mark at least one chapter as Missed or Half done.");
      if (!(endDate > startDate)) throw fail("Please select a Plan End Date after the Start Date.");
      if (!(dailyHours >= 0.5 && dailyHours <= 16)) throw fail("Daily backlog hours must be between 0.5 and 16.");

      await quota();
      const backlogList = pending.map(c => {
        const effectiveHrs = c.status === "half" ? Math.ceil(c.hours * 0.5) : c.hours;
        return `- ${c.subject} | ${c.chapter} | Status: ${c.status} | Priority: ${c.tag} | Hours needed: ${effectiveHrs}h`;
      }).join("\n");

      const text = await ask(
        'Build a realistic week-by-week backlog recovery plan (Monday to Saturday study, Sunday for timed revision test). Reply ONLY with valid JSON: {"advice":"short honest summary","weeks":[{"weekLabel":"Week 1 · DD Mon to DD Mon","totalHours":12,"items":[{"subject":"Physics","chapter":"Chapter Name","hours":6,"breakdown":"6 h this week: 2.4 h lecture and notes, 3.6 h questions (about 70). Finish it this week."}],"sundayTask":"Sunday DD Mon: one timed test on ..., then redo every wrong question."}],"canWait":["Chapter (Subject, X h)"],"schoolOnly":["Chapter (Subject)"]}',
        [{
          role: "user",
          content: `Exam: ${s(b.exam)}, Level: ${s(b.level)}. Plan starts: ${startDate}, Plan ends: ${endDate}. Extra backlog time per day (Mon-Sat): ${dailyHours} hours. School exam break: ${b.examFrom || "None"} to ${b.examTo || "None"} (${b.duringExam || "no backlog"}).
Prioritize "Do now" chapters first, then "Pair with Class 12", then "Can wait". Give 40% time to lectures/notes and 60% to practice questions (~20 questions/hour). If total backlog hours exceed available hours, fit the highest priority chapters into the weeks and list remaining ones in "canWait".
Backlog Chapters:
${backlogList}`
        }]
      );

      let raw;
      try {
        raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      } catch {
        throw fail("Could not generate the plan. Please try clicking Generate Plan again.", 502);
      }

      const plan = {
        startDate,
        endDate,
        dailyHours,
        advice: s(raw.advice, 600),
        weeks: arr(raw.weeks).slice(0, 30).map(w => ({
          weekLabel: s(w.weekLabel, 80),
          totalHours: Number(w.totalHours) || Math.round(dailyHours * 6),
          status: "",
          sundayTask: s(w.sundayTask, 250),
          items: arr(w.items).slice(0, 6).map(it => ({
            subject: s(it.subject, 40),
            chapter: s(it.chapter, 100),
            hours: Number(it.hours) || 4,
            breakdown: s(it.breakdown, 220)
          }))
        })),
        canWait: arr(raw.canWait).slice(0, 40).map(x => s(x, 120)),
        schoolOnly: chapters.filter(c => c.tag === "School exam only").map(c => `${c.chapter} (${c.subject})`)
      };

      await save({
        exam: s(b.exam),
        level: s(b.level),
        exam_date: endDate,
        hours: Math.max(1, Math.round(dailyHours)),
        chapters,
        plan
      });
      return Response.json({});
    }

    if (action === "tick") {
      const week = me.plan?.weeks?.[b.w];
      if (week) {
        week.status = s(b.status, 20);
        await save({ plan: me.plan });
      }
      return Response.json({});
    }

    if (action === "chat") {
      const mode = b.mode === "support" ? "support" : "doubt";
      const text = s(b.text, 4000).trim();
      const image = mode === "doubt" && b.image ? String(b.image) : null;
      if (!text && !image) throw fail("Please type your question or upload a photo.");

      const history = arr(b.history).slice(-8).map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        parts: [{ text: s(m.content, 6000) || "(Uploaded photo)" }]
      }));

      const userParts = [{ text: text || "Solve the question shown in this photo step by step." }];
      if (image) {
        userParts.unshift({ inlineData: { mimeType: "image/jpeg", data: image } });
      }

      const crisis = CRISIS.test(text);
      let answer = "";
      try {
        await quota();
        answer = await ask(PROMPTS[mode], [...history, { role: "user", parts: userParts }]);
      } catch (e) {
        if (!crisis) throw e;
      }
      return Response.json({ answer: (crisis ? HELP : "") + answer });
    }

    if (action === "report") {
      await ok(sb.from("reports").insert({ user_id: user.id, answer: s(b.answer, 6000) }));
      return Response.json({});
    }

    throw fail("Action not found", 404);
  } catch (e) {
    if (!e.status) console.error(e);
    return Response.json({ error: e.status ? e.message : "Something went wrong. Please try again." }, { status: e.status || 500 });
  }
}
