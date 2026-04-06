// ============================================================
//  ADHD Productivity Hub — Timer (timer.js)
//  State machine: IDLE → RUNNING → PAUSED → COMPLETE → IDLE
// ============================================================

// ── State ────────────────────────────────────────────────────
let appState       = 'IDLE';   // IDLE | RUNNING | PAUSED | COMPLETE
let timerInterval  = null;
let timeLeft       = 0;
let totalTime      = 0;
let currentSession = null;
let appOpenTime    = Date.now();

// SVG circle geometry
const RADIUS       = 108;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ≈ 678.58

// ── Bootstrap ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  seedDemoData();
  renderIdle();
  updateNavStreak();
});

// ── Utility ──────────────────────────────────────────────────
function fmt(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

function updateNavStreak() {
  const el = document.getElementById('navStreak');
  if (!el) return;
  const streak = getStreak();
  el.textContent = streak > 0 ? `🔥 ${streak} day streak` : '🔥 Start your streak';
}

// ── IDLE STATE ────────────────────────────────────────────────
function renderIdle() {
  appState = 'IDLE';
  clearInterval(timerInterval);
  document.title = 'ADHD Productivity Hub';

  const s = getSettings();
  const container = document.getElementById('timer-state');
  container.innerHTML = `
    <div class="idle-panel fade-in">

      <div class="idle-header">
        <h1 class="idle-title">Focus Session</h1>
        <p class="idle-subtitle">Pick a duration, set one micro-task, and go.</p>
      </div>

      <!-- Duration Selector -->
      <div class="duration-grid">
        <button class="dur-btn ${s.timerDuration===15?'active':''}" data-min="15">
          <span class="dur-number">15</span>
          <span class="dur-label">Quick Sprint</span>
          <span class="dur-unit">min</span>
        </button>
        <button class="dur-btn ${s.timerDuration===25?'active':''}" data-min="25">
          <span class="dur-number">25</span>
          <span class="dur-label">Deep Focus</span>
          <span class="dur-unit">min</span>
          <span class="dur-badge">Pomodoro</span>
        </button>
        <button class="dur-btn ${s.timerDuration===50?'active':''}" data-min="50">
          <span class="dur-number">50</span>
          <span class="dur-label">Flow State</span>
          <span class="dur-unit">min</span>
        </button>
      </div>

      <!-- Micro-task & Subject -->
      <div class="micro-task-section">
        <div class="input-group">
          <label class="input-label" for="taskInput">🎯 Your ONE tiny task right now</label>
          <input
            type="text" id="taskInput" class="input task-input"
            placeholder='e.g. "Open the textbook to page 42"'
            maxlength="120" autocomplete="off" spellcheck="false">
          <span class="input-hint">Keep it tiny — "Study Biology" → "Read the first paragraph"</span>
        </div>

        <div class="input-group">
          <label class="input-label">📚 Subject tag <span style="color:var(--text-m);text-transform:none;font-weight:400">(optional)</span></label>
          <div class="subject-tags" id="subjectTags">
            <button class="tag-btn active" data-subject="">No Tag</button>
            <button class="tag-btn" data-subject="Math">Math</button>
            <button class="tag-btn" data-subject="Biology">Biology</button>
            <button class="tag-btn" data-subject="History">History</button>
            <button class="tag-btn" data-subject="English">English</button>
            <button class="tag-btn" data-subject="CS">CS</button>
            <button class="tag-btn" data-subject="Chemistry">Chemistry</button>
            <button class="tag-btn tag-btn-add" id="addSubjectBtn">+ Custom</button>
          </div>
        </div>
      </div>

      <!-- Start -->
      <button class="btn btn-primary btn-lg start-btn" id="startBtn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0">
          <path d="M8 5v14l11-7z"/>
        </svg>
        Start Focus Session
      </button>

    </div>
  `;

  // Duration buttons
  document.querySelectorAll('.dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.dur-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const cfg = getSettings(); cfg.timerDuration = parseInt(btn.dataset.min); saveSettings(cfg);
    });
  });

  // Subject tags
  let selectedSubject = '';
  function bindTagBtn(btn) {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#subjectTags .tag-btn:not(.tag-btn-add)').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedSubject = btn.dataset.subject;
    });
  }
  document.querySelectorAll('#subjectTags .tag-btn:not(.tag-btn-add)').forEach(bindTagBtn);

  document.getElementById('addSubjectBtn').addEventListener('click', () => {
    const name = prompt('Subject name:');
    if (!name || !name.trim()) return;
    const n = name.trim();
    const container2 = document.getElementById('subjectTags');
    const addBtn = document.getElementById('addSubjectBtn');
    const nb = document.createElement('button');
    nb.className = 'tag-btn';
    nb.dataset.subject = n;
    nb.textContent = n;
    container2.insertBefore(nb, addBtn);
    bindTagBtn(nb);
    nb.click();
  });

  // Start button
  document.getElementById('startBtn').addEventListener('click', () => {
    const task = document.getElementById('taskInput').value.trim();
    if (!task) {
      const inp = document.getElementById('taskInput');
      inp.classList.add('input-error');
      inp.focus();
      setTimeout(() => inp.classList.remove('input-error'), 700);
      return;
    }
    const cfg = getSettings();
    startSession(task, selectedSubject, cfg.timerDuration * 60);
  });

  // Allow Enter key to submit
  document.getElementById('taskInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('startBtn').click();
  });
}

