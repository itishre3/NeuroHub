// ============================================================
//  ADHD Productivity Hub — Data Layer (data.js)
//  All localStorage access and analytics live here.
// ============================================================

const SESSIONS_KEY = 'adhd_hub_v1_sessions';
const SETTINGS_KEY = 'adhd_hub_v1_settings';

// ── Core CRUD ──────────────────────────────────────────────

function getSessions() {
  try { return JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]'); }
  catch { return []; }
}

function saveSession(session) {
  const all = getSessions();
  all.push(session);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
  return session;
}

function deleteAllSessions() {
  localStorage.removeItem(SESSIONS_KEY);
}

function getSettings() {
  const defaults = { timerDuration: 25, shortBreak: 5, longBreak: 15 };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return defaults; }
}

function saveSettings(s) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

// ── Streak ─────────────────────────────────────────────────

function _sessionDayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function getStreak() {
  const days = new Set(getSessions().filter(s => s.completed).map(s => _sessionDayKey(s.startTime)));
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    if (days.has(_sessionDayKey(d.getTime()))) { streak++; }
    else if (i > 0) break;
  }
  return streak;
}

function getLongestStreak() {
  const days = [...new Set(
    getSessions().filter(s => s.completed).map(s => _sessionDayKey(s.startTime))
  )].map(k => { const [y,m,d] = k.split('-').map(Number); return new Date(y, m, d).getTime(); })
    .sort((a,b) => a - b);

  let max = days.length > 0 ? 1 : 0, cur = 1;
  const DAY = 86400000;
  for (let i = 1; i < days.length; i++) {
    if (days[i] - days[i-1] <= DAY + 3600000) { cur++; max = Math.max(max, cur); }
    else cur = 1;
  }
  return max;
}

// ── Heatmap: [dayOfWeek 0-6][hour 0-23] ───────────────────

function getHeatmapData() {
  const grid = Array.from({length:7}, () =>
    Array.from({length:24}, () => ({ sessions:0, completions:0, distractions:0 }))
  );
  getSessions().forEach(s => {
    const d = new Date(s.startTime);
    const cell = grid[d.getDay()][d.getHours()];
    cell.sessions++;
    cell.distractions += s.distractionCount || 0;
    if (s.completed) cell.completions++;
  });
  return grid;
}

// ── Friction by subject ────────────────────────────────────

function getFrictionData() {
  const map = {};
  getSessions().forEach(s => {
    const key = (s.subject || 'Untagged').trim();
    if (!map[key]) map[key] = { totalDelay:0, totalDist:0, count:0 };
    map[key].totalDelay += s.initiationDelay || 0;
    map[key].totalDist  += s.distractionCount || 0;
    map[key].count++;
  });
  return Object.entries(map).map(([name, v]) => ({
    name,
    avgDelay: Math.round(v.totalDelay / v.count),
    avgDistractions: +(v.totalDist / v.count).toFixed(1),
    count: v.count,
  })).sort((a,b) => b.avgDelay - a.avgDelay).slice(0, 10);
}

// ── Overall stats card data ────────────────────────────────

function getOverallStats() {
  const all = getSessions();
  if (!all.length) return { total:0, completed:0, totalMinutes:0, avgDistractions:0, completionRate:0 };
  const done = all.filter(s => s.completed);
  const totalMinutes = all.reduce((sum,s) => sum + Math.round((s.actualDuration||0)/60), 0);
  const totalDist    = all.reduce((sum,s) => sum + (s.distractionCount||0), 0);
  return {
    total: all.length,
    completed: done.length,
    totalMinutes,
    avgDistractions: +(totalDist / all.length).toFixed(1),
    completionRate: Math.round(done.length / all.length * 100),
  };
}

function getRecentSessions(n = 10) {
  return getSessions().slice(-n).reverse();
}

// ── Contribution calendar data (last N days) ──────────────

function getDayData(numDays = 84) {
  const done = getSessions().filter(s => s.completed);
  const result = {};
  for (let i = 0; i < numDays; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    result[_sessionDayKey(d.getTime())] = 0;
  }
  done.forEach(s => {
    const k = _sessionDayKey(s.startTime);
    if (k in result) result[k]++;
  });
  return result;
}

// ── Demo data seeder (runs once if localStorage is empty) ──

function seedDemoData() {
  if (getSessions().length > 0) return;

  const tasks     = ['Read chapter 3','Write introduction','Practice problems','Review notes',
                     'Watch lecture','Complete assignment','Outline essay','Flashcard review',
                     'Solve problem set','Annotate readings'];
  const subjects  = ['Math','Biology','History','CS','English','Chemistry'];
  const moods     = ['😩','😕','😐','😊','🔥'];
  const DAY       = 86400000;
  const now       = Date.now();
  const all       = [];

  for (let i = 62; i >= 0; i--) {
    if (Math.random() < 0.55) {
      const numSess = Math.floor(Math.random() * 3) + 1;
      for (let j = 0; j < numSess; j++) {
        // Skew toward evening (17-22) to produce a visible "Power Hour"
        const hour = Math.random() < 0.62 ? 17 + Math.floor(Math.random()*6)
                                           :  9 + Math.floor(Math.random()*8);
        const base      = now - i*DAY;
        const dayStart  = base - (base % DAY);
        const startTime = dayStart + hour*3600000 + Math.floor(Math.random()*3600000);
        const plans     = [900,1500,3000];
        const planned   = plans[Math.floor(Math.random()*plans.length)];
        const completed = Math.random() < 0.72;
        const actual    = completed ? planned : Math.floor(planned*(0.3+Math.random()*0.6));
        all.push({
          id: `demo_${startTime}_${j}`,
          startTime,
          endTime: startTime + actual*1000,
          plannedDuration: planned,
          actualDuration:  actual,
          completed,
          task:             tasks[Math.floor(Math.random()*tasks.length)],
          subject:          subjects[Math.floor(Math.random()*subjects.length)],
          distractionCount: Math.floor(Math.random()*8),
          mood:             moods[Math.floor(Math.random()*moods.length)],
          energy:           Math.floor(Math.random()*5)+1,
          initiationDelay:  Math.floor(Math.random()*180),
        });
      }
    }
  }
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
}
