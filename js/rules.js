// Reglas del club y utilidades de fechas (compartidas por la app y el modo demo)
(function () {
  const R = {};
  R.CUPO = 15;          // lugares por clase
  R.PACK = 12;          // un pago = 12 clases (lun, mié, vie), se usen o no
  R.GRACE = 3;          // clases de cortesía al terminar el paquete
  R.HOURS = "5:30 – 6:30";
  R.DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  R.MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  R.MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  const pad = n => String(n).padStart(2, "0");
  R.iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  R.parse = s => new Date(s + "T00:00:00");
  R.add = (s, n) => { const d = R.parse(s); d.setDate(d.getDate() + n); return R.iso(d); };
  R.today = () => R.iso(new Date());
  R.monthStart = (s = R.today()) => s.slice(0, 8) + "01";
  R.weekStart = s => { const d = R.parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return R.iso(d); };

  // Días especiales (cambiar también en Supabase: is_pack_class en 22_fin_de_ano.sql, is_class_day en 18_yoga_enero.sql)
  R.EXTRA = ["2026-12-22", "2026-12-29"];   // clase extra (mar 22 dic en lugar del vie 25; mar 29 dic en lugar del vie 1 ene)
  R.OFF = ["2026-12-25", "2027-01-01", "2027-01-02"];  // sin clase (Navidad; Año Nuevo; sábado 2 ene: el pilates/yoga de enero es el 9)
  R.YOGA = ["2027-01-09"];    // yoga en lugar del primer sábado (sábado 9 ene)
  R.REMOTE_ONLY = [];  // días sin clase presencial, solo “Lo hago fuera” (is_remote_only en Supabase, 22_fin_de_ano.sql)
  R.remoteOnly = s => R.REMOTE_ONLY.includes(s);
  R.isPack = s => !R.OFF.includes(s) && (R.EXTRA.includes(s) || [1, 3, 5].includes(R.parse(s).getDay()));
  R.isYoga = s => { const d = R.parse(s); return R.YOGA.includes(s) || (!R.OFF.includes(s) && d.getDay() === 6 && d.getDate() <= 7); };
  R.isClass = s => R.isPack(s) || R.isYoga(s);
  R.clsName = s => R.YOGA.includes(s) ? "Yoga" : R.isYoga(s) ? "Pilates y estiramiento" : R.parse(s).getDay() === 5 ? "Partner-Workout" : "Entrenamiento";

  R.classDays = (from, to) => { const out = []; let x = from; while (x <= to) { if (R.isClass(x)) out.push(x); x = R.add(x, 1); } return out; };
  // Hoy cuenta como "próxima clase" hasta que termina (6:30 am)
  R.nextClass = () => {
    const now = new Date(), T = R.today();
    if (R.isClass(T) && (now.getHours() < 6 || (now.getHours() === 6 && now.getMinutes() < 30))) return T;
    let x = R.add(T, 1); while (!R.isClass(x)) x = R.add(x, 1); return x;
  };
  R.cutoff = s => { const d = R.parse(R.add(s, -1)); d.setHours(22, 0, 0, 0); return d; };
  R.canChange = s => new Date() < R.cutoff(s);

  R.packDaysFrom = (start, n) => { const out = []; let x = start, g = 0; while (out.length < n && g++ < 400) { if (R.isPack(x)) out.push(x); x = R.add(x, 1); } return out; };
  R.graceEnd = pu => pu ? R.packDaysFrom(R.add(pu, 1), R.GRACE)[R.GRACE - 1] : null;
  R.payState = pu => {
    const T = R.today();
    if (!pu) return { k: "bad", l: "Sin pago" };
    if (T <= pu) return { k: "ok", l: "Al corriente" };
    if (T <= R.graceEnd(pu)) return { k: "warn", l: "Cortesía" };
    return { k: "bad", l: "Bloqueado" };
  };
  R.canBookDay = (pu, d) => !!pu && d <= R.graceEnd(pu);
  // Clases que faltan del paquete: la clase de hoy ya no cuenta cuando terminó (6:30 am)
  R.classesLeft = pu => { if (!pu) return 0; const now = new Date(), done = now.getHours() * 60 + now.getMinutes() >= 6 * 60 + 30;
    let n = 0, x = done ? R.add(R.today(), 1) : R.today(); while (x <= pu) { if (R.isPack(x)) n++; x = R.add(x, 1); } return n; };
  R.nextPayDay = pu => pu ? R.packDaysFrom(R.add(pu, 1), 1)[0] : R.today();
  // Ciclos fijos del club: bloques de 12 clases seguidas desde CYCLE0. Todos pagan el mismo ciclo,
  // sin importar el día en que pagan (quien paga tarde no corre su fecha).
  R.CYCLE0 = "2026-12-21";
  R.cycle = d => {
    const x = R.packDaysFrom(d, 1)[0];
    if (x < R.CYCLE0) { const p = R.packDaysFrom(x, R.PACK); return { start: p[0], end: p[R.PACK - 1] }; }
    let s = R.CYCLE0;
    for (let g = 0; g < 200; g++) { const p = R.packDaysFrom(s, R.PACK); if (x <= p[R.PACK - 1]) return { start: p[0], end: p[R.PACK - 1] }; s = R.add(p[R.PACK - 1], 1); }
    return { start: x, end: x };
  };
  R.packCount = (a, b) => { let n = 0, x = a; while (x <= b) { if (R.isPack(x)) n++; x = R.add(x, 1); } return n; };
  // Nuevo "pagado hasta" = fin del ciclo actual del club (o del siguiente si ya tenía pagado el actual)
  R.newPaidUntil = pu => {
    const cur = R.cycle(R.today());
    return pu && pu >= cur.end ? R.cycle(R.add(pu, 1)).end : cur.end;
  };

  R.fmt = s => { const d = R.parse(s); return d.getDate() + " " + R.MON[d.getMonth()]; };
  R.fmtD = s => R.DOW[R.parse(s).getDay()].toLowerCase() + " " + R.fmt(s);
  R.ago = ts => {
    const s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (s < 60) return "hace un momento";
    if (s < 3600) return "hace " + Math.floor(s / 60) + " min";
    if (s < 86400) return "hace " + Math.floor(s / 3600) + " h";
    if (s < 172800) return "ayer";
    return R.fmt(R.iso(new Date(ts)));
  };

  window.R = R;
})();