// ── Start a new session ───────────────────────────────────────
function startSession(task, subject, durationSecs) {
  appState   = 'RUNNING';
  totalTime  = durationSecs;
  timeLeft   = durationSecs;

  currentSession = {
    id:               `s_${Date.now()}`,
    startTime:        Date.now(),
    endTime:          null,
    plannedDuration:  durationSecs,
    actualDuration:   0,
    completed:        false,
    task,
    subject: subject || '',
    distractionCount: 0,
    mood:             null,
    energy:           null,
    initiationDelay:  Math.round((Date.now() - appOpenTime) / 1000),
  };

  renderRunning();
  timerInterval = setInterval(tick, 1000);
}

// ── Tick ─────────────────────────────────────────────────────
function tick() {
  if (appState !== 'RUNNING') return;
  timeLeft--;
  updateTimerDisplay();
  if (timeLeft <= 0) {
    clearInterval(timerInterval);
    finishSession(true);
  }
}

// ── RUNNING STATE ─────────────────────────────────────────────
function renderRunning() {
  document.getElementById('timer-state').innerHTML = `
    <div class="running-panel fade-in">

      <!-- SVG Circle Timer -->
      <div class="timer-stage">
        <div class="timer-svg-wrap">
          <svg class="timer-svg" viewBox="0 0 260 260" width="260" height="260"
               role="timer" aria-label="Focus session timer">
            <defs>
              <linearGradient id="arcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#7C3AED"/>
                <stop offset="100%" stop-color="#06B6D4"/>
              </linearGradient>
            </defs>
            <!-- Outer ambient glow ring -->
            <circle cx="130" cy="130" r="124"
              stroke="rgba(124,58,237,0.06)" stroke-width="2" fill="none"/>
            <!-- Background track -->
            <circle cx="130" cy="130" r="${RADIUS}"
              stroke="rgba(255,255,255,0.05)" stroke-width="13" fill="none"/>
            <!-- Progress arc -->
            <circle id="timerArc" cx="130" cy="130" r="${RADIUS}"
              stroke="url(#arcGrad)" stroke-width="13"
              fill="none" stroke-linecap="round"
              stroke-dasharray="${CIRCUMFERENCE.toFixed(2)}"
              stroke-dashoffset="0"
              transform="rotate(-90 130 130)"
              style="transition: stroke-dashoffset 0.85s linear;"/>
            <!-- Time text -->
            <text id="timerText" x="130" y="122"
              text-anchor="middle" dominant-baseline="middle"
              fill="#F1F5F9" font-family="Space Grotesk, sans-serif"
              font-size="40" font-weight="700">${fmt(timeLeft)}</text>
            <!-- Status label -->
            <text id="statusLabel" x="130" y="156"
              text-anchor="middle" dominant-baseline="middle"
              fill="#64748B" font-family="Inter, sans-serif"
              font-size="11" font-weight="600" letter-spacing="2">FOCUSING</text>
            <!-- Minutes label -->
            <text x="130" y="175"
              text-anchor="middle" dominant-baseline="middle"
              fill="#2E2E4A" font-family="Inter, sans-serif"
              font-size="10">min</text>
          </svg>
        </div>

        <!-- Current task display -->
        <div class="current-task-badge">
          <span class="task-icon">🎯</span>
          <span id="currentTaskText">${currentSession.task}</span>
        </div>
      </div>

      <!-- Distraction Logger -->
      <div class="distraction-section">
        <button class="distraction-btn" id="distractBtn"
          title="Hit this whenever you notice your mind wandering. No judgment — just data.">
          <span class="distraction-icon">💭</span>
          <div style="flex:1">
            <div class="distraction-label">Mind Wandered</div>
            <div class="distraction-sublabel">Tap to log it — timer keeps running</div>
          </div>
          <span class="badge badge-warning distraction-count" id="distractCount">0</span>
        </button>
      </div>

      <!-- Controls -->
      <div class="session-controls">
        <button class="btn btn-ghost" id="pauseBtn">⏸ Pause</button>
        <button class="btn btn-danger btn-sm" id="endEarlyBtn">✕ End Early</button>
      </div>

    </div>
  `;

  updateTimerDisplay();

  document.getElementById('distractBtn').addEventListener('click', () => {
    currentSession.distractionCount++;
    document.getElementById('distractCount').textContent = currentSession.distractionCount;
    const btn = document.getElementById('distractBtn');
    btn.classList.add('distraction-pulse');
    setTimeout(() => btn.classList.remove('distraction-pulse'), 500);
  });

  document.getElementById('pauseBtn').addEventListener('click', togglePause);

  document.getElementById('endEarlyBtn').addEventListener('click', () => {
    if (confirm('End this session and log your progress?')) finishSession(false);
  });
}

