// Conexión real con Supabase (login por correo + base de datos compartida)
window.makeSupabaseApi = function (C) {
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let uid = null;
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const api = {
    mode: "live",

    // ---------- Sesión ----------
    async session() {
      const { data } = await sb.auth.getSession();
      uid = data.session ? data.session.user.id : null;
      return data.session ? { uid, email: data.session.user.email } : null;
    },
    // Nunca llamar a Supabase dentro de este aviso (bloquea la sesión): se difiere con setTimeout
    onAuthChange(cb) { sb.auth.onAuthStateChange((ev, s) => { uid = s ? s.user.id : null; setTimeout(() => cb(ev, s), 0); }); },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid/i.test(error.message) ? "Correo o contraseña incorrectos" : error.message);
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) throw new Error(/already/i.test(error.message) ? "Ese correo ya tiene cuenta. Usa “Ya soy miembro”." : error.message);
      if (!data.session) throw new Error("Cuenta creada, pero falta confirmar el correo. Avísale a " + C.COACH + ".");
    },
    async changePassword(password) { ok(await sb.auth.updateUser({ password })); },
    async deleteMember(userId) { const r = await sb.rpc("coach_delete_member", { target: userId });
      if (r.error && /coach_delete_member|schema cache|function/i.test(r.error.message || "")) throw new Error("Falta ejecutar 26_borrar_miembro.sql en Supabase"); ok(r); },
    async resetPassword(userId, password) { ok(await sb.rpc("coach_set_password", { target: userId, new_password: password })); },
    async signOut() { await sb.auth.signOut(); uid = null; },

    // ---------- Perfiles ----------
    async profile() { return ok(await sb.from("profiles").select("*").eq("id", uid).single()); },
    async updateProfile(patch) { ok(await sb.from("profiles").update(patch).eq("id", uid)); },
    async profiles() { return ok(await sb.from("profiles").select("*").order("name")); },
    async setNickname(id, nickname) { ok(await sb.from("profiles").update({ nickname }).eq("id", id)); },
    async setRole(id, role) { ok(await sb.from("profiles").update({ role }).eq("id", id)); },

    // ---------- Pagos ----------
    async memberships() { return ok(await sb.from("memberships").select("*")); },
    async payments(userId) { return ok(await sb.from("payments").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(12)); },
    async registerPayment(userId, p) {
      ok(await sb.from("payments").insert({ user_id: userId, amount: p.amount || null, method: p.method, paid_until: p.paid_until }));
      const row = { user_id: userId, paid_until: p.paid_until, last_pay: R.today(), method: p.method, plan: p.plan || "all" };
      const r = await sb.from("memberships").upsert(row);
      if (r.error && /plan/.test(r.error.message || "")) {
        if (row.plan === "basic") throw new Error("Para el plan Básico falta ejecutar 16_plan_basico.sql en Supabase");
        delete row.plan; return ok(await sb.from("memberships").upsert(row));
      }
      ok(r);
    },

    // ---------- Clases ----------
    async bookings(from, to, onlyMe) {
      let q = sb.from("bookings").select("*").gte("class_date", from).lte("class_date", to).order("created_at");
      if (onlyMe) q = q.eq("user_id", uid);
      return ok(await q.limit(5000));
    },
    async book(d) { return ok(await sb.rpc("book_class", { d })); },
    async bookRemote(d) { return ok(await sb.rpc("book_remote", { d })); },
    async cancel(d) { ok(await sb.rpc("cancel_booking", { d })); },
    async addAttendance(d, userId) { ok(await sb.from("bookings").upsert({ class_date: d, user_id: userId, status: "booked", checked_in: true }, { onConflict: "class_date,user_id" })); },
    async checkin(d, userId, val) { ok(await sb.from("bookings").update({ checked_in: val }).eq("class_date", d).eq("user_id", userId)); },
    async wods(from, to) { return ok(await sb.from("wods").select("*").gte("class_date", from).lte("class_date", to)); },
    async saveWod(w) {
      let row = { ...w, updated_at: new Date().toISOString() };
      for (let i = 0; i < 3; i++) {
        const r = await sb.from("wods").upsert(row);
        if (!r.error) return;
        const col = ["benchmark", "score_label"].find(c => c in row && new RegExp(c).test(r.error.message || ""));
        if (!col) ok(r);
        if (col === "benchmark" && row.benchmark) throw new Error("Para marcar benchmarks falta ejecutar 17_aplausos_invitados_benchmark.sql en Supabase");
        delete row[col];
      }
    },
    async kudos(from, to) { return ok(await sb.from("result_kudos").select("class_date,owner,user_id,created_at").gte("class_date", from).lte("class_date", to).limit(5000)); },
    async setKudo(d, owner, on) {
      if (on) ok(await sb.from("result_kudos").insert({ class_date: d, owner, user_id: uid }));
      else ok(await sb.from("result_kudos").delete().eq("class_date", d).eq("owner", owner).eq("user_id", uid));
    },
    async classPlaces() { return ok(await sb.from("class_places").select("class_date,place,map_url,sticky").order("class_date")); },
    async setClassPlace(d, place, mapUrl, sticky) {
      if (!place) ok(await sb.from("class_places").delete().eq("class_date", d));
      else ok(await sb.from("class_places").upsert({ class_date: d, place, map_url: mapUrl || null, sticky: !!sticky, updated_at: new Date().toISOString() }));
    },
    // Carta responsiva: lista ligera (sin datos ni firma); la carta completa se pide al abrirla
    async waivers() { return ok(await sb.from("waivers").select("id,user_id,version,signed_name,has_yes,image_ok,created_at").order("created_at", { ascending: false }).limit(2000)); },
    async waiver(id) { return ok(await sb.from("waivers").select("*").eq("id", id).single()); },
    async signWaiver(w) { ok(await sb.from("waivers").insert({ ...w, user_id: uid })); },
    async benchDone() { return ok(await sb.from("bench_done").select("bkey,done_on")); },
    async addBenchDone(bkey, done_on) { ok(await sb.from("bench_done").upsert({ bkey, done_on })); },
    async guests(from, to) { return ok(await sb.from("guests").select("*").gte("class_date", from).lte("class_date", to).order("created_at")); },
    async addGuest(d, name, invitedBy) { ok(await sb.from("guests").insert({ class_date: d, name, invited_by: invitedBy || null })); },
    async deleteGuest(id) { ok(await sb.from("guests").delete().eq("id", id)); },
    async results(from, to) { return ok(await sb.from("results").select("*").gte("class_date", from).lte("class_date", to).limit(5000)); },
    async saveResult(r) { ok(await sb.from("results").upsert({ ...r, user_id: uid }, { onConflict: "class_date,user_id" })); },
    async myResults(from, to) { return ok(await sb.from("results").select("*").eq("user_id", uid).gte("class_date", from).lte("class_date", to)); },
    async watchStats(from, to) { return ok(await sb.from("watch_stats").select("*").eq("user_id", uid).gte("class_date", from).lte("class_date", to)); },
    async saveWatch(w) { ok(await sb.from("watch_stats").upsert({ ...w, user_id: uid, updated_at: new Date().toISOString() }, { onConflict: "class_date,user_id" })); },
    async deleteResult(d) { ok(await sb.from("results").delete().eq("class_date", d).eq("user_id", uid)); },

    // ---------- Comunidad ----------
    async posts() {
      const rows = ok(await sb.from("posts").select("*, post_likes(user_id), post_comments(id,user_id,text,created_at)")
        .order("created_at", { ascending: false }).limit(60));
      return rows.map(p => ({ ...p, likes: (p.post_likes || []).map(l => l.user_id),
        comments: (p.post_comments || []).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
    },
    async addPost(text, blob) {
      let img = null;
      if (blob) {
        const path = uid + "/" + Date.now() + ".jpg";
        ok(await sb.storage.from("fotos").upload(path, blob, { contentType: "image/jpeg" }));
        img = sb.storage.from("fotos").getPublicUrl(path).data.publicUrl;
      }
      ok(await sb.from("posts").insert({ text, img, user_id: uid }));
    },
    async deletePost(id) { ok(await sb.from("posts").delete().eq("id", id)); },
    async pinPost(id, pinned) { ok(await sb.from("posts").update({ pinned }).eq("id", id)); },
    async toggleLike(id, on) {
      if (on) ok(await sb.from("post_likes").insert({ post_id: id, user_id: uid }));
      else ok(await sb.from("post_likes").delete().eq("post_id", id).eq("user_id", uid));
    },
    async addComment(id, text) { ok(await sb.from("post_comments").insert({ post_id: id, text, user_id: uid })); },
    async questions() { return ok(await sb.from("questions").select("*").order("created_at", { ascending: false }).limit(100)); },
    async ask(q) { ok(await sb.from("questions").insert({ q, user_id: uid })); },
    async answer(id, a) { ok(await sb.from("questions").update({ a, answered_at: new Date().toISOString() }).eq("id", id)); },
    async messages() { return ok(await sb.from("messages").select("*").order("created_at").limit(2000)); },
    async sendMessage(memberId, body) { ok(await sb.from("messages").insert({ member_id: memberId, body, sender_id: uid })); },
    async markRead(memberId) { ok(await sb.rpc("mark_messages_read", { conv: memberId })); },

    // ---------- Eventos ----------
    async events() {
      const rows = ok(await sb.from("events").select("*, event_going(user_id)").order("date"));
      return rows.map(e => ({ ...e, going: (e.event_going || []).map(g => g.user_id) }));
    },
    async saveEvent(e) { ok(await sb.from("events").insert(e)); },
    async updateEvent(id, e) { ok(await sb.from("events").update(e).eq("id", id)); },
    async deleteEvent(id) { ok(await sb.from("events").delete().eq("id", id)); },
    async setGoing(id, on) {
      if (on) ok(await sb.from("event_going").insert({ event_id: id, user_id: uid }));
      else ok(await sb.from("event_going").delete().eq("event_id", id).eq("user_id", uid));
    },

    // ---------- Personal ----------
    async measurements() { return ok(await sb.from("measurements").select("*").eq("user_id", uid).order("date")); },
    async addMeasurement(m) { ok(await sb.from("measurements").insert({ ...m, user_id: uid })); },
    async deleteMeasurement(id) { ok(await sb.from("measurements").delete().eq("id", id)); },
    async myBirthday() { return ok(await sb.from("birthdays").select("*").eq("user_id", uid).maybeSingle()); },
    async allBirthdays() { return ok(await sb.from("birthdays").select("*")); },   // el coach ve todos
    async saveBirthday(bday, isPublic) { ok(await sb.from("birthdays").upsert({ user_id: uid, bday, public: isPublic })); },
    async setBirthdayFor(userId, bday) {   // el coach anota el cumpleaños de un miembro
      if (!bday) ok(await sb.from("birthdays").delete().eq("user_id", userId));
      else ok(await sb.from("birthdays").upsert({ user_id: userId, bday }));
    },
    async clubBirthdays() { return ok(await sb.rpc("club_birthdays")); },
    // Contactos de emergencia: solo el coach (RLS)
    async emergencyContacts() { return ok(await sb.from("emergency_contacts").select("*")); },
    async saveEmergency(userId, name, phone) {
      if (!name && !phone) ok(await sb.from("emergency_contacts").delete().eq("user_id", userId));
      else ok(await sb.from("emergency_contacts").upsert({ user_id: userId, name, phone, updated_at: new Date().toISOString() }));
    },

    // ---------- Club ----------
    async classCoaches(from, to) { return ok(await sb.from("class_coaches").select("class_date,name").gte("class_date", from).lte("class_date", to)); },
    async setClassCoach(d, name) { if (name) ok(await sb.from("class_coaches").upsert({ class_date: d, name, updated_at: new Date().toISOString() })); else ok(await sb.from("class_coaches").delete().eq("class_date", d)); },
    async settings() {
      const full = await sb.from("club_config").select("goal,pay_clabe,pay_bank,pay_holder,pay_price").maybeSingle();
      if (!full.error) return Object.assign({ goal: 120, pay_clabe: null }, full.data || {});
      console.warn("club_config sin columnas de pago:", full.error.message);
      const r = ok(await sb.from("club_config").select("goal").maybeSingle()); return Object.assign({ goal: 120 }, r || {}, { _payErr: full.error.message || String(full.error.code || "error") });
    },
    async saveSettings(s) { ok(await sb.from("club_config").update(s).eq("id", 1)); }
  };
  return api;
};
