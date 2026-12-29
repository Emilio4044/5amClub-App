// 5amClub Cañadas · app
(function () {
  const C = window.APP_CONFIG;
  const live = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase);
  const api = live ? makeSupabaseApi(C) : makeDemoApi();

  // ---------- Estado ----------
  let SES = null, ME = null, D = null, busy = false;
  const ui = loadUI();
  function loadUI() {
    const d = { tab: "hoy", atab: "clase", side: "member", rk: "semana", com: "feed", acom: "mensajes", pf: "perfil", bm: "w", chat: null, cday: null, payOpen: null, login: { step: "login", email: "" } };
    try { return Object.assign(d, JSON.parse(localStorage.getItem("5am-ui") || "{}"), { payOpen: null, pwOpen: null, evEdit: null, login: d.login }); } catch (e) { return d; }
  }
  // ---------- Tema (claro / oscuro / automático), guardado en este dispositivo ----------
  const getTheme = () => { try { return localStorage.getItem("5am-theme") || "auto"; } catch (e) { return "auto"; } };
  function applyTheme(t) {
    const r = document.documentElement;
    if (t === "light" || t === "dark") r.setAttribute("data-theme", t); else r.removeAttribute("data-theme");
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
      if (!m.dataset.orig) m.dataset.orig = m.content;
      m.content = t === "light" ? "#ffffff" : t === "dark" ? "#141311" : m.dataset.orig;
    });
  }
  applyTheme(getTheme());
  const themeBox = () => `<div class="themebox"><p class="eyebrow m0">Colores de la app</p><div class="seg">${[["light", "☀️ Claro"], ["dark", "🌙 Oscuro"], ["auto", "Automático"]].map(([k, l]) => `<button data-act="theme" data-v="${k}" aria-pressed="${getTheme() === k}">${l}</button>`).join("")}</div>
      <p class="meta m0">Automático usa el modo de tu celular. Se guarda en este celular.</p></div>`;
  const saveUI = () => { try { const { login, payOpen, cartaFull, cartaNew, cartaDone, aviso, avisoY, ...rest } = ui; localStorage.setItem("5am-ui", JSON.stringify(rest)); } catch (e) { } };

  // ---------- Utilidades ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = () => R.today();
  const isCoach = () => ME && ME.role === "coach";
  const coachSide = () => isCoach() && ui.side === "coach";
  const prof = id => (D && D.profiles.find(p => p.id === id)) || { id, name: "Miembro", color: "#6f6a61", level: "" };
  // Apodo: si el miembro tiene uno, es el nombre que ven todos (reservas, ranking, muro)
  const nickOf = id => String(((id === ME.id ? ME : prof(id)) || {}).nickname || "").trim();
  const nickOk = () => !C.SUPABASE_URL || !!(ME && "nickname" in ME);
  const nameOf = id => nickOf(id) || (id === ME.id ? (ME.name || "Tú") : (prof(id).name || "Miembro"));
  const first = id => id === ME.id ? "Tú" : nickOf(id) || (prof(id).name || "Miembro").split(" ")[0];
  const fullName = p => p.nickname && String(p.nickname).trim() ? `${p.name || ""} “${String(p.nickname).trim()}”` : (p.name || "Miembro");
  const initials = n => String(n || "?").split(" ").filter(Boolean).map(w => w[0]).slice(0, 2).join("").toUpperCase();
  const av = (id, size) => { const p = prof(id); return `<div class="av" style="background:${esc(p.color || "#6f6a61")}${size ? `;width:${size}px;height:${size}px;font-size:${Math.round(size * .36)}px` : ""}">${esc(initials(p.nickname || p.name))}</div>`; };
  const members = () => D.profiles.filter(p => p.role === "member");
  const ms = id => D.memberships.find(m => m.user_id === id) || null;
  const payOf = id => R.payState((ms(id) || {}).paid_until);
  // Plan: "all" = Todo incluido (12 clases, pilates, video) · "basic" = Básico (8 clases en 4 semanas)
  const BASIC_N = 8;
  const planOf = id => ((ms(id) || {}).plan === "basic" ? "basic" : "all");
  const planName = pl => pl === "basic" ? "💪 Básico" : "🌟 Todo incluido";
  const basicUsed = id => { const m = ms(id), pu = m && m.paid_until; if (!pu) return 0; const a = R.add(pu, -27);
    return D.bookings.filter(x => x.user_id === id && x.status === "booked" && x.class_date >= a && x.class_date <= pu && R.isPack(x.class_date)).length; };
  const classesLeftOf = id => { const m = ms(id), pu = m && m.paid_until; if (!pu) return 0; return planOf(id) === "basic" ? Math.max(0, BASIC_N - basicUsed(id)) : R.classesLeft(pu); };
  const basicFull = (id, d) => { const m = ms(id), pu = m && m.paid_until; return planOf(id) === "basic" && pu && R.isPack(d) && d <= pu && basicUsed(id) >= BASIC_N; };
  const sure = m => api.mode === "demo" || confirm(m);
  const plural = (n, a, b) => n + " " + (n === 1 ? a : b);

  function toast(t, long) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, long ? 4200 : 2400); }
  function copy(text) { try { navigator.clipboard.writeText(text).then(() => toast("Copiado"), () => toast(text, true)); } catch (e) { toast(text, true); } }
  // Borradores: lo escrito en un formulario no se pierde al salir de la app o cuando la app se actualiza
  const DRAFT = "5am-draft:";
  const draftKey = f => f && f.dataset.draft ? DRAFT + f.dataset.draft : null;
  function saveDraft(f) { const k = draftKey(f); if (!k) return; const o = {}; f.querySelectorAll("input[id],textarea[id],select[id]").forEach(x => { o[x.id] = x.value; }); try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { } }
  function clearDraft(name) { try { localStorage.removeItem(DRAFT + name); } catch (e) { } }
  function restoreDrafts() {
    document.querySelectorAll("form[data-draft]").forEach(f => {
      let o = null; try { o = JSON.parse(localStorage.getItem(draftKey(f))); } catch (e) { } if (!o) return;
      let changed = false;
      for (const [id, v] of Object.entries(o)) { const x = document.getElementById(id); if (x && f.contains(x) && x.value !== v) { x.value = v; changed = true; } }
      if (!changed) { clearDraft(f.dataset.draft); return; }
      if (!f.querySelector(".draftnote")) f.insertAdjacentHTML("beforeend", `<p class="draftnote m0">✏️ Borrador sin guardar (se conserva aunque salgas de la app). <button type="button" class="btn ghost sm" data-act="draftDel" data-v="${esc(f.dataset.draft)}">Descartar</button></p>`);
    });
  }
  ["input", "change"].forEach(ev => document.addEventListener(ev, e => { const f = e.target && e.target.closest ? e.target.closest("form[data-draft]") : null; if (f) saveDraft(f); }));
  async function act(fn, okMsg) {
    if (busy) return; busy = true; document.body.classList.add("busy");
    try { await fn(); await refresh(); render(); if (okMsg) toast(okMsg); }
    catch (e) { toast(e.message || "Algo salió mal", true); }
    finally { busy = false; document.body.classList.remove("busy"); }
  }

  // ---------- Datos ----------
  async function refresh() {
    const t = T(), from = [R.monthStart(t), R.weekStart(t), R.add(t, -31)].sort()[0], to = R.add(t, 14);
    const coach = isCoach();
    const q = await Promise.all([
      api.profiles(), api.memberships(), api.bookings(R.add(t, -120), to), api.bookings(R.add(t, -400), t, true),
      api.wods(R.add(t, -400), to), api.results(from, R.add(t, 1)), api.posts(), api.questions(), api.messages(),
      api.events(), api.settings(), api.clubBirthdays(), api.measurements(), api.myBirthday(),
      coach ? api.allBirthdays() : Promise.resolve([]),
      api.emergencyContacts().catch(e => { console.warn(e); return null; }),
      api.myResults(R.add(t, -400), t), api.watchStats(R.add(t, -400), t).catch(e => { console.warn(e); return null; }),
      api.classCoaches(R.add(t, -400), to).catch(e => { console.warn(e); return null; }),
      api.kudos(R.add(t, -31), R.add(t, 1)).catch(e => { console.warn(e); return null; }),
      api.guests(R.add(t, -120), R.add(t, 45)).catch(e => { console.warn(e); return null; }),
      coach ? api.benchDone().catch(e => { console.warn(e); return null; }) : Promise.resolve([]),
      api.classPlaces().catch(e => { console.warn(e); return null; }),
      api.waivers().catch(e => { console.warn(e); return null; })
    ]);
    const [profiles, memberships, bookings, mine, wods, results, posts, questions, messages, events, settings, clubBd, meas, myBd, allBd, emergency, myRes, watch, coaches, kudos, guests, bdone, places, waivers] = q;
    D = { profiles, memberships, bookings, mine, wods, results, posts, questions, messages, events, settings, clubBd, meas, myBd, allBd, emergency, myRes, watch, coaches, kudos, guests, bdone, places, waivers };
    const me = profiles.find(p => p.id === ME.id); if (me) ME = me;
  }

  const bk = d => {
    const L = D.bookings.filter(b => b.class_date === d);
    const list = L.filter(b => b.status === "booked").map(b => b.user_id), guests = (D.guests || []).filter(g => g.class_date === d);
    return { list, guests, n: list.length + guests.length, remote: L.filter(b => b.status === "remote").map(b => b.user_id), wait: L.filter(b => b.status === "wait").sort((a, b) => a.created_at.localeCompare(b.created_at)).map(b => b.user_id), rows: L };
  };
  const wodOf = d => D.wods.find(w => w.class_date === d) || null;
  // Entrenamiento programado: los miembros lo ven desde visible_at (hora de Guadalajara, UTC-6)
  const WOD_HM = "06:30";
  const wodVisAt = (d, hm) => hm ? new Date(d + "T" + hm + ":00-06:00").toISOString() : null;
  const wodHM = w => w.visible_at ? new Date(new Date(w.visible_at).getTime() - 6 * 3600e3).toISOString().slice(11, 16) : "";
  const wodStatus = w => !w.visible_at || new Date(w.visible_at) <= new Date() ? "✓ Visible para los miembros en “Hoy”."
    : "⏰ Programado: los miembros lo ven el " + R.fmtD(new Date(new Date(w.visible_at).getTime() - 6 * 3600e3).toISOString().slice(0, 10)) + " a las " + wodHM(w).replace(/^0/, "") + ".";

  // Puntos: llegar +10, no llegar habiendo reservado −5, registrar resultado +5,
  // y extra por racha (clases lun/mié/vie seguidas sin faltar): desde la 3ª +2, 6ª +4, 9ª +6, 12ª +10
  const STREAK_BONUS = [[12, 10], [9, 6], [6, 4], [3, 2]];
  const bonusFor = n => (STREAK_BONUS.find(([k]) => n >= k) || [0, 0])[1];
  // Días en que sí hubo clase: lun/mié/vie con al menos un check-in (si se cancela una clase, no rompe la racha)
  function heldDays() {
    const t = T(), s = new Set();
    for (const b of D.bookings) if (b.checked_in === true && R.isPack(b.class_date) && b.class_date <= t) s.add(b.class_date);
    return [...s].sort();
  }
  // Para cada miembro: posición en la racha de cada clase que asistió, y racha actual
  function streaks() {
    const days = heldDays(), att = {}, t = T();
    for (const b of D.bookings) if (b.checked_in === true) (att[b.user_id] = att[b.user_id] || new Set()).add(b.class_date);
    const out = {};
    for (const u in att) {
      let n = 0; const pos = {};
      for (const d of days) {
        if (att[u].has(d)) { n++; pos[d] = n; }
        else if (d !== t) n = 0;           // la clase de hoy sin check-in aún no rompe la racha
      }
      out[u] = { n, pos };
    }
    return out;
  }
  function points(from, to) {
    const p = {}, add = (u, n) => p[u] = (p[u] || 0) + n, t = T(), S = streaks();
    for (const b of D.bookings) {
      if (b.class_date < from || b.class_date > to || b.class_date > t || b.status !== "booked") continue;
      if (b.checked_in === true) add(b.user_id, 10 + bonusFor(((S[b.user_id] || {}).pos || {})[b.class_date] || 0));
      else if (b.checked_in === false) add(b.user_id, -5);
    }
    for (const r of D.results) if (r.class_date >= from && r.class_date <= to) add(r.user_id, 5);
    return p;
  }
  function board(kind) {
    const t = T(), from = kind === "semana" ? R.weekStart(t) : R.monthStart(t), p = points(from, t);
    return members().map(m => ({ ...m, p: p[m.id] || 0 })).sort((a, b) => b.p - a.p || (a.name || "").localeCompare(b.name || ""));
  }
  // Racha: clases seguidas (lun/mié/vie) sin faltar
  function streakOf(id) {
    const n = (streaks()[id] || { n: 0 }).n, next = bonusFor(n + 1), nxt = STREAK_BONUS.slice().reverse().find(([k]) => k > n + 1);
    return { n, next, nextAt: nxt ? nxt[0] : 0, nextBonus: nxt ? nxt[1] : 10 };
  }
  const myCheckins = () => D.mine.filter(b => b.checked_in === true).map(b => b.class_date);
  const checkinsOf = id => D.bookings.filter(b => b.user_id === id && b.checked_in === true).map(b => b.class_date);
  const clubMonth = () => D.bookings.filter(b => b.checked_in === true && b.class_date >= R.monthStart()).length;

  // ---------- Resultados ----------
  // Lo que el coach decide que registran los miembros al final (WT = opción para el coach, RT = lo que ve el miembro)
  const WT = { amrap: "Rondas + reps (AMRAP)", rounds: "Solo rondas", time: "Tiempo (por tiempo, con time cap)", reps: "Repeticiones totales", emom: "Intervalos completados (EMOM)", weight: "Peso máximo (kg)", none: "Nada (pilates, estiramiento, movilidad)" };
  const RT = { amrap: "rondas completas + reps extra", rounds: "rondas completas", time: "tu tiempo (min y seg)", reps: "repeticiones totales", emom: "intervalos completados", weight: "peso máximo en kg" };
  const scoreHint = w => w && w.type !== "none" ? `<p class="scorehint m0">📝 Al final registras: <b>${esc(w.score_label || RT[w.type] || RT.amrap)}</b>${w.type === "time" && w.cap ? ` · time cap ${w.cap} min` : ""}</p>` : "";
  const scoreText = r => {
    const x = r.data || {}, t = r.type || "amrap";
    if (t === "time") return x.done ? Math.floor(x.time / 60) + ":" + String(x.time % 60).padStart(2, "0") : "Time cap" + (x.missR ? " · faltaron " + x.missR + " rondas" + (x.missP ? " + " + x.missP + " reps" : "") : x.missP ? " · faltaron " + x.missP + " reps" : "");
    if (t === "emom") return x.intervals + " intervalos" + (x.total ? " · " + x.total + " reps" : "");
    if (t === "reps") return x.total + " reps";
    if (t === "rounds") return x.rounds + " rondas";
    if (t === "weight") return String(x.kg).replace(".", ",") + " kg";
    return x.rounds + " rondas + " + x.reps;
  };
  const scoreCmp = (A, B) => {
    const a = A.data || {}, b = B.data || {}, t = A.type || "amrap";
    if (t === "time") { if (!!a.done !== !!b.done) return a.done ? -1 : 1; return a.done ? a.time - b.time : ((a.missR || 0) * 1000 + (a.missP || 0)) - ((b.missR || 0) * 1000 + (b.missP || 0)); }
    if (t === "emom") return (b.intervals - a.intervals) || ((b.total || 0) - (a.total || 0));
    if (t === "reps") return b.total - a.total;
    if (t === "rounds") return b.rounds - a.rounds;
    if (t === "weight") return (b.kg || 0) - (a.kg || 0);
    return b.rounds - a.rounds || (b.reps || 0) - (a.reps || 0);
  };
  const resFields = (t, cap, label) => (label ? `<div class="full scorehint">📝 ${esc(label)}</div>` : "") + resFields0(t, cap);
  // Campo de número con la unidad ya escrita al lado: el miembro solo escribe la cifra
  const numIn = (id, unit, o = {}) => `<label class="full numin"><span class="nl">${o.lbl || ""}</span><span class="nrow"><input id="${id}" type="number" inputmode="${o.dec ? "decimal" : "numeric"}" min="0" max="${o.max || 999}"${o.dec ? ' step="0.5"' : ""}${o.req === false ? "" : " required"} placeholder="0"><b>${unit}</b></span></label>`;
  const resFields0 = (t, cap) => {
    if (t === "time") return `<div class="full meta">Time cap: ${cap ? cap + " min" : "sin definir"}</div>
      <div id="gDone" class="full numin"><span class="nl">Tu tiempo</span><span class="nrow"><input id="fMin" type="number" inputmode="numeric" min="0" max="120" placeholder="0"><b>min</b><input id="fSec" type="number" inputmode="numeric" min="0" max="59" placeholder="0"><b>seg</b></span></div>
      <label class="full chk"><input id="fCapHit" type="checkbox"> Llegué al time cap sin terminar</label>
      <div id="gMiss" class="full" hidden>${numIn("fMP", "reps me faltaron", { lbl: "¿Cuántas reps te faltaron en total?", max: 2000, req: false })}</div>`;
    if (t === "emom") return numIn("fI", "intervalos", { lbl: "Intervalos completados", max: 60 });
    if (t === "reps") return numIn("fT", "repeticiones", { lbl: "Repeticiones totales", max: 5000 });
    if (t === "rounds") return numIn("fR", "rondas", { lbl: "Rondas completas", max: 200 });
    if (t === "weight") return numIn("fK", "kg", { lbl: "Peso máximo", max: 500, dec: true });
    return numIn("fR", "rondas", { lbl: "Rondas completas", max: 200 }) + numIn("fP", "reps extra", { lbl: "+ reps de la ronda que no terminaste", max: 300, req: false });
  };

  // Calentamiento y workout siempre por separado
  // ---------- Coach de cada clase (invitado o el coach principal) ----------
  const coachOf = d => { const c = (D.coaches || []).find(x => x.class_date === d); return c ? c.name : null; };
  const coachName = d => coachOf(d) || C.COACH;
  // Lugar de cada clase: el del día, o el último marcado "desde este día" antes
  const placeOf = d => { const L = D.places || [], x = L.find(p => p.class_date === d); if (x) return x;
    return L.filter(p => p.sticky && p.class_date < d).sort((a, b) => b.class_date.localeCompare(a.class_date))[0] || null; };
  const placeLine = d => { const p = placeOf(d); return p ? `<p class="placeby m0">📍 <b>${esc(p.place)}</b></p>` : ""; };
  const coachLine = d => coachOf(d) ? `<p class="coachby m0">👋 Esta clase la da <b>${esc(coachOf(d))}</b></p>` : "";
  const wodBody = w => `${w.note ? `<div class="warmup"><p class="eyebrow m0">🔥 Calentamiento</p><p class="m0">${esc(w.note).replace(/\n/g, "<br>")}</p></div>` : ""}
    ${(w.items || []).length ? `${w.note ? '<p class="eyebrow m0 wodlbl">💪 Workout</p>' : ""}<ul class="plain wod">${w.items.map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join("")}</ul>` : ""}`;
  const stars = n => `<span class="stars">${"★".repeat(n || 0)}${"☆".repeat(5 - (n || 0))}</span>`;

  // ---------- Datos del reloj ----------
  const watchOf = d => (D.watch || []).find(w => w.class_date === d) || null;
  const WS = [["hr_avg", "❤️", "Pulso promedio", "lpm"], ["hr_max", "💓", "Pulso máximo", "lpm"], ["kcal", "🔥", "Calorías", "kcal"], ["minutes", "⏱️", "Minutos", "min"]];
  const wsTiles = ws => `<div class="wsgrid">${WS.filter(([k]) => ws[k] != null).map(([k, ic, l, u]) => `<div class="wstile"><span class="meta">${ic} ${l}</span><span><b>${ws[k]}</b> <span class="meta">${u}</span></span></div>`).join("")}</div>`;
  const watchCard = d => {
    if (D.watch === null) return `<div class="card"><h2>📸 Comparte tu workout</h2><p class="sub m0">Crea una imagen con tu resultado y el workout para tu historia de Instagram.</p><button class="btn insta" data-act="share" data-d="${d}">📸 Compartir en Instagram</button></div>`;
    const ws = watchOf(d), edit = !ws || ui.wsEdit === d;
    return `<div class="card" id="wsCard"><div class="row between"><h2>⌚ Datos de tu reloj</h2>${ws && !edit ? `<button class="btn ghost sm" data-act="wsEdit" data-d="${d}">Editar</button>` : ""}</div>
      ${edit ? `<p class="sub m0">Al terminar, copia lo que marca tu reloj. Solo tú lo ves.</p><form id="wsForm" class="grid2" data-d="${d}">
        <label>Pulso promedio<input id="wsA" type="number" inputmode="numeric" min="30" max="250" placeholder="lpm" value="${ws && ws.hr_avg != null ? ws.hr_avg : ""}"></label>
        <label>Pulso máximo<input id="wsM" type="number" inputmode="numeric" min="30" max="250" placeholder="lpm" value="${ws && ws.hr_max != null ? ws.hr_max : ""}"></label>
        <label>Calorías<input id="wsK" type="number" inputmode="numeric" min="0" max="5000" placeholder="kcal" value="${ws && ws.kcal != null ? ws.kcal : ""}"></label>
        <label>Minutos<input id="wsT" type="number" inputmode="numeric" min="0" max="600" placeholder="min" value="${ws && ws.minutes != null ? ws.minutes : ""}"></label>
        <button class="btn full" type="submit">Guardar datos</button></form>` : wsTiles(ws)}
      <button class="btn insta" data-act="share" data-d="${d}">📸 Compartir en Instagram</button></div>`;
  };

  // ---------- Imagen para Instagram (historia 1080 × 1920) ----------
  let shareBg = null;
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function makeShareImage(d) {
    const W = 1080, H = 1920, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), ORANGE = "#f28c3a", GREEN = "#10211b", SOFT = "#c8d0c8", X = 80, MAXW = W - 160;
    try { await Promise.all(["700 80px Outfit", "600 40px Figtree", "500 36px Figtree", "700 40px Figtree"].map(f => document.fonts.load(f))); } catch (e) { }
    if (!shareBg) shareBg = await loadImg("icons/share-bg.jpg").catch(() => null);
    const w = wodOf(d), res = (D.myRes || []).find(r => r.class_date === d), ws = watchOf(d);
    const st = d === T() ? streakOf(ME.id).n : 0, tiles = ws ? WS.filter(([k]) => ws[k] != null) : [];
    const hasRes = res && res.type !== "none";
    const fit = (txt, font, size, max) => { let s = size; do { g.font = font.replace("{}", s + "px"); s -= 2; } while (g.measureText(txt).width > max && s > 20); };
    const box = (x, y, w_, h, r, fill, stroke) => { g.beginPath(); g.roundRect(x, y, w_, h, r); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 3; g.stroke(); } };
    g.textBaseline = "alphabetic";
    // fondo: verde oscuro con un brillo naranja suave arriba
    g.fillStyle = GREEN; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.85, 80, 0, W * 0.85, 80, 900); glow.addColorStop(0, "rgba(242,140,58,0.28)"); glow.addColorStop(1, "rgba(242,140,58,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // cabecera pequeña: logo + nombre del club
    const L = 128, ly = 96;
    if (shareBg) { g.save(); g.beginPath(); g.roundRect(X, ly, L, L, 28); g.clip(); const s0 = shareBg.width * 0.115, s1 = shareBg.width * 0.77; g.drawImage(shareBg, s0, s0, s1, s1, X, ly, L, L); g.restore(); }
    g.fillStyle = "#fff"; g.font = "700 46px Outfit"; g.fillText(C.CLUB, X + L + 28, ly + 58);
    const dt = R.parse(d), DOWL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
    g.fillStyle = SOFT; g.font = "500 32px Figtree"; g.fillText(`${DOWL[dt.getDay()]} ${dt.getDate()} ${R.MON[dt.getMonth()]} · ${R.clsName(d)} · Coach ${coachName(d)}`, X + L + 28, ly + 104, MAXW - L - 28);
    const top0 = ly + L + 70, FOOT = H - 130;
    let oc = document.createElement("canvas"); oc.width = W; oc.height = H;
    let r = body(oc.getContext("2d"), top0 + 120, false);
    if (r.cut) { oc = document.createElement("canvas"); oc.width = W; oc.height = H; r = body(oc.getContext("2d"), top0 + 70, true); }
    const endY = r.end;
    const shift = Math.max(0, Math.round((FOOT - endY) / 2.2));
    g.drawImage(oc, 0, shift);
    // pie pequeño
    g.fillStyle = SOFT; g.font = "500 32px Figtree"; g.fillText("Mientras otros duermen, tú empiezas el día para ti.", X, H - 70, MAXW);
    return new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.92));

    function body(g, y, cmp) {
    const fit = (txt, font, size, max) => { let s = size; do { g.font = font.replace("{}", s + "px"); s -= 2; } while (g.measureText(txt).width > max && s > 20); };
    const box = (x, y, w_, h, r, fill, stroke) => { g.beginPath(); g.roundRect(x, y, w_, h, r); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 3; g.stroke(); } };
    g.textBaseline = "alphabetic";
    // atleta
    const name = ME.name || "";
    g.fillStyle = ORANGE; g.font = "700 34px Figtree"; g.letterSpacing = "6px"; g.fillText("ATLETA", X, y - 96); g.letterSpacing = "0px";
    g.fillStyle = "#fff"; fit(name, "700 {} Outfit", cmp ? 88 : 110, MAXW); g.fillText(name, X, y);
    if (st > 0) { y += cmp ? 64 : 76; g.fillStyle = "#fff"; g.font = "600 46px Figtree"; g.fillText(`🔥 Racha de ${st} ${st === 1 ? "clase" : "clases"} seguidas`, X, y, MAXW); }
    // resultado
    if (hasRes) {
      y += 50; const h = cmp ? (res.stars ? 190 : 150) : (res.stars ? 230 : 180); box(X - 10, y, MAXW + 20, h, 32, "rgba(242,140,58,0.14)", "rgba(242,140,58,0.7)");
      g.fillStyle = SOFT; g.font = "600 32px Figtree"; g.fillText("Mi resultado", X + 26, y + 58);
      g.fillStyle = ORANGE; const sc = scoreText(res); fit(sc, "700 {} Outfit", cmp ? 66 : 84, MAXW - 52); g.fillText(sc, X + 26, y + (cmp ? 124 : 146));
      if (res.stars) { g.font = "500 46px Figtree"; g.fillText("★".repeat(res.stars) + "☆".repeat(5 - res.stars), X + 26, y + (cmp ? 172 : 204)); }
      y += h;
    }
    // datos del reloj, grandes
    if (tiles.length) {
      y += cmp ? 24 : 30; const cols = cmp ? tiles.length : (tiles.length === 1 ? 1 : 2), gap = cmp ? 16 : 24, cw = (MAXW - gap * (cols - 1)) / cols, ch = cmp ? 150 : 200;
      const SH = { hr_avg: "Pulso prom.", hr_max: "Pulso máx.", kcal: "Calorías", minutes: "Minutos" };
      tiles.forEach(([k, ic, l, u], i) => {
        const cx = X + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap);
        box(cx, cy, cw, ch, cmp ? 24 : 30, "rgba(255,255,255,0.07)", "rgba(255,255,255,0.14)");
        const v = String(ws[k]);
        if (cmp) {
          g.fillStyle = SOFT; fit(ic + " " + SH[k], "600 {} Figtree", 26, cw - 30); g.fillText(ic + " " + SH[k], cx + 16, cy + 42);
          g.fillStyle = "#fff"; fit(v, "700 {} Outfit", 66, cw - 30); g.fillText(v, cx + 16, cy + 108);
          g.fillStyle = SOFT; g.font = "500 26px Figtree"; g.fillText(u, cx + 16, cy + 138);
        } else {
          g.fillStyle = SOFT; g.font = "600 34px Figtree"; g.fillText(ic + " " + l, cx + 30, cy + 58, cw - 50);
          g.fillStyle = "#fff"; g.font = "700 104px Outfit"; g.fillText(v, cx + 30, cy + 168);
          const vw = g.measureText(v).width; g.fillStyle = SOFT; g.font = "500 38px Figtree"; g.fillText(u, cx + 44 + vw, cy + 166);
        }
      });
      y += Math.ceil(tiles.length / cols) * (ch + gap) - gap;
    }
    // workout
    const all = (w && w.items || []).filter(i => i && i[0]);
    y += hasRes || tiles.length ? 34 : 64;
    if (w && w.note) {
      g.font = "500 34px Figtree"; const words = w.note.replace(/\s+/g, " ").trim().split(" "), lines = []; let ln = "";
      for (const wd of words) { const t2 = ln ? ln + " " + wd : wd; if (g.measureText(t2).width > MAXW - 52 && ln) { lines.push(ln); ln = wd; } else ln = t2; }
      if (ln) lines.push(ln); const ml = cmp ? 2 : 3; if (lines.length > ml) { lines.length = ml; lines[ml - 1] += "…"; }
      const wh = 76 + lines.length * 46 + 10;
      box(X - 10, y, MAXW + 20, wh, 32, "rgba(255,255,255,0.04)", "rgba(255,255,255,0.12)");
      g.fillStyle = ORANGE; g.font = "700 30px Figtree"; g.letterSpacing = "5px"; g.fillText("CALENTAMIENTO", X + 26, y + 52); g.letterSpacing = "0px";
      g.fillStyle = "#e9ede9"; g.font = "500 34px Figtree"; lines.forEach((l, i) => g.fillText(l, X + 26, y + 100 + i * 46));
      y += wh + (cmp ? 18 : 24);
    }
    const head = 128, lhMax = 66, room = FOOT - 40 - y - head - 30;
    const mlh = cmp ? 50 : 54; let n = Math.max(0, Math.min(all.length, Math.floor(room / mlh)));
    const more = all.length - n; if (more > 0 && n > 0) n = Math.max(0, Math.floor((room - 44) / mlh));
    const lh = n ? Math.max(mlh, Math.min(lhMax, Math.floor((room - (all.length - n > 0 ? 44 : 0)) / n))) : 0;
    const bh = head + n * lh + (all.length - n > 0 ? 44 : 0) + 30;
    box(X - 10, y, MAXW + 20, bh, 32, "rgba(255,255,255,0.05)");
    g.fillStyle = ORANGE; g.font = "700 30px Figtree"; g.letterSpacing = "5px"; g.fillText("WORKOUT", X + 26, y + 52); g.letterSpacing = "0px";
    const title = (w && w.title) || R.clsName(d); g.fillStyle = "#fff"; fit(title, "700 {} Outfit", 58, MAXW - 52); g.fillText(title, X + 26, y + 112);
    let iy = y + head;
    for (const [a, b] of all.slice(0, n)) {
      iy += lh; g.font = "500 38px Figtree"; const bw = b ? g.measureText(b).width : 0;
      g.fillStyle = ORANGE; g.fillText(b || "", X + MAXW - 26 - bw, iy - 8);
      g.fillStyle = "#e9ede9"; fit(a, "500 {} Figtree", 38, MAXW - 80 - bw); g.fillText(a, X + 26, iy - 8);
    }
    if (all.length - n > 0) { iy += 44; g.fillStyle = SOFT; g.font = "500 32px Figtree"; g.fillText(`+ ${all.length - n} más`, X + 26, iy - 8); }
    return { end: y + bh, cut: n < all.length };
    }
  }
  async function openShare(d) {
    let blob; try { blob = await makeShareImage(d); } catch (e) { return toast("No se pudo crear la imagen", true); }
    const file = new File([blob], `5amclub-${d}.jpg`, { type: "image/jpeg" }), url = URL.createObjectURL(blob);
    const canFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const ov = document.createElement("div"); ov.className = "shareov";
    ov.innerHTML = `<div class="sharebox"><img src="${url}" alt="Imagen para Instagram"><div class="col">
      ${canFiles ? `<button class="btn insta" data-sh="share">📸 Compartir en Instagram</button>` : ""}
      <a class="btn ${canFiles ? "ghost" : ""}" href="${url}" download="5amclub-${d}.jpg">Guardar imagen</a>
      <button class="btn ghost" data-sh="close">Cerrar</button>
      <p class="meta m0">${canFiles ? "Toca Compartir y elige <b>Instagram → Historia</b>. Se publica con tu propia cuenta." : "Guarda la imagen y súbela a tu historia de Instagram."} Etiquétanos con #5amClubCañadas</p></div></div>`;
    const close = () => { ov.remove(); URL.revokeObjectURL(url); };
    ov.addEventListener("click", async e => {
      const b = e.target.closest("[data-sh]"); if (!b) { if (e.target === ov) close(); return; }
      e.stopPropagation();
      if (b.dataset.sh === "close") return close();
      try { await navigator.share({ files: [file], text: "#5amClubCañadas" }); close(); } catch (err) { if (err && err.name !== "AbortError") toast("No se pudo compartir. Guarda la imagen y súbela tú.", true); }
    });
    document.body.appendChild(ov);
  }

  // ---------- Bloques compartidos ----------
  const ICON = {
    hoy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="4"/><path d="M12 3v3M4.2 6.2l2 2M19.8 6.2l-2 2M3 17h18M6 21h12"/></svg>',
    agenda: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    eventos: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.2l5.9-.9z"/></svg>',
    ranking: '<svg viewBox="0 0 24 24"><path d="M5 20V12M12 20V5M19 20v-5"/></svg>',
    comunidad: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    perfil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    clase: '<svg viewBox="0 0 24 24"><path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="2"/></svg>',
    pagos: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/></svg>',
    altas: '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="4"/><path d="M3 21c1.2-3.6 3.8-5.5 7-5.5M18 14v6M15 17h6"/></svg>',
    miembros: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M15.5 15c2.5 0 4.5 1.2 5.5 4"/></svg>'
  };
  const MT = [["hoy", "Hoy"], ["agenda", "Agenda"], ["eventos", "Eventos"], ["ranking", "Ranking"], ["comunidad", "Comunidad"], ["perfil", "Perfil"]];
  const AT = [["clase", "Clase"], ["pagos", "Pagos"], ["altas", "Altas"], ["miembros", "Miembros"], ["comunidad", "Mensajes"], ["eventos", "Eventos"]];

  const whoHTML = (ids, gs) => ids.length || (gs || []).length ? `<div class="chips">${ids.map(id => `<span class="chip${id === ME.id ? " me" : ""}">${esc(first(id))}</span>`).join("")}${(gs || []).map(g => `<span class="chip guest">🎟️ ${esc(g.name.split(" ")[0])}</span>`).join("")}</div>` : `<p class="sub m0">Aún nadie ha reservado.</p>`;

  // El aviso de pago sale en Hoy solo desde el día de pago (o si no hay pago); si no, solo en el Perfil
  function payDue() {
    if (isCoach()) return false;
    const m = ms(ME.id), pu = m && m.paid_until;
    return !pu || payDays() <= 2;
  }
  // Datos para transferencia (el coach los guarda en Pagos) + comprobante por WhatsApp
  const payCfg = () => { const s = D.settings || {}; return { bank: s.pay_bank || C.PAY_BANK || "", holder: s.pay_holder || C.PAY_HOLDER || "", clabe: String(s.pay_clabe || C.PAY_CLABE || "").replace(/\D/g, ""), price: +s.pay_price || +C.PAY_PRICE || 0 }; };
  // Días hasta el próximo pago (negativo = ya pasó). Aviso en rojo desde 2 días antes.
  const payDays = () => { const m = ms(ME.id), pu = m && m.paid_until; if (!pu) return -1; return Math.round((R.parse(R.nextPayDay(pu)) - R.parse(R.today())) / 864e5); };
  const paySoon = () => !isCoach() && payDays() <= 2;
  function payPopup() {
    if (!paySoon() || coachSide() || document.querySelector(".shareov")) return;
    const k = "5am-paypop", t = R.today(); try { if (localStorage.getItem(k) === t) return; localStorage.setItem(k, t); } catch (e) { return; }
    const m = ms(ME.id), pu = m && m.paid_until, n = payDays();
    const msg = !pu ? "Aún no hay pago registrado." : n > 0 ? `Tu pago vence ${n === 1 ? "mañana" : "en " + n + " días"}: <b>${R.fmtD(R.nextPayDay(pu))}</b>.` : n === 0 ? "<b>Hoy</b> toca renovar tu paquete." : `Tu paquete terminó el ${R.fmt(pu)}.`;
    const ov = document.createElement("div"); ov.className = "shareov"; ov.innerHTML = `<div class="sharebox"><h2 class="m0">💳 Recordatorio de pago</h2><p class="m0">${msg}</p><p class="sub m0">Paquete de ${R.PACK} clases. Paga por transferencia y manda tu comprobante a ${esc(C.COACH)}, o paga en efectivo en clase.</p>
      <button class="btn" data-pp="go">Ver datos de pago</button><button class="btn ghost" data-pp="close">Cerrar</button></div>`;
    ov.addEventListener("click", e => { const b = e.target.closest("[data-pp]"); if (!b && e.target !== ov) return; ov.remove(); if (b && b.dataset.pp === "go") { ui.side = "member"; ui.tab = "perfil"; ui.pf = "pagos"; render(); } });
    document.body.appendChild(ov);
  }
  const payColsOk = () => !C.SUPABASE_URL || !!(D.settings && "pay_clabe" in D.settings);
  const clabeFmt = c => c.replace(/^(\d{3})(\d{3})(\d{11})(\d)$/, "$1 $2 $3 $4");
  const waProof = () => `https://wa.me/${C.PHONE_WA}?text=${encodeURIComponent(`Hola ${C.COACH}, te mando el comprobante de mi transferencia del paquete de ${R.PACK} clases 🧾 ${ME.name || ""}`.trim())}`;
  function payInfo() {
    const p = payCfg(), cash = `<div class="cashline">💵 <b>Efectivo:</b> también puedes pagar en efectivo directo con ${esc(C.COACH)} en clase.</div>`;
    if (!p.clabe) return `<div class="payinfo">${cash}<a class="btn ghost" href="${waProof()}" target="_blank" rel="noopener">🧾 Mandar comprobante por WhatsApp</a></div>`;
    const row = (lbl, shown, val) => `<div class="cprow"><div class="grow"><div class="meta">${lbl}</div><b>${esc(shown)}</b></div><button class="btn ghost sm" data-act="copy" data-v="${esc(val)}">Copiar</button></div>`;
    const all = [`CLABE: ${p.clabe}`, p.bank && `Banco: ${p.bank}`, p.holder && `Titular: ${p.holder}`, `Monto: ${mx(isCoach() || planOf(ME.id) !== "basic" ? PLANS().all : PLANS().basic)} MXN`, `Concepto: ${C.CLUB} ${ME.name || ""}`.trim()].filter(Boolean).join("\n");
    return `<div class="payinfo"><p class="eyebrow m0">🏦 Transferencia · toca “Copiar” y pégalo en tu app del banco</p>
      <div class="clabe col">${row("CLABE", clabeFmt(p.clabe), p.clabe)}${p.holder ? row("Titular", p.holder, p.holder) : ""}${p.bank ? `<div class="cprow"><div class="grow"><div class="meta">Banco</div><b>${esc(p.bank)}</b></div></div>` : ""}${(() => { const pl = isCoach() ? "all" : planOf(ME.id), amt = pl === "basic" ? PLANS().basic : PLANS().all; return row("Monto (" + (pl === "basic" ? "Básico" : "Todo incluido") + ")", mx(amt) + " MXN", String(amt)); })()}</div>
      <button class="btn ghost" data-act="copy" data-v="${esc(all)}">📋 Copiar todos los datos</button>
      <a class="btn" href="${waProof()}" target="_blank" rel="noopener">🧾 Mandar comprobante por WhatsApp</a>
      <p class="sub m0">Manda la captura de tu transferencia. ${esc(C.COACH)} registra tu pago y la app se actualiza.</p>
      ${cash}</div>`;
  }
  function payBanner() {
    if (isCoach()) return "";
    const m = ms(ME.id), pu = m && m.paid_until, ps = R.payState(pu), ge = R.graceEnd(pu);
    if (!pu) return `<div class="paybar bad"><b>Aún no hay pago registrado</b><div class="pbs">Paga tu paquete de ${R.PACK} clases con ${esc(C.COACH)} (efectivo o transferencia) para poder reservar.</div></div>`;
    if (ps.k === "ok") return `<div class="paybar ok"><b>Estás al corriente</b> · próximo pago: ${R.fmtD(R.nextPayDay(pu))}<div class="pbs">Clases restantes: ${classesLeftOf(ME.id)}${planOf(ME.id) === "basic" ? " de " + BASIC_N : ""}. Si no alcanzas a pagar, tienes ${R.GRACE} clases de cortesía (hasta el ${R.fmtD(ge)}).</div></div>`;
    if (ps.k === "warn" && R.today() < R.nextPayDay(pu)) { const n = payDays();
      return `<div class="paybar warn"><b>Tu próximo pago es ${n === 1 ? "mañana" : "el " + R.fmtD(R.nextPayDay(pu))}</b> · ${R.fmtD(R.nextPayDay(pu))}<div class="pbs">Ya usaste tus ${R.PACK} clases. Renueva tu paquete con ${esc(C.COACH)} en efectivo o transferencia. Si no alcanzas, puedes seguir reservando hasta el ${R.fmtD(ge)}.</div></div>`; }
    if (ps.k === "warn" && R.today() === R.nextPayDay(pu)) return `<div class="paybar warn"><b>Hoy toca renovar tu paquete</b> · ${R.PACK} clases<div class="pbs">Paga con ${esc(C.COACH)} en efectivo o transferencia. Si hoy no alcanzas, puedes seguir reservando hasta el ${R.fmtD(ge)}.</div></div>`;
    if (ps.k === "warn") return `<div class="paybar warn"><b>Clases de cortesía</b> · tu paquete terminó el ${R.fmt(pu)}<div class="pbs">Puedes reservar hasta el ${R.fmtD(ge)}. Después ya no podrás reservar. Paga con ${esc(C.COACH)} para seguir.</div></div>`;
    return `<div class="paybar bad"><b>Reservas bloqueadas</b> · tu paquete terminó el ${R.fmt(pu)}<div class="pbs">Las ${R.GRACE} clases de cortesía ya pasaron. Paga con ${esc(C.COACH)} para volver a reservar.</div></div>`;
  }
  // Hacer el workout fuera (con video): no ocupa lugar en la clase
  const remoteOn = () => D.bookingsRemote !== false;
  // Plazo para mandar el video: hasta las 22:00 del día siguiente a la clase
  const vidDeadline = d => new Date(R.add(d, 1) + "T22:00:00-06:00");
  const vidDeadlineTxt = d => R.fmtD(R.add(d, 1)) + ", 22:00";
  const vidOpen = d => new Date() < vidDeadline(d);
  // Recordatorio para el coach: mandar video explicando el workout a quien lo hace fuera
  const VS_KEY = "5am-vid-sent";
  const vidSent = () => { try { return JSON.parse(localStorage.getItem(VS_KEY) || "[]"); } catch (e) { return []; } };
  const vidTodo = () => { const t = T(), s = vidSent(); return (D.bookings || []).filter(b => b.status === "remote" && b.checked_in == null && b.class_date >= t && !s.includes(b.class_date + "|" + b.user_id)).sort((a, b) => a.class_date.localeCompare(b.class_date)); };
  const waExplain = b => { const p = prof(b.user_id), w = wodOf(b.class_date), ph = String(p.phone || "").replace(/\D/g, "").slice(-10);
    let txt = `Hola ${first(b.user_id)} 👋 Aquí va el video con la explicación del workout del ${R.fmtD(b.class_date)} 💪`;
    if (w) { txt += `\n\n${w.title || "Workout"}`; if (w.note) txt += `\n🔥 Calentamiento: ${w.note.replace(/^calentamiento:?\s*/i, "")}`; if ((w.items || []).length) txt += "\n" + w.items.map(i => "• " + i.filter(Boolean).join(" – ")).join("\n"); }
    txt += `\n\nCuando lo hagas, mándame tu video hasta el ${vidDeadlineTxt(b.class_date)}.`;
    return ph ? `https://wa.me/52${ph}?text=${encodeURIComponent(txt)}` : `https://wa.me/?text=${encodeURIComponent(txt)}`; };
  const vidTodoCard = () => { const L = vidTodo(); if (!L.length) return "";
    return `<div class="card accent"><h2>📹 Video pendiente</h2><p class="sub m0">${L.length === 1 ? "Alguien hace" : L.length + " personas hacen"} el workout fuera. Grábales un video explicando el workout y mándaselo.</p>
    <ul class="plain">${L.map(b => `<li class="wrap rem">${av(b.user_id)}<div class="grow"><div class="name">${esc(nameOf(b.user_id))}</div><div class="meta">${R.fmtD(b.class_date)}${wodOf(b.class_date) ? "" : " · aún no guardas el entrenamiento"}</div></div>
      <div class="row"><a class="btn sm" href="${esc(waExplain(b))}" target="_blank" rel="noopener">WhatsApp</a><button class="btn ghost sm" data-act="vidSent" data-id="${b.user_id}" data-d="${b.class_date}">Ya lo mandé ✓</button></div></li>`).join("")}</ul></div>`; };
  const waVideo = d => `https://wa.me/${C.PHONE_WA}?text=${encodeURIComponent(`Hola ${C.COACH}, hice el workout del ${R.fmtD(d)} fuera de clase. Aquí va mi video 💪`)}`;
  // ----- Aplausos 🔥 en resultados -----
  const kudosOf = (d, owner) => (D.kudos || []).filter(k => k.class_date === d && k.owner === owner).map(k => k.user_id);
  const kudoBtn = x => { if (D.kudos === null) return ""; const ids = kudosOf(x.class_date, x.user_id), n = ids.length;
    if (x.user_id === ME.id) return n ? `<span class="kudo mine" title="${esc(ids.map(first).join(", "))}">🔥 ${n}</span>` : "";
    const on = ids.includes(ME.id); return `<button class="kudo" data-act="kudo" data-d="${x.class_date}" data-id="${x.user_id}" data-on="${on ? 0 : 1}" aria-pressed="${on}" aria-label="Aplaudir a ${esc(first(x.user_id))}">🔥 ${n || ""}</button>`; };
  const resList = (L) => `<ul class="plain">${L.map((x, i) => `<li><span class="rank-n">${i + 1}</span>${av(x.user_id)}<div class="grow"><div class="name">${esc(nameOf(x.user_id))}</div><div class="meta"><b>${esc(scoreText(x))}</b></div></div>${kudoBtn(x)}</li>`).join("") || '<li class="empty">Aún nadie registra.</li>'}</ul>`;
  const KS_KEY = "5am-kudo-seen";
  const kudoSeen = () => { try { return localStorage.getItem(KS_KEY) || ""; } catch (e) { return ""; } };
  const newKudos = () => (D.kudos || []).filter(k => k.owner === ME.id && k.user_id !== ME.id && (k.created_at || "") > kudoSeen());
  // ----- Benchmarks -----
  const BENCH_DAYS = 120;
  const bkey = w => String(w.title || "").trim().toLowerCase();
  function benchList() {
    const g = {};
    for (const w of D.wods) if (w.benchmark && bkey(w)) { const k = bkey(w); (g[k] = g[k] || []).push(w); }
    const t = T();
    return Object.values(g).map(L => { L.sort((a, b) => a.class_date.localeCompare(b.class_date)); const past = L.filter(w => w.class_date <= t), fut = L.filter(w => w.class_date > t);
      const key = bkey(L[0]), src = past[past.length - 1] || L[L.length - 1];
      if (D.bdone === null) { const last = past[past.length - 1]; return { key, w: src, last: last && last.class_date, next: fut[0] && fut[0].class_date, due: !!last && !fut.length && last.class_date <= R.add(t, -BENCH_DAYS), pending: null }; }
      const conf = D.bdone.filter(x => x.bkey === key).map(x => x.done_on).sort(), base = past[0] ? past[0].class_date : null;
      const last = [base, conf[conf.length - 1]].filter(Boolean).sort().pop() || null;
      const pend = past.filter(w => last && w.class_date > last).pop();
      return { key, w: src, last, next: fut[0] && fut[0].class_date, due: !!last && last <= R.add(t, -BENCH_DAYS), pending: pend ? pend.class_date : null }; })
      .sort((a, b) => (b.due - a.due) || String(a.last || "").localeCompare(String(b.last || "")));
  }
  const fy = d => R.fmt(d) + (d.slice(0, 4) !== T().slice(0, 4) ? " " + d.slice(0, 4) : "");
  const myBench = k => (D.myRes || []).filter(r => r.type !== "none" && wodOf(r.class_date) && wodOf(r.class_date).benchmark && r.type === wodOf(r.class_date).type && bkey(wodOf(r.class_date)) === k).sort((a, b) => a.class_date.localeCompare(b.class_date));
  const benchProg = (L, cur) => { if (!L.length) return ""; const best = L.slice().sort(scoreCmp)[0];
    return `<ul class="plain benchprog">${L.map(r => `<li${r.class_date === cur ? ' class="me"' : ""}><span class="grow">${fy(r.class_date)}</span><b>${esc(scoreText(r))}</b>${r === best && L.length > 1 ? " 🏆" : ""}</li>`).join("")}</ul>`; };
  const monthsAgo = d => Math.max(1, Math.round((R.parse(T()) - R.parse(d)) / (30.4 * 864e5)));
  // Mi resultado anterior en el mismo benchmark
  const prevBench = (w, d) => { if (!w || !w.benchmark) return null; const k = bkey(w);
    return (D.myRes || []).filter(r => r.class_date < d && r.type === w.type && wodOf(r.class_date) && bkey(wodOf(r.class_date)) === k).sort((a, b) => b.class_date.localeCompare(a.class_date))[0] || null; };
  // ----- Te extrañamos: 3 clases seguidas sin reservar (ni lugar ni video) -----
  const missDays = () => heldDays().filter(d => R.isPack(d) && d < T()).slice(-3);
  const isMissing = id => { const L = missDays(); if (L.length < 3) return false; const p = id === ME.id ? ME : prof(id);
    if (p.created_at && p.created_at.slice(0, 10) >= L[0]) return false;
    return !D.bookings.some(b => b.user_id === id && b.class_date >= L[0] && (b.status === "booked" || b.status === "remote" || b.status === "wait")); };
  const lastSeen = id => D.bookings.filter(b => b.user_id === id && b.checked_in === true).map(b => b.class_date).sort().pop() || null;
  const nextOpen = () => R.classDays(T(), R.add(T(), 14)).filter(R.isPack).find(R.canChange) || R.nextClass();
  const MISS_KEY = "5am-miss-sent";
  const missSent = () => { try { return JSON.parse(localStorage.getItem(MISS_KEY) || "{}"); } catch (e) { return {}; } };
  const waMiss = id => { const ph = String(prof(id).phone || "").replace(/\D/g, "").slice(-10), txt = `¡Hola ${first(id)}! 💛 Te extrañamos en el ${C.CLUB}. ¿Te apartas un lugar para el ${R.fmtD(nextOpen())}? Ya puedes reservar en la app 💪`;
    return ph ? `https://wa.me/52${ph}?text=${encodeURIComponent(txt)}` : `https://wa.me/?text=${encodeURIComponent(txt)}`; };
  // ----- Invitaciones: 1 clase gratis por mes para un amigo -----
  const invUsed = (id, ym) => (D.guests || []).filter(g => g.invited_by === id && g.class_date.slice(0, 7) === ym);
  const invUrl = () => location.origin + location.pathname + "?invita=" + encodeURIComponent((nickOf(ME.id) || (ME.name || "").split(" ")[0] || "").trim());
  const invText = () => `¡Hola! 🌅 Te invito a una clase gratis en el ${C.CLUB}: entrenamiento funcional lunes, miércoles y viernes a las 5:30 am. Aquí ves todo y pides tu lugar con ${C.COACH}: ${invUrl()}`;
  const isBasic = () => !isCoach() && planOf(ME.id) === "basic";
  const waExtra = what => `https://wa.me/${C.PHONE_WA}?text=${encodeURIComponent(`Hola ${C.COACH}, tengo el plan Básico y me gustaría ${what}. Te pago los ${mx(PLANS().pilates)} 🙌 ${ME.name || ""}`.trim())}`;
  const extraBox = (title, what, sm) => `<div class="extrabox"><p class="m0"><b>${title}</b> no está incluido en tu plan Básico. Si quieres participar, son <b>${mx(PLANS().pilates)}</b> y se lo pides a ${esc(C.COACH)}.</p><a class="btn ghost${sm || ""}" href="${esc(waExtra(what))}" target="_blank" rel="noopener">Pedir a ${esc(C.COACH)} por WhatsApp</a></div>`;
  function bookBtn(d, small) {
    const r = bk(d), inL = r.list.includes(ME.id), inW = r.wait.includes(ME.id), inR = (r.remote || []).includes(ME.id), full = r.n >= R.CUPO, ok = R.canChange(d);
    const m = ms(ME.id), payOk = isCoach() || (m && R.canBookDay(m.paid_until, d)), sm = small ? " sm" : "", remOk = remoteOn() && d >= T() && payOk && (isCoach() || planOf(ME.id) !== "basic" || R.remoteOnly(d));
    const vidReq = !inR && isBasic() && remoteOn() && d >= T() && payOk && !R.isYoga(d);
    const fuera = remOk ? `<button class="btn ghost${sm}" data-act="bookRemote" data-d="${d}">📹 Lo hago fuera</button>` : vidReq ? `<a class="btn ghost${sm}" href="${esc(waExtra("hacer el workout del " + R.fmtD(d) + " fuera con video"))}" target="_blank" rel="noopener" title="No incluido en tu plan Básico">📹 Video +${mx(PLANS().pilates)}</a>` : "";
    const two = (a, b) => b ? `<div class="bkwrap">${a}${b}</div>` : a;
    if (inR) { const row = D.bookings.find(b => b.class_date === d && b.user_id === ME.id) || {};
      return row.checked_in === true ? `<span class="pill ok">📹 Workout registrado</span>` : two(`<a class="btn${sm}" href="${waVideo(d)}" target="_blank" rel="noopener">📹 Mandar video a ${esc(C.COACH)}</a>`, `<button class="btn ghost${sm}" data-act="cancel" data-d="${d}">Cancelar</button>`); }
    if (inL) return two(`<button class="btn ghost${sm}" data-act="cancel" data-d="${d}" ${ok ? "" : "disabled"}>${ok ? "Cancelar reserva" : "Ya no se puede cancelar"}</button>`, remOk ? fuera : "");
    if (inW) return two(`<button class="btn ghost${sm}" data-act="cancel" data-d="${d}">Salir de espera (#${r.wait.indexOf(ME.id) + 1})</button>`, fuera);
    if (!payOk) return `<button class="btn ghost${sm}" disabled>Requiere pago</button>`;
    if (R.remoteOnly(d)) return fuera || `<button class="btn ghost${sm}" disabled>Solo fuera (video)</button>`;
    if (isBasic() && R.isYoga(d)) return extraBox("🧘 " + R.clsName(d), "ir a " + R.clsName(d).toLowerCase() + " el " + R.fmtD(d), sm);
    if (!isCoach() && basicFull(ME.id, d)) return `<button class="btn ghost${sm}" disabled>Ya usaste tus ${BASIC_N} clases</button>`;
    if (!ok) return fuera || `<button class="btn ghost${sm}" disabled>Reservas cerradas</button>`;
    if (full) return two(`<button class="btn ghost${sm}" data-act="book" data-d="${d}">Lista de espera</button>`, fuera);
    return two(`<button class="btn${sm}" data-act="book" data-d="${d}">Reservar</button>`, fuera);
  }

  // =====================================================================
  //  Vistas de miembro
  // =====================================================================
  const M = {};

  // ----- Cumpleaños de hoy: felicitación para el festejado y aviso para los demás -----
  const isToday = (t, m, d) => +t.slice(5, 7) === +m && +t.slice(8, 10) === +d;
  function bdayCards(t) {
    const mine = D.myBd && D.myBd.bday && isToday(t, D.myBd.bday.slice(5, 7), D.myBd.bday.slice(8, 10));
    const others = (D.clubBd || []).filter(b => b.user_id !== ME.id && isToday(t, b.month, b.day) && D.profiles.some(p => p.id === b.user_id && ["member", "coach"].includes(p.role)));
    const nm = esc(nickOf(ME.id) || (ME.name || "").split(" ")[0]);
    return (mine ? `<div class="card bday"><div class="confetti" aria-hidden="true">${["🎉", "🎂", "🎈", "✨", "🎊", "🥳", "🎉", "🎈"].map((e, i) => `<span style="left:${6 + i * 12}%;animation-delay:${(i % 4) * .45}s">${e}</span>`).join("")}</div>
      <h2>🎂 ¡Feliz cumpleaños, ${nm}!</h2><p class="m0">Todo el ${esc(C.CLUB)} te desea un día increíble. Gracias por madrugar con nosotros 🌅💪</p><p class="sub m0">— ${esc(C.COACH)} y todo el club</p></div>` : "")
      + others.map(b => `<div class="card bdayo"><div class="row">${av(b.user_id)}<div class="grow"><h2 class="m0">🎂 Hoy cumple ${esc(nameOf(b.user_id))}</h2><p class="sub m0">¡Mándale una felicitación!</p></div></div>
        <button class="btn" data-act="bdWish" data-id="${b.user_id}">🎉 Felicitar en el muro</button></div>`).join("");
  }
  // =====================================================================
  //  Carta responsiva y declaración de salud
  // =====================================================================
  const CA = () => window.CARTA || null;
  const waiverOf = id => (D.waivers || []).filter(w => w.user_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
  const waiverUntil = w => R.add(R.iso(new Date(w.created_at)), 365);
  const waiverOk = id => { const w = waiverOf(id), c = CA(); return !!w && !!c && w.version === c.VERSION && waiverUntil(w) > T(); };
  const WV_KEY = "5am-wv-seen";
  const wvSeen = () => { try { return localStorage.getItem(WV_KEY) || ""; } catch (e) { return ""; } };
  const newWaivers = () => !isCoach() || !D || !D.waivers ? [] : D.waivers.filter(w => w.created_at > wvSeen() && prof(w.user_id).role === "member");
  const fmtTs = ts => { const x = new Date(ts); return R.fmtD(R.iso(x)) + " " + String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); };
  const privLines = () => `<p class="m0"><b>Responsable:</b> Emilio Campos Carrazana, ${esc(C.CLUB)}.</p>
    <p class="m0"><b>Domicilio:</b> ${esc(privDom())}.</p>
    <p class="m0"><b>Contacto para privacidad y derechos ARCO:</b> ${esc(privCon())}.</p>
    <p class="m0"><b>Aviso de privacidad integral disponible en:</b> esta app, Perfil → Aviso de privacidad. <button type="button" class="linkbtn noprint" data-act="aviso">Leer aviso</button></p>`;
  const legal = (t, ps) => `<div class="legal"><h3>${esc(t)}</h3>${ps.map(p => `<p class="m0">${esc(p)}</p>`).join("")}</div>`;
  const privDom = () => C.PRIV_DOMICILIO || "Privada San Esteban 5B, Las Cañadas, C.P. 45133, Zapopan, Jalisco", privCon = () => C.PRIV_CONTACTO || ("WhatsApp " + (C.PHONE || ""));
  function avisoView() {
    const a = window.AVISO; if (!a) return `<button class="btn ghost sm" data-act="avisoClose">← Volver</button>`;
    const fill = t => t.replace(/\{DOM\}/g, privDom()).replace(/\{CONTACTO\}/g, privCon()).replace(/\{CLUB\}/g, C.CLUB);
    return `<div class="row between noprint"><button class="btn ghost sm" data-act="avisoClose">← Volver</button><button class="btn ghost sm" data-act="cartaPrint">🖨️ Imprimir</button></div>
    <div class="card cartadoc"><h1>🔒 ${esc(a.TITLE)}</h1><p class="sub m0">${esc(C.CLUB)} · Última actualización: ${esc(a.UPDATED)}</p>
      ${a.SECTIONS.map(([t, ps]) => `<div class="legal"><h3>${esc(t)}</h3>${ps.map(x => `<p class="m0">${esc(fill(x))}</p>`).join("")}</div>`).join("")}</div>`;
  }
  function cartaForm() {
    const c = CA(), em = emOf(ME.id) || {}, bd = D.myBd && D.myBd.bday || "";
    const yn = i => `<div class="qrow"><span class="grow">${i + 1}. ${esc(c.QUESTIONS[i])}</span><span class="yn"><label><input type="radio" name="q${i}" value="1" required> Sí</label><label><input type="radio" name="q${i}" value="0"> No</label></span></div>`;
    return `<div><h1>📝 ${esc(c.TITLE)}</h1><p class="sub">${esc(c.SUB)}</p></div>
    <form id="cartaForm" class="col" data-draft="carta">
      <div class="card"><p class="m0">${esc(c.INTRO)}</p></div>
      <div class="card"><h2>1. Datos del participante</h2>
        <label>Nombre completo<input id="cfN" required maxlength="80" value="${esc(ME.name || "")}"></label>
        <label>Fecha de nacimiento<input id="cfB" type="date" required value="${esc(bd)}" max="${T()}"></label>
        <label>Teléfono<input id="cfT" required maxlength="20" inputmode="tel" value="${esc(ME.phone || "")}"></label>
        <label>Correo electrónico<input id="cfE" type="email" maxlength="80" value="${esc((SES && SES.email && !/@demo$/.test(SES.email)) ? SES.email : "")}"></label>
        <label>Contacto de emergencia / parentesco<input id="cfC" required maxlength="80" placeholder="ej. María López (mamá)" value="${esc(em.name || "")}"></label>
        <label>Teléfono de emergencia<input id="cfCT" required maxlength="20" inputmode="tel" value="${esc(em.phone || "")}"></label>
        <label>Alergias, condiciones médicas y medicamentos<textarea id="cfA" rows="2" maxlength="400" placeholder="Si no tienes, escribe “Ninguna”" required></textarea></label>
        <label>Seguro médico (opcional)<input id="cfS" maxlength="80"></label></div>
      <div class="card"><h2>2. Declaración de salud</h2><p class="m0">${esc(c.HEALTH_INTRO)}</p>${c.QUESTIONS.map((_, i) => yn(i)).join("")}
        <p class="sub m0">${esc(c.HEALTH_NOTE)}</p>
        <label>Observaciones (obligatorio si respondiste «Sí»)<textarea id="cfO" rows="2" maxlength="600"></textarea></label></div>
      <div class="card">${c.SECTIONS.map(([t, ps]) => legal(t, ps)).join("")}</div>
      <div class="card"><h2>${esc(c.PRIVACY_TITLE)}</h2>${privLines()}<p class="m0">${esc(c.PRIVACY)}</p>
        <label class="chk"><input type="checkbox" id="cfP" required> ${esc(c.PRIVACY_OK)}</label></div>
      <div class="card"><h2>${esc(c.IMAGE_TITLE)}</h2>
        <div class="yn col"><label><input type="radio" name="img" value="1" required> <b>Autorizo</b></label><label><input type="radio" name="img" value="0"> <b>No autorizo</b></label></div>
        <p class="sub m0">${esc(c.IMAGE)}</p></div>
      <div class="card"><h2>${esc(c.MINOR_TITLE)}</h2><p class="sub m0">${esc(c.MINOR)}</p>
        <label class="chk"><input type="checkbox" id="cfMin"> El participante es menor de 18 años (firma su madre, padre o tutor)</label>
        <label>Nombre de madre, padre o tutor<input id="cfTN" maxlength="80"></label>
        <label>Parentesco / documento de representación<input id="cfTP" maxlength="80"></label></div>
      <div class="card">${legal(c.LAW_TITLE, [c.LAW])}${legal(c.FINAL_TITLE, [c.FINAL])}
        <label>Lugar<input id="cfL" required maxlength="60" value="Zapopan, Jalisco"></label>
        <p class="m0"><b>Fecha:</b> ${R.fmtD(T())} ${T().slice(0, 4)}</p>
        <div class="sigbox"><p class="m0"><b>Firma</b> del participante (o de su tutor si es menor) · firma con el dedo</p><canvas id="sigPad" width="900" height="300" aria-label="Espacio para firmar"></canvas><button type="button" class="btn ghost sm" data-act="sigClear">Borrar firma</button></div>
        <label class="chk"><input type="checkbox" id="cfF" required> He leído y comprendido íntegramente esta carta y la firmo libremente.</label>
        <div id="cartaChk" class="cartachk" aria-live="polite"></div>
        <button class="btn go" id="cartaSend" type="submit">✍️ Firmar y enviar a ${esc(C.COACH)}</button>
        <p class="sub m0">Al enviarla se guarda con fecha y hora. ${esc(C.COACH)} recibe la confirmación y tú puedes ver o imprimir tu copia cuando quieras.</p></div>
    </form>`;
  }
  function cartaDoc(w) {
    const c = CA() || {}, d = w.data || {}, Q = c.QUESTIONS || [], ans = d.answers || [];
    const row = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v || "—")}</td></tr>`;
    return `<div class="row between noprint"><button class="btn ghost sm" data-act="cartaClose">← Volver</button><button class="btn sm" data-act="cartaPrint">🖨️ Imprimir / guardar PDF</button></div>
    <div class="card cartadoc"><h1>${esc(c.TITLE || "Carta responsiva")}</h1><p class="sub m0">${esc(c.SUB || "")}</p>
      <p class="m0"><b>Firmada el ${fmtTs(w.created_at)}</b> · versión ${esc(w.version)} · vigente hasta el ${R.fmtD(waiverUntil(w))} ${waiverUntil(w).slice(0, 4)}</p>
      ${w.has_yes ? `<p class="warnbox m0">⚠️ Respondió «Sí» en la declaración de salud. Revisa las observaciones.</p>` : ""}
      <h2>1. Datos del participante</h2><table class="kv">${row("Nombre completo", d.name)}${row("Fecha de nacimiento", d.birth)}${row("Teléfono", d.phone)}${row("Correo", d.email)}${row("Contacto de emergencia", d.em_contact)}${row("Teléfono de emergencia", d.em_phone)}${row("Alergias, condiciones y medicamentos", d.allergies)}${row("Seguro médico", d.insurance)}</table>
      <h2>2. Declaración de salud</h2><ul class="plain qa">${Q.map((q, i) => `<li><span class="grow">${i + 1}. ${esc(q)}</span><b class="${ans[i] ? "yes" : ""}">${ans[i] ? "Sí" : "No"}</b></li>`).join("")}</ul>
      <p class="m0"><b>Observaciones:</b> ${esc(d.obs || "—")}</p>
      <div class="legaltext">${(c.SECTIONS || []).map(([t, ps]) => legal(t, ps)).join("")}</div>
      <h2>${esc(c.PRIVACY_TITLE || "9.")}</h2>${privLines()}<p class="m0">✅ ${esc(c.PRIVACY_OK || "")}</p>
      <h2>${esc(c.IMAGE_TITLE || "10.")}</h2><p class="m0">${w.image_ok ? "✅ <b>Autorizo</b>" : "❌ <b>No autorizo</b>"} ${esc(c.IMAGE || "")}</p>
      <h2>${esc(c.MINOR_TITLE || "11.")}</h2><p class="m0">${d.minor ? `Participante menor de edad. Firma: <b>${esc(d.tutor_name)}</b> (${esc(d.tutor_rel)}).` : "No aplica (participante mayor de edad)."}</p>
      <div class="legaltext">${legal(c.LAW_TITLE || "12.", [c.LAW || ""])}${legal(c.FINAL_TITLE || "13.", [c.FINAL || ""])}</div>
      <div class="sigshow"><img src="${esc(w.signature || "")}" alt="Firma"><p class="m0"><b>${esc(w.signed_name)}</b>${d.minor ? " (madre, padre o tutor)" : ""} · ${esc(d.place || "")} · ${fmtTs(w.created_at)}</p></div></div>`;
  }
  function cartaCheck() {
    const f = document.getElementById("cartaForm"), box = document.getElementById("cartaChk"); if (!f || !box) return;
    const c = CA(), q = n => f.querySelector(`input[name="${n}"]:checked`), v = id => { const e = document.getElementById(id); return e ? e.value.trim() : ""; }, ck = id => { const e = document.getElementById(id); return !!(e && e.checked); };
    const qs = c.QUESTIONS.map((_, i) => q("q" + i)), open = qs.filter(x => !x).length, yes = qs.some(x => x && x.value === "1"), sig = document.getElementById("sigPad");
    const miss = [];
    if (!v("cfN") || !v("cfB") || !v("cfT") || !v("cfC") || !v("cfCT")) miss.push("tus datos y contacto de emergencia");
    if (!v("cfA")) miss.push("alergias (escribe «Ninguna» si no tienes)");
    if (open) miss.push(open === 1 ? "1 pregunta de salud" : open + " preguntas de salud");
    if (yes && !v("cfO")) miss.push("explicar tus «Sí» en Observaciones");
    if (!ck("cfP")) miss.push("aceptar el aviso de privacidad");
    if (!q("img")) miss.push("autorizar o no las fotos/videos");
    if (ck("cfMin") && (!v("cfTN") || !v("cfTP"))) miss.push("nombre y parentesco del tutor");
    if (!sig || !sig.dataset.ink) miss.push("tu firma");
    if (!ck("cfF")) miss.push("la última casilla («He leído…»)");
    if (!miss.length && !f.checkValidity()) { const bad = f.querySelector(":invalid"), l = bad && bad.closest("label"); miss.push(l ? "«" + l.textContent.trim().slice(0, 40) + "»" : "un campo obligatorio"); }
    const ok = !miss.length, b = document.getElementById("cartaSend");
    box.className = "cartachk " + (ok ? "ready" : "todo");
    box.innerHTML = ok ? "✅ <b>¡Todo listo!</b> Toca el botón verde para firmar y enviar tu carta." : `<b>Te falta:</b> ${miss.map(esc).join(" · ")}`;
    if (b) { b.classList.toggle("ready", ok); b.textContent = ok ? "✅ Listo · Firmar y enviar a " + C.COACH : "✍️ Firmar y enviar a " + C.COACH; }
  }
  M.carta = () => {
    if (ui.cartaDone && waiverOf(ME.id)) { const w = waiverOf(ME.id);
      return `<div class="card cartadone"><div class="bigcheck" aria-hidden="true">✓</div><h1>¡Listo, ${esc(nickOf(ME.id) || (prof(ME.id).name || "").split(" ")[0])}!</h1>
        <p class="m0">Tu carta responsiva quedó <b>firmada, enviada y guardada</b> el ${fmtTs(w.created_at)}.</p>
        <p class="m0">${esc(C.COACH)} ya la recibió. Es válida hasta el ${R.fmtD(waiverUntil(w))} ${waiverUntil(w).slice(0, 4)}.</p>
        <div class="row wrap"><button class="btn" data-act="cartaDoneHoy">Ir a Hoy</button><button class="btn ghost" data-act="cartaView" data-id="${w.id}">Ver mi copia</button></div></div>`; }
    if (D.waivers === null || !CA()) return `<div class="card"><h2>📝 Carta responsiva</h2><p class="sub m0">Pronto podrás llenarla aquí. (Falta ejecutar 24_carta_responsiva.sql en Supabase.)</p></div>`;
    const w = waiverOf(ME.id);
    if (!w || ui.cartaNew || !waiverOk(ME.id)) return (w && !waiverOk(ME.id) ? `<div class="card accent"><p class="m0">Tu carta anterior ${w.version !== CA().VERSION ? "es de una versión anterior" : "venció el " + R.fmtD(waiverUntil(w))}. Por favor fírmala de nuevo.</p></div>` : "") + cartaForm();
    return `<div><h1>📝 Carta responsiva</h1></div><div class="card"><p class="m0">✅ <b>Firmada el ${fmtTs(w.created_at)}</b> · vigente hasta el ${R.fmtD(waiverUntil(w))} ${waiverUntil(w).slice(0, 4)}</p>
      <div class="row wrap"><button class="btn" data-act="cartaView" data-id="${w.id}">Ver mi carta</button><button class="btn ghost" data-act="cartaNew">Actualizar (cambió mi salud)</button></div>
      <p class="sub m0">Si cambia tu estado de salud, actualízala antes de tu siguiente clase.</p></div>`;
  };
  function initSig() {
    const c = document.getElementById("sigPad"); if (!c || c.dataset.init) return; c.dataset.init = "1";
    const g = c.getContext("2d"); const clear = () => { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); c.dataset.ink = ""; };
    clear(); c._clear = clear; g.lineWidth = 4; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#111";
    let on = false; const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener("pointerdown", e => { on = true; c.setPointerCapture(e.pointerId); const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + .1, y + .1); g.stroke(); c.dataset.ink = "1"; e.preventDefault(); });
    c.addEventListener("pointermove", e => { if (!on) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); e.preventDefault(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(ev => c.addEventListener(ev, () => { on = false; cartaCheck(); }));
    const f = document.getElementById("cartaForm"); if (f) { f.addEventListener("input", cartaCheck); f.addEventListener("change", cartaCheck); setTimeout(cartaCheck, 0); }
  }
  M.hoy = () => {
    const t = T(), tm = R.nextClass(), r = bk(tm), inL = r.list.includes(ME.id), inW = r.wait.includes(ME.id);
    const wd = R.isClass(t) && wodOf(t) ? t : tm, w = wodOf(wd), st = streakOf(ME.id), gm = clubMonth(), goal = (D.settings && D.settings.goal) || 120;
    const now = new Date(), afterStart = now.getHours() > 5 || (now.getHours() === 5 && now.getMinutes() >= 30);
    const wt = wodOf(t), showRes = R.isClass(t) && afterStart && wt && wt.type !== "none";
    const mine = D.results.find(x => x.user_id === ME.id && x.class_date === t);
    const best = D.results.filter(x => x.class_date === t && x.shared && x.type === (wt && wt.type)).sort(scoreCmp).slice(0, 20);
    const pb = showRes ? prevBench(wt, t) : null;
    const ldR = showRes ? null : D.results.filter(x => x.class_date < t && x.class_date >= R.add(t, -2) && x.shared).map(x => x.class_date).sort().pop();
    const ldW = ldR && wodOf(ldR), ldL = ldR ? D.results.filter(x => x.class_date === ldR && x.shared && x.type === (ldW ? ldW.type : x.type)).sort(scoreCmp).slice(0, 20) : [];
    const myK = mine ? kudosOf(t, ME.id) : [], nk = newKudos();
    const wk = myCheckins().filter(d => d >= R.weekStart(t)).length;
    return `<div><p class="eyebrow">${R.DOW[R.parse(t).getDay()]} ${R.fmt(t)}</p><h1>Buenos días, ${esc(nickOf(ME.id) || (ME.name || "").split(" ")[0])}</h1></div>
    ${bdayCards(t)}
    ${!coachSide() && D.waivers !== null && CA() && !waiverOk(ME.id) ? `<div class="card accent"><h2>📝 Firma tu carta responsiva</h2><p class="m0">${waiverOf(ME.id) ? "Tu carta responsiva venció o cambió: por favor fírmala de nuevo." : "Antes de entrenar necesitamos tu declaración de salud y carta responsiva. Toma unos 3 minutos y la firmas aquí mismo con el dedo."}</p><button class="btn" data-act="goCarta">📝 Llenar y firmar</button></div>` : ""}
    ${(() => { const N = newPosts(); if (!N.length) return ""; const c = N.filter(p => prof(p.user_id).role === "coach").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
      if (c) return `<div class="card accent tap" data-act="goFeed"><h2>📢 ${esc(nameOf(c.user_id))} publicó en el muro</h2><p class="m0 clamp3">${esc(c.text || "📷 Foto")}</p><div class="row between"><span class="meta">${R.ago(c.created_at)}${N.length > 1 ? " · " + plural(N.length, "publicación nueva", "publicaciones nuevas") : ""}</span><button class="btn sm" data-act="goFeed">Ver en el muro</button></div></div>`;
      return `<div class="card tap" data-act="goFeed"><div class="row between"><span>💬 ${plural(N.length, "publicación nueva", "publicaciones nuevas")} en el muro</span><button class="btn ghost sm" data-act="goFeed">Ver</button></div></div>`; })()}
    ${(() => { const F = window.FRASES || []; if (!F.length) return ""; const n = Math.round((R.parse(t) - R.parse("2026-01-01")) / 864e5); return `<div class="frase"><span class="eyebrow">Frase del día</span><p class="m0">“${esc(F[((n % F.length) + F.length) % F.length])}”</p></div>`; })()}
    ${!isCoach() && isMissing(ME.id) ? (() => { const nx = nextOpen(); return `<div class="card miss"><h2>💛 ¡Te extrañamos, ${esc(nickOf(ME.id) || (ME.name || "").split(" ")[0])}!</h2><p class="m0">Hace más de una semana que no te vemos en clase. Reserva tu próxima clase hoy y vuelve a empezar tu racha 🔥</p><p class="eyebrow m0">${R.clsName(nx)} · ${R.fmtD(nx)} · ${R.HOURS}</p>${bookBtn(nx)}</div>`; })() : ""}
    ${nk.length ? `<div class="card accent"><h2>🔥 ${esc(nk.map(k => first(k.user_id)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3).join(", "))}${nk.length > 3 ? " y más" : ""} ${nk.length === 1 ? "aplaudió" : "aplaudieron"} tu resultado</h2><p class="sub m0">¡Sigue así! Tus compañeros ven tu esfuerzo.</p><button class="btn ghost sm" data-act="kudoSeen">¡Gracias! 💪</button></div>` : ""}
    ${payDue() ? payBanner() + payInfo() : ""}
    ${D.mine.filter(b => b.status === "remote" && b.checked_in == null && b.class_date <= t && b.class_date !== tm && vidOpen(b.class_date)).map(b => `<div class="card accent"><h2>📹 Manda tu video</h2><p class="sub m0">Hiciste el workout del ${R.fmtD(b.class_date)} fuera. Mándale tu video a ${esc(C.COACH)} para que cuente: mismos puntos y tu racha sigue.</p><p class="deadline m0">⏰ Tienes hasta el <b>${vidDeadlineTxt(b.class_date)}</b>.</p><a class="btn" href="${waVideo(b.class_date)}" target="_blank" rel="noopener">📹 Mandar video a ${esc(C.COACH)}</a></div>`).join("")}
    <div class="card welcome"><h2>¡Qué gusto que estés aquí! 🌅</h2><p class="m0">Esta es la app de nuestra comunidad: reserva tu clase, mira el entrenamiento del día, sigue tu racha y entérate de los eventos. ¡Nos vemos en clase!</p></div>
    ${(() => { const L = unreadIn(ME.id); return L.length ? `<div class="card accent"><h2>💬 ${L.length > 1 ? L.length + " mensajes nuevos" : "Mensaje nuevo"} de ${esc(C.COACH)}</h2><p class="m0">${esc(L[L.length - 1].body.slice(0, 140))}${L[L.length - 1].body.length > 140 ? "…" : ""}</p><button class="btn" data-act="goChat">Ver y responder</button></div>` : ""; })()}
    ${(() => { if (isCoach()) return ""; const needEm = D.emergency && !emOf(ME.id), needBd = !D.myBd;
      if (!needEm && !needBd) return "";
      const what = [needBd ? "tu cumpleaños" : "", needEm ? "tu contacto de emergencia" : ""].filter(Boolean).join(" y ");
      return `<div class="card accent"><h2>Completa tu perfil</h2><p class="sub m0">Agrega ${what}. ${needBd ? esc(C.COACH) + " quiere felicitarte en tu día. " : ""}${needEm ? "Así sabemos a quién llamar si te pasa algo en clase. " : ""}Solo lo ve ${esc(C.COACH)}.</p><button class="btn" data-act="${needBd ? "goBd" : "goEm"}">Completar ahora</button></div>`; })()}
    <div class="card"><div class="row between"><div><p class="eyebrow">Próxima clase · ${R.fmtD(tm)} · ${R.HOURS}</p><h2>${R.clsName(tm)} · ${inL ? "tienes lugar" : inW ? "estás en espera" : (r.remote || []).includes(ME.id) ? "lo haces fuera 📹" : "no has reservado"}</h2></div><span class="pill ${inL ? "ok" : inW ? "warn" : "mute"}">${r.n}/${R.CUPO}</span></div>
      ${coachLine(tm)}${placeLine(tm)}
      <p class="eyebrow m0">Quién viene</p>${whoHTML(r.list, r.guests)}
      ${(r.remote || []).includes(ME.id) ? `<p class="sub m0">Haz el workout donde estés y mándale tu video a ${esc(C.COACH)} por WhatsApp. Cuando lo vea, cuenta como si hubieras venido: mismos puntos y tu racha sigue. No ocupas lugar en la clase.</p><p class="deadline m0">⏰ Tienes hasta el <b>${vidDeadlineTxt(tm)}</b> para mandar tu video.</p>` : ""}
      ${bookBtn(tm)}</div>
    ${D.events.filter(e => e.date >= t && e.date <= R.add(t, 14)).slice(0, 2).map(e => { const going = e.going.includes(ME.id);
      return `<div class="card"><div class="row between"><div><p class="eyebrow">⭐ Evento · ${e.date === t ? "Hoy" : R.fmtD(e.date)}${e.time ? " · " + esc(e.time) + " h" : ""}</p><h2>${esc(e.title)}</h2></div>${going ? '<span class="pill ok">Participas</span>' : ""}</div>
      ${e.place ? `<p class="placeby m0">📍 <b>${esc(e.place)}</b></p>` : ""}
      <div class="row"><button class="btn ${going ? "ghost" : ""} sm" data-act="evGo" data-id="${e.id}" data-on="${going ? 0 : 1}">${going ? "✓ Participas · Cancelar" : "Participar"}</button><button class="btn ghost sm" data-tab="eventos">Ver detalles</button></div></div>`; }).join("")}
    <div class="card"><div class="row between"><div><p class="eyebrow">${wd === t ? "Entrenamiento de hoy" : "Entrenamiento · " + R.fmtD(wd)}</p><h2>${esc(w && w.title || "Pronto se publica el entrenamiento")}</h2></div>${w && w.benchmark ? '<span class="pill acc">⭐ Benchmark</span>' : ""}</div>${coachOf(wd) && wd !== tm ? coachLine(wd) : ""}
      ${w ? `${wodBody(w)}${scoreHint(w)}` : ""}</div>
    ${showRes ? `<div class="card"><h2>${mine ? "Tu resultado de hoy" : "Registra lo que hiciste"}</h2>
      ${pb ? `<p class="bench m0">⭐ Benchmark · tu última vez (${R.fmtD(pb.class_date)}): <b>${esc(scoreText(pb))}</b>${mine ? (scoreCmp(mine, pb) < 0 ? " · 🎉 <b>¡Nuevo récord personal!</b>" : scoreCmp(mine, pb) === 0 ? " · ¡Igualaste tu marca!" : " · ¡La próxima la superas!") : " · ¡a superarla!"}</p>` : ""}
      ${mine ? `<span class="big">${esc(scoreText(mine))}</span><p class="sub">Tu calificación: ${stars(mine.stars)} · +5 puntos</p>${myK.length ? `<p class="m0">🔥 ${esc(myK.map(first).join(", "))} ${myK.length === 1 ? "te aplaudió" : "te aplaudieron"}</p>` : ""}<button class="btn ghost" data-act="resDel" data-d="${t}">Corregir resultado</button>`
      : `<form id="resForm" class="grid2" data-type="${esc(wt.type)}">${resFields(wt.type, wt.cap, wt.score_label)}
        <div class="full"><div class="meta">¿Qué tal estuvo el workout? (1–5 estrellas)</div><input type="hidden" id="fE" value="0"><div class="starpick">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-act="star" data-v="${n}" aria-label="${n} estrellas">☆</button>`).join("")}</div></div>
        <label class="full">Compartir<select id="fShare"><option value="1">Con el club</option><option value="0">Solo para mí</option></select></label>
        <button class="btn full" type="submit">Guardar resultado · +5 pts</button></form>`}</div>
      <div class="card"><div class="row between"><h2>Resultados de hoy</h2><span class="meta">${best.length}</span></div>
      ${resList(best)}${best.length && D.kudos !== null ? '<p class="sub m0">Toca 🔥 para aplaudir a tus compañeros.</p>' : ""}</div>` : ldL.length ? `<div class="card"><div class="row between"><h2>🔥 Aplaude a tus compañeros</h2><span class="meta">${R.fmtD(ldR)}</span></div><p class="sub m0">${esc((ldW && ldW.title) || R.clsName(ldR))}</p>${resList(ldL)}</div>` : ""}
    ${R.isClass(t) && afterStart ? watchCard(t) : (() => { const ld = D.wods.map(x => x.class_date).filter(x => x < t && x >= R.add(t, -4) && (myCheckins().includes(x) || D.mine.some(b => b.class_date === x && (b.status === "booked" || b.status === "remote") && b.checked_in !== false))).sort().pop();
      return ld ? `<div class="card"><h2>📸 Comparte tu último workout</h2><p class="sub m0">${R.fmtD(ld)} · ${esc((wodOf(ld) || {}).title || R.clsName(ld))}. Crea la imagen para tu historia de Instagram.</p><button class="btn insta" data-act="share" data-d="${ld}">📸 Compartir en Instagram</button>${D.watch !== null ? `<button class="btn ghost" data-act="wsHist" data-d="${ld}">⌚ ${watchOf(ld) ? "Ver" : "Agregar"} datos del reloj</button>` : ""}</div>` : ""; })()}
    <div class="card"><p class="eyebrow">Tu racha</p>
      <div class="kpis"><div class="kpi"><p class="eyebrow">Seguidas</p><span class="big">${st.n} 🔥</span><span class="meta">clases sin faltar</span></div><div class="kpi"><p class="eyebrow">Esta semana</p><span class="big">${wk}</span><span class="meta">clases</span></div></div>
      <p class="sub m0">${st.next ? "Tu próxima clase vale <b>+" + (10 + st.next) + " puntos</b> (+" + st.next + " por racha)." + (st.nextAt ? " Desde la " + st.nextAt + "ª seguida: +" + st.nextBonus + " extra." : " ¡Racha al máximo!") : "Desde tu " + st.nextAt + "ª clase seguida ganas +" + st.nextBonus + " puntos extra por clase."} Si faltas, empieza de cero.</p></div>
    <div class="card"><div class="row between"><h2>Meta del club</h2><span class="meta">${gm} / ${goal} clases</span></div><div class="bar"><i style="width:${Math.min(100, gm / goal * 100)}%"></i></div>
      <p class="sub m0">${gm >= goal ? "¡Meta lograda! Entre todos lo hicimos." : "Faltan " + (goal - gm) + " asistencias este mes entre todos."}</p></div>`;
  };

  M.agenda = () => {
    const t = T(), days = R.classDays(R.nextClass(), R.add(t, isCoach() ? 31 : 14)), m = ms(ME.id), ge = m && R.graceEnd(m.paid_until);
    const mine = D.mine.filter(b => b.checked_in === true && b.class_date >= R.monthStart()).length;
    return `<div><h1>Agenda</h1><p class="sub">Lunes y miércoles entrenamiento, viernes partner-workout en parejas, primer sábado del mes pilates y estiramiento · ${R.HOURS} am · cupo ${R.CUPO} · reservas y cancelaciones hasta las 22:00 del día anterior</p></div>
    ${(() => { const st = R.payState(m && m.paid_until).k; return !isCoach() && (!m || !m.paid_until || st === "bad") ? `<p class="note">Para reservar, revisa tu pago en <button class="linkbtn" data-act="goPerfil">tu perfil</button>.</p>` : ""; })()}
    <div class="card g0">${days.map(d => {
      const r = bk(d), dt = R.parse(d), grace = !isCoach() && m && m.paid_until && d > m.paid_until && d <= ge, lock = !isCoach() && (!m || !ge || d > ge);
      return `<div class="day"><div class="date"><span>${R.DOW[dt.getDay()]}</span><b>${dt.getDate()}</b></div>
        <div class="grow"><div class="name">${R.clsName(d)} · ${R.HOURS}${coachOf(d) ? ` <span class="pill acc">con ${esc(coachOf(d))}</span>` : ""}${R.remoteOnly(d) ? ' <span class="pill acc">📹 Solo fuera</span>' : ""}${grace ? (d === R.nextPayDay(m.paid_until) ? ' <span class="pill warn">Día de pago</span>' : ' <span class="pill warn">Cortesía</span>') : lock ? ' <span class="pill bad">Requiere pago</span>' : ""}${!isCoach() && planOf(ME.id) === "basic" && R.isYoga(d) ? ` <span class="pill warn">+${mx(PLANS().pilates)}</span>` : ""}</div>
        ${placeOf(d) ? `<div class="meta">📍 ${esc(placeOf(d).place)}</div>` : ""}<div class="meta">${r.n}/${R.CUPO} lugares${r.wait.length ? " · " + r.wait.length + " en espera" : ""}${r.remote.length ? " · 📹 " + r.remote.length + " fuera" : ""}${r.remote.includes(ME.id) ? ' <span class="pill acc">Lo haces fuera</span>' : ""}</div>
        <div class="bar mt6"><i style="width:${Math.min(100, r.n / R.CUPO * 100)}%"></i></div>
        <details><summary>Quién viene (${r.n})</summary>${whoHTML(r.list, r.guests)}</details></div>${bookBtn(d, true)}</div>`;
    }).join("")}</div>
    <p class="sub">Si se libera un lugar, el primero en la lista de espera entra automáticamente.${remoteOn() ? ` ¿No puedes venir? Toca <b>📹 Lo hago fuera</b>, haz el workout donde estés y mándale tu video a ${esc(C.COACH)} a más tardar el día siguiente a las 22:00: mismos puntos, tu racha sigue y no ocupas lugar.` : ""}</p>
    <div class="card"><h2>Tus clases este mes</h2><span class="big">${mine}</span></div>`;
  };

  const evCard = (e, past) => {
    const dt = R.parse(e.date), going = e.going.includes(ME.id), n = e.going.length;
    return `<div class="card"><div class="row top"><div class="date"><span>${R.DOW[dt.getDay()]}</span><b>${dt.getDate()}</b><span>${R.MON[dt.getMonth()]}</span></div>
      <div class="grow"><h2>${esc(e.title)}</h2><p class="meta m0">${R.fmt(e.date)}${e.time ? " · " + esc(e.time) + " h" : ""}${e.place ? " · " + esc(e.place) : ""}</p></div></div>
      ${e.descr ? `<p class="pre m0">${esc(e.descr)}</p>` : ""}
      <span class="meta">${plural(n, past ? "persona participó" : "persona participa", past ? "personas participaron" : "personas participan")}${n ? ": " + e.going.map(first).map(esc).join(", ") : ""}</span>
      ${past ? "" : `<button class="btn ${going ? "ghost" : ""}" data-act="evGo" data-id="${e.id}" data-on="${going ? 0 : 1}">${going ? "✓ Participas · Cancelar" : "Participar"}</button>`}</div>`;
  };
  function bdUpcoming(list, maxDays) {
    const t = R.parse(T());
    return list.map(b => { let nx = new Date(t.getFullYear(), b.month - 1, b.day); if (nx < t) nx = new Date(t.getFullYear() + 1, b.month - 1, b.day); return { ...b, days: Math.round((nx - t) / 864e5) }; })
      .filter(b => b.days <= maxDays && D.profiles.some(p => p.id === b.user_id)).sort((a, b) => a.days - b.days);
  }
  const bdWhen = d => d === 0 ? "¡Hoy!" : d === 1 ? "Mañana" : "en " + d + " días";
  M.eventos = () => {
    const t = T(), up = D.events.filter(e => e.date >= t), past = D.events.filter(e => e.date < t).reverse().slice(0, 6), bd = bdUpcoming(D.clubBd, 60);
    return `<div><h1>Eventos</h1><p class="sub">Actividades especiales del club. Toca Participar para apuntarte.</p></div>
    ${up.length ? up.map(e => evCard(e, false)).join("") : `<div class="card"><p class="empty">Aún no hay eventos próximos.</p></div>`}
    <div class="card"><h2>Cumpleaños del club</h2><ul class="plain">${bd.map(b => `<li>${av(b.user_id)}<div class="grow"><div class="name">${esc(nameOf(b.user_id))}</div><div class="meta">${b.day} ${R.MON[b.month - 1]} · ${bdWhen(b.days)}</div></div></li>`).join("") || '<li class="empty">Nadie cumple años pronto. Agrega el tuyo en Perfil.</li>'}</ul></div>
    ${past.length ? `<h2 class="mt8">Eventos pasados</h2>` + past.map(e => evCard(e, true)).join("") : ""}`;
  };

  M.ranking = () => {
    const b = board(ui.rk), meI = b.findIndex(m => m.id === ME.id);
    const show = m => m.id === ME.id ? nameOf(m.id) + " (tú)" : m.hide_rank ? "Miembro oculto" : nameOf(m.id);
    return `<div><h1>Ranking</h1><p class="sub">${ui.rk === "semana" ? "Se reinicia cada lunes" : R.MONTHS[new Date().getMonth()] + " · se reinicia cada mes"}</p></div>
    <div class="seg"><button data-act="rk" data-v="semana" aria-pressed="${ui.rk === "semana"}">Semana</button><button data-act="rk" data-v="mes" aria-pressed="${ui.rk === "mes"}">Mes</button></div>
    ${meI >= 0 ? `<div class="card"><div class="row between"><div><p class="eyebrow">Tu posición</p><span class="big">#${meI + 1}</span> <span class="meta">de ${b.length}</span></div><div class="right"><p class="eyebrow">Puntos</p><span class="big">${b[meI].p}</span></div></div>
      ${meI > 0 ? `<p class="sub m0">Te faltan ${b[meI - 1].p - b[meI].p + 1} puntos para rebasar al #${meI}.</p>` : `<p class="sub m0">Vas en primer lugar.</p>`}</div>` : ""}
    <div class="card"><ul class="plain">${b.map((m, i) => `<li class="${m.id === ME.id ? "me" : ""}"><span class="rank-n">${i + 1}</span>${m.hide_rank && m.id !== ME.id ? `<div class="av" style="background:#9a948a">?</div>` : av(m.id)}<div class="grow"><div class="name">${esc(show(m))}</div><div class="meta">${esc(m.level || "")}</div></div><span class="pts">${m.p}</span></li>`).join("") || '<li class="empty">Aún no hay miembros.</li>'}</ul></div>
    <div class="card"><h2>Cómo se ganan puntos</h2><ul class="plain wod">
      <li><span>Asistir a clase (check-in)</span><span>+10</span></li><li><span>Registrar tu resultado</span><span>+5</span></li><li><span>Racha: 3ª a 5ª clase seguida</span><span>+2 extra</span></li><li><span>Racha: 6ª a 8ª clase seguida</span><span>+4 extra</span></li><li><span>Racha: 9ª a 11ª clase seguida</span><span>+6 extra</span></li><li><span>Racha: desde la 12ª clase seguida</span><span>+10 extra</span></li><li><span>Reservar y no llegar</span><span>−5</span></li></ul><p class="sub m0">La racha cuenta las clases de lunes, miércoles y viernes seguidas. Si faltas a una, vuelve a empezar.</p></div>`;
  };

  function feedHTML() {
    const posts = D.posts.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)), fresh = new Set(newPosts().map(p => p.id));
    return `<div class="card"><h2>Publicar</h2><form id="postForm" class="col"><textarea id="postIn" placeholder="¿Cómo te fue hoy?" maxlength="500" required></textarea>
      <div class="row between wrap"><label class="filelbl">📷 Foto<input id="postImg" type="file" accept="image/*"></label><span id="postImgName" class="meta"></span><button class="btn sm" type="submit">Publicar</button></div></form></div>
    ${posts.map(p => { const liked = p.likes.includes(ME.id), mine = p.user_id === ME.id;
      return `<div class="card post${fresh.has(p.id) ? " fresh" : ""}">${fresh.has(p.id) ? '<span class="pill acc newtag">Nuevo</span>' : ""}<div class="row">${av(p.user_id)}<div class="grow"><div class="name">${esc(nameOf(p.user_id))}${prof(p.user_id).role === "coach" ? " · coach" : ""}</div><div class="meta">${R.ago(p.created_at)}</div></div>${p.pinned ? '<span class="pill acc">Fijado</span>' : ""}</div>
      <div class="pre">${esc(p.text)}</div>${p.img ? `<img src="${esc(p.img)}" alt="Foto de ${esc(nameOf(p.user_id))}" loading="lazy">` : ""}
      <div class="acts"><button data-act="like" data-id="${p.id}" data-on="${liked ? 0 : 1}" aria-pressed="${liked}">${liked ? "♥" : "♡"} ${p.likes.length}</button><span class="meta">${plural(p.comments.length, "comentario", "comentarios")}</span>
        ${isCoach() ? `<button data-act="pin" data-id="${p.id}" data-on="${p.pinned ? 0 : 1}">${p.pinned ? "Desfijar" : "Fijar"}</button>` : ""}${mine || isCoach() ? `<button data-act="delPost" data-id="${p.id}">Borrar</button>` : ""}</div>
      ${p.comments.map(c => `<div class="cm"><b>${esc(first(c.user_id))}:</b> ${esc(c.text)}</div>`).join("")}
      <form class="row cmForm" data-id="${p.id}"><input placeholder="Comentar" maxlength="300" required><button class="btn ghost sm" type="submit">Enviar</button></form></div>`; }).join("") || '<div class="card"><p class="empty">Aún no hay publicaciones. ¡Sé el primero!</p></div>'}`;
  }
  function dudasHTML() {
    return `${isCoach() ? "" : `<div class="card"><h2>Pregunta al grupo</h2><form id="qForm" class="row"><input id="qIn" placeholder="Escribe tu duda" maxlength="300" required><button class="btn sm" type="submit">Enviar</button></form></div>`}
    ${D.questions.map(q => `<div class="card"><div class="row">${av(q.user_id)}<div class="grow"><div class="name">${esc(nameOf(q.user_id))}</div><div>${esc(q.q)}</div></div></div>
      ${q.a ? `<div class="cm"><b>${esc(C.COACH)}:</b> ${esc(q.a)}</div>` : isCoach() ? `<form class="row ansForm" data-id="${q.id}"><input placeholder="Tu respuesta" maxlength="500" required><button class="btn sm" type="submit">Responder</button></form>` : `<span class="pill mute self-start">Esperando respuesta</span>`}</div>`).join("") || '<div class="card"><p class="empty">Aún no hay dudas.</p></div>'}`;
  }
  // ---------- Mensajes no leídos ----------
  // Con la columna read_at (06_mensajes.sql) se sabe en todos los dispositivos; sin ella, se recuerda en este dispositivo
  const hasReadCol = () => !D.messages.length || D.messages.some(m => "read_at" in m);
  const seenKey = conv => "5am-seen-" + ME.id + "-" + conv;
  const seenAt = conv => { try { return localStorage.getItem(seenKey(conv)) || ""; } catch (e) { return ""; } };
  const unreadIn = conv => D.messages.filter(m => m.member_id === conv && m.sender_id !== ME.id && (hasReadCol() ? !m.read_at : m.created_at > seenAt(conv)));
  // Muro: publicaciones nuevas desde la última vez que el miembro lo abrió (por dispositivo)
  const FEED_SEEN = "5am-feed-seen";
  const feedSeen = () => { try { const v = localStorage.getItem(FEED_SEEN); if (v) return v; } catch (e) { } return new Date(Date.now() - 3 * 864e5).toISOString(); };
  const newPosts = () => (D && D.posts || []).filter(p => p.user_id !== ME.id && p.created_at > feedSeen());
  function markFeedSeen() { const last = (D.posts || []).reduce((m, p) => p.created_at > m ? p.created_at : m, ""), now = new Date().toISOString(); try { localStorage.setItem(FEED_SEEN, last > now ? last : now); } catch (e) { } }
  const comCount = () => unreadTotal() + (coachSide() ? 0 : newPosts().length);
  const unreadTotal = () => isCoach() && coachSide() ? members().reduce((n, m) => n + unreadIn(m.id).length, 0) : unreadIn(ME.id).length;
  function markSeen(conv) {
    const L = unreadIn(conv); if (!L.length) return;
    const now = new Date().toISOString(); L.forEach(m => { m.read_at = now; });
    try { localStorage.setItem(seenKey(conv), now); } catch (e) { }
    if (hasReadCol()) api.markRead(conv).catch(e => console.warn(e));
    setTimeout(updateBadges, 0);
  }
  const dot = n => n ? `<i class="dot" aria-label="${n} sin leer">${n > 9 ? "9+" : n}</i>` : "";
  function updateBadges() {
    const n = comCount(), b = document.querySelector('nav [data-tab="comunidad"]');
    if (b) { const d = b.querySelector(".dot"); if (d) d.remove(); if (n) b.insertAdjacentHTML("beforeend", dot(n)); }
  }

  function chatHTML(memberId) {
    const L = D.messages.filter(m => m.member_id === memberId);
    const lastMine = L.filter(m => m.sender_id === ME.id).pop();
    const status = m => m !== lastMine ? "" : (hasReadCol() && m.read_at ? " · ✓✓ Visto" : " · ✓ Enviado");
    return `<div class="chat" id="chat">${L.map(m => `<div class="msg ${m.sender_id === ME.id ? "mine" : "them"}">${esc(m.body)}<span class="mt">${R.ago(m.created_at)}${status(m)}</span></div>`).join("") || '<p class="empty">Aún no hay mensajes.</p>'}</div>
    <form id="chatForm" class="row" data-member="${esc(memberId)}"><input id="chatIn" placeholder="Mensaje" maxlength="1000" required autocomplete="off"><button class="btn sm" type="submit">Enviar</button></form>`;
  }
  M.comunidad = () => {
    const seg = `<div class="seg"><button data-act="com" data-v="feed" aria-pressed="${ui.com === "feed"}">Muro${ui.com !== "feed" && newPosts().length ? " (" + newPosts().length + ")" : ""}</button><button data-act="com" data-v="dudas" aria-pressed="${ui.com === "dudas"}">Dudas</button><button data-act="com" data-v="coach" aria-pressed="${ui.com === "coach"}">${esc(C.COACH)}${unreadIn(ME.id).length ? " (" + unreadIn(ME.id).length + ")" : ""}</button></div>`;
    if (ui.com === "dudas") return `<div><h1>Comunidad</h1></div>${seg}${dudasHTML()}`;
    if (ui.com === "coach") return `<div><h1>Comunidad</h1></div>${seg}
      <div class="card"><h2>Chat con ${esc(C.COACH)}</h2>${chatHTML(ME.id)}</div>
      <div class="card"><h2>Contacto directo</h2>
        <div class="row between"><div><div class="meta">WhatsApp</div><div class="copy">${esc(C.PHONE)}</div></div><button class="btn ghost sm" data-act="copy" data-v="${esc(C.PHONE)}">Copiar</button></div>
        <a class="btn" href="https://wa.me/${esc(C.PHONE_WA)}?text=${encodeURIComponent("Hola " + C.COACH + ", soy miembro del " + C.CLUB + ".")}" target="_blank" rel="noopener">Abrir WhatsApp</a></div>`;
    return `<div><h1>Comunidad</h1></div>${seg}${feedHTML()}`;
  };

  // ----- Perfil -----
  const BM = [["w", "Peso", "kg"], ["f", "Grasa", "%"], ["m", "Músculo", "kg"], ["c", "Cintura", "cm"]];
  const nf = v => (Math.round(v * 10) / 10).toString().replace(".", ",");
  const sg = v => (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v));
  function chartSVG(rows, k, unit) {
    const pts = rows.filter(r => r[k] != null && r[k] !== "").map(r => ({ ...r, v: +r[k] }));
    if (pts.length < 2) return `<p class="sub">Con 2 mediciones o más verás aquí tu gráfica.</p>`;
    const W = 320, H = 160, pl = 14, pr = 14, pt = 26, pb = 28, vals = pts.map(r => r.v);
    let mn = Math.min(...vals), mx = Math.max(...vals); if (mn === mx) { mn -= 1; mx += 1; } const pd = (mx - mn) * .2; mn -= pd; mx += pd;
    const xs = i => pl + (W - pl - pr) * (i / (pts.length - 1)), ys = v => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn)), L = pts.length - 1;
    const line = pts.map((r, i) => (i ? "L" : "M") + xs(i).toFixed(1) + " " + ys(r.v).toFixed(1)).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de ${unit}" class="chart">
      <line x1="${pl}" y1="${H - pb}" x2="${W - pr}" y2="${H - pb}" stroke="var(--line)" stroke-width="2"/>
      <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map((r, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(r.v).toFixed(1)}" r="5" fill="var(--accent)"/>`).join("")}
      <text x="${pl}" y="${ys(vals[0]) - 10}" font-size="13" font-weight="700" fill="var(--ink)">${nf(vals[0])}</text>
      <text x="${W - pr}" y="${ys(vals[L]) - 10}" font-size="13" font-weight="700" fill="var(--ink)" text-anchor="end">${nf(vals[L])}</text>
      <text x="${pl}" y="${H - 8}" font-size="12" fill="var(--muted)">${R.fmt(pts[0].date)}</text>
      <text x="${W - pr}" y="${H - 8}" font-size="12" fill="var(--muted)" text-anchor="end">${R.fmt(pts[L].date)}</text></svg>`;
  }
  M.progreso = () => {
    const rows = D.meas.slice().sort((a, b) => a.date.localeCompare(b.date)), k = ui.bm, bm = BM.find(x => x[0] === k) || BM[0];
    const sum = BM.map(([key, l, u]) => { const p = rows.filter(r => r[key] != null); return p.length >= 2 ? `<li><span class="grow name">${l}</span><span class="pts">${nf(+p[0][key])} → ${nf(+p[p.length - 1][key])} ${u} (${sg(p[p.length - 1][key] - p[0][key])})</span></li>` : ""; }).join("");
    const BK = [...new Set(D.wods.filter(w => w.benchmark && bkey(w)).map(bkey))].map(k => ({ k, L: myBench(k) })).filter(x => x.L.length);
    return `<div><h1>Mi progreso</h1><p class="sub">Tus mediciones son privadas: solo tú las ves.</p></div>
    ${BK.length ? `<div class="card"><h2>⭐ Mis benchmarks</h2><p class="sub m0">Workouts que repetimos de vez en cuando para ver cuánto mejoras.</p>${BK.map(({ k, L }) => { const w = wodOf(L[L.length - 1].class_date), a = L[0], z = L[L.length - 1];
      return `<div class="bench"><b>${esc(w.title)}</b>${benchProg(L)}${L.length > 1 ? `<p class="m0 meta">${scoreCmp(z, a) < 0 ? "📈 Mejoraste desde " + fy(a.class_date) : scoreCmp(z, a) === 0 ? "Igual que la primera vez" : "La próxima vez vas por tu marca 💪"}</p>` : ""}</div>`; }).join("")}</div>` : ""}
    <div class="card"><h2>Nueva medición</h2><form id="bodyForm" class="col">
      <label>Fecha<input id="bdD" type="date" value="${T()}" max="${T()}" required></label>
      <div class="grid2"><label>Peso (kg)<input id="bdW" inputmode="decimal" placeholder="ej. 78,4"></label><label>Grasa (%)<input id="bdF" inputmode="decimal" placeholder="ej. 18,5"></label></div>
      <div class="grid2"><label>Músculo (kg)<input id="bdM" inputmode="decimal" placeholder="ej. 35"></label><label>Cintura (cm)<input id="bdC" inputmode="decimal" placeholder="ej. 84"></label></div>
      <label>Nota (opcional)<input id="bdN" maxlength="100" placeholder="ej. en ayunas"></label>
      <button class="btn" type="submit">Guardar medición</button><p class="sub m0">Llena solo lo que quieras medir. Mídete cada 2 a 4 semanas.</p></form></div>
    <div class="card"><h2>Tu evolución</h2><div class="seg">${BM.map(([key, l]) => `<button data-act="bm" data-v="${key}" aria-pressed="${k === key}">${l}</button>`).join("")}</div>
      ${chartSVG(rows, k, bm[2])}${sum ? `<ul class="plain">${sum}</ul>` : ""}</div>
    <div class="card"><h2>Historial</h2><ul class="plain">${rows.slice().reverse().map(r => `<li><div class="grow"><b>${R.fmt(r.date)}</b><div class="meta">${BM.filter(([key]) => r[key] != null).map(([key, l, u]) => `${l} <b>${nf(+r[key])} ${u}</b>`).join(" · ")}${r.note ? "<br>" + esc(r.note) : ""}</div></div><button class="btn sm ghost" data-act="measDel" data-id="${r.id}">Borrar</button></li>`).join("") || '<li class="empty">Aún no hay mediciones.</li>'}</ul></div>`;
  };
  M.perfilMain = () => {
    const ci = myCheckins(), st = streakOf(ME.id), month = ci.filter(d => d >= R.monthStart()).length, b = board("mes"), pos = b.findIndex(m => m.id === ME.id) + 1;
    const m = ms(ME.id), ps = R.payState(m && m.paid_until), hasRes = D.results.some(r => r.user_id === ME.id);
    const badges = [["Primera clase", ci.length >= 1], ["10 clases", ci.length >= 10], ["25 clases", ci.length >= 25], ["50 clases", ci.length >= 50], ["100 clases", ci.length >= 100],
      ["Racha de 6", st.n >= 6], ["Racha de 12", st.n >= 12], ["Racha de 24", st.n >= 24], ["Mes completo", month >= 12], ["Primer pilates", ci.some(R.isYoga)], ["Primer resultado", hasRes], ["Madrugador", true]];
    const bd = D.myBd;
    return `<div class="row">${av(ME.id, 60)}<div><h1>${esc(fullName(ME))}</h1><p class="sub">${esc(ME.level || "")} · miembro desde ${R.MONTHS[new Date(ME.created_at).getMonth()]} ${new Date(ME.created_at).getFullYear()}</p></div></div>
    <div class="kpis"><div class="kpi"><p class="eyebrow">Clases</p><span class="big">${ci.length}</span><span class="meta">en total</span></div><div class="kpi"><p class="eyebrow">Este mes</p><span class="big">${month}</span><span class="meta">clases</span></div>
      <div class="kpi"><p class="eyebrow">Racha</p><span class="big">${st.n} 🔥</span><span class="meta">clases seguidas</span></div><div class="kpi"><p class="eyebrow">Ranking mes</p><span class="big">${pos ? "#" + pos : "—"}</span></div></div>
    ${isCoach() ? "" : `<div class="card"><div class="row between"><h2>Pago (${R.PACK} clases)</h2><span class="pill ${ps.k}">${ps.l}</span></div>${payBanner()}<button class="btn ghost" data-act="pf" data-v="pagos">💳 Ver datos de pago</button>
      <p class="sub m0">${m && m.last_pay ? "Último pago " + R.fmt(m.last_pay) + (m.method ? " por " + esc(m.method.toLowerCase()) : "") + ". " : ""}Las clases se cuentan aunque no vengas. Pilates y eventos no cuentan. Pagas en efectivo o transferencia directo con ${esc(C.COACH)}.</p></div>`}
    ${isCoach() || D.guests === null ? "" : (() => { const ym = T().slice(0, 7), u = invUsed(ME.id, ym), mn = R.MONTHS[+ym.slice(5) - 1].toLowerCase(), nm = R.MONTHS[+ym.slice(5) % 12].toLowerCase();
      return `<div class="card"><h2>🎟️ Invita a un amigo</h2>${u.length ? `<p class="m0">Ya usaste tu invitación de ${mn}: <b>${esc(u[0].name)}</b> (${R.fmtD(u[0].class_date)}). En ${nm} tienes otra. 🙌</p>`
        : `<p class="m0">Cada mes tienes <b>1 clase gratis</b> para un amigo o amiga. Mándale tu invitación: ve la info del club y le pide su lugar a ${esc(C.COACH)}.</p>
        <div class="row wrap"><a class="btn" href="https://wa.me/?text=${encodeURIComponent(invText())}" target="_blank" rel="noopener">📲 Mandar por WhatsApp</a><button class="btn ghost" data-act="copy" data-v="${esc(invText())}">Copiar invitación</button></div>`}</div>`; })()}
    ${coachSide() || D.waivers === null || !CA() ? "" : (() => { const w = waiverOf(ME.id), ok = waiverOk(ME.id);
      return `<div class="card"><div class="row between"><h2>📝 Carta responsiva</h2><span class="pill ${ok ? "ok" : "bad"}">${ok ? "Firmada" : "Falta firmar"}</span></div>
        <p class="sub m0">${ok ? "Vigente hasta el " + R.fmtD(waiverUntil(w)) + " " + waiverUntil(w).slice(0, 4) + "." : "Declaración de salud y carta responsiva: necesaria para entrenar."}</p><button class="btn ${ok ? "ghost" : ""}" data-act="goCarta">${ok ? "Ver mi carta" : "📝 Llenar y firmar"}</button></div>`; })()}
    <div class="card"><div class="row between"><h2>Logros</h2><span class="meta">${badges.filter(x => x[1]).length} de ${badges.length}</span></div><div class="badges">${badges.map(([n, ok]) => `<span class="pill ${ok ? "acc" : "mute"}">${ok ? "✓ " : ""}${n}</span>`).join("")}</div></div>
    <div class="card"><h2>Mis datos</h2><form id="meForm" class="col">
      <label>Nombre<input id="meN" value="${esc(ME.name)}" maxlength="60" required></label>
      ${nickOk() ? `<label>Apodo (como te conocen en el club)<input id="meK" value="${esc(ME.nickname || "")}" maxlength="30" placeholder="ej. Pepe, La Güera, Chuy"></label><p class="sub m0">Si pones un apodo, es el nombre que ven todos en reservas, ranking y muro.</p>` : ""}
      <label>Celular (WhatsApp)<input id="meT" value="${esc(ME.phone)}" maxlength="20"></label>
      <label>Nivel<select id="meL">${["Principiante", "Intermedio", "Avanzado"].map(l => `<option ${ME.level === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>En el ranking aparezco<select id="meH"><option value="0" ${ME.hide_rank ? "" : "selected"}>Con mi nombre</option><option value="1" ${ME.hide_rank ? "selected" : ""}>Oculto para los demás</option></select></label>
      <button class="btn" type="submit">Guardar</button></form></div>
    ${D.emergency === null ? "" : (() => { const e = emOf(ME.id) || {}; return `<div class="card" id="emCard"><h2>Contacto de emergencia</h2><p class="sub m0">A quién llamamos si te pasa algo en clase. Solo lo ve ${esc(C.COACH)}.</p>
      <form class="emForm col" data-id="${ME.id}"><label>Nombre<input name="n" maxlength="60" required value="${esc(e.name || "")}" placeholder="ej. Laura (mamá)"></label>
      <label>Celular<input name="t" maxlength="20" inputmode="tel" required value="${esc(e.phone || "")}" placeholder="33 0000 0000"></label>
      <button class="btn" type="submit">Guardar contacto</button></form></div>`; })()}
    <div class="card" id="bdCard"><h2>Mi cumpleaños</h2><p class="sub m0">${esc(C.COACH)} siempre ve tu cumpleaños para poder felicitarte. Tú decides si también lo ve el resto del club.</p><form id="bdayForm" class="col">
      <label>Fecha de nacimiento<input id="bdY" type="date" value="${esc(bd && bd.bday || "")}" max="${T()}" required></label>
      <label>¿Quién más puede verlo?<select id="bdV"><option value="0" ${bd && bd.public ? "" : "selected"}>Solo ${esc(C.COACH)}</option><option value="1" ${bd && bd.public ? "selected" : ""}>${esc(C.COACH)} y todo el club</option></select></label>
      <button class="btn" type="submit">Guardar</button><p class="sub m0">El club solo ve el día y el mes, nunca tu edad.</p></form></div>
    <div class="card"><h2>Cambiar contraseña</h2><form id="pwForm" class="col">
      <label>Nueva contraseña<input id="pwNew" type="password" autocomplete="new-password" minlength="6" required></label>
      <label>Repítela<input id="pwNew2" type="password" autocomplete="new-password" minlength="6" required></label>
      <button class="btn ghost" type="submit">Cambiar contraseña</button></form></div>
    ${installCard()}
    <button class="btn ghost" data-act="aviso">🔒 Aviso de privacidad</button>
    <button class="btn ghost" data-act="logout">Cerrar sesión</button>
    ${themeBox()}`;
  };
  M.perfil = () => `<div class="seg"><button data-act="pf" data-v="perfil" aria-pressed="${!["progreso", "historial", "pagos"].includes(ui.pf)}">Mi perfil</button><button data-act="pf" data-v="historial" aria-pressed="${ui.pf === "historial"}">Mis workouts</button><button data-act="pf" data-v="progreso" aria-pressed="${ui.pf === "progreso"}">Mi progreso</button><button data-act="pf" data-v="pagos" aria-pressed="${ui.pf === "pagos"}">${paySoon() ? "🔴 " : ""}Pagos</button></div>
    ${ui.pf === "progreso" ? M.progreso() : ui.pf === "historial" ? M.historial() : ui.pf === "pagos" ? M.pagos() : ui.pf === "carta" ? M.carta() : M.perfilMain()}`;
  // Planes y precios (se ven en Perfil → Pagos)
  const PLANS = () => { const P = C.PRICES || {}; return { all: P.all || +C.PAY_PRICE || 1200, basic: P.basic || 950, pilates: P.pilates || 150, single: P.single || 150 }; };
  const mx = n => "$" + Number(n).toLocaleString("es-MX");
  const plansHTML = mine => { const P = PLANS(), tag = k => mine === k ? '<span class="pill ok mytag">Tu plan</span>' : "";
    return `<div class="card"><h2>Planes y precios</h2><div class="plans">
      <div class="plan top"><div class="row between"><h3 class="m0">🌟 Todo incluido ${tag("all")}</h3><span class="price">${mx(P.all)}<small> /mes</small></span></div>
        <ul class="ticks"><li>${R.PACK} clases al mes (lun, mié, vie)</li><li>1 vez al mes pilates o yoga incluido</li><li>Workout en video cuando no puedes venir (“Lo hago fuera”)</li></ul></div>
      <div class="plan"><div class="row between"><h3 class="m0">💪 Básico ${tag("basic")}</h3><span class="price">${mx(P.basic)}<small> /mes</small></span></div>
        <ul class="ticks"><li>8 clases al mes (2 por semana)</li><li class="no">Sin pilates ni video</li></ul></div>
      <div class="extras"><div class="row between"><span>🧘 Clase de pilates</span><b>${mx(P.pilates)}</b></div><div class="row between"><span>🎟️ Clase suelta</span><b>${mx(P.single)}</b></div>
        <p class="sub m0">Para quien no tiene Todo incluido.</p></div></div></div>`; };
  M.pagos = () => {
    const m = ms(ME.id), pu = m && m.paid_until, ps = R.payState(pu), n = payDays(), soon = paySoon(), p = payCfg();
    if (isCoach()) return `<div><h1>Pagos</h1><p class="sub">Así ven esta pantalla tus miembros. Tú no pagas 😉</p></div>${plansHTML()}<div class="card"><h2>💳 Cómo pagar</h2>${payInfo()}</div>`;
    const when = !pu ? "Aún no hay pago registrado" : n > 0 ? `Tu pago vence ${n === 1 ? "mañana" : "en " + n + " días"}` : n === 0 ? "Hoy toca pagar" : `Tu paquete terminó el ${R.fmt(pu)}`;
    return `<div><h1>Pagos</h1></div>
    <div class="card ${soon ? "payalert" : ""}"><div class="row between"><h2>${soon ? "⚠️ " : ""}${when}</h2><span class="pill ${ps.k}">${ps.l}</span></div>
      <div class="kpis"><div class="kpi"><p class="eyebrow">Próximo pago</p><span class="big">${pu ? R.fmtD(R.nextPayDay(pu)).replace(/^\S+ /, "") : "—"}</span></div><div class="kpi"><p class="eyebrow">Clases restantes</p><span class="big">${pu ? classesLeftOf(ME.id) : 0}</span></div></div>
      <p class="meta m0">Tu plan: <b>${planName(planOf(ME.id))}</b></p>
      ${payBanner()}</div>
    ${plansHTML(planOf(ME.id))}
    <div class="card"><h2>💳 Cómo pagar</h2>${payInfo()}</div>
    <p class="sub">${m && m.last_pay ? "Último pago " + R.fmt(m.last_pay) + (m.method ? " por " + esc(m.method.toLowerCase()) : "") + ". " : ""}Las clases se cuentan aunque no vengas. Pilates y eventos no cuentan. Si no alcanzas a pagar, tienes ${R.GRACE} clases de cortesía.</p>`;
  };

  M.historial = () => {
    const t = T(), came = new Set(myCheckins()), res = new Map((D.myRes || []).map(r => [r.class_date, r]));
    const booked = new Set(D.mine.filter(b => (b.status === "booked" || b.status === "remote") && b.checked_in !== false).map(b => b.class_date));
    const did = d => came.has(d) || booked.has(d) || res.has(d) || !!watchOf(d);
    const all = D.wods.filter(w => w.class_date <= t && (w.title || (w.items || []).length)).map(w => w.class_date).sort().reverse();
    const days = (ui.hAll ? all : all.filter(did)).slice(0, 80), n = all.filter(did).length;
    return `<div><h1>Mis workouts</h1><p class="sub">${n ? `Has hecho ${plural(n, "workout", "workouts")} con el club. ` : ""}Toca uno para ver los ejercicios.</p></div>
    <div class="seg"><button data-act="hAll" data-v="0" aria-pressed="${!ui.hAll}">Los que hice</button><button data-act="hAll" data-v="1" aria-pressed="${!!ui.hAll}">Todos los del club</button></div>
    <div class="card g0"><ul class="plain hist">${days.map(d => { const w = wodOf(d), r = res.get(d), ws = watchOf(d), dt = R.parse(d);
      const wsOk = D.watch !== null && did(d) && d >= R.add(t, -7), wsOpen = wsOk && ui.wsHist === d;
      return `<li><details${wsOpen ? " open" : ""}><summary><div class="date"><span>${R.DOW[dt.getDay()]}</span><b>${dt.getDate()}</b><span>${R.MON[dt.getMonth()]}</span></div>
        <div class="grow"><div class="name">${w.benchmark ? "⭐ " : ""}${esc(w.title || R.clsName(d))}</div><div class="meta">${R.clsName(d)}${coachOf(d) ? " · con " + esc(coachOf(d)) : ""}${did(d) ? ' · <span class="pill ok">✓ Lo hiciste</span>' : ""}</div>
        ${r && r.type !== "none" ? `<div class="meta">Tu resultado: <b>${esc(scoreText(r))}</b>${r.stars ? " · " + stars(r.stars) : ""}</div>` : ""}</div></summary>
        <div class="histbody">${w.benchmark ? `<span class="pill acc">⭐ Benchmark</span>` : ""}${wodBody(w)}${w.benchmark && myBench(bkey(w)).length ? `<div class="bench"><b>⭐ Tu progreso en este benchmark</b>${benchProg(myBench(bkey(w)), d)}</div>` : ""}
        ${wsOpen ? watchCard(d) : `${ws ? wsTiles(ws) : ""}${wsOk ? `<button class="btn ghost sm" data-act="wsHist" data-d="${d}">⌚ ${ws ? "Editar" : "Agregar"} datos del reloj</button>` : ""}${did(d) ? `<button class="btn insta sm" data-act="share" data-d="${d}">📸 Compartir en Instagram</button>` : ""}`}</div></details></li>`; }).join("") || `<li class="empty">${ui.hAll ? "Aún no hay workouts publicados." : "Aquí aparecen los workouts a los que vengas."}</li>`}</ul></div>`;
  };

  // ----- Instalar la app -----
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
  const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  function installCard() {
    if (standalone()) return "";
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return `<div class="card"><h2>Instala la app en tu celular</h2>
      ${installEvt ? `<button class="btn" data-act="install">Instalar ${esc(C.CLUB)}</button>`
        : ios ? `<p class="sub m0">En Safari toca <b>Compartir</b> (el cuadro con la flecha) y luego <b>Agregar a inicio</b>.</p>`
          : `<p class="sub m0">En Chrome abre el menú <b>⋮</b> y toca <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.</p>`}</div>`;
  }

  // =====================================================================
  //  Vistas del coach
  // =====================================================================
  const A = {};

  A.clase = () => {
    const t = T(), past = R.classDays(R.add(t, -14), t).filter(d => d < R.nextClass()).slice(-3), next = R.classDays(R.nextClass(), R.add(t, 31));
    const opts = past.concat(next);   // el coach ve un mes hacia adelante (para cargar pilates, yoga, etc.)
    if (!ui.cday || !opts.includes(ui.cday)) ui.cday = R.nextClass();
    const d = ui.cday, r = bk(d), w = wodOf(d) || { title: "", type: "amrap", cap: null, note: "", items: [] };
    const came = r.rows.filter(b => (b.status === "booked" || b.status === "remote") && b.checked_in === true).length;
    const bd = bdUpcoming(D.allBd.map(b => ({ user_id: b.user_id, month: +b.bday.slice(5, 7), day: +b.bday.slice(8, 10), year: +b.bday.slice(0, 4) })), 7);
    const BL = benchList(), due = BL.filter(b => b.due);
    const sent = missSent(), miss = members().filter(m => isMissing(m.id) && !(sent[m.id] && sent[m.id] >= R.add(t, -7))).sort((a, b) => String(lastSeen(b.id) || "").localeCompare(String(lastSeen(a.id) || "")));
    const gs = r.guests, gOk = D.guests !== null;
    const benchOk = b => D.bdone === null || !(b.due || b.pending) ? "" : `<button class="btn sm" data-act="benchDone" data-v="${esc(b.key)}" data-d="${b.pending || (d <= t ? d : t)}">✓ Ya lo repetimos</button>`;
    const benchUse = b => `<button class="btn ghost sm" data-act="benchUse" data-d="${b.w.class_date}">Usar el ${R.fmtD(d).replace(/^\S+ /, "")}</button>`;
    const NW = newWaivers(), missW = D.waivers === null ? [] : members().filter(m => !waiverOk(m.id));
    return `${vidTodoCard()}
    ${NW.length ? `<div class="card accent"><h2>📝 ${NW.length === 1 ? "Nueva carta responsiva firmada" : NW.length + " cartas responsivas nuevas"}</h2><ul class="plain">${NW.map(w => `<li class="wrap">${av(w.user_id)}<div class="grow"><div class="name">${esc(nameOf(w.user_id))}</div><div class="meta">${fmtTs(w.created_at)}${w.has_yes ? ' · <span class="pill warn">⚠️ Respondió «Sí» en salud</span>' : ""}${w.image_ok ? "" : " · sin permiso de imagen"}</div></div><button class="btn ghost sm" data-act="cartaView" data-id="${w.id}">Ver</button></li>`).join("")}</ul>
      <div class="row between wrap"><span class="meta">${missW.length ? "Faltan " + plural(missW.length, "miembro", "miembros") + " por firmar (ver en Miembros)" : "✓ Todos tus miembros ya firmaron"}</span><button class="btn sm" data-act="wvSeen">Listo ✓</button></div></div>` : ""}
    ${due.length ? `<div class="card accent"><h2>⏱️ Toca repetir ${due.length === 1 ? "un benchmark" : due.length + " benchmarks"}</h2><ul class="plain">${due.map(b => `<li class="wrap"><div class="grow"><div class="name">⭐ ${esc(b.w.title)}</div><div class="meta">Última vez: ${R.fmtD(b.last)} · hace ${plural(monthsAgo(b.last), "mes", "meses")}${b.pending ? ` · ¿lo repitieron el ${R.fmtD(b.pending)}?` : ""}</div></div><div class="row">${benchUse(b)}${benchOk(b)}</div></li>`).join("")}</ul>
      <p class="sub m0">Ya pasaron 4 meses: puedes repetirlo para ver cómo han mejorado tus miembros. Este aviso sigue aquí hasta que toques <b>“✓ Ya lo repetimos”</b>. “Usar” copia el workout al formulario de abajo.</p>${D.bdone === null ? '<p class="sub m0">Para confirmar ejecuta <b>21_benchmark_hecho.sql</b> en Supabase.</p>' : ""}</div>` : ""}
    ${miss.length ? `<div class="card miss"><h2>💛 Hace una semana que no vienen</h2><p class="sub m0">No reservaron en las últimas 3 clases (ni lugar ni video) y no tienen nada reservado. Un mensaje tuyo hace la diferencia.</p>
      <ul class="plain">${miss.map(m => { const ls = lastSeen(m.id), ps = payOf(m.id); return `<li class="wrap">${av(m.id)}<div class="grow"><div class="name">${esc(nameOf(m.id))}</div><div class="meta">${ls ? "Última clase: " + R.fmtD(ls) : "Sin clases recientes"} · <span class="pill ${ps.k}">${ps.l}</span></div></div>
        <div class="row"><a class="btn sm" href="${esc(waMiss(m.id))}" target="_blank" rel="noopener">WhatsApp</a><button class="btn ghost sm" data-act="missSent" data-id="${m.id}">Ya le escribí ✓</button></div></li>`; }).join("")}</ul></div>` : ""}
    ${bd.length ? `<div class="card"><h2>🎂 Cumpleaños esta semana</h2><ul class="plain">${bd.map(b => `<li>${av(b.user_id)}<div class="grow"><div class="name">${esc(nameOf(b.user_id))}</div><div class="meta">${b.day} ${R.MON[b.month - 1]} · cumple ${new Date().getFullYear() + (b.month - 1 < new Date().getMonth() ? 1 : 0) - b.year} · ${bdWhen(b.days)}</div></div><button class="btn ghost sm" data-act="copy" data-v="${esc("¡Feliz cumpleaños, " + first(b.user_id) + "! 🎂 Todo el " + C.CLUB + " te desea un día increíble.")}">Copiar felicitación</button></li>`).join("")}</ul></div>` : ""}
    <div class="seg">${opts.map(x => `<button data-act="cday" data-v="${x}" aria-pressed="${x === d}">${R.DOW[R.parse(x).getDay()]} ${R.parse(x).getDate()}</button>`).join("")}</div>
    <div><p class="eyebrow">${R.fmtD(d)} · ${R.HOURS} am</p><h1>${d === R.nextClass() ? "Próxima clase" : d < t ? "Clase pasada" : "Clase"} · ${R.clsName(d)}</h1></div>
    ${D.places === null ? `<div class="card"><h2>📍 Lugar de esta clase</h2><p class="sub m0">Para indicar el lugar, ejecuta <b>23_lugar_clase.sql</b> en Supabase.</p></div>`
      : (() => { const own = (D.places || []).find(x => x.class_date === d), cur = placeOf(d), used = [...new Set((D.places || []).map(x => x.place))];
        return `<div class="card"><h2>📍 Lugar de esta clase</h2><form id="plForm" class="col" data-d="${d}">
        <label>Lugar<input id="plN" maxlength="60" list="plList" placeholder="ej. Plaza, Colegio Alemán" value="${esc(cur ? cur.place : "")}"></label><datalist id="plList">${used.map(u => `<option value="${esc(u)}">`).join("")}</datalist>
        <label class="chk"><input type="checkbox" id="plS" ${!own || own.sticky ? "checked" : ""}> Desde este día, todas las clases aquí (hasta que pongas otro lugar)</label>
        <button class="btn sm" type="submit">Guardar lugar</button></form>
        <p class="sub m0">${cur ? `Los miembros ven: “📍 ${esc(cur.place)}”${own ? "" : " (lugar de una clase anterior)"}.` : "Aún no hay lugar: los miembros no ven ninguno."}${own ? ` <button class="btn ghost sm" data-act="plDel" data-d="${d}">Quitar para este día</button>` : ""}</p></div>`; })()}
    ${D.coaches === null ? `<div class="card"><h2>👋 Coach de esta clase</h2><p class="sub m0">Para indicar otro coach, ejecuta <b>10_coach_invitado.sql</b> en Supabase.</p></div>`
      : `<div class="card"><h2>👋 Coach de esta clase</h2><form id="ccForm" class="row" data-d="${d}"><input id="ccN" maxlength="40" placeholder="${esc(C.COACH)} (tú)" value="${esc(coachOf(d) || "")}" aria-label="Nombre del coach"><button class="btn sm" type="submit">Guardar</button></form>
      <p class="sub m0">${coachOf(d) ? `Los miembros ven: “Esta clase la da ${esc(coachOf(d))}”. Borra el nombre y guarda para volver a ser tú.` : "Si otra persona da la clase (ej. Lisa), escribe su nombre. Vacío = la das tú."}</p></div>`}
    <div class="kpis"><div class="kpi"><p class="eyebrow">Confirmados</p><span class="big">${r.n}/${R.CUPO}</span>${gs.length ? `<span class="meta">incl. ${plural(gs.length, "invitado", "invitados")}</span>` : ""}</div><div class="kpi"><p class="eyebrow">En espera</p><span class="big">${r.wait.length}</span></div></div>
    <div class="card"><div class="row between"><h2>Pasar lista</h2><span class="meta">${came} llegaron</span></div>
      <ul class="plain">${r.rows.filter(b => b.status === "booked" || b.status === "remote").sort((a, b) => (a.status === "remote") - (b.status === "remote")).map(b => { const ps = payOf(b.user_id);
        return `<li class="wrap${b.status === "remote" ? " rem" : ""}">${av(b.user_id)}<div class="grow"><div class="name">${esc(nameOf(b.user_id))}</div><div class="meta"><span class="pill ${ps.k}">${ps.l}</span>${D.waivers === null ? "" : !waiverOk(b.user_id) ? ' <span class="pill bad">Sin carta</span>' : waiverOf(b.user_id).has_yes ? ' <span class="pill warn">⚠️ Salud</span>' : ""}${b.status === "remote" ? ' <span class="pill acc">📹 Fuera · video</span>' : ""}</div></div>
        <div class="row"><button class="btn sm ${b.checked_in === true ? "" : "ghost"}" data-act="ci" data-id="${b.user_id}" data-v="1" aria-pressed="${b.checked_in === true}">${b.status === "remote" ? "Video ✓" : "Llegó"}</button><button class="btn sm ghost ${b.checked_in === false ? "badbtn" : ""}" data-act="ci" data-id="${b.user_id}" data-v="0" aria-pressed="${b.checked_in === false}">${b.status === "remote" ? "Sin video" : "No llegó"}</button></div></li>`; }).join("") || '<li class="empty">Nadie ha reservado.</li>'}</ul>
      ${d <= t ? (() => { const inList = new Set(r.rows.filter(b => b.status === "booked" || b.status === "remote").map(b => b.user_id)), L = members().filter(m => !inList.has(m.id)).sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id)));
        return L.length ? `<form id="addAttForm" class="row" data-d="${d}"><select id="aaU" aria-label="Miembro"><option value="">＋ Vino sin reservar…</option>${L.map(m => `<option value="${m.id}">${esc(fullName(m))}</option>`).join("")}</select><button class="btn sm" type="submit">Llegó</button></form>` : ""; })() : ""}
      ${gs.length ? `<p class="eyebrow m0">Invitados</p><ul class="plain">${gs.map(g => `<li class="wrap"><div class="av" style="background:#9a948a">🎟️</div><div class="grow"><div class="name">${esc(g.name)}</div><div class="meta">${g.invited_by ? "Invitado de " + esc(nameOf(g.invited_by)) : "Invitado"} · clase gratis</div></div><button class="btn ghost sm" data-act="guestDel" data-id="${g.id}">Quitar</button></li>`).join("")}</ul>` : ""}
      ${gOk ? (() => { const ym = d.slice(0, 7), mn = R.MON[+ym.slice(5) - 1]; return `<details class="guestadd"><summary>＋ Agregar invitado (ocupa lugar)</summary><form id="guestForm" class="col" data-d="${d}">
        <label>Nombre del invitado<input id="gN" maxlength="60" required placeholder="Nombre y apellido"></label>
        <label>¿Quién lo invitó?<select id="gBy"><option value="">Nadie · invitado del coach</option>${members().slice().sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id))).map(m => `<option value="${m.id}">${esc(fullName(m))}${invUsed(m.id, ym).length ? " · ya usó su invitación de " + mn : ""}</option>`).join("")}</select></label>
        <button class="btn sm" type="submit">Agregar invitado</button><p class="sub m0">Cada miembro tiene 1 invitación gratis por mes. Los invitados no suman puntos.</p></form></details>`; })()
        : `<p class="sub m0">Para agregar invitados ejecuta <b>17_aplausos_invitados_benchmark.sql</b> en Supabase.</p>`}
      ${r.wait.length ? `<p class="eyebrow m0">Lista de espera</p>${r.wait.map((id, i) => `<div class="meta">${i + 1}. ${esc(nameOf(id))}</div>`).join("")}` : ""}
      <p class="sub m0">Llegó suma 10 puntos; reservar y no llegar resta 5. 📹 Fuera: quien hace el workout en otro lado y te manda video; “Video ✓” cuenta igual que “Llegó” (no ocupa lugar en la clase). Los miembros ven que tienen hasta las 22:00 del día siguiente para mandarlo.</p></div>
    <div class="card"><h2>Entrenamiento del ${R.fmtD(d)}</h2><form id="wodForm" class="col" data-d="${d}" data-draft="wod-${d}">
      <label>Formato<input id="wT" value="${esc(w.title)}" maxlength="60" placeholder="ej. AMRAP 20 min"></label>
      <label>¿Qué registran los miembros al final?<select id="wTy">${Object.entries(WT).map(([k, v]) => `<option value="${k}" ${w.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label>Instrucción para los miembros (opcional)<input id="wSL" value="${esc(w.score_label || "")}" maxlength="80" placeholder="ej. Total de burpees · Rondas completadas en 20 min"></label>
      <p class="sub m0">Los miembros no eligen nada: ven exactamente lo que tienen que anotar y solo escriben el número.</p>
      <label>Time cap en minutos (solo “por tiempo”)<input id="wCp" type="number" inputmode="numeric" min="0" max="90" value="${w.cap || ""}"></label>
      <label>Calentamiento (los miembros lo ven aparte del workout)<textarea id="wN" rows="2" maxlength="300" placeholder="ej. 3 rondas: 10 abdominales, 20 jumping jacks">${esc(w.note)}</textarea></label>
      <label>Ejercicios (uno por línea: ejercicio, reps)<textarea id="wI" rows="5" placeholder="Sentadillas, 15&#10;Lagartijas, 10">${esc((w.items || []).map(i => i.filter(Boolean).join(", ")).join("\n"))}</textarea></label>
      <label class="chk"><input type="checkbox" id="wB" ${w.benchmark ? "checked" : ""}> ⭐ Benchmark: recuérdame repetirlo en 4 meses</label>
      <label>Visible para los miembros desde (hora del ${R.fmtD(d)})<input id="wVis" type="time" value="${w.visible_at ? wodHM(w) : WOD_HM}"></label>
      <button class="btn" type="submit">Guardar entrenamiento</button>${BL.length ? `<details><summary>⭐ Mis benchmarks (${BL.length})</summary><ul class="plain">${BL.map(b => `<li class="wrap"><div class="grow"><div class="name">${esc(b.w.title)}</div><div class="meta">${b.last ? "Última vez: " + R.fmtD(b.last) : "Programado"}${b.pending ? " · sin confirmar: " + R.fmtD(b.pending) : ""}${b.next ? " · programado: " + R.fmtD(b.next) : ""}${b.due ? " · <b>toca repetirlo</b>" : b.last ? " · aviso el " + R.fmtD(R.add(b.last, BENCH_DAYS)) : ""}</div></div><div class="row">${benchUse(b)}${benchOk(b)}</div></li>`).join("")}</ul></details>` : ""}<p class="sub m0">${w.class_date ? wodStatus(w) : "Puedes guardarlo antes: los miembros lo ven en “Hoy” a partir de la hora indicada. Deja la hora vacía para mostrarlo de inmediato."}</p></form></div>`;
  };

  A.pagos = () => {
    const list = members().slice().sort((a, b) => { const o = { bad: 0, warn: 1, ok: 2 }; return o[payOf(a.id).k] - o[payOf(b.id).k] || ((ms(a.id) || {}).paid_until || "").localeCompare((ms(b.id) || {}).paid_until || ""); });
    const c = { ok: 0, warn: 0, bad: 0 }; list.forEach(m => c[payOf(m.id).k]++);
    return `<div><h1>Pagos</h1><p class="sub">Un pago = ${R.PACK} clases (lun, mié, vie), se usen o no. Pilates y eventos no cuentan. Al terminar hay ${R.GRACE} clases de cortesía.</p></div>
    <div class="kpis k3"><div class="kpi"><p class="eyebrow">Al corriente</p><span class="big okc">${c.ok}</span></div><div class="kpi"><p class="eyebrow">Cortesía</p><span class="big warnc">${c.warn}</span></div><div class="kpi"><p class="eyebrow">Bloqueados</p><span class="big badc">${c.bad}</span></div></div>
    <div class="card g0">${list.map(m => { const x = ms(m.id), pu = x && x.paid_until, ps = R.payState(pu), open = ui.payOpen === m.id, npu = R.newPaidUntil(pu);
      const info = !pu ? "Sin pago registrado" : ps.k === "ok" ? (planOf(m.id) === "basic" ? "Básico · " : "") + "Pagado hasta " + R.fmtD(pu) + " · " + plural(classesLeftOf(m.id), "clase restante", "clases restantes") : ps.k === "warn" ? "Cortesía hasta " + R.fmtD(R.graceEnd(pu)) : "Bloqueado · terminó el " + R.fmt(pu);
      return `<div class="day">${av(m.id)}<div class="grow"><div class="name">${esc(fullName(m))}</div><div class="meta">${info}</div></div><span class="pill ${ps.k}">${ps.l}</span>
        <div class="full row end wrap">${ps.k !== "ok" ? `<button class="btn ghost sm" data-act="remind" data-id="${m.id}">Copiar recordatorio</button>` : ""}<button class="btn sm ${open ? "ghost" : ""}" data-act="payOpen" data-id="${m.id}">${open ? "Cerrar" : "Registrar pago"}</button></div>
        ${open ? `<form class="payForm full col" data-id="${m.id}"><label>Plan<select name="plan"><option value="all">🌟 Todo incluido · ${mx(PLANS().all)}</option><option value="basic" ${planOf(m.id) === "basic" ? "selected" : ""}>💪 Básico · ${mx(PLANS().basic)}</option></select></label><div class="grid2"><label>Forma de pago<select name="method"><option>Efectivo</option><option ${x && x.method === "Transferencia" ? "selected" : ""}>Transferencia</option></select></label><label>Monto (opcional)<input name="amount" type="number" inputmode="decimal" min="0" step="50" placeholder="MXN"></label></div>
          ${(() => { const c1 = R.cycle(npu), n2 = R.cycle(R.add(npu, 1)).end, left = R.packCount(c1.start > R.nextClass() ? c1.start : R.nextClass(), c1.end);
            return `<label>Paga el ciclo<select name="until"><option value="${npu}">Ciclo ${R.fmt(c1.start)} – ${R.fmt(c1.end)}${c1.start <= T() ? " (en curso · quedan " + left + " clases)" : ""}</option><option value="${n2}">Hasta el ${R.fmt(n2)} (incluye el ciclo siguiente)</option></select></label>`; })()}
          <p class="sub m0">Todos los miembros pagan el mismo ciclo de ${R.PACK} clases, aunque paguen tarde. Todo incluido = ${R.PACK} clases + pilates/yoga 1 vez al mes y video · Básico = ${BASIC_N} clases.</p><button class="btn" type="submit">Guardar pago</button></form>` : ""}</div>`; }).join("") || '<p class="empty">Aún no hay miembros.</p>'}</div>
    <p class="sub">Un miembro bloqueado no puede reservar hasta que registres su pago.</p>
    ${payColsOk() ? (() => { const p = payCfg(); return `<div class="card"><h2>🏦 Datos para transferencia</h2><form id="payCfgForm" class="col">
      <label>CLABE (18 dígitos)<input id="pcC" inputmode="numeric" maxlength="22" value="${esc(p.clabe)}" placeholder="000 000 00000000000 0"></label>
      <div class="grid2"><label>Banco<input id="pcB" maxlength="40" value="${esc(p.bank)}" placeholder="ej. BBVA"></label><label>Titular<input id="pcH" maxlength="60" value="${esc(p.holder)}" placeholder="Nombre en la cuenta"></label></div>
      <label>Precio del paquete en MXN (opcional)<input id="pcP" type="number" inputmode="numeric" min="0" step="50" value="${p.price || ""}"></label>
      <button class="btn" type="submit">Guardar</button><p class="sub m0">Los miembros ven estos datos en su Perfil y en “Hoy” cuando les toca pagar, con un botón para mandarte el comprobante por WhatsApp. Deja la CLABE vacía para ocultarlo.</p></form>${p.clabe ? `<p class="eyebrow m0" style="margin-top:14px">Vista previa · así lo ven los miembros</p>${payInfo()}` : ""}</div>`; })()
      : payCfg().clabe ? `<div class="card"><h2>🏦 Datos para transferencia</h2><p class="sub m0">Así los ven los miembros en Perfil → Pagos:</p>${payInfo()}</div>` : ""}`;
  };

  A.altas = () => {
    const P = D.profiles.filter(p => p.role === "pending" && p.name), R0 = D.profiles.filter(p => p.role === "pending" && !p.name).length;
    return `<div><h1>Solicitudes de alta</h1><p class="sub">${plural(P.length, "pendiente", "pendientes")} · ${members().length} miembros activos</p></div>
    ${P.map(a => `<div class="card"><div class="row">${av(a.id)}<div class="grow"><div class="name">${esc(a.name)}</div><div class="meta">${esc(a.level || "")} · ${R.ago(a.created_at)}</div></div></div>
      <div class="sub">Objetivo: ${esc(a.goal || "—")}</div>
      <div class="row between wrap"><span class="copy">${esc(a.phone || "")}</span>${a.phone ? `<a class="btn ghost sm" href="https://wa.me/52${esc(String(a.phone).replace(/\D/g, "").slice(-10))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</div>
      <div class="row end"><button class="btn ghost sm" data-act="reject" data-id="${a.id}">Rechazar</button><button class="btn ghost sm" data-act="approveTrial" data-id="${a.id}">Aceptar · 2 semanas gratis</button><button class="btn sm" data-act="approve" data-id="${a.id}">Aceptar</button></div></div>`).join("") || '<div class="card"><p class="empty">No hay solicitudes pendientes.</p></div>'}
    ${R0 ? `<p class="sub">${plural(R0, "persona entró", "personas entraron")} pero aún no ha llenado su registro.</p>` : ""}
    <div class="card"><h2>Invitar a alguien</h2><p class="sub m0">Mándale el link de la app. Entra con su correo, llena su registro y te aparece aquí.</p>
      <button class="btn ghost" data-act="copy" data-v="${esc(location.origin + location.pathname)}">Copiar link de la app</button></div>`;
  };

  // ---------- Cumpleaños en Miembros (solo coach) ----------
  const bdOf = id => (D.allBd || []).find(b => b.user_id === id) || null;
  const bdLine = id => { const b = bdOf(id); if (!b) return `<div class="full meta">🎂 Sin cumpleaños</div>`;
    const [y, mo, d] = b.bday.split("-").map(Number), u = bdUpcoming([{ user_id: id, month: mo, day: d }], 366)[0];
    return `<div class="full bdline">🎂 <b>${d} ${R.MON[mo - 1]}</b> · cumple ${new Date(R.parse(T()).getTime() + (u ? u.days : 0) * 864e5).getFullYear() - y}${u ? " · " + bdWhen(u.days).toLowerCase() : ""}</div>`; };
  const bdForm = id => { const b = bdOf(id) || {};
    return `<form class="bdCoachForm full col" data-id="${id}"><p class="eyebrow m0">Cumpleaños de ${esc(first(id))}</p>
      <label>Fecha de nacimiento<input name="d" type="date" max="${T()}" value="${esc(b.bday || "")}"></label>
      <div class="row end"><button class="btn ghost sm" type="button" data-act="bdOpen" data-id="${id}">Cancelar</button><button class="btn sm" type="submit">Guardar</button></div></form>`; };

  // ---------- Contactos de emergencia (solo coach) ----------
  const emOf = id => (D.emergency || []).find(x => x.user_id === id) || null;
  const telHref = p => "tel:" + String(p || "").replace(/[^\d+]/g, "");
  const emLine = id => { const e = emOf(id); if (!e && D.emergency) return `<div class="full meta">Sin contacto de emergencia</div>`; return e ? `<div class="full emline">🆘 <b>${esc(e.name || "Contacto")}</b>${e.phone ? ` · <a href="${esc(telHref(e.phone))}">${esc(e.phone)}</a>` : ""}</div>` : ""; };
  const emForm = id => { const e = emOf(id) || {};
    if (D.emergency === null) return `<p class="full warnbox">Falta activar esta función en Supabase (archivo 05_emergencia.sql).</p>`;
    return `<form class="emForm full col" data-id="${id}"><p class="eyebrow m0">Contacto de emergencia de ${esc(first(id))}</p>
      <div class="grid2"><label>Nombre<input name="n" maxlength="60" value="${esc(e.name || "")}" placeholder="ej. Laura (mamá)"></label>
      <label>Celular<input name="t" maxlength="20" inputmode="tel" value="${esc(e.phone || "")}" placeholder="33 0000 0000"></label></div>
      <div class="row end"><button class="btn ghost sm" type="button" data-act="emOpen" data-id="${id}">Cancelar</button><button class="btn sm" type="submit">Guardar</button></div></form>`; };

  const cartaLine = id => { if (D.waivers === null) return ""; const w = waiverOf(id), ok = waiverOk(id), ph = String(prof(id).phone || "").replace(/\D/g, "").slice(-10);
    const wa = `https://wa.me/${ph ? "52" + ph : ""}?text=${encodeURIComponent(`Hola ${first(id)} 👋 Por favor llena y firma tu carta responsiva en la app del ${C.CLUB} (Perfil → Carta responsiva). Solo toma 3 minutos. ¡Gracias! 🙏`)}`;
    return `<div class="full row between wrap cartaline"><span>📝 ${ok ? `Carta firmada ${R.fmtD(R.iso(new Date(w.created_at)))}${w.has_yes ? ' · <span class="pill warn">⚠️ Sí en salud</span>' : ""}` : w ? '<span class="pill bad">Carta vencida</span>' : '<span class="pill bad">Sin carta responsiva</span>'}</span>
      ${w ? `<button class="btn ghost sm" data-act="cartaView" data-id="${w.id}">Ver carta</button>` : ""}${ok ? "" : `<a class="btn ghost sm" href="${esc(wa)}" target="_blank" rel="noopener">Recordar por WhatsApp</a>`}</div>`; };
  A.miembros = () => {
    const L = members(), t = T(), from = R.add(t, -31), goal = (D.settings && D.settings.goal) || 120;
    const days = R.classDays(from, t).filter(d => d < R.nextClass()).reverse();
    const paid = L.filter(m => payOf(m.id).k !== "bad").length;
    const monthCls = id => D.bookings.filter(b => b.user_id === id && b.checked_in === true && b.class_date >= R.monthStart()).length;
    const tot = days.reduce((n, d) => n + bk(d).list.length, 0);
    return `<div><h1>Miembros</h1><p class="sub">${R.MONTHS[new Date().getMonth()]} ${new Date().getFullYear()}</p></div>
    <div class="kpis"><div class="kpi"><p class="eyebrow">Miembros</p><span class="big">${L.length}/20</span><span class="meta">meta del club</span></div><div class="kpi"><p class="eyebrow">Al corriente</p><span class="big">${paid}/${L.length}</span></div>${D.waivers === null ? "" : `<div class="kpi"><p class="eyebrow">Cartas firmadas</p><span class="big">${L.filter(m => waiverOk(m.id)).length}/${L.length}</span></div>`}
      <div class="kpi"><p class="eyebrow">Asistencias</p><span class="big">${clubMonth()}</span><span class="meta">este mes · meta ${goal}</span></div><div class="kpi"><p class="eyebrow">Promedio</p><span class="big">${days.length ? (tot / days.length).toFixed(1) : "—"}</span><span class="meta">reservas por clase</span></div></div>
    <div class="card"><ul class="plain">${L.map(m => { const ps = payOf(m.id), st = streakOf(m.id), mc = monthCls(m.id), risk = st.n === 0 && mc < 4;
      return `<li class="wrap">${av(m.id)}<div class="grow"><div class="name">${esc(fullName(m))}</div><div class="meta">${mc} clases este mes · racha ${st.n} clases${m.phone ? " · " + esc(m.phone) : ""}</div></div>
        <div class="col end">${risk ? '<span class="pill warn">Revisar</span>' : ""}<span class="pill ${ps.k}">${ps.l}</span><button class="btn ghost sm" data-act="msgTo" data-id="${m.id}">Mensaje</button><button class="btn ghost sm" data-act="pwOpen" data-id="${m.id}">Contraseña</button>${nickOk() ? `<button class="btn ghost sm" data-act="nkOpen" data-id="${m.id}">Apodo</button>` : ""}<button class="btn ghost sm" data-act="emOpen" data-id="${m.id}">Emergencia</button><button class="btn ghost sm" data-act="bdOpen" data-id="${m.id}">Cumpleaños</button><button class="btn ghost sm badbtn" data-act="memDel" data-id="${m.id}">Eliminar</button></div>
        ${bdLine(m.id)}${emLine(m.id)}${cartaLine(m.id)}
        ${ui.bdOpen === m.id ? bdForm(m.id) : ""}
        ${ui.emOpen === m.id ? emForm(m.id) : ""}
        ${ui.nkOpen === m.id ? `<form class="nickForm full row" data-id="${m.id}"><input value="${esc(m.nickname || "")}" maxlength="30" placeholder="Apodo (vacío = sin apodo)" autocomplete="off" aria-label="Apodo"><button class="btn sm" type="submit">Guardar</button></form>` : ""}
        ${ui.pwOpen === m.id ? `<form class="resetPwForm full row" data-id="${m.id}"><input placeholder="Nueva contraseña (mín. 6)" minlength="6" maxlength="40" required autocomplete="off"><button class="btn sm" type="submit">Guardar</button></form>` : ""}</li>`; }).join("") || '<li class="empty">Aún no hay miembros.</li>'}</ul>
      <p class="sub m0">“Revisar” marca a quien lleva racha 0 y menos de 4 clases este mes.</p></div>
    <div class="card g0"><h2>Último mes</h2><p class="sub mb6">${plural(days.length, "clase", "clases")} · ${tot} reservas</p>${days.map(d => { const r = bk(d), came = r.rows.filter(b => b.checked_in === true).length, dt = R.parse(d);
      return `<div class="day"><div class="date"><span>${R.DOW[dt.getDay()]}</span><b>${dt.getDate()}</b><span>${R.MON[dt.getMonth()]}</span></div><div class="grow"><div class="name">${R.clsName(d)}</div><div class="meta">${r.n}/${R.CUPO} reservaron · ${came} llegaron</div><div class="bar mt6"><i style="width:${Math.min(100, r.n / R.CUPO * 100)}%"></i></div></div></div>`; }).join("") || '<p class="empty">Aún no hay clases pasadas.</p>'}</div>
    <div class="card"><h2>Meta del club</h2><form id="goalForm" class="row"><input id="goalIn" type="number" min="1" step="5" value="${goal}" aria-label="Asistencias por mes"><button class="btn sm" type="submit">Guardar</button></form><p class="sub m0">Asistencias por mes entre todos. Los miembros ven la barra en “Hoy”.</p></div>
    <button class="btn ghost" data-act="aviso">🔒 Aviso de privacidad</button>
    <button class="btn ghost" data-act="logout">Cerrar sesión</button>
    ${themeBox()}`;
  };

  A.comunidad = () => {
    const seg = `<div class="seg"><button data-act="acom" data-v="mensajes" aria-pressed="${ui.acom === "mensajes"}">Mensajes${unreadTotal() ? " (" + unreadTotal() + ")" : ""}</button><button data-act="acom" data-v="dudas" aria-pressed="${ui.acom === "dudas"}">Dudas${D.questions.filter(q => !q.a).length ? " (" + D.questions.filter(q => !q.a).length + ")" : ""}</button><button data-act="acom" data-v="feed" aria-pressed="${ui.acom === "feed"}">Muro</button></div>`;
    if (ui.acom === "dudas") return `<div><h1>Comunidad</h1></div>${seg}${dudasHTML()}`;
    if (ui.acom === "feed") return `<div><h1>Comunidad</h1></div>${seg}${feedHTML()}`;
    if (ui.chat && D.profiles.some(p => p.id === ui.chat)) return `<div class="row"><button class="btn ghost sm" data-act="chat" data-id="">← Volver</button><h1 class="grow">${esc(nameOf(ui.chat))}</h1></div>
      <div class="card">${chatHTML(ui.chat)}</div>`;
    const last = {}; D.messages.forEach(m => last[m.member_id] = m);
    const convs = members().map(m => ({ m, l: last[m.id] })).sort((a, b) => (b.l ? b.l.created_at : "").localeCompare(a.l ? a.l.created_at : ""));
    return `<div><h1>Comunidad</h1></div>${seg}
    <div class="card"><ul class="plain">${convs.map(({ m, l }) => `<li class="tap" data-act="chat" data-id="${m.id}">${av(m.id)}<div class="grow"><div class="name">${esc(fullName(m))}</div><div class="meta ellip">${l ? (l.sender_id === ME.id ? "Tú: " : "") + esc(l.body) : "Sin mensajes"}</div></div>${unreadIn(m.id).length ? `<span class="pill bad">${unreadIn(m.id).length} nuevo${unreadIn(m.id).length > 1 ? "s" : ""}</span>` : ""}</li>`).join("") || '<li class="empty">Aún no hay miembros.</li>'}</ul></div>`;
  };

  A.eventos = () => {
    const all = D.events.slice(), t = T(), bd = bdUpcoming(D.allBd.map(b => ({ user_id: b.user_id, month: +b.bday.slice(5, 7), day: +b.bday.slice(8, 10), pub: b.public })), 366);
    return `<div><h1>Eventos</h1><p class="sub">Publica un evento y todos los miembros lo verán.</p></div>
    <div class="card"><h2>Nuevo evento</h2><form id="evForm" class="col" data-draft="ev">
      <label>Título<input id="evT" maxlength="60" required></label>
      <div class="grid2"><label>Fecha<input id="evD" type="date" required min="${t}"></label><label>Hora<input id="evH" type="time"></label></div>
      <label>Lugar (opcional)<input id="evP" maxlength="80"></label>
      <label>Descripción<textarea id="evX" rows="4" maxlength="600"></textarea></label>
      <button class="btn" type="submit">Publicar evento</button></form></div>
    <div class="card"><h2>Eventos publicados</h2><ul class="plain">${all.map(e => +ui.evEdit === e.id ? `<li><form id="evEditForm" class="col grow" data-id="${e.id}">
      <label>Título<input name="t" maxlength="60" required value="${esc(e.title)}"></label>
      <div class="grid2"><label>Fecha<input name="d" type="date" required value="${esc(e.date)}"></label><label>Hora<input name="h" type="time" value="${esc(e.time || "")}"></label></div>
      <label>Lugar<input name="p" maxlength="80" value="${esc(e.place || "")}" placeholder="p. ej. Parque, dirección…"></label>
      <label>Descripción<textarea name="x" rows="4" maxlength="600">${esc(e.descr || "")}</textarea></label>
      <div class="row"><button class="btn" type="submit">Guardar cambios</button><button class="btn ghost" type="button" data-act="evEdit" data-id="">Cancelar</button></div></form></li>`
      : `<li><div class="grow"><b>${esc(e.title)}</b><div class="meta">${R.fmt(e.date)}${e.time ? " · " + esc(e.time) + " h" : ""}${e.place ? " · 📍 " + esc(e.place) : " · sin lugar"} · ${e.going.length} participan${e.going.length ? " (" + e.going.map(first).map(esc).join(", ") + ")" : ""}${e.date < t ? " · pasado" : ""}</div></div><button class="btn ghost sm" data-act="evEdit" data-id="${e.id}">Editar</button><button class="btn ghost sm" data-act="evDel" data-id="${e.id}">Borrar</button></li>`).join("") || '<li class="empty">Aún no hay eventos.</li>'}</ul></div>
    <div class="card"><h2>Cumpleaños de tus miembros</h2><ul class="plain">${bd.map(b => `<li>${av(b.user_id)}<div class="grow"><div class="name">${esc(nameOf(b.user_id))}</div><div class="meta">${b.day} ${R.MON[b.month - 1]} · ${bdWhen(b.days)} · ${b.pub ? "visible para todos" : "solo tú lo ves"}</div></div></li>`).join("") || '<li class="empty">Aún nadie ha registrado su cumpleaños.</li>'}</ul></div>`;
  };

  // =====================================================================
  //  Pantallas antes de entrar
  // =====================================================================
  let INV = (() => { try { const v = new URLSearchParams(location.search).get("invita"); return v ? v.replace(/[<>"]/g, "").trim().slice(0, 30) || null : null; } catch (e) { return null; } })();
  function inviteView() {
    const days = R.classDays(T(), R.add(T(), 21)).filter(R.isPack).filter(R.canChange).slice(0, 6);
    return `${brandHead("¡" + INV + " te invita a una clase gratis! 🌅")}
      <div class="card"><h2>Entrenamiento funcional al amanecer</h2><ul class="ticks"><li>Lunes, miércoles y viernes · ${esc(R.HOURS)} am</li><li>Para todos los niveles: ${esc(C.COACH)} adapta cada ejercicio</li><li>Grupos de máximo ${R.CUPO} personas</li></ul>
        <p class="sub m0">Trae agua, toalla y ropa cómoda. Si tienes tapete, tráelo.</p></div>
      <div class="card"><h2>Pide tu clase gratis</h2><form id="invForm" class="col">
        <label>Tu nombre<input id="ivN" required maxlength="60" placeholder="Nombre y apellido"></label>
        <label>¿Qué día te gustaría venir?<select id="ivD">${days.map(d => `<option>${R.fmtD(d)}</option>`).join("")}</select></label>
        <button class="btn" type="submit">Pedir mi lugar a ${esc(C.COACH)} por WhatsApp</button></form>
        <p class="sub m0">${esc(C.COACH)} te confirma tu lugar. ¡Te esperamos!</p></div>
      <button class="btn ghost" data-act="invClose">Ya soy miembro · Entrar</button>`;
  }
  const brandHead = sub => `<div class="hero"><img src="icons/logo-96.png" alt="" width="96" height="96"><h1>${esc(C.CLUB)}</h1><p class="sub">${esc(sub)}</p></div>`;
  function loginView() {
    const L = ui.login, nuevo = L.step === "signup";
    return `${brandHead("Entrenamiento funcional · 5:30 am · " + C.PLACE)}
      <div class="seg"><button data-act="loginMode" data-v="login" aria-pressed="${!nuevo}">Ya soy miembro</button><button data-act="loginMode" data-v="signup" aria-pressed="${nuevo}">Soy nuevo</button></div>
      <div class="card"><h2>${nuevo ? "Crear mi cuenta" : "Entrar"}</h2><form id="loginForm" class="col" data-mode="${nuevo ? "signup" : "login"}">
        <label>Tu correo<input id="emailIn" type="email" autocomplete="email" required placeholder="nombre@correo.com" value="${esc(L.email)}"></label>
        <label>${nuevo ? "Elige una contraseña (mínimo 6 caracteres)" : "Contraseña"}<input id="pwIn" type="password" autocomplete="${nuevo ? "new-password" : "current-password"}" minlength="6" required></label>
        ${nuevo ? `<label>Repite la contraseña<input id="pw2In" type="password" autocomplete="new-password" minlength="6" required></label>` : ""}
        <button class="btn" type="submit">${nuevo ? "Crear cuenta" : "Entrar"}</button></form>
      <p class="sub m0">${nuevo ? "Después llenas un registro corto y " + esc(C.COACH) + " confirma tu alta." : "¿Olvidaste tu contraseña? Escríbele a " + esc(C.COACH) + " y te pone una nueva."}</p></div>
      ${nuevo ? "" : `<a class="btn ghost" href="https://wa.me/${esc(C.PHONE_WA)}?text=${encodeURIComponent("Hola " + C.COACH + ", olvidé mi contraseña de la app del " + C.CLUB + ". Mi correo es: ")}" target="_blank" rel="noopener">Olvidé mi contraseña · WhatsApp</a>`}
      <button class="linkbtn" style="align-self:center;margin-top:6px" data-act="aviso">Aviso de privacidad</button>`;
  }
  const regView = () => `${brandHead("Únete al club")}
    <div class="card"><h2>Tu registro</h2><form id="regForm" class="col">
      <label>Nombre completo<input id="rgN" required maxlength="60" placeholder="Nombre y apellido"></label>
      ${nickOk() ? `<label>Apodo (opcional)<input id="rgK" maxlength="30" placeholder="Como te conocen en el club"></label>` : ""}
      <label>Celular (WhatsApp)<input id="rgT" required maxlength="20" inputmode="tel" placeholder="33 0000 0000"></label>
      <label>Tu objetivo<input id="rgG" maxlength="80" placeholder="ej. constancia, bajar de peso, correr 10K"></label>
      <label>Nivel<select id="rgL"><option>Principiante</option><option>Intermedio</option><option>Avanzado</option></select></label>
      <button class="btn" type="submit">Enviar solicitud</button><p class="sub m0">${esc(C.COACH)} revisa tu solicitud y te confirma.</p></form></div>
    <button class="btn ghost" data-act="logout">Salir</button>`;
  const waitView = () => `${brandHead("Solicitud enviada")}
    <div class="card"><h2>¡Gracias, ${esc((ME.name || "").split(" ")[0])}!</h2><p class="m0">${esc(C.COACH)} revisará tu solicitud. En cuanto te acepte, verás aquí la agenda para reservar tu primera clase.</p>
      <a class="btn" href="https://wa.me/${esc(C.PHONE_WA)}?text=${encodeURIComponent("Hola " + C.COACH + ", ya mandé mi solicitud en la app del " + C.CLUB + ". Soy " + (ME.name || "") + ".")}" target="_blank" rel="noopener">Avisar a ${esc(C.COACH)} por WhatsApp</a>
      <button class="btn ghost" data-act="recheck">Ya me aceptaron · actualizar</button></div>
    <button class="btn ghost" data-act="logout">Salir</button>`;
  const rejectedView = () => `${brandHead("")}<div class="card"><p class="m0">Tu solicitud no fue aceptada. Si crees que es un error, escríbele a ${esc(C.COACH)}.</p></div><button class="btn ghost" data-act="logout">Salir</button>`;

  // =====================================================================
  //  Render
  // =====================================================================
  function demoBar() {
    if (api.mode !== "demo") return "";
    return `<div class="demo"><span><b>Modo demo</b> · datos de ejemplo en este dispositivo</span>
      <label class="demosel">Ver como<select id="demoWho">${api.demoUsers.map(([id, l]) => `<option value="${id}" ${api.demoMe() === id ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <button data-act="demoReset">Reiniciar</button></div>`;
  }
  // Actualizar datos cada 45 s (mensajes nuevos, reservas) si la app está abierta y no se está escribiendo
  setInterval(() => {
    if (document.hidden || !SES || !D || booting || stage() !== "app") return;
    const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) return;
    refresh().then(render).catch(() => { });
  }, 45000);
  const saveAllDrafts = () => document.querySelectorAll("form[data-draft]").forEach(saveDraft);
  window.addEventListener("pagehide", saveAllDrafts);
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveAllDrafts(); if (!document.hidden && SES && D && !booting && stage() === "app") refresh().then(render).catch(() => { }); });

  function render() {
    saveUI();
    const v = $("#view"), nav = $("#tabs"), hdr = $("#hdr");
    const y = window.scrollY, key = stage() + (ME ? ME.role : "") + ui.side + ui.tab + ui.atab, same = render.k === key; render.k = key;
    $("#demo").innerHTML = demoBar();
    const s = stage();
    document.body.classList.toggle("noapp", s !== "app");
    if (s !== "app") {
      hdr.hidden = true; nav.innerHTML = "";
      v.innerHTML = ui.aviso ? avisoView() : s === "login" ? (INV ? inviteView() : loginView()) : s === "reg" ? regView() : s === "wait" ? waitView() : s === "rejected" ? rejectedView() : loadingView();
      window.scrollTo(0, 0); return;
    }
    hdr.hidden = false;
    const coach = coachSide(), tabs = coach ? AT : MT, cur = coach ? ui.atab : ui.tab;
    const pend = D.profiles.filter(p => p.role === "pending" && p.name).length;
    $("#hdrSub").textContent = coach ? "Panel del coach" : "Funcional · 5:30 am";
    $("#roleSw").innerHTML = isCoach() ? `<button data-act="side" data-v="member" aria-pressed="${!coach}">Miembro</button><button data-act="side" data-v="coach" aria-pressed="${coach}">Coach</button>` : "";
    nav.innerHTML = tabs.map(([k, l]) => `<button data-tab="${k}" ${k === cur ? 'aria-current="page"' : ""}>${ICON[k === "comunidad" ? "comunidad" : k]}<span>${l}${k === "altas" && pend ? " (" + pend + ")" : ""}</span>${k === "comunidad" ? dot(comCount()) : ""}${k === "clase" && coach ? dot(vidTodo().length + newWaivers().length) : ""}</button>`).join("");
    const f = coach ? A[ui.atab] : M[ui.tab];
    try { v.innerHTML = ui.aviso ? avisoView() : ui.cartaFull ? cartaDoc(ui.cartaFull) : f(); } catch (e) { console.error(e); v.innerHTML = `<div class="card"><p>Hubo un error al mostrar esta pantalla.</p><pre class="meta">${esc(e.message)}</pre></div>`; }
    const ch = $("#chat"); if (ch) { ch.scrollTop = ch.scrollHeight; markSeen(coach ? ui.chat : ME.id); }
    window.scrollTo(0, same ? y : 0);
    try { restoreDrafts(); } catch (e) { console.warn(e); }
    try { initSig(); } catch (e) { console.warn(e); }
    if (s === "app" && !coach && ui.tab === "comunidad" && ui.com === "feed" && newPosts().length) { markFeedSeen(); setTimeout(updateBadges, 0); }
    try { payPopup(); } catch (e) { console.warn(e); }
  }
  function stage() {
    if (!SES) return "login";
    if (!ME || !D && ["member", "coach"].includes(ME.role)) return "loading";
    if (ME.role === "rejected") return "rejected";
    if (ME.role === "pending") return ME.name ? "wait" : "reg";
    return "app";
  }

  // Un solo arranque a la vez; si algo falla se muestra el error con "Reintentar"
  let booting = null, bootErr = null;
  function boot() {
    if (booting) return booting;
    booting = (async () => {
      bootErr = null;
      try {
        SES = await withTimeout(api.session(), 15000);
        if (SES) {
          ME = await withTimeout(api.profile(), 15000);
          if (ME && !isCoach() && ui.side === "coach") ui.side = "member";
          let first = false; try { first = !localStorage.getItem("5am-ui"); } catch (e) { }
          if (ME && isCoach() && first) ui.side = "coach";
          if (ME && ["member", "coach"].includes(ME.role)) await withTimeout(refresh(), 20000);
        } else { ME = null; D = null; }
      } catch (e) { console.error(e); bootErr = e.message || "No se pudo conectar"; }
      render();
    })().finally(() => { booting = null; });
    return booting;
  }
  function withTimeout(pr, ms) {
    return Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error("La conexión tardó demasiado. Revisa tu internet.")), ms))]);
  }
  const loadingView = () => bootErr
    ? `${brandHead("")}<div class="card"><h2>No se pudo cargar</h2><p class="sub m0">${esc(bootErr)}</p><button class="btn" data-act="recheck">Reintentar</button></div><button class="btn ghost" data-act="logout">Cerrar sesión</button>`
    : `<p class="empty">Cargando…</p>`;

  // =====================================================================
  //  Eventos de la interfaz
  // =====================================================================
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-tab],[data-act]"); if (!t || t.disabled) return;
    if (t.dataset.tab) { ui.cartaFull = null; ui.aviso = false; ui.cartaDone = false; if (coachSide()) ui.atab = t.dataset.tab; else ui.tab = t.dataset.tab; ui.chat = null; render(); refresh().then(render).catch(() => { }); return; }
    const a = t.dataset.act, id = t.dataset.id, v = t.dataset.v, d = t.dataset.d, on = t.dataset.on === "1";
    const pid = id && /^\d+$/.test(id) ? +id : id;
    switch (a) {
      case "side": ui.side = v; return render();
      case "rk": ui.rk = v; return render();
      case "com": ui.com = v; return render();
      case "goCarta": ui.cartaFull = null; ui.tab = "perfil"; ui.pf = "carta"; render(); return window.scrollTo(0, 0);
      case "cartaNew": ui.cartaNew = true; render(); return window.scrollTo(0, 0);
      case "aviso": ui.aviso = true; ui.avisoY = window.scrollY; render(); return window.scrollTo(0, 0);
      case "avisoClose": { const y = ui.avisoY || 0; ui.aviso = false; render(); return window.scrollTo(0, y); }
      case "cartaClose": ui.cartaFull = null; return render();
      case "cartaPrint": return window.print();
      case "sigClear": { const c = document.getElementById("sigPad"); if (c && c._clear) c._clear(); cartaCheck(); return; }
      case "cartaDoneHoy": ui.cartaDone = false; ui.tab = "hoy"; render(); return window.scrollTo(0, 0);
      case "wvSeen": { const last = (D.waivers || []).reduce((m, w) => w.created_at > m ? w.created_at : m, ""); try { localStorage.setItem(WV_KEY, last || new Date().toISOString()); } catch (e) { } return render(); }
      case "cartaView": return api.waiver(pid).then(w => { ui.cartaFull = w; render(); window.scrollTo(0, 0); }).catch(e => toast(e.message || "No se pudo abrir", true));
      case "goFeed": ui.tab = "comunidad"; ui.com = "feed"; return render();
      case "bdWish": { ui.tab = "comunidad"; ui.com = "feed"; render(); const x = $("#postIn"); if (x) { x.value = `¡Feliz cumpleaños, ${first(id)}! 🎂🎉 Que tengas un día increíble.`; x.focus(); x.scrollIntoView({ block: "center" }); } return; }
      case "acom": ui.acom = v; ui.chat = null; return render();
      case "pf": ui.pf = v; return render();
      case "bm": ui.bm = v; return render();
      case "cday": ui.cday = v; return render();
      case "hAll": ui.hAll = v === "1"; return render();
      case "wsEdit": ui.wsEdit = d; return render();
      case "wsHist": ui.tab = "perfil"; ui.pf = "historial"; ui.wsHist = d; ui.wsEdit = d; render();
        return setTimeout(() => { const c = document.getElementById("wsCard"); if (c) c.scrollIntoView({ block: "center" }); }, 50);
      case "share": return openShare(d);
      case "theme": try { localStorage.setItem("5am-theme", v); } catch (e) { } applyTheme(v); return render();
      case "chat": ui.chat = id || null; return render();
      case "msgTo": ui.atab = "comunidad"; ui.acom = "mensajes"; ui.chat = id; return render();
      case "payOpen": ui.payOpen = ui.payOpen === id ? null : id; return render();
      case "copy": return copy(v);
      case "draftDel": clearDraft(v); return render();
      case "vidSent": { const L = vidSent().filter(x => x.slice(0, 10) >= R.add(T(), -30)); L.push(d + "|" + id); try { localStorage.setItem(VS_KEY, JSON.stringify(L)); } catch (e) { } toast("Listo, video mandado"); return render(); }
      case "star": { const n = +v; $("#fE").value = n; t.parentElement.querySelectorAll("button").forEach((b, i) => { b.textContent = i < n ? "★" : "☆"; b.classList.toggle("on", i < n); }); return; }
      case "book": return act(async () => { const st = await api.book(d); toast(st === "wait" ? "Estás en lista de espera" : "Reservado: " + R.fmtD(d) + ", 5:30 am"); });
      case "cancel": return act(() => api.cancel(d), "Listo, reserva cancelada");
      case "bookRemote": return act(async () => { try { await api.bookRemote(d); } catch (e) { if (/book_remote|function|schema cache/i.test(e.message)) { D.bookingsRemote = false; throw new Error("Esta opción aún no está activa"); } throw e; } }, "📹 Listo: lo haces fuera. Manda tu video a " + C.COACH);
      case "ci": return act(() => api.checkin(ui.cday, id, v === "1"));
      case "resDel": return act(() => api.deleteResult(d));
      case "like": return act(() => api.toggleLike(pid, on));
      case "pin": return act(() => api.pinPost(pid, on));
      case "delPost": if (!sure("¿Borrar esta publicación?")) return; return act(() => api.deletePost(pid), "Publicación borrada");
      case "kudo": return act(() => api.setKudo(d, id, on), on ? "🔥 ¡Aplauso enviado!" : "");
      case "kudoSeen": { const last = (D.kudos || []).reduce((m, k) => (k.created_at || "") > m ? k.created_at : m, ""); try { localStorage.setItem(KS_KEY, last || new Date().toISOString()); } catch (e) { } return render(); }
      case "missSent": { const o = missSent(); o[id] = T(); try { localStorage.setItem(MISS_KEY, JSON.stringify(o)); } catch (e) { } toast("Listo · si no reserva, vuelve a salir en una semana"); return render(); }
      case "guestDel": if (!sure("¿Quitar a este invitado de la clase?")) return; return act(() => api.deleteGuest(pid), "Invitado quitado");
      case "invClose": INV = null; try { history.replaceState(null, "", location.pathname); } catch (e) { } return render();
      case "plDel": return act(() => api.setClassPlace(d, null), "Lugar quitado para este día");
      case "benchDone": return act(() => api.addBenchDone(v, d), "✓ Confirmado · te aviso otra vez en 4 meses");
      case "benchUse": { const w = D.wods.find(x => x.class_date === d), f = $("#wodForm"); if (!w || !f) return;
        const set = (k, v) => { const x = $("#" + k); if (x) x.value = v == null ? "" : v; };
        set("wT", w.title); set("wTy", w.type); set("wSL", w.score_label || ""); set("wCp", w.cap || ""); set("wN", w.note || ""); set("wI", (w.items || []).map(i => i.filter(Boolean).join(", ")).join("\n"));
        const cb = $("#wB"); if (cb) cb.checked = true; saveDraft(f); f.scrollIntoView({ behavior: "smooth", block: "start" }); return toast("Copiado al formulario · revisa y guarda"); }
      case "evGo": return act(() => api.setGoing(pid, on), on ? "¡Anotado!" : "Participación cancelada");
      case "evEdit": ui.evEdit = id || null; return render();
      case "evDel": if (!sure("¿Borrar este evento?")) return; return act(() => api.deleteEvent(pid), "Evento borrado");
      case "measDel": return act(() => api.deleteMeasurement(pid), "Medición borrada");
      case "approveTrial": {
        // 2 semanas gratis = las 6 clases de lun/mié/vie a partir de hoy; después le toca pagar
        let until = R.packDaysFrom(R.today(), 6)[5];
        const pre = C.PREPAGO_HASTA; if (pre && R.today() < R.nextPayDay(pre) && pre > until) until = pre;
        const nm = first(id);
        if (!sure(`¿Aceptar a ${nm} con 2 semanas gratis (hasta el ${R.fmtD(until)})?`)) return;
        return act(async () => { await api.setRole(id, "member"); await api.registerPayment(id, { method: "Prueba gratis 2 semanas", paid_until: until }); }, `Aceptado · gratis hasta el ${R.fmtD(until)}, primer pago ${R.fmtD(R.nextPayDay(until))}`);
      }
      case "approve": {
        // Hasta la próxima fecha de pago del club, los nuevos entran ya pagados (PREPAGO_HASTA)
        const pre = C.PREPAGO_HASTA, prepaid = pre && R.today() < R.nextPayDay(pre);
        if (prepaid) return act(async () => { await api.setRole(id, "member"); await api.registerPayment(id, { method: "Pago de arranque", paid_until: pre }); }, "Aceptado · al corriente, próximo pago " + R.fmtD(R.nextPayDay(pre)));
        return act(async () => { await api.setRole(id, "member"); ui.atab = "pagos"; ui.payOpen = id; }, "Aceptado. Registra su primer pago.");
      }
      case "memDel": { const nm = fullName(prof(id)), hasW = !!waiverOf(id);
        if (!sure(`¿Eliminar a ${nm} definitivamente?\n\nSe borran su cuenta y TODOS sus datos: reservas, resultados, pagos, mensajes${hasW ? " y su carta responsiva firmada" : ""}. No se puede deshacer.${hasW ? "\n\nConsejo: antes guarda su carta en PDF (Ver carta → Imprimir)." : ""}`)) return;
        if (api.mode !== "demo") { const t = prompt(`Para confirmar escribe: BORRAR`); if (!t || t.trim().toUpperCase() !== "BORRAR") return toast("No se eliminó a nadie"); }
        return act(() => api.deleteMember(id), nm + " eliminado"); }
      case "reject": if (!sure("¿Rechazar esta solicitud?")) return; return act(() => api.setRole(id, "rejected"), "Solicitud rechazada");
      case "remind": { const m = prof(id), x = ms(id), pu = x && x.paid_until, ps = R.payState(pu);
        return copy(`Hola ${first(id)}, ${ps.k === "warn" ? "tu paquete de " + R.PACK + " clases terminó el " + R.fmt(pu) + ". Te quedan clases de cortesía hasta el " + R.fmtD(R.graceEnd(pu)) + "." : "tu paquete del " + C.CLUB + " ya terminó y la app no te deja reservar."} Cuando puedas, me pasas el pago (efectivo o transferencia) y lo registro.${payCfg().clabe ? " CLABE: " + payCfg().clabe + (payCfg().bank ? " (" + payCfg().bank + ")" : "") + (payCfg().price ? ", $" + payCfg().price.toLocaleString("es-MX") + " MXN" : "") + ". Mándame el comprobante por WhatsApp." : ""} ¡Gracias! 💪`); }
      case "install": if (installEvt) { installEvt.prompt(); installEvt = null; } return;
      case "logout": return api.signOut().then(() => { SES = null; ME = null; D = null; ui.login = { step: "login", email: "" }; render(); });
      case "loginMode": ui.login.step = v; return render();
      case "goChat": ui.tab = "comunidad"; ui.com = "coach"; return render();
      case "goPerfil": ui.tab = "perfil"; ui.pf = "perfil"; return render();
      case "goBd": ui.tab = "perfil"; ui.pf = "perfil"; render(); { const c = document.getElementById("bdCard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "center" }); } return;
      case "goEm": ui.tab = "perfil"; ui.pf = "perfil"; render(); { const c = document.getElementById("emCard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "center" }); } return;
      case "bdOpen": ui.bdOpen = ui.bdOpen === id ? null : id; return render();
      case "emOpen": ui.emOpen = ui.emOpen === id ? null : id; return render();
      case "pwOpen": ui.pwOpen = ui.pwOpen === id ? null : id; return render();
      case "nkOpen": ui.nkOpen = ui.nkOpen === id ? null : id; return render();
      case "recheck": return boot();
      case "demoReset": api.demoReset(); return boot().then(() => toast("Demo reiniciada"));
    }
  });

  document.addEventListener("change", e => {
    if (e.target.id === "demoWho") { api.demoSwitch(e.target.value); ui.side = e.target.value === "coach" ? "coach" : "member"; return boot(); }
    if (e.target.id === "fCapHit") { const hit = e.target.checked; $("#gDone").hidden = hit; $("#gMiss").hidden = !hit; }
    if (e.target.id === "postImg") { const f = e.target.files[0]; $("#postImgName").textContent = f ? f.name : ""; }
  });

  const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ""; };
  const num = id => { const s = val(id).replace(",", "."); return s === "" ? null : +s; };
  function resizeImage(file, max = 1280) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error("No se pudo leer la foto")), "image/jpeg", .82); };
      img.onerror = () => rej(new Error("No se pudo leer la foto")); img.src = url;
    });
  }

  document.addEventListener("submit", e => {
    const f = e.target; e.preventDefault();
    switch (f.id) {
      case "loginForm": {
        const email = val("emailIn").toLowerCase(), pw = document.getElementById("pwIn").value; ui.login.email = email;
        if (f.dataset.mode === "signup") {
          if (pw !== document.getElementById("pw2In").value) return toast("Las contraseñas no coinciden");
          return act(async () => { await api.signUp(email, pw); await boot(); });
        }
        return act(async () => { await api.signIn(email, pw); await boot(); });
      }
      case "pwForm": {
        const a = val("pwNew"), b = val("pwNew2");
        if (a !== b) return toast("Las contraseñas no coinciden");
        return act(async () => { await api.changePassword(a); f.reset(); }, "Contraseña cambiada");
      }
      case "regForm": return act(async () => { await api.updateProfile(Object.assign({ name: val("rgN"), phone: val("rgT"), goal: val("rgG"), level: val("rgL") }, nickOk() ? { nickname: val("rgK").trim() || null } : {})); ME = await api.profile(); }, "Solicitud enviada");
      case "meForm": return act(() => api.updateProfile(Object.assign({ name: val("meN"), phone: val("meT"), level: val("meL"), hide_rank: val("meH") === "1" }, nickOk() ? { nickname: val("meK").trim() || null } : {})), "Datos guardados");
      case "bdayForm": return act(() => api.saveBirthday(val("bdY"), val("bdV") === "1"), "Cumpleaños guardado");
      case "wsForm": {
        const row = { class_date: f.dataset.d, hr_avg: num("wsA"), hr_max: num("wsM"), kcal: num("wsK"), minutes: num("wsT") };
        if ([row.hr_avg, row.hr_max, row.kcal, row.minutes].every(x => x == null)) return toast("Escribe al menos un dato");
        ui.wsEdit = null;
        return act(() => api.saveWatch(row), "Datos del reloj guardados");
      }
      case "resForm": {
        const type = f.dataset.type; let data;
        if (type === "time") { const done = !$("#fCapHit").checked; if (done && !(num("fMin") || num("fSec"))) return toast("Escribe tu tiempo", true); data = done ? { done: true, time: (num("fMin") || 0) * 60 + (num("fSec") || 0) } : { done: false, missR: 0, missP: num("fMP") || 0 }; }
        else if (type === "emom") data = { intervals: num("fI") || 0, total: num("fT") || 0 };
        else if (type === "reps") data = { total: num("fT") || 0 };
        else if (type === "rounds") data = { rounds: num("fR") || 0 };
        else if (type === "weight") data = { kg: num("fK") || 0 };
        else data = { rounds: num("fR") || 0, reps: num("fP") || 0 };
        return act(() => api.saveResult({ class_date: T(), type, data, stars: +val("fE") || 0, shared: val("fShare") === "1" }), "Resultado guardado · +5 pts");
      }
      case "postForm": { const text = val("postIn"), file = $("#postImg").files[0];
        return act(async () => { const blob = file ? await resizeImage(file, api.mode === "demo" ? 800 : 1280) : null; await api.addPost(text, blob); }, "Publicado"); }
      case "qForm": return act(() => api.ask(val("qIn")), "Pregunta enviada");
      case "chatForm": { const body = val("chatIn"); return act(() => api.sendMessage(f.dataset.member, body), "Mensaje enviado ✓"); }
      case "cartaForm": {
        const c = CA(), sig = document.getElementById("sigPad"), radio = n => { const x = f.querySelector(`input[name="${n}"]:checked`); return x ? x.value === "1" : null; };
        const answers = c.QUESTIONS.map((_, i) => radio("q" + i)), img = radio("img"), minor = $("#cfMin").checked;
        if (answers.some(a => a === null) || img === null) return toast("Contesta todas las preguntas", true);
        if (answers.some(Boolean) && !val("cfO").trim()) { $("#cfO").focus(); return toast("Explica en Observaciones las respuestas «Sí»", true); }
        if (minor && (!val("cfTN").trim() || !val("cfTP").trim())) { $("#cfTN").focus(); return toast("Escribe el nombre y parentesco del tutor", true); }
        if (!sig || !sig.dataset.ink) { sig && sig.scrollIntoView({ block: "center" }); return toast("Falta tu firma", true); }
        const data = { name: val("cfN").trim(), birth: val("cfB"), phone: val("cfT").trim(), email: val("cfE").trim(), em_contact: val("cfC").trim(), em_phone: val("cfCT").trim(),
          allergies: val("cfA").trim(), insurance: val("cfS").trim(), answers, obs: val("cfO").trim(), minor, tutor_name: minor ? val("cfTN").trim() : null, tutor_rel: minor ? val("cfTP").trim() : null,
          place: val("cfL").trim(), signed_on: T(), ua: navigator.userAgent.slice(0, 200) };
        const row = { version: c.VERSION, data, signature: sig.toDataURL("image/png"), signed_name: minor ? data.tutor_name : data.name, health_consent: true, image_ok: img, has_yes: answers.some(Boolean) };
        return act(async () => { await api.signWaiver(row); clearDraft("carta"); ui.cartaNew = false; ui.cartaDone = true;
          if (D.emergency && !emOf(ME.id) && data.em_contact) { try { await api.saveEmergency(ME.id, data.em_contact, data.em_phone); } catch (e) { console.warn(e); } } window.scrollTo(0, 0); }, "✅ Carta firmada y guardada. ¡Gracias!");
      }
      case "guestForm": { const name = val("gN").trim(), by = val("gBy"); if (!name) return toast("Escribe el nombre", true);
        if (by && invUsed(by, f.dataset.d.slice(0, 7)).length && !sure(first(by) + " ya usó su invitación gratis de este mes. ¿Agregar de todos modos?")) return;
        return act(() => api.addGuest(f.dataset.d, name, by || null), "🎟️ " + name + " agregado a la clase"); }
      case "invForm": { const name = val("ivN").trim(), day = val("ivD"); if (!name) return toast("Escribe tu nombre", true);
        location.href = `https://wa.me/${C.PHONE_WA}?text=${encodeURIComponent(`Hola ${C.COACH} 👋 Soy ${name}. ${INV} me invitó a una clase gratis en el ${C.CLUB}. ¿Puedo ir el ${day}? 🌅`)}`; return; }
      case "addAttForm": { const uid = val("aaU"); if (!uid) return toast("Elige a quién agregar", true); return act(() => api.addAttendance(f.dataset.d, uid), first(uid) + " · llegó ✓ (puntos y racha)"); }
      case "plForm": { const n = val("plN").trim(); if (!n) return toast("Escribe el lugar", true);
        return act(() => api.setClassPlace(f.dataset.d, n, null, $("#plS").checked), "📍 Lugar guardado" + ($("#plS").checked ? " desde el " + R.fmtD(f.dataset.d) : "")); }
      case "ccForm": { const n = val("ccN"); return act(() => api.setClassCoach(f.dataset.d, n && n.toLowerCase() !== C.COACH.toLowerCase() ? n : null), n ? "Coach guardado: " + n : "Coach: " + C.COACH); }
      case "wodForm": {
        const items = val("wI").split("\n").map(l => l.trim()).filter(Boolean).map(l => { const i = l.lastIndexOf(","); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ""]; });
        const vis = wodVisAt(f.dataset.d, val("wVis"));
        return act(async () => { await api.saveWod({ class_date: f.dataset.d, title: val("wT"), type: val("wTy"), cap: num("wCp"), note: val("wN"), items, visible_at: vis, score_label: val("wSL").trim() || null, benchmark: !!($("#wB") && $("#wB").checked) }); clearDraft("wod-" + f.dataset.d); }, vis && new Date(vis) > new Date() ? "Guardado · visible desde las " + val("wVis").replace(/^0/, "") : "Entrenamiento publicado");
      }
      case "evEditForm": { const g = n => f.elements[n].value.trim(); return act(async () => { await api.updateEvent(+f.dataset.id, { title: g("t"), date: g("d"), time: g("h") || null, place: g("p") || null, descr: g("x") || null }); ui.evEdit = null; }, "Evento actualizado"); }
      case "evForm": return act(async () => { await api.saveEvent({ title: val("evT"), date: val("evD"), time: val("evH") || null, place: val("evP") || null, descr: val("evX") || null }); clearDraft("ev"); }, "Evento publicado");
      case "bodyForm": {
        const m = { date: val("bdD"), w: num("bdW"), f: num("bdF"), m: num("bdM"), c: num("bdC"), note: val("bdN") || null };
        if ([m.w, m.f, m.m, m.c].every(x => x == null)) return toast("Escribe al menos una medida");
        return act(() => api.addMeasurement(m), "Medición guardada");
      }
      case "payCfgForm": { const c = ($("#pcC").value || "").replace(/\D/g, "");
        if (c && c.length !== 18) return toast("La CLABE debe tener 18 dígitos", true);
        return act(() => api.saveSettings({ pay_clabe: c || null, pay_bank: $("#pcB").value.trim() || null, pay_holder: $("#pcH").value.trim() || null, pay_price: Math.max(0, num("pcP") || 0) || null }), "Datos guardados"); }
      case "goalForm": return act(() => api.saveSettings({ goal: Math.max(1, num("goalIn") || 120) }), "Meta guardada");
    }
    if (f.classList.contains("cmForm")) { const text = f.querySelector("input").value.trim(); return act(() => api.addComment(+f.dataset.id || f.dataset.id, text)); }
    if (f.classList.contains("ansForm")) { const a = f.querySelector("input").value.trim(); return act(() => api.answer(+f.dataset.id || f.dataset.id, a), "Respuesta publicada"); }
    if (f.classList.contains("bdCoachForm")) {
      const uid = f.dataset.id, d = f.elements.d.value;
      return act(async () => { await api.setBirthdayFor(uid, d); ui.bdOpen = null; }, d ? "Cumpleaños guardado" : "Cumpleaños borrado");
    }
    if (f.classList.contains("emForm")) {
      const uid = f.dataset.id, n = f.elements.n.value.trim(), t = f.elements.t.value.trim();
      return act(async () => { await api.saveEmergency(uid, n, t); ui.emOpen = null; }, n || t ? "Contacto de emergencia guardado" : "Contacto de emergencia borrado");
    }
    if (f.classList.contains("nickForm")) {
      const v = f.querySelector("input").value.trim(), uid = f.dataset.id;
      return act(async () => { await api.setNickname(uid, v || null); ui.nkOpen = null; }, v ? "Apodo guardado" : "Apodo borrado");
    }
    if (f.classList.contains("resetPwForm")) {
      const pw = f.querySelector("input").value.trim(), uid = f.dataset.id;
      if (pw.length < 6) return toast("Mínimo 6 caracteres");
      return act(async () => { await api.resetPassword(uid, pw); ui.pwOpen = null; copy("Hola " + first(uid) + ", tu nueva contraseña de la app del " + C.CLUB + " es: " + pw + "  (puedes cambiarla en Perfil)."); }, "Contraseña nueva guardada · mensaje copiado");
    }
    if (f.classList.contains("payForm")) {
      const fd = new FormData(f), uid = f.dataset.id, pu = fd.get("until");
      return act(async () => { await api.registerPayment(uid, { method: fd.get("method"), amount: fd.get("amount") ? +fd.get("amount") : null, paid_until: pu, plan: fd.get("plan") || "all" }); ui.payOpen = null; }, "Pago registrado hasta el " + R.fmt(pu));
    }
  });

  // Actualiza al volver a la app
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && stage() === "app") {
      const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
      refresh().then(render).catch(() => { });
    }
  });
  api.onAuthChange((ev) => { if (ev === "SIGNED_OUT") { SES = null; ME = null; D = null; render(); } });

  // App instalable / sin conexión
  // Actualización automática: si hay una versión nueva publicada, se recarga sola (una vez)
  const APP_V = "82";
  async function checkVersion() {
    if (location.protocol !== "https:") return;
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
      const v = String((await r.json()).v || ""); if (!v || v === APP_V) return;
      if (sessionStorage.getItem("5am-upd") === v) return; sessionStorage.setItem("5am-upd", v);
      if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
      if (navigator.serviceWorker) { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(x => x.update().catch(() => { }))); }
      const q = new URLSearchParams(location.search); q.set("u", v); location.replace(location.pathname + "?" + q + location.hash);
    } catch (e) { }
  }
  checkVersion();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkVersion(); });
  if ("serviceWorker" in navigator && location.protocol === "https:" && !location.hostname.endsWith("claude.ai") && !location.hostname.includes("claudeusercontent")) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => r.update()).catch(() => { });
  }

  boot();
})();