// ── Toggle Pause ──────────────────────────────────────────────
function togglePause() {
  const btn = document.getElementById('pauseBtn');
  const lbl = document.getElementById('statusLabel');
  const arc = document.getElementById('timerArc');

  if (appState === 'RUNNING') {
    appState = 'PAUSED';
    clearInterval(timerInterval);
    if (btn) btn.textContent = '▶ Resume';
    if (lbl) lbl.textContent = 'PAUSED';
    if (arc) arc.style.stroke = 'var(--warning)';
  } else if (appState === 'PAUSED') {
    appState = 'RUNNING';
    timerInterval = setInterval(tick, 1000);
    if (btn) btn.textContent = '⏸ Pause';
    if (lbl) lbl.textContent = 'FOCUSING';
    if (arc) arc.style.stroke = 'url(#arcGrad)';
  }
}

// ── Update arc + title tick by tick ───────────────────────────
function updateTimerDisplay() {
  const arc  = document.getElementById('timerArc');
  const text = document.getElementById('timerText');
  if (!arc || !text) return;

  const progress = timeLeft / totalTime;
  arc.style.strokeDashoffset = (CIRCUMFERENCE * (1 - progress)).toFixed(2);
  text.textContent = fmt(timeLeft);
  document.title = `${fmt(timeLeft)} — Focus`;

  // Color shift as time runs out
  if (progress > 0.5)      arc.style.stroke = 'url(#arcGrad)';
  else if (progress > 0.25) arc.style.stroke = '#F59E0B';
  else                      arc.style.stroke = '#EF4444';
}

// ── Finish session ────────────────────────────────────────────
function finishSession(completed) {
  clearInterval(timerInterval);
  appState = 'COMPLETE';
  document.title = 'Session Done — ADHD Hub';

  currentSession.endTime       = Date.now();
  currentSession.actualDuration = Math.round((currentSession.endTime - currentSession.startTime) / 1000);
  currentSession.completed     = completed;

  renderComplete(completed);
}

