// Modo demo: misma interfaz que api-supabase.js, pero con datos de ejemplo
// guardados solo en este dispositivo (localStorage).
window.makeDemoApi = function () {
  const KEY = "5am-app-demo-v1";
  const COLORS = ["#8a6f5a", "#5f7a6b", "#7a6a8a", "#9a7b45", "#5b6f86", "#86605f", "#6b7f4f", "#7d6b58", "#5f6f6f", "#8b5f73", "#6e7a8c", "#9a6a4a"];
  let mem = null;
  const load = () => { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem(KEY)); } catch (e) { mem = null; } if (!mem || !mem.v) mem = seed(); return mem; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { } };
  const nid = () => Date.now() + Math.floor(Math.random() * 1000);
  const ts = (minAgo) => new Date(Date.now() - minAgo * 60000).toISOString();
  const clone = x => JSON.parse(JSON.stringify(x));
  const wait = () => new Promise(r => setTimeout(r, 60));

  function seed() {
    const T = R.today();
    const names = ["Ana Ruiz", "Diego Álvarez", "Sofía Navarro", "Luis Ortega", "Mariana Gil", "Jorge Peña", "Valeria Cruz", "Pablo Ibarra", "Renata Lugo", "Andrés Mora"];
    const levels = ["Intermedio", "Avanzado", "Intermedio", "Principiante", "Avanzado", "Principiante", "Intermedio", "Principiante", "Avanzado", "Principiante"];
    const profiles = names.map((n, i) => ({ id: "m" + (i + 1), name: n, phone: "33 " + (1000 + i * 37) + " " + (2000 + i * 91), goal: "", level: levels[i], role: "member", color: COLORS[i], hide_rank: false, created_at: ts(60 * 24 * (90 - i * 5)) }));
    profiles.push({ id: "coach", name: "Emilio", phone: "", goal: "", level: "Avanzado", role: "coach", color: "#a04e14", hide_rank: true, created_at: ts(60 * 24 * 120) });
    profiles.push({ id: "a1", name: "Carla Mendoza", phone: "33 1234 5678", goal: "Bajar de peso y constancia", level: "Principiante", role: "pending", color: COLORS[10], hide_rank: false, created_at: ts(180) });
    profiles.push({ id: "a2", name: "Tomás Reyes", phone: "33 8765 4321", goal: "Condición para correr 10K", level: "Intermedio", role: "pending", color: COLORS[11], hide_rank: false, created_at: ts(60 * 26) });
    profiles.push({ id: "new", name: null, phone: null, goal: null, level: "Principiante", role: "pending", color: COLORS[3], hide_rank: false, created_at: ts(1) });

    // "pagado hasta" relativo a hoy, en clases (positivo = clases restantes)
    const payOff = [8, 5, 1, 10, -2, 7, 3, -5, 11, 2];
    const memberships = profiles.filter(p => p.role === "member").map((p, i) => {
      const pu = payOff[i] >= 0 ? R.packDaysFrom(T, payOff[i] + 1)[payOff[i]] : R.add(T, payOff[i] * 2 - 1);
      return { user_id: p.id, paid_until: pu, last_pay: R.add(pu, -28), method: i % 3 ? "Transferencia" : "Efectivo" };
    });

    const bookings = [], ids = profiles.filter(p => p.role === "member").map(p => p.id);
    let h = 7;
    for (const d of R.classDays(R.add(T, -45), R.add(T, 14))) {
      const past = d < T || (d === T && d !== R.nextClass());
      const n = past ? 6 + (h % 6) : d === R.nextClass() ? 9 : (h % 8);
      for (let i = 0; i < n; i++) {
        const u = ids[(h + i * 3) % ids.length];
        if (bookings.some(b => b.class_date === d && b.user_id === u)) continue;
        bookings.push({ class_date: d, user_id: u, status: "booked", checked_in: past ? ((i + h) % 7 !== 0) : null, created_at: ts(60 * 24 * 3 - i) });
      }
      h = (h * 31 + 11) % 97;
    }
    // Ana no está en la próxima clase para poder probar "Reservar"
    const nx = R.nextClass();
    const fi = bookings.findIndex(b => b.class_date === nx && b.user_id === "m1"); if (fi >= 0) bookings.splice(fi, 1);

    const wods = [{ class_date: nx, title: "AMRAP 20 min", type: "amrap", cap: null, note: "Calentamiento: 5 min de movilidad y trote suave.", items: [["Sentadillas", "15"], ["Lagartijas", "10"], ["Mountain climbers", "20"], ["Burpees", "5"]] }];
    // Historial de ejemplo: entrenamientos de las últimas semanas
    const PAST = [["AMRAP 20 min", "amrap", [["Sentadillas", "15"], ["Lagartijas", "10"], ["Mountain climbers", "20"], ["Burpees", "5"]]],
      ["EMOM 20 min", "emom", [["Fondos en banco", "12"], ["Burpees", "8-10"], ["Sentadillas con salto", "12-15"], ["Mountain climbers", "30"], ["Plancha", "40 s"]]],
      ["Partner WOD: 100-80-60", "time", [["Remo con liga", "100"], ["Wall balls", "80"], ["Abdominales", "60"]]],
      ["Pilates y estiramiento", "none", [["Movilidad de cadera", "10 min"], ["Pilates core", "25 min"], ["Estiramiento", "15 min"]]]];
    R.classDays(R.add(T, -30), R.add(T, -1)).forEach((d, i) => { const k = R.isYoga(d) ? PAST[3] : PAST[i % 3]; wods.push({ class_date: d, title: k[0], type: k[1], cap: k[1] === "time" ? 25 : null, note: "", items: k[2] }); });
    const lastCls = R.classDays(R.add(T, -7), R.add(T, -1)).pop() || T;
    { const lw = wods.find(w => w.class_date === lastCls); if (lw) Object.assign(lw, { title: PAST[0][0], type: "amrap", cap: null, items: PAST[0][2] }); }
    const results = [
      { id: 1, class_date: lastCls, user_id: "m5", type: "amrap", data: { rounds: 7, reps: 8 }, stars: 5, shared: true, created_at: ts(600) },
      { id: 2, class_date: lastCls, user_id: "m2", type: "amrap", data: { rounds: 7, reps: 2 }, stars: 4, shared: true, created_at: ts(610) },
      { id: 3, class_date: lastCls, user_id: "m9", type: "amrap", data: { rounds: 6, reps: 14 }, stars: 5, shared: true, created_at: ts(620) },
      { id: 4, class_date: lastCls, user_id: "m1", type: "amrap", data: { rounds: 6, reps: 3 }, stars: 4, shared: true, created_at: ts(630) }
    ];
    const posts = [
      { id: 3, user_id: "coach", text: "Reto de la semana: no faltes a ninguna clase y sube tu racha 🔥", img: null, pinned: true, created_at: ts(60 * 20), likes: ["m1", "m2", "m4", "m6"], comments: [] },
      { id: 2, user_id: "m5", text: "7 rondas + 8. Nuevo récord personal en el AMRAP.", img: null, pinned: false, created_at: ts(120), likes: ["m2", "m3", "m9"], comments: [{ id: 21, user_id: "m2", text: "¡Qué nivel!", created_at: ts(100) }] },
      { id: 1, user_id: "m3", text: "Amanecer desde la cancha hoy. Vale cada madrugada.", img: null, pinned: false, created_at: ts(300), likes: ["m1", "m5"], comments: [] }
    ];
    const questions = [
      { id: 1, user_id: "m4", q: "¿Puedo hacer las lagartijas con rodillas apoyadas mientras agarro fuerza?", a: "Sí, regístralo igual. En 3–4 semanas pasamos a completas.", created_at: ts(60 * 30), answered_at: ts(60 * 29) },
      { id: 2, user_id: "m8", q: "¿Qué llevo si llueve?", a: null, created_at: ts(60 * 5), answered_at: null }
    ];
    const messages = [
      { id: 1, member_id: "m1", sender_id: "coach", body: "¡Bienvenida Ana! Cualquier duda me escribes por aquí.", created_at: ts(60 * 48), read_at: ts(60 * 47) },
      { id: 2, member_id: "m1", sender_id: "m1", body: "Gracias Emilio, el lunes llego 5:20.", created_at: ts(60 * 47), read_at: ts(60 * 46) },
      { id: 3, member_id: "m7", sender_id: "m7", body: "Emilio, ¿el viernes es en parejas?", created_at: ts(90), read_at: null }
    ];
    const events = [
      { id: 1, title: "Caminata al amanecer", date: R.add(T, 10), time: "6:00", place: "Bosque de La Primavera", descr: "Ruta de 8 km, nivel fácil. Trae agua y lámpara.", created_at: ts(60 * 24), going: ["m2", "m3", "m5"] },
      { id: 2, title: "Posada del club", date: R.add(T, 16), time: "19:00", place: "Casa club Las Cañadas", descr: "Cada quien trae algo para compartir.", created_at: ts(60 * 24), going: ["m1", "m4"] }
    ];
    const birthdays = [{ user_id: "m3", bday: "1991-" + R.today().slice(5, 7) + "-" + String(Math.min(28, +R.today().slice(8) + 3)).padStart(2, "0"), public: true }];
    return { v: 1, me: "m1", loggedIn: true, profiles, memberships, payments: [], bookings, wods, results, posts, questions, messages, events, measurements: [], birthdays, settings: { goal: 120 } };
  }

  const D = () => load();
  const meId = () => D().me;
  const isCoach = () => (D().profiles.find(p => p.id === meId()) || {}).role === "coach";

  const api = {
    mode: "demo",
    demoUsers: [["m1", "Ana · miembro"], ["coach", "Emilio · coach"], ["new", "Persona nueva"]],
    demoMe: () => meId(),
    demoSwitch(id) { D().me = id; D().loggedIn = true; save(); },
    demoReset() { mem = seed(); save(); },

    async session() { await wait(); return D().loggedIn ? { uid: meId(), email: meId() + "@demo" } : null; },
    onAuthChange() { },
    async signIn() { await wait(); D().loggedIn = true; save(); },
    async signUp() { await wait(); D().me = "new"; D().loggedIn = true; save(); },
    async changePassword() { await wait(); },
    async resetPassword() { await wait(); },
    async deleteMember(id) { await wait(); const o = D();
      Object.keys(o).forEach(k => { if (Array.isArray(o[k])) o[k] = o[k].filter(r => !r || typeof r !== "object" || (r.id !== id && r.user_id !== id && r.owner !== id && r.member_id !== id)); });
      (o.guests || []).forEach(g => { if (g.invited_by === id) g.invited_by = null; }); save(); },
    async signOut() { D().loggedIn = false; save(); },

    async profile() { return clone(D().profiles.find(p => p.id === meId())); },
    async setNickname(id, nickname) { Object.assign(D().profiles.find(p => p.id === id), { nickname }); save(); },
    async updateProfile(patch) { Object.assign(D().profiles.find(p => p.id === meId()), patch); save(); },
    async profiles() { const c = isCoach(); return clone(D().profiles.filter(p => c || p.id === meId() || ["member", "coach"].includes(p.role))); },
    async setRole(id, role) { D().profiles.find(p => p.id === id).role = role; save(); },

    async memberships() { return clone(D().memberships.filter(m => isCoach() || m.user_id === meId())); },
    async payments(userId) { return clone(D().payments.filter(p => p.user_id === userId).reverse()); },
    async registerPayment(userId, p) {
      D().payments.push({ id: nid(), user_id: userId, amount: p.amount || null, method: p.method, paid_at: R.today(), paid_until: p.paid_until, created_at: new Date().toISOString() });
      const m = D().memberships.find(x => x.user_id === userId);
      const row = { user_id: userId, paid_until: p.paid_until, last_pay: R.today(), method: p.method, plan: p.plan || "all" };
      if (m) Object.assign(m, row); else D().memberships.push(row);
      save();
    },

    async bookings(from, to, onlyMe) { return clone(D().bookings.filter(b => b.class_date >= from && b.class_date <= to && (!onlyMe || b.user_id === meId()))); },
    async book(d) {
      await wait();
      const me = meId(), B = D().bookings;
      if (!R.isClass(d)) throw new Error("Ese día no hay clase");
      if (!R.canChange(d)) throw new Error("Las reservas para ese día ya cerraron (22:00 del día anterior)");
      if (!isCoach()) {
        const m = D().memberships.find(x => x.user_id === me);
        if (!m || !R.canBookDay(m.paid_until, d)) throw new Error("Necesitas pagar tu paquete con Emilio para reservar esta clase");
      }
      const ex = B.find(b => b.class_date === d && b.user_id === me); if (ex) return ex.status;
      const n = B.filter(b => b.class_date === d && b.status === "booked").length + (D().guests || []).filter(g => g.class_date === d).length;
      const st = n < R.CUPO ? "booked" : "wait";
      B.push({ class_date: d, user_id: me, status: st, checked_in: null, created_at: new Date().toISOString() }); save();
      return st;
    },
    async bookRemote(d) {
      await wait();
      const me = meId(), B = D().bookings;
      if (!R.isClass(d)) throw new Error("Ese día no hay clase");
      if (d < R.today()) throw new Error("Esa clase ya pasó");
      if (!isCoach()) { const m = D().memberships.find(x => x.user_id === me); if (!m || !R.canBookDay(m.paid_until, d)) throw new Error("Necesitas pagar tu paquete con Emilio para esta clase"); }
      const ex = B.find(b => b.class_date === d && b.user_id === me);
      if (ex && ex.status === "remote") return "remote";
      if (ex) { const was = ex.status; ex.status = "remote"; if (was === "booked") { const w = B.filter(b => b.class_date === d && b.status === "wait").sort((a, b) => a.created_at.localeCompare(b.created_at))[0]; if (w) w.status = "booked"; } }
      else B.push({ class_date: d, user_id: me, status: "remote", checked_in: null, created_at: new Date().toISOString() });
      save(); return "remote";
    },
    async cancel(d) {
      await wait();
      const me = meId(), B = D().bookings, i = B.findIndex(b => b.class_date === d && b.user_id === me);
      if (i < 0) return;
      const st = B[i].status;
      if (st === "remote" && B[i].checked_in === true) throw new Error("Emilio ya registró tu workout");
      if (st === "booked" && !R.canChange(d)) throw new Error("Ya no se puede cancelar (22:00 del día anterior)");
      B.splice(i, 1);
      if (st === "booked") { const w = B.filter(b => b.class_date === d && b.status === "wait").sort((a, b) => a.created_at.localeCompare(b.created_at))[0]; if (w) w.status = "booked"; }
      save();
    },
    async addAttendance(d, userId) { const L = D().bookings, b = L.find(x => x.class_date === d && x.user_id === userId); if (b) { b.status = "booked"; b.checked_in = true; } else L.push({ class_date: d, user_id: userId, status: "booked", checked_in: true, created_at: new Date().toISOString() }); save(); },
    async checkin(d, userId, val) { const b = D().bookings.find(x => x.class_date === d && x.user_id === userId); if (b) b.checked_in = val; save(); },
    async wods(from, to) { const me = D().profiles.find(p => p.id === D().me), now = new Date().toISOString(); return clone(D().wods.filter(w => w.class_date >= from && w.class_date <= to && (me && me.role === "coach" || !w.visible_at || new Date(w.visible_at).toISOString() <= now))); },
    async saveWod(w) { const L = D().wods, i = L.findIndex(x => x.class_date === w.class_date); if (i >= 0) L[i] = w; else L.push(w); save(); },
    async kudos(from, to) { return clone((D().kudos || []).filter(k => k.class_date >= from && k.class_date <= to)); },
    async setKudo(d, owner, on) { const L = (D().kudos = (D().kudos || []).filter(k => !(k.class_date === d && k.owner === owner && k.user_id === meId()))); if (on) L.push({ class_date: d, owner, user_id: meId(), created_at: new Date().toISOString() }); save(); },
    async classPlaces() { return clone((D().places || []).slice().sort((a, b) => a.class_date.localeCompare(b.class_date))); },
    async setClassPlace(d, place, mapUrl, sticky) { const L = (D().places || []).filter(x => x.class_date !== d); if (place) L.push({ class_date: d, place, map_url: mapUrl || null, sticky: !!sticky }); D().places = L; save(); },
    async waivers() { return clone((D().waivers || []).filter(w => isCoach() || w.user_id === meId()).map(({ data, signature, ...x }) => x).sort((a, b) => b.created_at.localeCompare(a.created_at))); },
    async waiver(id) { const w = (D().waivers || []).find(x => x.id === id && (isCoach() || x.user_id === meId())); if (!w) throw new Error("No encontrada"); return clone(w); },
    async signWaiver(w) { (D().waivers = D().waivers || []).push({ id: nid(), ...w, user_id: meId(), created_at: new Date().toISOString() }); save(); },
    async benchDone() { return clone(D().bdone || []); },
    async addBenchDone(bkey, done_on) { const L = D().bdone || (D().bdone = []); if (!L.some(x => x.bkey === bkey && x.done_on === done_on)) L.push({ bkey, done_on }); save(); },
    async guests(from, to) { return clone((D().guests || []).filter(g => g.class_date >= from && g.class_date <= to)); },
    async addGuest(d, name, invitedBy) { (D().guests = D().guests || []).push({ id: nid(), class_date: d, name, invited_by: invitedBy || null, created_at: new Date().toISOString() }); save(); },
    async deleteGuest(id) { D().guests = (D().guests || []).filter(g => g.id !== id); save(); },
    async results(from, to) { return clone(D().results.filter(r => r.class_date >= from && r.class_date <= to)); },
    async saveResult(r) { const L = D().results, i = L.findIndex(x => x.class_date === r.class_date && x.user_id === meId()); const row = { id: nid(), ...r, user_id: meId(), created_at: new Date().toISOString() }; if (i >= 0) L[i] = row; else L.push(row); save(); },
    async myResults(from, to) { return clone(D().results.filter(r => r.user_id === meId() && r.class_date >= from && r.class_date <= to)); },
    async watchStats(from, to) { return clone((D().watch || []).filter(w => w.user_id === meId() && w.class_date >= from && w.class_date <= to)); },
    async saveWatch(w) { const L = D().watch || (D().watch = []), i = L.findIndex(x => x.class_date === w.class_date && x.user_id === meId()); const row = { ...w, user_id: meId() }; if (i >= 0) L[i] = row; else L.push(row); save(); },
    async deleteResult(d) { D().results = D().results.filter(x => !(x.class_date === d && x.user_id === meId())); save(); },

    async posts() { return clone(D().posts.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))); },
    async addPost(text, blob) {
      let img = null;
      if (blob) img = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      D().posts.push({ id: nid(), user_id: meId(), text, img, pinned: false, created_at: new Date().toISOString(), likes: [], comments: [] }); save();
    },
    async deletePost(id) { D().posts = D().posts.filter(p => p.id !== id); save(); },
    async pinPost(id, pinned) { D().posts.find(p => p.id === id).pinned = pinned; save(); },
    async toggleLike(id, on) { const p = D().posts.find(x => x.id === id); p.likes = p.likes.filter(u => u !== meId()); if (on) p.likes.push(meId()); save(); },
    async addComment(id, text) { D().posts.find(x => x.id === id).comments.push({ id: nid(), user_id: meId(), text, created_at: new Date().toISOString() }); save(); },
    async questions() { return clone(D().questions.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))); },
    async ask(q) { D().questions.push({ id: nid(), user_id: meId(), q, a: null, created_at: new Date().toISOString(), answered_at: null }); save(); },
    async answer(id, a) { Object.assign(D().questions.find(x => x.id === id), { a, answered_at: new Date().toISOString() }); save(); },
    async messages() { return clone(D().messages.filter(m => isCoach() || m.member_id === meId())); },
    async sendMessage(memberId, body) { D().messages.push({ id: nid(), member_id: memberId, sender_id: meId(), body, created_at: new Date().toISOString(), read_at: null }); save(); },
    async markRead(memberId) { const now = new Date().toISOString(); D().messages.forEach(m => { if (m.member_id === memberId && m.sender_id !== meId() && !m.read_at) m.read_at = now; }); save(); },

    async events() { return clone(D().events.slice().sort((a, b) => a.date.localeCompare(b.date))); },
    async saveEvent(e) { D().events.push({ id: nid(), ...e, created_at: new Date().toISOString(), going: [] }); save(); },
    async updateEvent(id, e) { const ev = D().events.find(x => x.id === id); if (ev) Object.assign(ev, e); D().events.sort((a, b) => a.date < b.date ? -1 : 1); save(); },
    async deleteEvent(id) { D().events = D().events.filter(e => e.id !== id); save(); },
    async setGoing(id, on) { const e = D().events.find(x => x.id === id); e.going = e.going.filter(u => u !== meId()); if (on) e.going.push(meId()); save(); },

    async measurements() { return clone(D().measurements.filter(m => m.user_id === meId()).sort((a, b) => a.date.localeCompare(b.date))); },
    async addMeasurement(m) { D().measurements.push({ id: nid(), ...m, user_id: meId() }); save(); },
    async deleteMeasurement(id) { D().measurements = D().measurements.filter(m => m.id !== id); save(); },
    async myBirthday() { return clone(D().birthdays.find(b => b.user_id === meId()) || null); },
    async allBirthdays() { return clone(D().birthdays); },
    async setBirthdayFor(userId, bday) { const L = D().birthdays, b = L.find(x => x.user_id === userId); if (!bday) D().birthdays = L.filter(x => x.user_id !== userId); else if (b) b.bday = bday; else L.push({ user_id: userId, bday, public: false }); save(); },
    async saveBirthday(bday, isPublic) { const L = D().birthdays, b = L.find(x => x.user_id === meId()); if (b) Object.assign(b, { bday, public: isPublic }); else L.push({ user_id: meId(), bday, public: isPublic }); save(); },
    async emergencyContacts() { const L = D().emergency || []; return clone(isCoach() ? L : L.filter(x => x.user_id === meId())); },
    async saveEmergency(userId, name, phone) { const L = (D().emergency = (D().emergency || []).filter(x => x.user_id !== userId)); if (name || phone) L.push({ user_id: userId, name, phone }); save(); },
    async clubBirthdays() { return D().birthdays.filter(b => b.public || isCoach()).map(b => ({ user_id: b.user_id, month: +b.bday.slice(5, 7), day: +b.bday.slice(8, 10) })); },

    async classCoaches(from, to) { return clone((D().coaches || []).filter(c => c.class_date >= from && c.class_date <= to)); },
    async setClassCoach(d, name) { const L = (D().coaches || []).filter(c => c.class_date !== d); if (name) L.push({ class_date: d, name }); D().coaches = L; save(); },
    async settings() { return clone(D().settings); },
    async saveSettings(s) { Object.assign(D().settings, s); save(); }
  };
  return api;
};