// ── COMPLETE STATE ────────────────────────────────────────────
function renderComplete(completed) {
  const mins = Math.round(currentSession.actualDuration / 60);
  const dc   = currentSession.distractionCount;

  document.getElementById('timer-state').innerHTML = `
    <div class="complete-panel fade-in">

      <div class="complete-header">
        <div class="complete-icon ${completed ? 'success' : 'partial'}">
          ${completed ? '🏆' : '💪'}
        </div>
        <h2 class="complete-title">${completed ? 'Session Complete!' : 'You Showed Up!'}</h2>
        <p class="complete-subtitle">
          ${completed
            ? `${mins} minutes of focused work banked. That's real progress.`
            : `${mins} minute${mins !== 1 ? 's' : ''} still counts — every rep builds the habit.`}
        </p>
        <p class="distraction-note">
          ${dc === 0
            ? '✨ Zero distractions logged — exceptional focus!'
            : `💭 ${dc} distraction${dc !== 1 ? 's' : ''} caught and logged — great self-awareness!`}
        </p>
      </div>

      <!-- Mood + Energy check -->
      <div class="mood-section">
        <p class="mood-prompt">How are you feeling?</p>
        <div class="mood-grid">
          <button class="mood-btn" data-mood="😩" title="Drained">😩</button>
          <button class="mood-btn" data-mood="😕" title="Meh">😕</button>
          <button class="mood-btn" data-mood="😐" title="Neutral">😐</button>
          <button class="mood-btn" data-mood="😊" title="Good">😊</button>
          <button class="mood-btn" data-mood="🔥" title="Wired / energized">🔥</button>
        </div>

        <p class="energy-prompt" style="margin-top:4px">Energy level?</p>
        <div class="energy-grid">
          <button class="energy-btn" data-energy="1">⚡ Low</button>
          <button class="energy-btn" data-energy="2">⚡⚡ Okay</button>
          <button class="energy-btn" data-energy="3">⚡⚡⚡ Good</button>
          <button class="energy-btn" data-energy="4">⚡⚡⚡⚡ High</button>
          <button class="energy-btn" data-energy="5">⚡⚡⚡⚡⚡ Max</button>
        </div>
      </div>

      <button class="btn btn-success btn-lg btn-full complete-save-btn" id="saveBtn" disabled>
        Save & See My Stats
      </button>
    </div>
  `;

  let pickedMood = null, pickedEnergy = null;
  const checkReady = () => {
    document.getElementById('saveBtn').disabled = !(pickedMood && pickedEnergy);
  };

  document.querySelectorAll('.mood-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.mood-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); pickedMood = b.dataset.mood; checkReady();
  }));

  document.querySelectorAll('.energy-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.energy-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active'); pickedEnergy = parseInt(b.dataset.energy); checkReady();
  }));

  document.getElementById('saveBtn').addEventListener('click', () => {
    currentSession.mood   = pickedMood;
    currentSession.energy = pickedEnergy;
    saveSession(currentSession);
    updateNavStreak();
    renderSaved();
  });
}

// ── SAVED state ───────────────────────────────────────────────
function renderSaved() {
  const streak = getStreak();
  document.getElementById('timer-state').innerHTML = `
    <div class="saved-panel fade-in">
      <div class="saved-icon">✅</div>
      <p class="saved-text">Session Saved!</p>
      ${streak > 1 ? `<p class="badge badge-warning" style="font-size:0.88rem;padding:6px 16px">🔥 ${streak} day streak — keep going!</p>` : ''}
      <button class="btn btn-primary btn-lg" id="newSessionBtn" style="margin-top:8px">
        Start Another Session
      </button>
      <a href="dashboard.html" class="btn btn-ghost" style="margin-top:6px">
        📊 View My Insights →
      </a>
    </div>
  `;
  document.getElementById('newSessionBtn').addEventListener('click', () => {
    appOpenTime = Date.now();
    renderIdle();
  });
}
