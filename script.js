// ══════════════════════════════════════
//  PADHAI PORTAL — Script v3.0
//  Firebase compat backend + localStorage fallback
// ══════════════════════════════════════

// ─────────────────────────────────────────────
//  🔥 YOUR FIREBASE CONFIG
//  1. Go to console.firebase.google.com
//  2. Create project → Add Web App → copy config
//  3. Enable Authentication (Email/Password)
//  4. Enable Firestore Database (test mode)
//  5. Paste your values below
// ─────────────────────────────────────────────
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDBz-j6u9dkw9bHzQA8OJG01X8JBCsdO3c",
  authDomain: "padhai-portal-909e7.firebaseapp.com",
  projectId: "padhai-portal-909e7",
  storageBucket: "padhai-portal-909e7.firebasestorage.app",
  messagingSenderId: "84481297530",
  appId: "1:84481297530:web:bcd9c8300f024ab844ffc3"
};
// ─────────────────────────────────────────────

let fbAuth  = null;
let fbDb    = null;
let fbReady = false;  // true only when Firebase config is filled in

(function initFirebase() {
  if (FIREBASE_CONFIG.apiKey === 'YOUR_API_KEY') {
    // Running in local-only mode — perfectly functional without Firebase
    setFbBadge(false, 'Local mode — no cloud sync');
    return;
  }
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    fbAuth  = firebase.auth();
    fbDb    = firebase.firestore();
    fbReady = true;
    setFbBadge(true, 'Firebase connected ✓');

    // ─── Auth state listener ───────────────
    // This drives everything: when user signs in/out Firebase
    // automatically opens/closes the app without any manual session.
    fbAuth.onAuthStateChanged(async firebaseUser => {
      if (firebaseUser) {
        currentUser = firebaseUser.uid;
        setSyncIcon('syncing');
        document.getElementById('authPage').classList.add('d-none');
        document.getElementById('appWrapper').classList.remove('d-none');
        await fbRestoreProfile(firebaseUser);
        await initAll();
        setSyncIcon('ok');
      } else {
        currentUser = null;
        setSyncIcon('offline');
        document.getElementById('authPage').classList.remove('d-none');
        document.getElementById('appWrapper').classList.add('d-none');
        const btn = document.querySelector('#loginForm .btn-primary');

if (btn) {
  btn.disabled = false;
  btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Sign In';
}
        setFbBadge(true, 'Connected — please sign in');
      }
    });
  } catch(e) {
    console.warn('Firebase init failed:', e.message);
    fbReady = false;
    setFbBadge(false, 'Firebase error — using local only');
  }
})();

// ── Firebase UI helpers ─────────────────────
function setFbBadge(ok, text) {
  const dot = document.getElementById('fbDot');
  const msg = document.getElementById('fbBadgeText');
  if (!dot || !msg) return;
  dot.style.background = ok ? '#16a34a' : '#f59e0b';
  msg.textContent = text;
  msg.style.color = ok ? '#15803d' : '#92400e';
}
function setSyncIcon(state) {
  const el = document.getElementById('syncIcon'); if (!el) return;
  const map = {
    ok:      { i:'bi-cloud-check',    c:'#16a34a' },
    syncing: { i:'bi-arrow-repeat',   c:'#f59e0b' },
    error:   { i:'bi-cloud-slash',    c:'#ef4444' },
    offline: { i:'bi-cloud-slash',    c:'#9ca3af' }
  };
  const s = map[state]||map.ok;
  el.className = `bi ${s.i}`;
  el.style.color = s.c;
  if (state === 'syncing') el.style.animation = 'spin .8s linear infinite';
  else el.style.animation = '';
}

// ── Firestore collection reference ─────────
function fbCol(name) {
  return fbDb.collection('users').doc(currentUser).collection(name);
}

// ── Save entire array to Firestore ──────────
async function fbSaveAll(colName, arr) {
  if (!fbReady || !currentUser) return;
  setSyncIcon('syncing');
  try {
    const col   = fbCol(colName);
    const batch = fbDb.batch();
    const snap  = await col.get();
    snap.docs.forEach(d => batch.delete(d.ref));
    arr.forEach((item, i) => batch.set(col.doc(String(i)), sanitiseForFirestore(item)));
    await batch.commit();
    setSyncIcon('ok');
  } catch(e) {
    setSyncIcon('error');
    console.warn('Firestore save error:', e.message);
  }
}

// Firestore doesn't allow undefined values — strip them
function sanitiseForFirestore(obj) {
  if (typeof obj !== 'object' || obj === null) return obj;
  const out = {};
  Object.entries(obj).forEach(([k,v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

// ── Load array from Firestore ───────────────
async function fbLoadAll(colName) {
  if (!fbReady || !currentUser) return null;
  try {
    const snap = await fbCol(colName).get();
    return snap.docs.map(d => d.data());
  } catch(e) {
    console.warn('Firestore load error:', e.message);
    return null;
  }
}

// ── Load + cache locally ────────────────────
async function loadFromCloud(colName) {
  const data = await fbLoadAll(colName);
  if (data !== null) {
    localStorage.setItem(getKey(colName), JSON.stringify(data));
    return data;
  }
  return load(colName);
}

// ── Profile ─────────────────────────────────
async function fbRestoreProfile(fbUser) {
  let profile = {};
  try {
    const snap = await fbDb.collection('users').doc(fbUser.uid)
      .collection('profile').doc('info').get();
    if (snap.exists) profile = snap.data();
  } catch(e) {
    profile = loadObj('profile');
  }
  const name   = profile.name   || fbUser.displayName || 'Student';
  const email  = profile.email  || fbUser.email        || '';
  const course = profile.course || '';
  const roll   = profile.roll   || '';
  document.getElementById('profileName').textContent   = name;
  document.getElementById('profileEmail').textContent  = email;
  const cEl = document.getElementById('profileCourse');
  if (cEl) cEl.textContent = course;
  const rEl = document.getElementById('profileRoll');
  if (rEl) rEl.textContent = roll ? `Roll No: ${roll}` : '';
  const topbarName = document.getElementById('topbarName');
  if (topbarName) topbarName.textContent = name.split(' ')[0];
  const imgKey = `${fbUser.uid}_profileImg`;
  const img    = localStorage.getItem(imgKey);
  if (img) {
    const pImg = document.getElementById('profileImage');
    const tImg = document.getElementById('topbarAvatar');
    if (pImg) pImg.src = img;
    if (tImg) tImg.src = img;
  }
  updateDashboardWelcome();
}



// ── Core state & helpers ────────────────────
let currentUser = null;

function getKey(k)  { return currentUser ? `${currentUser}_${k}` : k; }
function load(k)    { return JSON.parse(localStorage.getItem(getKey(k))) || []; }
function loadObj(k) { return JSON.parse(localStorage.getItem(getKey(k))) || {}; }
function save(k, v) {
  localStorage.setItem(getKey(k), JSON.stringify(v));
  const cols = ['subjects','tasks','plans','notes','grades','attendance','goals','resources'];
  if (cols.includes(k)) {
    fbSaveAll(k, v);   // fire-and-forget cloud sync
    refreshRelated(k); // real-time UI update
  }
}

// ── Centralised real-time UI synchronisation ──
function refreshRelated(key) {
  updateDropdowns();                                          // always sync dropdowns
  if (['subjects','tasks','grades'].includes(key)) {
    updateDashboard();
    renderSubjectTimeChart();
    renderSmartSuggestions();
  }
  if (key === 'subjects') { renderSubjects(); }
  if (key === 'tasks')    { renderTasks(); renderDashboardTable(); checkDeadlineBanner(); buildNotifications(); }
  if (key === 'plans')    { renderPlanner(); renderTodayPlans(); }
  if (key === 'notes')    { renderNotes(); }
  if (key === 'grades')   { renderGrades(); if (document.getElementById('analyticsPage')?.style.display==='block') renderAnalytics(); }
  if (key === 'attendance'){ renderAttendance(); if (document.getElementById('analyticsPage')?.style.display==='block') renderAnalytics(); }
  if (key === 'goals')    { renderGoals(); }
  if (key === 'resources'){ renderResources(); }
}


function showToast(msg, type='bg-success') {
  const el = document.getElementById('toastMsg');
  el.className = `toast align-items-center text-white border-0 ${type}`;
  document.getElementById('toastText').textContent = msg;
  bootstrap.Toast.getOrCreateInstance(el, { delay:2800 }).show();
}

// ── BOOTSTRAP MODALS ──
let taskModalBS, profileModalBS;
window.addEventListener('DOMContentLoaded', () => {
  try {
    const tm = document.getElementById('taskModal');
    const pm = document.getElementById('profileModal');
    if (tm) taskModalBS    = new bootstrap.Modal(tm);
    if (pm) profileModalBS = new bootstrap.Modal(pm);
  } catch(e) { console.warn('Modal init error:', e); }
  initPage();
});

// ══ AUTH ══════════════════════════════

function switchAuth(tab) {
  document.getElementById('loginForm').classList.toggle('d-none', tab !== 'login');
  document.getElementById('signupForm').classList.toggle('d-none', tab !== 'signup');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabSignup').classList.toggle('active', tab === 'signup');
}
function togglePass(id, btn) {
  const input = document.getElementById(id);
  const isText = input.type === 'text';
  input.type = isText ? 'password' : 'text';
  btn.innerHTML = `<i class="bi bi-eye${isText ? '' : '-slash'}"></i>`;
}

// Local user store (used when Firebase not configured)
function getUsers()  { return JSON.parse(localStorage.getItem('sf_users')) || {}; }
function saveUsers(u){ localStorage.setItem('sf_users', JSON.stringify(u)); }

function fbErrMsg(code) {
  const m = {
    'auth/user-not-found':       'No account with this email.',
    'auth/wrong-password':       'Incorrect password.',
    'auth/invalid-credential':   'Invalid email or password.',
    'auth/email-already-in-use': 'Email already registered.',
    'auth/invalid-email':        'Enter a valid email address.',
    'auth/weak-password':        'Password must be at least 6 characters.',
    'auth/too-many-requests':    'Too many attempts. Try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.'
  };
  return m[code] || 'Something went wrong. Please try again.';
}

function signup() {
  const first  = document.getElementById('signupFirst').value.trim();
  const last   = document.getElementById('signupLast').value.trim();
  const uname  = document.getElementById('signupUsername').value.trim();
  const email  = document.getElementById('signupEmail').value.trim();
  const course = document.getElementById('signupCourse').value.trim();
  const pass   = document.getElementById('signupPass').value;
  const errEl  = document.getElementById('signupError');
  const sucEl  = document.getElementById('signupSuccess');
  errEl.classList.add('d-none'); sucEl.classList.add('d-none');

  if (!first || !email || !pass) {
    errEl.textContent = 'Please fill all required fields.';
    errEl.classList.remove('d-none'); return;
  }
  if (pass.length < 6) {
    errEl.textContent = 'Password must be at least 6 characters.';
    errEl.classList.remove('d-none'); return;
  }

  if (fbReady) {
    // ── Firebase signup ──
    const btn = document.querySelector('#signupForm .btn-primary');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating…'; }
    fbAuth.createUserWithEmailAndPassword(email, pass)
      .then(async cred => {
        const displayName = `${first} ${last}`.trim();
        await cred.user.updateProfile({ displayName });
        await fbDb.collection('users').doc(cred.user.uid)
          .collection('profile').doc('info')
          .set({ name: displayName, email, course, username: uname,
                 createdAt: firebase.firestore.FieldValue.serverTimestamp() });
        sucEl.textContent = 'Account created! Signing you in…';
        sucEl.classList.remove('d-none');
        // onAuthStateChanged handles opening the app
      })
      .catch(e => {
        errEl.textContent = fbErrMsg(e.code);
        errEl.classList.remove('d-none');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-person-plus me-2"></i>Create Account'; }
      });
    return;
  }

  // ── Local fallback signup ──
  if (!uname) { errEl.textContent = 'Username is required.'; errEl.classList.remove('d-none'); return; }
  const users = getUsers();
  if (users[uname] || Object.values(users).find(u => u.email === email)) {
    errEl.textContent = 'Username or email already exists.';
    errEl.classList.remove('d-none'); return;
  }
  users[uname] = { first, last, username: uname, email, course, pass, created: new Date().toISOString() };
  saveUsers(users);
  sucEl.textContent = 'Account created! You can now log in.';
  sucEl.classList.remove('d-none');
  setTimeout(() => switchAuth('login'), 1500);
}

function login() {
  const input = document.getElementById('loginUser').value.trim();
  const pass  = document.getElementById('loginPass').value;
  const errEl = document.getElementById('loginError');
  errEl.classList.add('d-none');

  if (fbReady) {
    // ── Firebase login ──
    const btn = document.querySelector('#loginForm .btn-primary');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in…'; }
    fbAuth.signInWithEmailAndPassword(input, pass)
      .then(() => { /* onAuthStateChanged handles the rest */ })
      .catch(e => {
        errEl.textContent = fbErrMsg(e.code);
        errEl.classList.remove('d-none');
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-box-arrow-in-right me-2"></i>Sign In'; }
      });
    return;
  }

  // ── Local fallback login ──
  const users = getUsers();
  const user  = users[input] || Object.values(users).find(u => u.email === input);
  if (!user || user.pass !== pass) {
    errEl.textContent = 'Invalid username/email or password.';
    errEl.classList.remove('d-none'); return;
  }
  currentUser = user.username;
  localStorage.setItem('sf_session', currentUser);
  startSession(user);
}
function googleLogin() {

  if (!fbReady) {
    showToast('Firebase not connected', 'bg-danger');
    return;
  }

  const provider = new firebase.auth.GoogleAuthProvider();

  fbAuth.signInWithPopup(provider)
    .then(async (result) => {

      const user = result.user;

      // Save profile if first login
      await fbDb.collection('users')
        .doc(user.uid)
        .collection('profile')
        .doc('info')
        .set({
          name: user.displayName || 'Student',
          email: user.email || '',
          lastLogin: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

      showToast('Google login successful!');

    })
    .catch((error) => {
      console.error(error);
      showToast(error.message, 'bg-danger');
    });
}
function forgotPassword() {

  const email = document.getElementById('loginUser').value.trim();

  if (!email) {
    showToast('Enter your email first', 'bg-danger');
    return;
  }

  fbAuth.sendPasswordResetEmail(email)
    .then(() => {
      showToast('Password reset email sent!');
    })
    .catch((error) => {
      showToast(error.message, 'bg-danger');
    });
}

function startSession(user) {
  // Local-only path
  document.getElementById('authPage').classList.add('d-none');
  document.getElementById('appWrapper').classList.remove('d-none');
  loadProfile(user);
  initAll();
}

function logout() {
  clearInterval(timerInterval); timerInterval = null; timerRunning = false;
  cancelAnimationFrame(swRafId); swRunning = false;
  if (fbReady && fbAuth && fbAuth.currentUser) {
    fbAuth.signOut(); // onAuthStateChanged resets UI
  } else {
    localStorage.removeItem('sf_session');
    currentUser = null;
    document.getElementById('authPage').classList.remove('d-none');
    document.getElementById('appWrapper').classList.add('d-none');
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
  }
}

function loadProfile(user) {
  // Local-only path
  const stored = loadObj('profile');
  const name   = stored.name   || `${user.first||''} ${user.last||''}`.trim() || 'Student';
  const email  = stored.email  || user.email  || '';
  const course = stored.course || user.course || '';
  const roll   = stored.roll   || '';
  document.getElementById('profileName').textContent   = name;
  document.getElementById('profileEmail').textContent  = email;
  const cEl = document.getElementById('profileCourse');
  if (cEl) cEl.textContent = course;
  const rEl = document.getElementById('profileRoll');
  if (rEl) rEl.textContent = roll ? `Roll No: ${roll}` : '';
  const img = stored.img || localStorage.getItem(getKey('profileImg'));
  if (img) document.getElementById('profileImage').src = img;
  updateDashboardWelcome();
}

function updateDashboardWelcome() {
  const name  = document.getElementById('profileName')?.textContent  || 'Student';
  const email = document.getElementById('profileEmail')?.textContent || '';
  const course= document.getElementById('profileCourse')?.textContent|| '';
  const first = name.split(' ')[0];

  const el = document.getElementById('dashWelcomeName');
  if (el) el.textContent = first;

  const dateEl = document.getElementById('dashDateDisplay');
  if (dateEl) {
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric' });
  }

  // Sync dropdown
  const dnEl = document.getElementById('dropdownUserName');
  const deEl = document.getElementById('dropdownUserEmail');
  const dcEl = document.getElementById('dropdownUserCourse');
  if (dnEl) dnEl.textContent = name;
  if (deEl) deEl.textContent = email;
  if (dcEl) dcEl.textContent = course;

  const topbarNameEl = document.getElementById('topbarName');
  if (topbarNameEl) topbarNameEl.textContent = first;
}

// ══ PAGE SWITCH ════════════════════════

function showPage(id, el) {
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  const page = document.getElementById(id + 'Page');
  if (page) page.style.display = 'block';
  const titles = { dashboard:'Dashboard', subjects:'Subjects', tasks:'Tasks', planner:'Planner',
    timer:'Pomodoro Timer', stopwatch:'Stopwatch', notes:'Notes', grades:'Grades',
    attendance:'Attendance', goals:'Goals', resources:'Resources',
    heatmap:'Study Heatmap', analytics:'Semester Analytics' };
  document.getElementById('pageTitle').textContent = titles[id] || id.charAt(0).toUpperCase() + id.slice(1);
  document.querySelectorAll('.nav .nav-link').forEach(l => l.classList.remove('active'));
  if (el) el.classList.add('active');
  document.getElementById('sidebar').classList.remove('open');
  const addTaskBtn = document.getElementById('topbarAddTask');
  if (addTaskBtn) addTaskBtn.style.display = (id === 'dashboard' || id === 'tasks') ? '' : 'none';
  if (id === 'timer' || id === 'stopwatch') { updateTimerDropdown(); if (id === 'timer') renderSubjectTimeDetailed(); }
  if (id === 'dashboard') { renderSmartSuggestions(); renderSubjectTimeChart(); updateDashboardWelcome(); renderTodayPlans(); updateSmartGreeting(); setTimeout(runDashboardAnimations,100); }
  if (id === 'tasks') renderDeadlineReminders();
  if (id === 'heatmap')   renderHeatmap();
  if (id === 'analytics') renderAnalytics();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ══ MODALS ════════════════════════════
let editingTaskIdx = null;

function openModal(editIdx) {
  editingTaskIdx = (editIdx !== undefined && editIdx !== null) ? editIdx : null;

  // Always clear fields first
  document.getElementById('taskName').value = '';
  document.getElementById('deadline').value = '';
  document.getElementById('taskPriority').value = 'Medium';
  const taskDescEl = document.getElementById('taskDesc');
  if (taskDescEl) taskDescEl.value = '';

  const modalTitle = document.querySelector('#taskModal .modal-title');
  const addBtn     = document.querySelector('#taskModal .modal-footer .btn-primary');

  if (editingTaskIdx !== null) {
    const t = tasks[editingTaskIdx];
    document.getElementById('taskName').value = t.name || '';
    const subEl = document.getElementById('taskSubject');
    if (subEl) subEl.value = t.subject || '';
    document.getElementById('deadline').value = t.deadline || '';
    document.getElementById('taskPriority').value = t.priority || 'Medium';
    if (taskDescEl) taskDescEl.value = t.desc || '';
    if (modalTitle) modalTitle.textContent = 'Edit Task';
    if (addBtn) addBtn.textContent = 'Save Changes';
  } else {
    if (modalTitle) modalTitle.textContent = 'Add New Task';
    if (addBtn) addBtn.textContent = 'Add Task';
  }

  if (!taskModalBS) taskModalBS = new bootstrap.Modal(document.getElementById('taskModal'));
  taskModalBS.show();
}

function handleTaskSubmit() {
  if (editingTaskIdx !== null) {
    saveTask(editingTaskIdx);
  } else {
    addTask();
  }
}


function closeModal() { if (taskModalBS) taskModalBS.hide(); }
function openProfileModal() {
  const p = loadObj('profile');
  document.getElementById('newName').value   = p.name   || document.getElementById('profileName').textContent;
  document.getElementById('newEmail').value  = p.email  || document.getElementById('profileEmail').textContent;
  document.getElementById('newCourse').value = p.course || '';
  document.getElementById('newRoll').value   = p.roll   || '';
  if (!profileModalBS) profileModalBS = new bootstrap.Modal(document.getElementById('profileModal'));
  profileModalBS.show();
}
function closeProfileModal() { if (profileModalBS) profileModalBS.hide(); }

// ══ PROFILE ══════════════════════════
function saveProfile() {
  const p = {
    name:   document.getElementById('newName').value.trim(),
    email:  document.getElementById('newEmail').value.trim(),
    course: document.getElementById('newCourse').value.trim(),
    roll:   document.getElementById('newRoll').value.trim(),
  };
  save('profile', p);
  if (fbReady && currentUser) {
    fbDb.collection('users').doc(currentUser).collection('profile').doc('info')
      .set(sanitiseForFirestore(p), { merge: true }).catch(()=>{});
  }
  document.getElementById('profileName').textContent   = p.name;
  document.getElementById('profileEmail').textContent  = p.email;
  const cEl = document.getElementById('profileCourse');
  if (cEl) cEl.textContent = p.course;
  const rEl = document.getElementById('profileRoll');
  if (rEl) rEl.textContent = p.roll ? `Roll No: ${p.roll}` : '';
  const topbarName = document.getElementById('topbarName');
  if (topbarName) topbarName.textContent = p.name.split(' ')[0];
  updateDashboardWelcome();
  closeProfileModal();
  updateProfileCompletion();
  updateAllAvatars(p.name||'', localStorage.getItem(getKey('profileImg'))||'');
  showToast('Profile updated! ✅');
}

function changeProfileImage(e) {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    document.getElementById('profileImage').src = ev.target.result;
    localStorage.setItem(getKey('profileImg'), ev.target.result);
  };
  reader.readAsDataURL(file);
}

function viewProfilePhoto() {
  const src = document.getElementById('profileImage').src;
  document.getElementById('photoViewerImg').src = src;
  new bootstrap.Modal(document.getElementById('photoViewerModal')).show();
}
function removeProfileImage() {

  localStorage.removeItem(getKey('profileImg'));

  document.getElementById('profileImage').src =
    'https://ui-avatars.com/api/?name=Student&background=2563eb&color=fff';

  const topbar = document.getElementById('topbarAvatar');
  if (topbar) {
    topbar.src =
      'https://ui-avatars.com/api/?name=Student&background=2563eb&color=fff';
  }

  showToast('Profile photo removed!');
}


let subjects = [];

function addSubject() {
  const name    = document.getElementById('subjectInput').value.trim();
  const teacher = document.getElementById('subjectTeacher').value.trim();
  const color   = document.getElementById('subjectColor').value;
  if (!name) return;
  subjects.push({ name, teacher, color });
  save('subjects', subjects);
  document.getElementById('subjectInput').value = '';
  document.getElementById('subjectTeacher').value = '';
  renderSubjects(); updateDropdowns(); updateDashboard();
  showToast(`Subject "${name}" added!`);
}

function renderSubjects() {
  const grid = document.getElementById('subjectGrid');
  if (!subjects.length) {
    grid.innerHTML = '<p class="text-muted small">No subjects yet. Add one above.</p>';
    return;
  }
  grid.innerHTML = subjects.map((s,i) => `
    <div class="col-md-4 col-sm-6">
      <div class="subject-card" style="background:${s.color}">
        <div class="subject-actions">
          <button class="subj-btn subj-btn-edit" onclick="editSubject(${i})" title="Edit subject">
            <i class="bi bi-pencil-fill"></i>
          </button>
          <button class="subj-btn subj-btn-del" onclick="deleteSubject(${i})" title="Delete subject">
            <i class="bi bi-trash3-fill"></i>
          </button>
        </div>
        <h6 class="mb-1">${s.name}</h6>
        <small><i class="bi bi-person-fill me-1"></i>${s.teacher || 'No teacher set'}</small>
        <div class="mt-2" style="font-size:.72rem;opacity:.88">
          <i class="bi bi-clock-fill me-1"></i>${formatTime(getSubjectTime(s.name))} studied
        </div>
      </div>
    </div>`).join('');
}

function editSubject(i) {
  const s = subjects[i];
  document.getElementById('subjectInput').value = s.name;
  document.getElementById('subjectTeacher').value = s.teacher || '';
  document.getElementById('subjectColor').value = s.color;
  // Change Add button to Save
  const btn = document.querySelector('#subjectsPage .btn-primary');
  btn.textContent = 'Save Changes';
  btn.onclick = () => {
    const name    = document.getElementById('subjectInput').value.trim();
    const teacher = document.getElementById('subjectTeacher').value.trim();
    const color   = document.getElementById('subjectColor').value;
    if (!name) return;
    subjects[i] = { ...subjects[i], name, teacher, color };
    save('subjects', subjects);
    document.getElementById('subjectInput').value = '';
    document.getElementById('subjectTeacher').value = '';
    btn.textContent = 'Add Subject';
    btn.onclick = addSubject;
    renderSubjects(); updateDropdowns(); updateDashboard();
    showToast('Subject updated!');
  };
}

function deleteSubject(i) {
  subjects.splice(i,1); save('subjects',subjects);
  renderSubjects(); updateDropdowns();
}

function updateDropdowns() {
  const opts = subjects.length
    ? subjects.map(s => `<option>${s.name}</option>`).join('')
    : '<option value="">No subjects added</option>';
  ['taskSubject','plannerSubject','gradeSubject','attSubject','noteSubject','resSubject'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
  updateTimerDropdown();
}

function updateTimerDropdown() {
  const opts = ['<option value="">Select subject...</option>',
    ...subjects.map(s => `<option>${s.name}</option>`)].join('');
  ['timerSubject','swSubject'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

// ══ TASKS ══════════════════════════════
let tasks = [];

async function addTask() {

  const name     = document.getElementById('taskName').value.trim();
  const subject  = document.getElementById('taskSubject').value;
  const deadline = document.getElementById('deadline').value;
  const priority = document.getElementById('taskPriority').value;
  const desc     = document.getElementById('taskDesc').value.trim();

  if (!name || !deadline) {
    showToast('Fill task name and deadline!', 'bg-danger');
    return;
  }

  const task = {
    name,
    subject,
    deadline,
    priority,
    desc,
    status: 'Pending',
    created: new Date().toISOString(),
    uid: currentUser
  };

  // Local save (backup)
  tasks.push(task);
  save('tasks', tasks);

  

  closeModal();
  renderTasks();
  updateDashboard();
  checkDeadlineBanner();

  showToast('Task added!');
}

function saveTask(i) {
  const name     = document.getElementById('taskName').value.trim();
  const subject  = document.getElementById('taskSubject').value;
  const deadline = document.getElementById('deadline').value;
  const priority = document.getElementById('taskPriority').value;
  const desc     = document.getElementById('taskDesc').value.trim();
  if (!name || !deadline) { showToast('Fill task name and deadline!', 'bg-danger'); return; }
  tasks[i] = { ...tasks[i], name, subject, deadline, priority, desc };
  save('tasks', tasks); closeModal(); renderTasks(); renderDashboardTable(); updateDashboard();
  showToast('Task updated!');
}

function renderTasks(tableId='taskTable') {
  const statusF   = document.getElementById('filterStatus')?.value   || 'all';
  const priorityF = document.getElementById('filterPriority')?.value || 'all';

  // Auto-mark overdue non-completed tasks as Missed
  let changed = false;
  tasks.forEach(t => {
    if (t.status === 'Pending' && new Date(t.deadline) < new Date()) {
      t.status = 'Missed'; changed = true;
    }
  });
  if (changed) save('tasks', tasks);

  let filtered = tasks.filter(t =>
    (statusF   === 'all' || t.status   === statusF) &&
    (priorityF === 'all' || t.priority === priorityF)
  );
  const header = `<thead><tr><th>Task</th><th>Subject</th><th>Deadline</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>`;
  const rows = filtered.length ? filtered.map((t) => {
    const realIdx = tasks.indexOf(t);
    const now = new Date(); const dl = new Date(t.deadline);
    const daysLeft = Math.ceil((dl - now) / 86400000);
    const urgentClass = t.status === 'Missed' ? 'text-danger fw-semibold' : (daysLeft <= 2 && t.status === 'Pending' ? 'text-warning fw-semibold' : '');
    const isCompleted = t.status === 'Completed';
    let statusBadge;
    if (isCompleted) statusBadge = '<span class="badge-status badge-completed">Completed</span>';
    else if (t.status === 'Missed') statusBadge = '<span class="badge-status badge-missed">Missed</span>';
    else statusBadge = '<span class="badge-status badge-pending">Pending</span>';

    // Action buttons — hide Edit for completed tasks, show View instead
    const actionBtns = isCompleted ? `
      <button class="btn btn-sm btn-outline-secondary me-1" title="View" onclick="viewTask(${realIdx})"><i class="bi bi-eye"></i></button>
      <button class="btn btn-sm btn-outline-danger" onclick="deleteTask(${realIdx})"><i class="bi bi-trash3"></i></button>`
    : `
      ${t.status !== 'Missed' ? `<button class="btn btn-sm btn-success me-1" onclick="markComplete(${realIdx})" title="Mark complete"><i class="bi bi-check-lg"></i></button>` : ''}
      ${t.status === 'Missed' ? `<button class="btn btn-sm btn-outline-success me-1" onclick="markComplete(${realIdx})" title="Mark complete"><i class="bi bi-check-lg"></i></button>` : ''}
      <button class="btn btn-sm btn-outline-primary me-1" onclick="openModal(${realIdx})" title="Edit"><i class="bi bi-pencil"></i></button>
      <button class="btn btn-sm btn-outline-danger" onclick="deleteTask(${realIdx})"><i class="bi bi-trash3"></i></button>`;

    return `<tr class="${isCompleted ? 'task-row-completed' : ''}">
      <td><div class="fw-medium">${t.name}</div>${t.desc ? `<div class="text-muted" style="font-size:.75rem">${t.desc}</div>` : ''}</td>
      <td>${t.subject}</td>
      <td><span class="${urgentClass}">${t.deadline}${t.status==='Missed' ? ' ✗' : daysLeft <= 2 && t.status === 'Pending' ? ` (${daysLeft}d)` : ''}</span></td>
      <td><span class="badge-status badge-${t.priority?.toLowerCase()}">${t.priority}</span></td>
      <td>${statusBadge}</td>
      <td>${actionBtns}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="6" class="text-center py-4"><div class="empty-state"><div class="empty-state-icon">✅</div><h6>No tasks found</h6><p>Add a task using the button above</p></div></td></tr>`;
  const table = document.getElementById(tableId);
  if (table) table.innerHTML = header + `<tbody>${rows}</tbody>`;
}

function triggerProfileImageUpload() {
  const input = document.getElementById('imageUpload');
  if (input) input.click();
}

function removeProfilePhoto() {
  // Clear stored image
  const imgKey = getKey('profileImg');
  localStorage.removeItem(imgKey);
  if (currentUser) localStorage.removeItem(`${currentUser}_profileImg`);
  // Update all avatars with initials fallback
  const name = document.getElementById('profileName')?.textContent || 'Student';
  updateAllAvatars(name, '');
  showToast('Profile photo removed', 'bg-secondary');
}


function viewTask(i) {
  const t = tasks[i];
  showToast(`📋 ${t.name} — ${t.subject} | Due: ${t.deadline} | ${t.desc || 'No notes'}`, 'bg-secondary');
}

function renderDashboardTable() {
  const recent = [...tasks].sort((a,b) => new Date(b.created)-new Date(a.created)).slice(0,5);
  const header = `<thead><tr><th>Task</th><th>Subject</th><th>Deadline</th><th>Priority</th><th>Status</th></tr></thead>`;
  const rows = recent.length ? recent.map(t => {
    let badge;
    if (t.status === 'Completed') badge = '<span class="badge-status badge-completed">Completed</span>';
    else if (t.status === 'Missed') badge = '<span class="badge-status badge-missed">Missed</span>';
    else badge = '<span class="badge-status badge-pending">Pending</span>';
    return `<tr>
      <td class="fw-medium">${t.name}</td><td>${t.subject}</td><td>${t.deadline}</td>
      <td><span class="badge-status badge-${t.priority?.toLowerCase()}">${t.priority}</span></td>
      <td>${badge}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="5" class="text-center text-muted py-4">No tasks yet.</td></tr>`;
  const t = document.getElementById('dashboardTable');
  if (t) t.innerHTML = header + `<tbody>${rows}</tbody>`;
}

function markComplete(i) {
  tasks[i].status = 'Completed'; save('tasks',tasks);
  renderTasks(); renderDashboardTable(); updateDashboard(); showToast('Task completed! 🎉');
}

function deleteTask(i) {
  tasks.splice(i,1); save('tasks',tasks);
  renderTasks(); renderDashboardTable(); updateDashboard();
}

function updateDashboard() {
  const completed = tasks.filter(t => t.status==='Completed').length;
  const pending   = tasks.filter(t => t.status==='Pending').length;
  const total = tasks.length;
  const pct = total ? Math.round(completed/total*100) : 0;
  document.getElementById('subCount').textContent  = subjects.length;
  document.getElementById('compCount').textContent = completed;
  document.getElementById('pendCount').textContent = pending;
  document.getElementById('progress').textContent  = pct + '%';
  const pctEl = document.getElementById('progressPct');
  const lbl   = document.getElementById('progressLabel');
  const fill  = document.getElementById('bigProgressFill');
  if (pctEl) pctEl.textContent = pct + '%';
  if (lbl)   lbl.textContent   = `${completed} of ${total} tasks completed`;
  if (fill)  fill.style.width  = pct + '%';
  // Circular ring — r=50, circumference=314
  const ring = document.getElementById('dashProgressRing');
  if (ring) ring.style.strokeDashoffset = 314 * (1 - pct/100);
  // Streak
  const streak = calcStreak();
  const streakDash = document.getElementById('streakCountDash');
  if (streakDash) streakDash.textContent = streak;
  // Topbar avatar + name sync
  const topbarAvatar = document.getElementById('topbarAvatar');
  const topbarName   = document.getElementById('topbarName');
  const profileImg = document.getElementById('profileImage');
  const profileName = document.getElementById('profileName');
  if (topbarAvatar && profileImg) topbarAvatar.src = profileImg.src;
  if (topbarName && profileName) topbarName.textContent = profileName.textContent.split(' ')[0];
  // Notif dot — show if there are urgent tasks
  const urgent = tasks.filter(t => {
    if (t.status !== 'Pending') return false;
    return (new Date(t.deadline) - new Date()) / 86400000 <= 1;
  });
  const notifDot = document.getElementById('notifDot');
  if (notifDot) notifDot.style.display = urgent.length ? '' : 'none';
  renderDashboardTable(); renderTodayPlans(); renderDueSoon();
}

function renderTodayPlans() {
  const today = new Date().toISOString().split('T')[0];
  const allPlans = load('plans');
  const todayP = allPlans.filter(p => p.date === today);
  const el = document.getElementById('todayPlans'); if (!el) return;
  if (!todayP.length) {
    el.innerHTML = '<p class="text-muted small mb-0" style="padding:8px 0">No sessions scheduled for today.</p>';
    return;
  }
  const colors = ['#2563eb','#16a34a','#d97706','#7c3aed','#dc2626','#0891b2'];
  el.innerHTML = todayP.map((p,i) => `
    <div class="schedule-item">
      <div class="schedule-time">
        <span>${p.s}</span>
        <span>${p.e}</span>
      </div>
      <div class="schedule-bar" style="background:${colors[i%colors.length]}"></div>
      <div class="schedule-body">
        <div class="s-name">${p.sub}</div>
        <div class="s-room"><i class="bi bi-book me-1"></i>${p.t}</div>
      </div>
    </div>`).join('');
}

function renderDueSoon() {
  const el = document.getElementById('dueSoon'); if (!el) return;
  const now = new Date();
  const soon = tasks.filter(t => {
    if (t.status === 'Completed' || t.status === 'Missed') return false;
    const diff = (new Date(t.deadline) - now) / 86400000;
    return diff >= 0 && diff <= 7;
  }).sort((a,b) => new Date(a.deadline) - new Date(b.deadline)).slice(0, 5);
  if (!soon.length) { el.innerHTML = '<p class="text-muted small mb-0" style="padding:8px 0">No upcoming deadlines. 🎉</p>'; return; }
  el.innerHTML = soon.map(t => {
    const d = new Date(t.deadline);
    const month = d.toLocaleDateString('en-US',{month:'short'}).toUpperCase();
    const day = d.getDate();
    const diff = Math.ceil((d - now) / 86400000);
    const label = diff === 0 ? 'Due today!' : diff === 1 ? 'Due tomorrow' : `Due in ${diff} days`;
    return `<div class="deadline-item">
      <div class="deadline-date-badge">
        <div class="dd-month">${month}</div>
        <div class="dd-day">${day}</div>
      </div>
      <div class="deadline-body">
        <div class="d-title">${t.name}</div>
        <div class="d-due">${label}</div>
      </div>
    </div>`;
  }).join('');
}

// ══ DEADLINE REMINDERS ══════════════════
function renderDeadlineReminders() {
  const el = document.getElementById('deadlineReminders'); if (!el) return;
  const now = new Date();
  // Only show upcoming urgent tasks (not missed, not completed)
  const urgent = tasks.filter(t => {
    if (t.status === 'Completed' || t.status === 'Missed') return false;
    const diff = (new Date(t.deadline) - now) / 86400000;
    return diff >= 0 && diff <= 2;
  });
  let html = '';
  if (urgent.length) {
    html += `<div class="deadline-alert warn"><span class="da-icon"><i class="bi bi-exclamation-triangle-fill"></i></span>
      <strong>${urgent.length} task${urgent.length>1?'s':''} due within 2 days</strong>:
      ${urgent.map(t => `<em>${t.name}</em> (${t.deadline})`).join(', ')}</div>`;
  }
  el.innerHTML = html;
}

function checkDeadlineBanner() {
  const now = new Date();
  const urgent = tasks.filter(t => {
    if (t.status === 'Completed' || t.status === 'Missed') return false;
    const diff = (new Date(t.deadline) - now) / 86400000;
    return diff >= 0 && diff <= 1;
  });
  const banner = document.getElementById('deadlineBanner');
  const text   = document.getElementById('deadlineBannerText');
  if (urgent.length) {
    text.textContent = `${urgent.length} task${urgent.length>1?'s':''} due today/tomorrow: ${urgent.map(t=>t.name).join(', ')}`;
    banner.classList.remove('d-none');
  } else {
    banner.classList.add('d-none');
  }
}

// ══ PLANNER ════════════════════════════
let plans = [];

function addPlan() {
  const date = document.getElementById('planDate').value;
  const s    = document.getElementById('startTime').value;
  const e    = document.getElementById('endTime').value;
  const sub  = document.getElementById('plannerSubject').value;
  const t    = document.getElementById('studyTask').value.trim();
  if (!date || !s || !e || !t) { showToast('Fill all planner fields!', 'bg-danger'); return; }
  plans.push({ date, s, e, sub, t });
  save('plans', plans); renderPlanner(); updateDashboard();
  showToast('Plan added!');
}

function renderPlanner() {
  const container = document.getElementById('plannerCalendar'); if (!container) return;
  if (!plans.length) { container.innerHTML = '<p class="text-muted small">No plans yet.</p>'; return; }
  const grouped = plans.reduce((acc,p,i) => {
    acc[p.date] = acc[p.date] || [];
    acc[p.date].push({...p,i}); return acc;
  }, {});
  container.innerHTML = Object.keys(grouped).sort().map(date => `
    <div class="planner-group">
      <div class="planner-date-label"><i class="bi bi-calendar-event me-2"></i>${new Date(date+'T00:00').toLocaleDateString('en-IN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</div>
      ${grouped[date].map(p => `
        <div class="planner-item">
          <div>
            <span class="planner-time">${p.s} – ${p.e}</span>
            <span class="ms-2 badge bg-primary bg-opacity-10 text-primary" style="font-size:.72rem">${p.sub}</span>
            <div class="mt-1 fw-medium" style="font-size:.875rem">${p.t}</div>
          </div>
          <button onclick="deletePlan(${p.i})"><i class="bi bi-trash3"></i></button>
        </div>`).join('')}
    </div>`).join('');
}

function deletePlan(i) {
  plans.splice(i,1); save('plans',plans); renderPlanner(); updateDashboard();
}

// ══ NOTES ══════════════════════════════
let notes = [];

function uploadNote() {
  const fileInput = document.getElementById('noteUpload');
  const file = fileInput.files[0];
  const subEl = document.getElementById('noteSubject');
  const sub   = subEl ? subEl.value : '';

  if (!file) { showToast('Please select a file first!', 'bg-danger'); return; }

  // Allow upload even without a subject selected
  const subLabel = sub || 'General';

  const progressEl = document.getElementById('noteUploadProgress');
  const btnEl      = document.getElementById('noteUploadBtn');
  if (progressEl) progressEl.classList.remove('d-none');
  if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Uploading...'; }

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const note = {
        name: file.name,
        sub:  subLabel,
        url:  e.target.result,
        type: file.type || 'application/octet-stream',
        size: file.size,
        date: new Date().toLocaleDateString('en-IN')
      };
      notes.push(note);
      save('notes', notes);
      renderNotes();
      showToast('Note uploaded! 📄');
    } catch(err) {
      // localStorage quota exceeded (files too large)
      notes.pop();
      showToast('File too large to store! Try a smaller file (< 2MB).', 'bg-danger');
    }
    fileInput.value = '';
    if (progressEl) progressEl.classList.add('d-none');
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = '<i class="bi bi-upload me-1"></i>Upload Note'; }
  };
  reader.onerror = () => {
    showToast('Failed to read file. Try again.', 'bg-danger');
    if (progressEl) progressEl.classList.add('d-none');
    if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = '<i class="bi bi-upload me-1"></i>Upload Note'; }
  };
  reader.readAsDataURL(file);
}

function renderNotes() {
  const container = document.getElementById('notesContainer'); if (!container) return;

  if (!notes.length) {
    container.innerHTML = `
      <div class="col-12">
        <div class="note-empty-state text-center py-5">
          <i class="bi bi-file-earmark-text" style="font-size:3rem;color:var(--muted);opacity:.5"></i>
          <p class="mt-3 text-muted">No notes uploaded yet.<br>Select a subject and upload your first note above!</p>
        </div>
      </div>`;
    return;
  }

  // Build subject list from both added subjects AND notes that may have no subject
  const subjectNames = subjects.length
    ? subjects.map(s => s.name)
    : [];

  // Collect all unique subjects that actually have notes (including any not in subjects list)
  const noteSubs = [...new Set(notes.map(n => n.sub || 'General'))];
  // Merge: subjects first (in order), then any extra
  const allSections = [
    ...subjectNames.filter(s => noteSubs.includes(s)),
    ...noteSubs.filter(s => !subjectNames.includes(s))
  ];
  if (!allSections.length) return;

  container.innerHTML = allSections.map(subName => {
    const subNotes = notes.filter(n => (n.sub || 'General') === subName);
    if (!subNotes.length) return '';

    // Find subject color
    const subObj = subjects.find(s => s.name === subName);
    const color  = subObj?.color || '#4f46e5';

    const noteCards = subNotes.map((n, localIdx) => {
      const realIdx = notes.indexOf(n);
      const isImage = n.type && n.type.startsWith('image/');
      const isPdf   = n.type === 'application/pdf' || n.name.endsWith('.pdf');
      const icon    = isPdf
        ? 'bi-file-earmark-pdf text-danger'
        : isImage
        ? 'bi-file-earmark-image text-info'
        : 'bi-file-earmark-text text-primary';
      const sizeStr = n.size
        ? (n.size > 1024*1024 ? (n.size/1024/1024).toFixed(1)+'MB' : (n.size/1024).toFixed(0)+'KB')
        : '';
      return `
        <div class="col-md-4 col-sm-6">
          <div class="note-card">
            <div class="note-card-header d-flex align-items-start gap-2">
              <i class="bi ${icon}" style="font-size:1.3rem;flex-shrink:0;margin-top:2px"></i>
              <div style="flex:1;min-width:0">
                <h6 class="mb-0" style="font-size:.85rem;word-break:break-word">${n.name}</h6>
                <small class="text-muted d-block mt-1">${n.date}${sizeStr ? ' · '+sizeStr : ''}</small>
              </div>
            </div>
            <div class="d-flex gap-2 mt-3">
              <a href="${n.url}" download="${n.name}" class="btn btn-sm btn-outline-primary flex-grow-1">
                <i class="bi bi-download me-1"></i>Download
              </a>
              <button class="btn btn-sm btn-outline-danger" onclick="deleteNote(${realIdx})" title="Delete">
                <i class="bi bi-trash3"></i>
              </button>
            </div>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="col-12 notes-section mb-4">
        <div class="notes-section-header" style="border-left:4px solid ${color}">
          <div class="d-flex align-items-center justify-content-between">
            <div class="d-flex align-items-center gap-2">
              <div class="notes-section-dot" style="background:${color}"></div>
              <h6 class="notes-section-title mb-0">${subName}</h6>
              <span class="notes-section-count">${subNotes.length} note${subNotes.length>1?'s':''}</span>
            </div>
            <button class="btn btn-sm notes-upload-btn" 
              onclick="quickUploadForSubject('${subName}')"
              style="border-color:${color};color:${color}">
              <i class="bi bi-plus-lg me-1"></i>Add Note
            </button>
          </div>
        </div>
        <div class="row g-3 mt-1">${noteCards}</div>
      </div>`;
  }).join('');

  // Also show empty sections for subjects with no notes yet
  const subjectsWithNotes = new Set(notes.map(n => n.sub || 'General'));
  const emptySections = subjects
    .filter(s => !subjectsWithNotes.has(s.name))
    .map(s => `
      <div class="col-12 notes-section mb-4">
        <div class="notes-section-header" style="border-left:4px solid ${s.color}">
          <div class="d-flex align-items-center justify-content-between">
            <div class="d-flex align-items-center gap-2">
              <div class="notes-section-dot" style="background:${s.color}"></div>
              <h6 class="notes-section-title mb-0">${s.name}</h6>
              <span class="notes-section-count">0 notes</span>
            </div>
            <button class="btn btn-sm notes-upload-btn"
              onclick="quickUploadForSubject('${s.name}')"
              style="border-color:${s.color};color:${s.color}">
              <i class="bi bi-plus-lg me-1"></i>Add Note
            </button>
          </div>
        </div>
        <div class="py-3 text-muted small ms-3"><i class="bi bi-cloud-upload me-2"></i>No notes uploaded yet for ${s.name}</div>
      </div>`).join('');

  container.innerHTML += emptySections;
}

// Quick-select subject in the upload form and scroll up
function quickUploadForSubject(subName) {
  const sel = document.getElementById('noteSubject');
  if (sel) {
    sel.value = subName;
    // Scroll to upload area
    const uploadCard = document.querySelector('#notesPage .content-card');
    if (uploadCard) uploadCard.scrollIntoView({ behavior:'smooth', block:'start' });
    // Focus file input
    setTimeout(() => {
      const fi = document.getElementById('noteUpload');
      if (fi) fi.click();
    }, 400);
  }
}
function deleteNote(i) { notes.splice(i,1); save('notes',notes); renderNotes(); }

// ══ GRADES ══════════════════════════════
let grades = [];

function addGrade() {
  const subject  = document.getElementById('gradeSubject').value;
  const exam     = document.getElementById('gradeExam').value.trim();
  const obtained = parseFloat(document.getElementById('gradeObtained').value);
  const total    = parseFloat(document.getElementById('gradeTotal').value);
  if (!exam || isNaN(obtained) || isNaN(total) || total <= 0) { showToast('Fill all grade fields!','bg-danger'); return; }
  grades.push({ subject, exam, obtained, total, pct:Math.round(obtained/total*100), date:new Date().toLocaleDateString() });
  save('grades',grades);
  document.getElementById('gradeExam').value = '';
  document.getElementById('gradeObtained').value = '';
  document.getElementById('gradeTotal').value = '';
  renderGrades(); showToast('Grade added!');
}

function renderGrades() {
  const table = document.getElementById('gradeTable'); if (!table) return;
  if (!grades.length) { table.innerHTML='<tr><td class="text-muted text-center py-4">No grades recorded yet.</td></tr>'; updateGradeSummary([]); return; }
  const header = `<thead><tr><th>Subject</th><th>Exam</th><th>Marks</th><th>Percentage</th><th>Grade</th><th>Progress</th><th></th></tr></thead>`;
  const rows = grades.map((g,i) => `<tr>
    <td class="fw-medium">${g.subject}</td><td>${g.exam}</td><td>${g.obtained} / ${g.total}</td>
    <td><strong>${g.pct}%</strong></td>
    <td><span class="badge-status ${g.pct>=75?'badge-completed':g.pct>=50?'badge-medium':'badge-high'}">${letterGrade(g.pct)}</span></td>
    <td style="min-width:100px"><div class="grade-bar"><div class="grade-bar-fill" style="width:${g.pct}%;background:${g.pct>=75?'#22c55e':g.pct>=50?'#f59e0b':'#ef4444'}"></div></div></td>
    <td><button class="btn btn-sm btn-outline-danger" onclick="deleteGrade(${i})"><i class="bi bi-trash3"></i></button></td>
  </tr>`).join('');
  table.innerHTML = header + `<tbody>${rows}</tbody>`;
  updateGradeSummary(grades);
}

function letterGrade(pct) {
  if(pct>=90)return'A+';if(pct>=80)return'A';if(pct>=70)return'B';
  if(pct>=60)return'C';if(pct>=50)return'D';return'F';
}

function updateGradeSummary(g) {
  const pcts = g.map(x=>x.pct);
  document.getElementById('overallAvg').textContent   = pcts.length ? Math.round(pcts.reduce((a,b)=>a+b,0)/pcts.length)+'%' : '—';
  document.getElementById('highestScore').textContent = pcts.length ? Math.max(...pcts)+'%' : '—';
  document.getElementById('lowestScore').textContent  = pcts.length ? Math.min(...pcts)+'%' : '—';
}

function deleteGrade(i) { grades.splice(i,1); save('grades',grades); renderGrades(); }

// ══ ATTENDANCE ══════════════════════════
let attendance = [];

function addAttendance() {
  const sub    = document.getElementById('attSubject').value;
  const date   = document.getElementById('attDate').value;
  const status = document.getElementById('attStatus').value;
  if (!sub || !date) { showToast('Select subject and date!','bg-danger'); return; }
  if (attendance.find(a => a.sub===sub && a.date===date)) { showToast('Attendance already marked!','bg-warning'); return; }
  attendance.push({ sub, date, status });
  save('attendance',attendance); renderAttendance(); showToast('Attendance marked!');
}

function renderAttendance() {
  const table   = document.getElementById('attendanceTable'); if (!table) return;
  const summary = document.getElementById('attendanceSummary'); if (!summary) return;
  const bySubject = subjects.reduce((acc,s) => {
    const recs    = attendance.filter(a => a.sub===s.name);
    const present = recs.filter(a => a.status==='Present').length;
    const total   = recs.length;
    acc[s.name]   = { present, total, pct: total ? Math.round(present/total*100) : 0 };
    return acc;
  }, {});
  summary.innerHTML = subjects.length ? subjects.map(s => {
    const d = bySubject[s.name];
    const color = d.pct>=75 ? '#22c55e' : d.pct>=50 ? '#f59e0b' : '#ef4444';
    return `<div class="col-md-3 col-6"><div class="att-card">
      <div class="att-circle" style="background:${color}20">
        <span style="color:${color};font-family:'Syne',sans-serif;font-weight:800;font-size:1rem">${d.pct}%</span>
      </div>
      <h6 style="font-size:.8rem;font-weight:600;margin-bottom:2px">${s.name}</h6>
      <small class="text-muted">${d.present}/${d.total} classes</small>
      ${d.pct < 75 ? `<div class="text-danger mt-1" style="font-size:.7rem">⚠ Below 75%</div>` : ''}
    </div></div>`;
  }).join('') : '<p class="text-muted small col-12">Add subjects first.</p>';
  if (!attendance.length) { table.innerHTML='<tr><td class="text-muted text-center py-4">No attendance records yet.</td></tr>'; return; }
  const header = `<thead><tr><th>Subject</th><th>Date</th><th>Status</th><th></th></tr></thead>`;
  const rows = [...attendance].sort((a,b)=>b.date.localeCompare(a.date)).map((a,i) => {
    const realIdx = attendance.indexOf(a);
    return `<tr>
      <td class="fw-medium">${a.sub}</td><td>${a.date}</td>
      <td><span class="badge-status ${a.status==='Present'?'badge-completed':a.status==='Late'?'badge-medium':'badge-high'}">${a.status}</span></td>
      <td><button class="btn btn-sm btn-outline-danger" onclick="deleteAtt(${realIdx})"><i class="bi bi-trash3"></i></button></td>
    </tr>`;
  }).join('');
  table.innerHTML = header + `<tbody>${rows}</tbody>`;
}

function deleteAtt(i) { attendance.splice(i,1); save('attendance',attendance); renderAttendance(); }

// ══ GOALS ══════════════════════════════
let goals = [];

function addGoal() {
  const title    = document.getElementById('goalTitle').value.trim();
  const category = document.getElementById('goalCategory').value;
  const date     = document.getElementById('goalDate').value;
  if (!title) { showToast('Enter a goal!','bg-danger'); return; }
  goals.push({ title, category, date, done:false, created:new Date().toISOString() });
  save('goals',goals); document.getElementById('goalTitle').value=''; renderGoals(); showToast('Goal added!');
}

function toggleGoal(i) {
  goals[i].done = !goals[i].done; save('goals',goals); renderGoals();
  if (goals[i].done) showToast('Goal achieved! 🏆');
}

function deleteGoal(i) { goals.splice(i,1); save('goals',goals); renderGoals(); }

function renderGoals() {
  const el = document.getElementById('goalsList'); if (!el) return;
  if (!goals.length) { el.innerHTML='<p class="text-muted small">No goals set yet. Add your first goal above!</p>'; return; }
  const catColors = { Academic:'#4f46e5', Personal:'#ec4899', Health:'#22c55e', Career:'#f59e0b' };
  const sorted = [...goals].map((g,i)=>({...g,i})).sort((a,b)=>a.done-b.done);
  el.innerHTML = sorted.map(g => `
    <div class="goal-item ${g.done?'done':''}">
      <input type="checkbox" ${g.done?'checked':''} onchange="toggleGoal(${g.i})">
      <div class="goal-meta">
        <h6 class="${g.done?'text-decoration-line-through':''}">${g.title}</h6>
        <small>
          <span class="badge me-1" style="background:${catColors[g.category]||'#4f46e5'}20;color:${catColors[g.category]||'#4f46e5'};font-size:.7rem">${g.category}</span>
          ${g.date ? `Target: ${g.date}` : ''}
        </small>
      </div>
      <button class="btn-del" onclick="deleteGoal(${g.i})"><i class="bi bi-trash3"></i></button>
    </div>`).join('');
}

// ══ RESOURCES ══════════════════════════
let resources = [];

function addResource() {
  const title   = document.getElementById('resTitle').value.trim();
  const url     = document.getElementById('resUrl').value.trim();
  const subject = document.getElementById('resSubject').value;
  const type    = document.getElementById('resType').value;
  const desc    = document.getElementById('resDesc')?.value.trim() || '';
  if (!title || !url) { showToast('Enter title and URL!','bg-danger'); return; }
  resources.push({ title, url, subject, type, desc });
  save('resources', resources);
  document.getElementById('resTitle').value = '';
  document.getElementById('resUrl').value   = '';
  if (document.getElementById('resDesc')) document.getElementById('resDesc').value = '';
  renderResources();
  showToast('Resource added! 🔗');
}

function deleteResource(i) { resources.splice(i,1); save('resources',resources); renderResources(); }

// Filter currently visible resources by type
let currentResFilter = 'all';
function filterResources(type, btn) {
  currentResFilter = type;
  document.querySelectorAll('.res-filter-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  // Re-render with filter applied
  renderResources();
}

function renderResources() {
  const el = document.getElementById('resourcesList'); if (!el) return;

  const typeIcons  = { Video:'bi-play-circle-fill', Article:'bi-file-text-fill', Book:'bi-book-fill', Tool:'bi-tools', Other:'bi-link-45deg' };
  const typeColors = { Video:'#ef4444', Article:'#4f46e5', Book:'#22c55e', Tool:'#f59e0b', Other:'#8b5cf6' };
  const typeEmoji  = { Video:'🎥', Article:'📄', Book:'📚', Tool:'🛠', Other:'🔗' };

  // Show/hide filter bar
  const filterBar = document.getElementById('resFilterBar');
  if (filterBar) filterBar.style.display = resources.length ? 'flex' : 'none';

  // If no subjects added at all
  if (!subjects.length) {
    el.innerHTML = `
      <div class="empty-state-card">
        <div class="empty-state-icon" style="background:#f0f9ff;color:#0ea5e9">
          <i class="bi bi-journals" style="font-size:2rem"></i>
        </div>
        <h6 class="empty-state-title">No subjects yet</h6>
        <p class="empty-state-sub">Add your subjects first, then you can organize resources by subject.</p>
        <button class="btn btn-primary btn-sm" onclick="showPage('subjects',document.querySelector('[onclick*=subjects]'))">
          <i class="bi bi-plus-lg me-1"></i>Add Subjects
        </button>
      </div>`;
    return;
  }

  // Apply type filter
  const filtered = currentResFilter === 'all' ? resources : resources.filter(r => r.type === currentResFilter);

  // Build a resource card
  const buildCard = (r, realIdx) => {
    const tColor = typeColors[r.type] || '#4f46e5';
    const tIcon  = typeIcons[r.type]  || 'bi-link-45deg';
    const tEmoji = typeEmoji[r.type]  || '🔗';
    let favicon = '';
    try {
      const host = new URL(r.url).hostname;
      favicon = `<img src="https://www.google.com/s2/favicons?domain=${host}&sz=20" width="16" height="16" style="border-radius:3px;flex-shrink:0" onerror="this.style.display='none'">`;
    } catch(e) {}
    return `
      <div class="col-xl-4 col-md-6 res-card-col" data-type="${r.type}" style="${currentResFilter !== 'all' && r.type !== currentResFilter ? 'display:none' : ''}">
        <div class="res-card-v2">
          <div class="res-card-top">
            <span class="res-type-pill" style="background:${tColor}18;color:${tColor};border:1px solid ${tColor}30">
              <i class="bi ${tIcon} me-1"></i>${r.type}
            </span>
            <div class="d-flex gap-1">
              <button class="btn-icon-sm" title="Copy link" onclick="copyResLink('${r.url}')"><i class="bi bi-clipboard"></i></button>
              <button class="btn-icon-sm btn-icon-danger" title="Delete" onclick="deleteResource(${realIdx})"><i class="bi bi-trash3"></i></button>
            </div>
          </div>
          <div class="res-card-body">
            <div class="res-favicon-row">
              ${favicon}
              <h6 class="res-card-title">${r.title}</h6>
            </div>
            ${r.desc ? `<p class="res-card-desc">${r.desc}</p>` : ''}
            <div class="res-card-url">${r.url.replace(/https?:\/\//,'').slice(0,40)}${r.url.length>43?'...':''}</div>
          </div>
          <a href="${r.url}" target="_blank" rel="noopener" class="res-card-open-btn">
            <i class="bi bi-box-arrow-up-right me-2"></i>Open Resource
          </a>
        </div>
      </div>`;
  };

  // Build sections per subject
  let sectionsHTML = '';

  subjects.forEach(s => {
    const subResources = filtered.filter(r => (r.subject || 'General') === s.name);
    const allSubRes    = resources.filter(r => (r.subject || 'General') === s.name);
    const cards = subResources.map(r => buildCard(r, resources.indexOf(r))).join('');
    const countBadge = allSubRes.length;

    sectionsHTML += `
      <div class="res-subject-section mb-4" id="ressec_${s.name.replace(/\s+/g,'_')}">
        <!-- Section Header -->
        <div class="res-section-header" style="--subject-color:${s.color}">
          <div class="res-section-left">
            <div class="res-section-color-dot" style="background:${s.color}"></div>
            <div class="res-section-accent" style="background:${s.color}"></div>
            <div>
              <h6 class="res-section-title">${s.name}</h6>
              <small class="res-section-meta">${s.teacher ? s.teacher + ' · ' : ''}${countBadge} resource${countBadge !== 1 ? 's' : ''}</small>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button class="res-add-btn" style="--btn-color:${s.color}" onclick="quickAddResourceForSubject('${s.name}')">
              <i class="bi bi-plus-lg me-1"></i>Add Resource
            </button>
            <button class="res-collapse-btn" onclick="toggleResSection('${s.name.replace(/\s+/g,'_')}')" title="Collapse">
              <i class="bi bi-chevron-up"></i>
            </button>
          </div>
        </div>

        <!-- Section Body -->
        <div class="res-section-body" id="resbody_${s.name.replace(/\s+/g,'_')}">
          ${subResources.length
            ? `<div class="row g-3">${cards}</div>`
            : `<div class="res-empty-section">
                <div class="res-empty-icon" style="background:${s.color}15;color:${s.color}">
                  <i class="bi bi-link-45deg"></i>
                </div>
                <p class="res-empty-text">No resources added yet for <strong>${s.name}</strong>${currentResFilter !== 'all' ? ` with type "${currentResFilter}"` : ''}</p>
                <button class="btn btn-sm fw-semibold" style="background:${s.color}15;color:${s.color};border:1.5px solid ${s.color}30;border-radius:8px"
                  onclick="quickAddResourceForSubject('${s.name}')">
                  <i class="bi bi-plus-lg me-1"></i>Add First Resource
                </button>
              </div>`
          }
        </div>
      </div>`;
  });

  // General / unassigned resources
  const generalRes = filtered.filter(r => !r.subject || !subjects.find(s => s.name === r.subject));
  if (generalRes.length) {
    const cards = generalRes.map(r => buildCard(r, resources.indexOf(r))).join('');
    sectionsHTML += `
      <div class="res-subject-section mb-4">
        <div class="res-section-header" style="--subject-color:#6b7280">
          <div class="res-section-left">
            <div class="res-section-color-dot" style="background:#6b7280"></div>
            <div class="res-section-accent" style="background:#6b7280"></div>
            <div>
              <h6 class="res-section-title">General</h6>
              <small class="res-section-meta">${generalRes.length} resource${generalRes.length!==1?'s':''}</small>
            </div>
          </div>
        </div>
        <div class="res-section-body"><div class="row g-3">${cards}</div></div>
      </div>`;
  }

  el.innerHTML = sectionsHTML;
}

function toggleResSection(id) {
  const body = document.getElementById('resbody_' + id);
  const btn  = body?.previousElementSibling?.querySelector('.res-collapse-btn i');
  if (!body) return;
  const isHidden = body.style.display === 'none';
  body.style.display = isHidden ? '' : 'none';
  if (btn) btn.className = isHidden ? 'bi bi-chevron-up' : 'bi bi-chevron-down';
}

function copyResLink(url) {
  navigator.clipboard.writeText(url).then(() => showToast('Link copied! 📋'));
}

function quickAddResourceForSubject(subName) {
  const sel = document.getElementById('resSubject');
  if (sel) sel.value = subName;
  const card = document.querySelector('#resourcesPage .content-card');
  if (card) card.scrollIntoView({ behavior:'smooth', block:'start' });
  setTimeout(() => document.getElementById('resTitle')?.focus(), 400);
}


// ══════════════════════════════════════
//  POMODORO TIMER — Fully Fixed
// ══════════════════════════════════════
let pomTime    = 0 * 60;  // remaining seconds
let pomTotal   = 0 * 60;  // total seconds for current mode
let timerInterval = null;
let timerRunning  = false;
let sessions = 0;

function fmtHMS(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${String(h).padStart(2,'0')} : ${String(m).padStart(2,'0')} : ${String(s).padStart(2,'0')}`;
}

function updateTimerDisplay() {
  const el = document.getElementById('timer');
  if (el) el.textContent = fmtHMS(pomTime);

  // Ring: circumference = 2π×54 ≈ 339.3
  // offset 0 = full ring (session complete), offset 339.3 = empty
  // When timer starts it's full → offset=0; as it counts down, offset grows
  const ring = document.getElementById('timerRing');
  if (ring) {
    const circ = 339.3;
    const fraction = pomTotal > 0 ? pomTime / pomTotal : 1;
    // We want ring to be FULL at start and drain as time passes
    ring.style.strokeDashoffset = circ * (1 - fraction);
  }

  // Update Start/Pause button label
  const startBtn = document.getElementById('pomStartBtn');
  if (startBtn) {
    startBtn.innerHTML = timerRunning
      ? '<i class="bi bi-pause-fill me-1"></i>Pause'
      : '<i class="bi bi-play-fill me-1"></i>Start';
    startBtn.className = timerRunning
      ? 'btn btn-warning px-4'
      : 'btn btn-primary px-4';
  }
}

function setMode(h, m, s, label, btn) {
  // Stop timer first
  clearInterval(timerInterval); timerInterval = null; timerRunning = false;
  pomTime  = h * 3600 + m * 60 + s;
  pomTotal = pomTime;
  // Sync input fields
  const hEl = document.getElementById('hoursInput');
  const mEl = document.getElementById('minutesInput');
  const sEl = document.getElementById('secondsInput');
  if (hEl) hEl.value = h;
  if (mEl) mEl.value = m;
  if (sEl) sEl.value = s;
  updateTimerDisplay();
  const modeEl = document.getElementById('timerMode');
  if (modeEl) modeEl.textContent = label;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active-mode'));
  if (btn) btn.classList.add('active-mode');
}

function setCustomTime() {
  const h = Math.max(0, parseInt(document.getElementById('hoursInput')?.value) || 0);
  const m = Math.max(0, Math.min(59, parseInt(document.getElementById('minutesInput')?.value) || 0));
  const s = Math.max(0, Math.min(59, parseInt(document.getElementById('secondsInput')?.value) || 0));
  const total = h * 3600 + m * 60 + s;
  if (total <= 0) { showToast('Please set a time greater than 0', 'bg-danger'); return; }
  clearInterval(timerInterval); timerInterval = null; timerRunning = false;
  pomTime  = total;
  pomTotal = total;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active-mode'));
  const modeEl = document.getElementById('timerMode');
  if (modeEl) modeEl.textContent = `Custom ${h ? h+'h ' : ''}${m ? m+'m ' : ''}${s ? s+'s' : ''}`.trim();
  updateTimerDisplay();
  showToast(`Timer set to ${fmtHMS(total).replace(/ : /g,':')}`, 'bg-primary');
}

function toggleTimer() {
  if (timerRunning) {
    // PAUSE
    clearInterval(timerInterval); timerInterval = null; timerRunning = false;
    updateTimerDisplay();
  } else {
    // START
    if (pomTime <= 0) { showToast('Timer finished! Reset to start again.', 'bg-warning'); return; }
    timerRunning = true;
    updateTimerDisplay();
    timerInterval = setInterval(() => {
      if (pomTime > 0) {
        pomTime--;
        updateTimerDisplay();
        const sub = document.getElementById('timerSubject')?.value;
        if (sub) addSubjectTime(sub, 1);
        addTodayStudy(1);
      } else {
        // DONE
        clearInterval(timerInterval); timerInterval = null; timerRunning = false;
        updateTimerDisplay();
        sessions++;
        const sessionEl = document.getElementById('sessionCount');
        if (sessionEl) sessionEl.textContent = sessions;
        checkAndUpdateStreak();
        updateTodayTimeDisplay();
        showToast('🎉 Session complete! Time for a break.', 'bg-success');
        try {
          if (Notification.permission === 'granted') {
            new Notification('Padhai Portal', { body: 'Pomodoro session complete! Time for a break.' });
          }
        } catch(e) {}
      }
    }, 1000);
    if (Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch(e) {}
    }
  }
}

// Keep startTimer/pauseTimer as aliases used from HTML buttons
function startTimer()  { if (!timerRunning) toggleTimer(); }
function pauseTimer()  { if (timerRunning)  toggleTimer(); }

function resetTimer() {
  clearInterval(timerInterval); timerInterval = null; timerRunning = false;
  pomTime = pomTotal;
  updateTimerDisplay();
  showToast('Timer reset', 'bg-secondary');
}

// ── Today Study Time ──
function addTodayStudy(secs) {
  const today = new Date().toISOString().split('T')[0];
  const key   = getKey('studyTime_' + today);
  const cur   = parseInt(localStorage.getItem(key)||0);
  localStorage.setItem(key, cur + secs);
}

function getTodayStudy() {
  const today = new Date().toISOString().split('T')[0];
  return parseInt(localStorage.getItem(getKey('studyTime_' + today))||0);
}

function updateTodayTimeDisplay() {
  const secs = getTodayStudy();
  const h = Math.floor(secs/3600);
  const m = Math.floor((secs%3600)/60);
  const el = document.getElementById('todayStudyTime');
  if (el) el.textContent = `${h}h ${m}m`;
}

// ══════════════════════════════════════
//  STUDY STREAK (counts when ≥ 1 hour studied)
// ══════════════════════════════════════
function checkAndUpdateStreak() {
  const today = new Date().toISOString().split('T')[0];
  const todaySecs = getTodayStudy();
  if (todaySecs < 3600) return; // Less than 1 hour — don't count yet

  const streakData = loadObj('streakData');
  // lastStreakDate: last date a 1h session was recorded
  if (streakData.lastDate === today) return; // Already counted today

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yd = yesterday.toISOString().split('T')[0];

  if (streakData.lastDate === yd) {
    streakData.count = (streakData.count || 0) + 1;
  } else {
    streakData.count = 1; // reset
  }
  streakData.lastDate = today;
  save('streakData', streakData);
  updateStreakDisplay();
  showToast(`🔥 ${streakData.count} day streak! Keep it up!`, 'bg-primary');
}

function calcStreak() {
  const streakData = loadObj('streakData');
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yd = yesterday.toISOString().split('T')[0];
  // Streak is valid if last date is today or yesterday
  if (streakData.lastDate === today || streakData.lastDate === yd) {
    return streakData.count || 0;
  }
  return 0;
}

function updateStreakDisplay() {
  const streak = calcStreak();
  const badge = document.getElementById('streakCount');
  const timerDisp = document.getElementById('timerStreakDisp');
  const dashDisp  = document.getElementById('streakCountDash');
  if (badge) badge.textContent = streak;
  if (timerDisp) timerDisp.textContent = streak;
  if (dashDisp) dashDisp.textContent = streak;
}

// ══════════════════════════════════════
//  SUBJECT-WISE TIME TRACKING
// ══════════════════════════════════════
function addSubjectTime(subjectName, secs) {
  if (!subjectName) return;
  const key = getKey('subTime_' + subjectName);
  const cur = parseInt(localStorage.getItem(key)||0);
  localStorage.setItem(key, cur + secs);
}

function getSubjectTime(subjectName) {
  return parseInt(localStorage.getItem(getKey('subTime_' + subjectName))||0);
}

function formatTime(secs) {
  const h = Math.floor(secs/3600);
  const m = Math.floor((secs%3600)/60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${secs}s`;
}

function renderSubjectTimeChart() {
  const el = document.getElementById('subjectTimeChart'); if (!el) return;
  if (!subjects.length) {
    el.innerHTML = '<p class="text-muted small">Add subjects to track progress.</p>';
    return;
  }
  // All subjects — no artificial cap
  const data = subjects.map(s => {
    const subTasks = tasks.filter(t => t.subject === s.name);
    const done     = subTasks.filter(t => t.status === 'Completed').length;
    const pct      = subTasks.length
      ? Math.round(done / subTasks.length * 100)
      : Math.min(100, Math.round(getSubjectTime(s.name) / 36));
    return { name: s.name, color: s.color, pct };
  });
  el.innerHTML = data.map(d => `
    <div class="subj-progress-row">
      <div class="subj-progress-label">
        <span class="subj-name-text">${d.name}</span>
        <span class="subj-pct-text">${d.pct}%</span>
      </div>
      <div class="subj-progress-bar">
        <div class="subj-progress-fill" style="width:${d.pct}%;background:${d.color}"></div>
      </div>
    </div>`).join('');
}

function renderSubjectTimeDetailed() {
  const el = document.getElementById('subjectTimeDetailed'); if (!el) return;
  if (!subjects.length) { el.innerHTML='<div class="col-12"><p class="text-muted small">No subjects added yet.</p></div>'; return; }
  const times = subjects.map(s => ({ name:s.name, color:s.color, secs:getSubjectTime(s.name) }));
  const totalSecs = times.reduce((a,t)=>a+t.secs,0)||1;
  el.innerHTML = times.map(t => `
    <div class="col-md-4 col-sm-6">
      <div class="subject-time-item">
        <div class="d-flex justify-content-between align-items-center">
          <h6>${t.name}</h6>
          <span class="subject-time-value" style="color:${t.color}">${formatTime(t.secs)}</span>
        </div>
        <small class="text-muted">${Math.round(t.secs/totalSecs*100)}% of total study time</small>
        <div class="subject-time-bar mt-1"><div class="subject-time-fill" style="width:${Math.round(t.secs/totalSecs*100)}%;background:${t.color}"></div></div>
      </div>
    </div>`).join('');
}

// ══════════════════════════════════════
//  STOPWATCH — requestAnimationFrame
// ══════════════════════════════════════
let swElapsed    = 0;      // ms total elapsed
let swRunning    = false;
let swStart      = 0;      // performance.now() or Date.now() when started
let swRafId      = null;
let swLaps       = [];
let swLastSec    = 0;      // last whole second tracked for subject time

function updateSwDisplay() {
  const h  = Math.floor(swElapsed / 3600000);
  const m  = Math.floor((swElapsed % 3600000) / 60000);
  const s  = Math.floor((swElapsed % 60000) / 1000);
  const ms = Math.floor((swElapsed % 1000) / 10);
  const el   = document.getElementById('stopwatch');
  const msEl = document.getElementById('swMs');
  // Use padStart(2,'0') on every segment — tabular font keeps width stable
  if (el)   el.textContent  = `${String(h).padStart(2,'0')} : ${String(m).padStart(2,'0')} : ${String(s).padStart(2,'0')}`;
  // Always show dot + 2 digits so the ms line never changes height
  if (msEl) msEl.textContent = '.' + String(ms).padStart(2,'0');
}

function swTick() {
  if (!swRunning) return;
  swElapsed = Date.now() - swStart;
  updateSwDisplay();

  // Track subject time — only once per new whole second
  const currentSec = Math.floor(swElapsed / 1000);
  if (currentSec > swLastSec) {
    const delta = currentSec - swLastSec;
    const sub = document.getElementById('swSubject')?.value;
    if (sub && delta > 0) addSubjectTime(sub, delta);
    addTodayStudy(delta);
    swLastSec = currentSec;
  }

  swRafId = requestAnimationFrame(swTick);
}

function startSW() {
  if (swRunning) return;
  swRunning = true;
  swStart   = Date.now() - swElapsed;
  swLastSec = Math.floor(swElapsed / 1000);
  swRafId   = requestAnimationFrame(swTick);
}

function pauseSW() {
  if (!swRunning) return;
  swRunning = false;
  cancelAnimationFrame(swRafId);
  swElapsed = Date.now() - swStart; // capture final elapsed
  updateSwDisplay();
  // Check streak on pause if ≥1h studied today
  checkAndUpdateStreak();
}

function lapSW() {
  if (!swRunning && swElapsed === 0) return;
  const h  = Math.floor(swElapsed / 3600000);
  const m  = Math.floor((swElapsed % 3600000) / 60000);
  const s  = Math.floor((swElapsed % 60000) / 1000);
  const ms = Math.floor((swElapsed % 1000) / 10);
  swLaps.push({
    num:  swLaps.length + 1,
    time: `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(ms).padStart(2,'0')}`
  });
  renderSwLaps();
}

function resetSW() {
  swRunning = false;
  cancelAnimationFrame(swRafId);
  swElapsed = 0; swStart = 0; swLaps = []; swLastSec = 0;
  updateSwDisplay();
  renderSwLaps();
}

function renderSwLaps() {
  const el = document.getElementById('swLaps'); if (!el) return;
  if (!swLaps.length) { el.innerHTML = ''; return; }
  el.innerHTML = [...swLaps].reverse().map(l => `
    <div class="sw-lap-item">
      <span class="sw-lap-num">Lap ${l.num}</span>
      <span class="sw-lap-time">${l.time}</span>
    </div>`).join('');
}

function updateSwLabel() {
  const sub = document.getElementById('swSubject')?.value;
  const lbl = document.getElementById('swSubjectLabel');
  if (lbl) lbl.textContent = sub || 'No subject selected';
}

// ══════════════════════════════════════
//  STUDY HEATMAP
// ══════════════════════════════════════
function renderHeatmap() {
  // ── Year selector ──────────────────────────────────
  const yearSel  = document.getElementById('heatmapYear');
  const now      = new Date();
  const thisYear = now.getFullYear();
  if (yearSel && !yearSel.options.length) {
    for (let y = thisYear; y >= thisYear - 3; y--) {
      const opt = document.createElement('option');
      opt.value = y; opt.textContent = y;
      yearSel.appendChild(opt);
    }
  }
  const year = parseInt(yearSel?.value || thisYear);

  // ── Gather study-time data ─────────────────────────
  const dayMap = {};
  const prefix = currentUser ? `${currentUser}_studyTime_` : 'studyTime_';
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(prefix)) {
      const dateStr = k.replace(prefix, '');
      if (dateStr.startsWith(String(year))) {
        dayMap[dateStr] = parseInt(localStorage.getItem(k) || 0);
      }
    }
  }

  // ── Build week grid ────────────────────────────────
  const start = new Date(year, 0, 1);
  const end   = new Date(year, 11, 31);
  const weeks = [];
  let week = new Array(start.getDay()).fill(null);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = d.toISOString().split('T')[0];
    week.push({ date: iso, day: d.getDate(), month: d.getMonth(), secs: dayMap[iso] || 0 });
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }

  const maxSecs = Math.max(1, ...Object.values(dayMap));
  const totalSecs = Object.values(dayMap).reduce((a,b) => a + b, 0);
  const bestEntry = Object.entries(dayMap).sort((a,b) => b[1] - a[1])[0];
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const DAYS   = ['S','M','T','W','T','F','S'];
  const todayIso = now.toISOString().split('T')[0];

  // Update stats
  document.getElementById('hmStreak').textContent   = calcStreak();
  document.getElementById('hmTotal').textContent    = `${Math.floor(totalSecs/3600)}h ${Math.floor((totalSecs%3600)/60)}m`;
  document.getElementById('hmBest').textContent     = bestEntry ? `${Math.floor(bestEntry[1]/3600)}h ${Math.floor((bestEntry[1]%3600)/60)}m` : '0h';
  document.getElementById('hmBestDate').textContent = bestEntry ? bestEntry[0] : '—';

  const getCellColor = (secs) => {
    if (!secs) return 'var(--hm-0)';
    const ratio = secs / maxSecs;
    if (ratio < 0.25) return 'var(--hm-1)';
    if (ratio < 0.5)  return 'var(--hm-2)';
    if (ratio < 0.75) return 'var(--hm-3)';
    return 'var(--hm-4)';
  };

  // ── Month label row ────────────────────────────────
  let monthLabels = '<div class="hm-month-row">';
  let prevMonth   = -1;
  weeks.forEach(w => {
    const first = w.find(d => d !== null);
    const m = first ? first.month : -1;
    monthLabels += `<div class="hm-month-label">${m !== prevMonth && first ? MONTHS[m] : ''}</div>`;
    if (first) prevMonth = m;
  });
  monthLabels += '</div>';

  // ── Grid ───────────────────────────────────────────
  let grid = `<div class="hm-grid" style="grid-template-columns:24px repeat(${weeks.length},1fr)">`;
  DAYS.forEach(d => { grid += `<div class="hm-day-label">${d}</div>`; });

  weeks.forEach(w => {
    w.forEach(day => {
      if (!day) {
        grid += '<div class="hm-cell hm-empty"></div>';
      } else {
        const isToday   = day.date === todayIso;
        const todayRing = isToday ? 'outline:2px solid var(--primary);outline-offset:1px;' : '';
        const isFuture  = day.date > todayIso;
        const bg        = isFuture ? 'var(--hm-0)' : getCellColor(day.secs);
        const opacity   = isFuture ? 'opacity:.35;' : '';
        // data attributes for click popup
        grid += `<div class="hm-cell"
          style="background:${bg};${todayRing}${opacity}"
          data-date="${day.date}"
          data-secs="${day.secs}"
          data-day="${day.day}"
          data-month="${MONTHS[day.month]}"
          data-maxsecs="${maxSecs}"
          onclick="showHeatmapPopup(this, event)"></div>`;
      }
    });
  });
  grid += '</div>';

  document.getElementById('heatmapGrid').innerHTML = monthLabels + grid;

  // ── Legend ─────────────────────────────────────────
  const legendEl = document.querySelector('.heatmap-legend-cells');
  if (legendEl) {
    legendEl.innerHTML = ['var(--hm-0)','var(--hm-1)','var(--hm-2)','var(--hm-3)','var(--hm-4)']
      .map(c => `<div class="hm-cell" style="background:${c};width:16px;height:16px;border-radius:3px;cursor:default"></div>`).join('');
  }
}

// ── Day detail popup ────────────────────────────────
let hmPopupEl = null;

function showHeatmapPopup(cell, event) {
  // Remove existing popup
  if (hmPopupEl) { hmPopupEl.remove(); hmPopupEl = null; }

  const date    = cell.dataset.date;
  const secs    = parseInt(cell.dataset.secs) || 0;
  const day     = cell.dataset.day;
  const month   = cell.dataset.month;
  const maxSecs = parseInt(cell.dataset.maxsecs) || 1;
  const pct     = Math.round(secs / maxSecs * 100);

  const h  = Math.floor(secs / 3600);
  const m  = Math.floor((secs % 3600) / 60);
  const timeStr = secs > 0
    ? `${h}h ${m}m studied`
    : 'No study recorded';

  // Get tasks due/completed that day
  const dayTasks    = tasks.filter(t => t.deadline === date);
  const doneTasks   = dayTasks.filter(t => t.status === 'Completed');
  const pendTasks   = dayTasks.filter(t => t.status !== 'Completed');
  // Get planner sessions that day
  const daySessions = (typeof plans !== 'undefined' ? plans : []).filter(p => p.date === date);

  // Get subject-wise time for this day (approximation from overall)
  const isToday = date === new Date().toISOString().split('T')[0];
  const dateLabel = (() => {
    const d = new Date(date + 'T00:00');
    return d.toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  })();

  let html = `
    <div class="hm-popup-date"><i class="bi bi-calendar3 me-2"></i>${dateLabel}</div>
    <div class="hm-popup-row">
      <span class="hm-popup-icon">⏱️</span>
      <div>
        <div class="hm-popup-value">${timeStr}</div>
        <div class="hm-popup-label">Total study time</div>
      </div>
    </div>`;

  if (secs > 0) {
    html += `<div class="hm-popup-bar"><div class="hm-popup-bar-fill" style="width:${pct}%"></div></div>
    <div class="hm-popup-label" style="margin-top:3px;font-size:.7rem">${pct}% of your best day</div>`;
  }

  if (daySessions.length) {
    html += `<div class="hm-popup-row mt-2">
      <span class="hm-popup-icon">📅</span>
      <div>
        <div class="hm-popup-value">${daySessions.length} session${daySessions.length>1?'s':''} planned</div>
        <div class="hm-popup-label">${daySessions.map(s=>`${s.sub} ${s.s}–${s.e}`).join(', ')}</div>
      </div>
    </div>`;
  }

  if (dayTasks.length) {
    html += `<div class="hm-popup-row">
      <span class="hm-popup-icon">✅</span>
      <div>
        <div class="hm-popup-value">${doneTasks.length} / ${dayTasks.length} tasks</div>
        <div class="hm-popup-label">${pendTasks.length > 0 ? pendTasks.map(t=>t.name).join(', ') + ' pending' : 'All tasks completed!'}</div>
      </div>
    </div>`;
  }

  if (daySessions.length === 0 && dayTasks.length === 0 && secs === 0) {
    html += `<div class="hm-popup-row"><span class="hm-popup-icon">💤</span><div class="hm-popup-value" style="color:var(--muted)">No activity this day</div></div>`;
  }

  const popup = document.createElement('div');
  popup.className = 'hm-popup';
  popup.innerHTML = html;
  document.body.appendChild(popup);
  hmPopupEl = popup;

  // Position popup near the cell
  const rect = cell.getBoundingClientRect();
  let left = rect.left + window.scrollX + 20;
  let top  = rect.top  + window.scrollY - 20;
  // Keep inside viewport
  if (left + 240 > window.innerWidth) left = rect.left + window.scrollX - 240;
  if (top < 0) top = rect.bottom + window.scrollY + 8;
  popup.style.left = left + 'px';
  popup.style.top  = top  + 'px';

  // Close on click elsewhere
  setTimeout(() => {
    document.addEventListener('click', function closePopup(e) {
      if (!popup.contains(e.target) && e.target !== cell) {
        popup.remove(); hmPopupEl = null;
        document.removeEventListener('click', closePopup);
      }
    });
  }, 10);
}

// ══════════════════════════════════════
//  SEMESTER ANALYTICS DASHBOARD
// ══════════════════════════════════════
function renderAnalytics() {
  renderGradeTrend();
  renderSemesterSummary();
  renderAttAnalytics();
  renderTaskAnalytics();
  renderStudyTimeAnalytics();
  renderPerfInsights();
}

function renderGradeTrend() {
  const el = document.getElementById('gradeTrendChart'); if (!el) return;
  if (!grades.length) { el.innerHTML = '<p class="text-muted small py-3">No grades recorded yet.</p>'; return; }
  const bySubject = {};
  grades.forEach(g => { bySubject[g.subject] = bySubject[g.subject]||[]; bySubject[g.subject].push(g); });
  const colors = ['#2563eb','#16a34a','#d97706','#7c3aed','#ef4444','#0891b2','#f97316'];
  const maxH = 200;
  let html = '<div class="grade-trend-chart">';
  Object.entries(bySubject).forEach(([sub, gs], si) => {
    const color = colors[si % colors.length];
    html += `<div class="gt-subject"><div class="gt-label" style="color:${color}">${sub}</div><div class="gt-bars">`;
    gs.forEach(g => {
      const h = Math.round(g.pct / 100 * maxH);
      const cls = g.pct >= 75 ? 'good' : g.pct >= 50 ? 'avg' : 'poor';
      html += `<div class="gt-bar-wrap" title="${g.exam}: ${g.pct.toFixed(1)}%">
        <div class="gt-bar ${cls}" style="height:${h}px;background:${color}"></div>
        <span class="gt-bar-label">${g.pct.toFixed(0)}%</span>
        <span class="gt-bar-name">${g.exam.slice(0,6)}</span>
      </div>`;
    });
    html += '</div></div>';
  });
  html += '</div>';
  el.innerHTML = html;
}

function renderSemesterSummary() {
  const el = document.getElementById('semesterSummary'); if (!el) return;
  if (!grades.length && !tasks.length) { el.innerHTML = '<p class="text-muted small">No data yet.</p>'; return; }
  const avg = grades.length ? (grades.reduce((a,g)=>a+g.pct,0)/grades.length).toFixed(1) : null;
  const completed = tasks.filter(t=>t.status==='Completed').length;
  const missed    = tasks.filter(t=>t.status==='Missed').length;
  const totalStudy = (() => {
    let s = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const prefix = currentUser ? `${currentUser}_studyTime_` : 'studyTime_';
      if (k.startsWith(prefix)) s += parseInt(localStorage.getItem(k)||0);
    }
    return s;
  })();
  const todayAtt = subjects.length ? subjects.map(s => {
    const recs = attendance.filter(a=>a.sub===s.name);
    return recs.length ? (recs.filter(a=>a.status==='Present').length/recs.length*100) : null;
  }).filter(v=>v!==null) : [];
  const avgAtt = todayAtt.length ? (todayAtt.reduce((a,b)=>a+b,0)/todayAtt.length).toFixed(0) : null;

  el.innerHTML = `
    <div class="semester-stat"><span class="ss-label">Grade Average</span><span class="ss-val ${avg >= 75 ? 'text-success' : avg >= 50 ? 'text-warning' : 'text-danger'}">${avg ? avg+'%' : '—'}</span></div>
    <div class="semester-stat"><span class="ss-label">Tasks Completed</span><span class="ss-val text-success">${completed}</span></div>
    <div class="semester-stat"><span class="ss-label">Tasks Missed</span><span class="ss-val text-danger">${missed}</span></div>
    <div class="semester-stat"><span class="ss-label">Total Study Time</span><span class="ss-val text-primary">${Math.floor(totalStudy/3600)}h ${Math.floor((totalStudy%3600)/60)}m</span></div>
    <div class="semester-stat"><span class="ss-label">Avg. Attendance</span><span class="ss-val ${avgAtt >= 75 ? 'text-success' : 'text-danger'}">${avgAtt ? avgAtt+'%' : '—'}</span></div>
    <div class="semester-stat"><span class="ss-label">Study Streak</span><span class="ss-val text-warning">${calcStreak()} days 🔥</span></div>`;
}

function renderAttAnalytics() {
  const el = document.getElementById('attAnalyticsChart'); if (!el) return;
  if (!subjects.length) { el.innerHTML = '<p class="text-muted small py-3">No subjects added.</p>'; return; }
  el.innerHTML = subjects.map(s => {
    const recs = attendance.filter(a=>a.sub===s.name);
    const pct  = recs.length ? Math.round(recs.filter(a=>a.status==='Present').length/recs.length*100) : 0;
    const color = pct >= 75 ? '#16a34a' : pct >= 60 ? '#d97706' : '#ef4444';
    return `<div class="analytics-bar-row">
      <div class="abr-label">${s.name}</div>
      <div class="abr-bar-wrap">
        <div class="abr-bar" style="width:${pct}%;background:${color}"></div>
        <span class="abr-val" style="color:${color}">${pct}%</span>
      </div>
    </div>`;
  }).join('');
}

function renderTaskAnalytics() {
  const el = document.getElementById('taskAnalyticsChart'); if (!el) return;
  if (!subjects.length) { el.innerHTML = '<p class="text-muted small py-3">No subjects added.</p>'; return; }
  el.innerHTML = subjects.map(s => {
    const subTasks = tasks.filter(t=>t.subject===s.name);
    const done = subTasks.filter(t=>t.status==='Completed').length;
    const pct  = subTasks.length ? Math.round(done/subTasks.length*100) : 0;
    const color = '#7c3aed';
    return `<div class="analytics-bar-row">
      <div class="abr-label">${s.name}</div>
      <div class="abr-bar-wrap">
        <div class="abr-bar" style="width:${pct}%;background:${color}"></div>
        <span class="abr-val" style="color:${color}">${done}/${subTasks.length}</span>
      </div>
    </div>`;
  }).join('') || '<p class="text-muted small py-3">No tasks added.</p>';
}

function renderStudyTimeAnalytics() {
  const el = document.getElementById('studyTimeAnalytics'); if (!el) return;
  if (!subjects.length) { el.innerHTML = '<p class="text-muted small py-3">No subjects added.</p>'; return; }
  const times = subjects.map(s=>({ name:s.name, color:s.color, secs:getSubjectTime(s.name) })).filter(t=>t.secs>0);
  const total = times.reduce((a,t)=>a+t.secs,0)||1;
  if (!times.length) { el.innerHTML = '<p class="text-muted small py-3">No study time recorded yet. Use Pomodoro or Stopwatch.</p>'; return; }
  el.innerHTML = times.map(t => {
    const pct = Math.round(t.secs/total*100);
    return `<div class="analytics-bar-row">
      <div class="abr-label">${t.name}</div>
      <div class="abr-bar-wrap">
        <div class="abr-bar" style="width:${pct}%;background:${t.color}"></div>
        <span class="abr-val" style="color:${t.color}">${formatTime(t.secs)}</span>
      </div>
    </div>`;
  }).join('');
}

function renderPerfInsights() {
  const el = document.getElementById('perfInsights'); if (!el) return;
  const insights = [];
  // Grade insights
  if (grades.length) {
    const bySubject = {};
    grades.forEach(g=>{ bySubject[g.subject]=bySubject[g.subject]||[]; bySubject[g.subject].push(g.pct); });
    const sorted = Object.entries(bySubject).map(([s,pts])=>({ s, avg: pts.reduce((a,b)=>a+b)/pts.length })).sort((a,b)=>b.avg-a.avg);
    if (sorted.length) insights.push({ icon:'🏆', text:`Strongest subject: <strong>${sorted[0].s}</strong>`, cls:'text-success' });
    if (sorted.length > 1) insights.push({ icon:'📖', text:`Needs attention: <strong>${sorted[sorted.length-1].s}</strong>`, cls:'text-danger' });
  }
  // Attendance insights
  subjects.forEach(s => {
    const recs = attendance.filter(a=>a.sub===s.name);
    if (recs.length) {
      const pct = recs.filter(a=>a.status==='Present').length/recs.length*100;
      if (pct < 75) insights.push({ icon:'⚠️', text:`<strong>${s.name}</strong> attendance below 75% (${pct.toFixed(0)}%)`, cls:'text-warning' });
    }
  });
  // Task insights
  const missed = tasks.filter(t=>t.status==='Missed');
  if (missed.length > 2) insights.push({ icon:'❗', text:`${missed.length} tasks missed this semester`, cls:'text-danger' });
  const completed = tasks.filter(t=>t.status==='Completed').length;
  if (completed > 5) insights.push({ icon:'✅', text:`${completed} tasks completed — great discipline!`, cls:'text-success' });
  // Study time
  const streak = calcStreak();
  if (streak >= 7) insights.push({ icon:'🔥', text:`Incredible ${streak}-day study streak!`, cls:'text-primary' });

  if (!insights.length) insights.push({ icon:'💡', text:'Add grades, attendance and tasks to see insights.', cls:'text-muted' });
  el.innerHTML = insights.map(i=>`
    <div class="perf-insight-item">
      <span class="pi-icon">${i.icon}</span>
      <span class="pi-text ${i.cls}">${i.text}</span>
    </div>`).join('');
}

// ══════════════════════════════════════
//  AI STUDY PLAN — FULLY INTELLIGENT
// ══════════════════════════════════════

// Stores syllabus topics extracted from uploaded file

// ── Intelligent Local Plan (fallback) ──────────────────────────
// ── Render AI Plan as professional card layout ──────────────────
function renderSmartSuggestions() {
  const el = document.getElementById('smartSuggestions'); if (!el) return;
  const suggestions = [];

  // Pending tasks
  const pending = tasks.filter(t => t.status !== 'Completed');
  if (pending.length > 5) {
    suggestions.push({ icon:'📋', text:`You have ${pending.length} pending tasks`, sub:'Focus on high priority ones first' });
  }

  // Overdue tasks
  const overdue = tasks.filter(t => t.status !== 'Completed' && new Date(t.deadline) < new Date());
  if (overdue.length) {
    suggestions.push({ icon:'⚠️', text:`${overdue.length} overdue task${overdue.length>1?'s':''}`, sub:'Complete them urgently!' });
  }

  // Low attendance
  const lowAtt = subjects.filter(s => {
    const recs = attendance.filter(a => a.sub===s.name);
    if (!recs.length) return false;
    const pct = recs.filter(a=>a.status==='Present').length / recs.length * 100;
    return pct < 75;
  });
  if (lowAtt.length) {
    suggestions.push({ icon:'📊', text:`Low attendance: ${lowAtt.map(s=>s.name).join(', ')}`, sub:'Attend more classes to stay above 75%' });
  }

  // Study streak
  const streak = calcStreak();
  if (streak >= 3) {
    suggestions.push({ icon:'🔥', text:`${streak} day study streak!`, sub:'You\'re on a roll — keep going!' });
  } else if (streak === 0) {
    suggestions.push({ icon:'💡', text:'Start your study streak today', sub:'Study for at least 1 hour to build momentum' });
  }

  // No subjects
  if (!subjects.length) {
    suggestions.push({ icon:'📚', text:'Add your subjects', sub:'Start by adding your courses in the Subjects tab' });
  }

  // Upcoming tasks
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate()+1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];
  const due = tasks.filter(t => t.status!=='Completed' && t.deadline===tomorrowStr);
  if (due.length) {
    suggestions.push({ icon:'⏰', text:`${due.length} task${due.length>1?'s':''} due tomorrow`, sub:due.map(t=>t.name).join(', ') });
  }

  // High grade subjects
  if (grades.length) {
    const gradesBySubject = {};
    grades.forEach(g => { gradesBySubject[g.subject] = gradesBySubject[g.subject]||[]; gradesBySubject[g.subject].push(g.pct); });
    const weak = Object.entries(gradesBySubject).filter(([,pts]) => pts.reduce((a,b)=>a+b)/pts.length < 60);
    if (weak.length) suggestions.push({ icon:'📖', text:`Improve grades in ${weak.map(w=>w[0]).join(', ')}`, sub:'Average below 60% — revise these subjects' });
  }

  // Today's study time
  const todaySecs = getTodayStudy();
  if (todaySecs > 0 && todaySecs < 3600) {
    const mins = Math.floor(todaySecs/60);
    suggestions.push({ icon:'⏱', text:`${mins} min studied today`, sub:`Study ${Math.ceil((3600-todaySecs)/60)} more min to earn a streak` });
  }

  if (!suggestions.length) {
    suggestions.push({ icon:'✅', text:'Everything looks great!', sub:'Keep up the amazing work' });
  }

  el.innerHTML = suggestions.map(s => `
    <div class="suggestion-chip">
      <span class="sug-icon">${s.icon}</span>
      <div class="sug-text">${s.text}<small>${s.sub}</small></div>
    </div>`).join('');
}

// ══ DARK MODE ══════════════════════════
function toggleDarkMode() {
  const isDark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('sf_darkMode', isDark ? 'on' : 'off');
  // Update dropdown button label
  const dmBtn = document.getElementById('darkModeDropBtn');
  if (dmBtn) dmBtn.innerHTML = isDark
    ? '<i class="bi bi-sun me-2"></i>Light Mode'
    : '<i class="bi bi-moon-stars me-2"></i>Dark Mode';
  // Update sidebar button if it still exists
  const sideBtn = document.getElementById('darkModeBtn');
  if (sideBtn) sideBtn.innerHTML = isDark
    ? '<i class="bi bi-sun"></i><span>Light</span>'
    : '<i class="bi bi-moon-stars"></i><span>Dark</span>';
}

// ══ INIT ══════════════════════════════
async function initAll() {
  try {
    if (fbReady && currentUser) {
      setSyncIcon('syncing');
      const [s,t,p,n,g,a,go,r] = await Promise.all([
        loadFromCloud('subjects'),  loadFromCloud('tasks'),
        loadFromCloud('plans'),     loadFromCloud('notes'),
        loadFromCloud('grades'),    loadFromCloud('attendance'),
        loadFromCloud('goals'),     loadFromCloud('resources'),
      ]);
      subjects=s; tasks=t; plans=p; notes=n;
      grades=g; attendance=a; goals=go; resources=r;
      setSyncIcon('ok');
    } else {
      subjects   = load('subjects');   tasks      = load('tasks');
      plans      = load('plans');      notes      = load('notes');
      grades     = load('grades');     attendance = load('attendance');
      goals      = load('goals');      resources  = load('resources');
    }
  } catch(e) {
    subjects   = load('subjects');   tasks      = load('tasks');
    plans      = load('plans');      notes      = load('notes');
    grades     = load('grades');     attendance = load('attendance');
    goals      = load('goals');      resources  = load('resources');
    setSyncIcon('error');
  }

  updateDropdowns();
  renderSubjects();
  renderTasks();
  renderDashboardTable();
  renderPlanner();
  renderNotes();
  renderGrades();
  renderAttendance();
  renderGoals();
  renderResources();
  updateDashboard();
  updateTimerDisplay();
  updateStreakDisplay();
  updateTodayTimeDisplay();
  renderSmartSuggestions();
  renderSubjectTimeChart();
  checkDeadlineBanner();

  const today = new Date().toISOString().split('T')[0];
  ['attDate','planDate','goalDate'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = today;
  });

  setInterval(() => {
    renderSmartSuggestions();
    updateStreakDisplay();
    updateTodayTimeDisplay();
    checkDeadlineBanner();
    buildNotifications();
  }, 30000);

  // New features init
  updateSmartGreeting();
  updateProfileCompletion();
  updateAllAvatars(loadObj('profile').name || '', localStorage.getItem(getKey('profileImg')) || '');
  buildNotifications();
  setTimeout(runDashboardAnimations, 300);
}

function initPage() {
  if (localStorage.getItem('sf_darkMode') === 'on') {
    document.body.classList.add('dark-mode');
    const sideBtn = document.getElementById('darkModeBtn');
    if (sideBtn) sideBtn.innerHTML = '<i class="bi bi-sun"></i><span>Light</span>';
    const dropBtn = document.getElementById('darkModeDropBtn');
    if (dropBtn) dropBtn.innerHTML = '<i class="bi bi-sun me-2"></i>Light Mode';
  }
  if (!fbReady) {
    const session = localStorage.getItem('sf_session');
    if (session) {
      const users = getUsers();
      const user  = users[session];
      if (user) { currentUser = session; startSession(user); }
    }
  }
}


// ══════════════════════════════════════
//  NOTIFICATION SYSTEM
// ══════════════════════════════════════
let notifications = [];
let notifPanelOpen = false;

function buildNotifications() {
  notifications = [];
  const now = new Date();

  // Tasks due tomorrow
  tasks.filter(t => t.status === 'Pending').forEach(t => {
    const diff = Math.ceil((new Date(t.deadline) - now) / 86400000);
    if (diff === 1) notifications.push({ id:`task_${t.name}`, icon:'bi-alarm', color:'#f59e0b', bg:'#fef3c7', title:'Due Tomorrow', body:`"${t.name}" is due tomorrow`, time:'Task', read:false });
    else if (diff === 0) notifications.push({ id:`today_${t.name}`, icon:'bi-exclamation-triangle-fill', color:'#ef4444', bg:'#fee2e2', title:'Due Today!', body:`"${t.name}" is due today`, time:'Urgent', read:false });
    else if (diff < 0) notifications.push({ id:`missed_${t.name}`, icon:'bi-x-circle-fill', color:'#dc2626', bg:'#fee2e2', title:'Task Missed', body:`"${t.name}" was not completed`, time:'Missed', read:false });
  });

  // Attendance below 75%
  subjects.forEach(s => {
    const recs = attendance.filter(a => a.sub === s.name);
    if (recs.length >= 3) {
      const pct = Math.round(recs.filter(a => a.status === 'Present').length / recs.length * 100);
      if (pct < 75) notifications.push({ id:`att_${s.name}`, icon:'bi-person-x-fill', color:'#dc2626', bg:'#fee2e2', title:'Low Attendance', body:`${s.name}: ${pct}% attendance — below 75%`, time:'Alert', read:false });
    }
  });

  // Goals achieved
  goals.filter(g => g.done).forEach(g => {
    notifications.push({ id:`goal_${g.title}`, icon:'bi-trophy-fill', color:'#d97706', bg:'#fef3c7', title:'Goal Achieved!', body:`"${g.title}" completed 🏆`, time:'Achievement', read:false });
  });

  // Streak milestones
  const streak = calcStreak ? calcStreak() : 0;
  if ([3,7,14,30].includes(streak)) {
    notifications.push({ id:`streak_${streak}`, icon:'bi-fire', color:'#ea580c', bg:'#fff7ed', title:`${streak}-Day Streak!`, body:`Amazing! You've studied ${streak} days in a row 🔥`, time:'Streak', read:false });
  }

  // Grade below 50%
  const bySubject = {};
  grades.forEach(g => { bySubject[g.subject] = bySubject[g.subject] || []; bySubject[g.subject].push(g.pct); });
  Object.entries(bySubject).forEach(([sub, pts]) => {
    const avg = pts.reduce((a,b)=>a+b,0)/pts.length;
    if (avg < 50) notifications.push({ id:`grade_${sub}`, icon:'bi-graph-down', color:'#7c3aed', bg:'#f5f3ff', title:'Low Grade Alert', body:`${sub} average: ${avg.toFixed(0)}% — needs attention`, time:'Grade', read:false });
  });

  renderNotifications();
}

function renderNotifications() {
  const list  = document.getElementById('notifList');
  const badge = document.getElementById('notifBadge');
  const empty = document.getElementById('notifEmpty');
  if (!list) return;

  const unread = notifications.filter(n => !n.read).length;
  if (badge) {
    badge.textContent = unread > 9 ? '9+' : unread;
    badge.style.display = unread > 0 ? 'flex' : 'none';
  }

  if (!notifications.length) {
    list.innerHTML = '';
    if (empty) empty.classList.remove('d-none');
    return;
  }
  if (empty) empty.classList.add('d-none');

  list.innerHTML = notifications.map((n,i) => `
    <div class="notif-item ${n.read ? 'notif-read' : ''}" onclick="markNotifRead(${i})">
      <div class="notif-icon-wrap" style="background:${n.bg};color:${n.color}">
        <i class="bi ${n.icon}"></i>
      </div>
      <div class="notif-body">
        <div class="notif-title">${n.title}</div>
        <div class="notif-text">${n.body}</div>
        <div class="notif-time">${n.time}</div>
      </div>
      ${!n.read ? '<div class="notif-unread-dot"></div>' : ''}
    </div>`).join('');
}

function markNotifRead(i) {
  if (notifications[i]) notifications[i].read = true;
  renderNotifications();
}

function clearAllNotifs() {
  notifications = [];
  renderNotifications();
  closeNotifPanel();
}

function toggleNotifPanel(e) {
  if (e) e.stopPropagation();
  const panel = document.getElementById('notifPanel');
  if (!panel) return;
  notifPanelOpen = !notifPanelOpen;
  panel.style.display = notifPanelOpen ? 'block' : 'none';
  if (notifPanelOpen) buildNotifications();
  closeProfileDropdown();
}

function closeNotifPanel() {
  notifPanelOpen = false;
  const panel = document.getElementById('notifPanel');
  if (panel) panel.style.display = 'none';
}

// ══════════════════════════════════════
//  PROFILE DROPDOWN
// ══════════════════════════════════════
let profileDropdownOpen = false;

function toggleProfileDropdown(e) {
  if (e) e.stopPropagation();
  const menu = document.getElementById('profileDropdownMenu');
  if (!menu) return;
  profileDropdownOpen = !profileDropdownOpen;
  menu.style.display = profileDropdownOpen ? 'block' : 'none';
  const chevron = document.getElementById('topbarChevron');
  if (chevron) chevron.style.transform = profileDropdownOpen ? 'rotate(180deg)' : '';
  closeNotifPanel();
}

function closeProfileDropdown() {
  profileDropdownOpen = false;
  const menu = document.getElementById('profileDropdownMenu');
  if (menu) menu.style.display = 'none';
  const chevron = document.getElementById('topbarChevron');
  if (chevron) chevron.style.transform = '';
}

// Close dropdowns on outside click
document.addEventListener('click', (e) => {
  if (!e.target.closest('#notifWrapper'))           closeNotifPanel();
  if (!e.target.closest('#profileDropdownWrapper')) closeProfileDropdown();
});

// ══════════════════════════════════════
//  SMART AVATAR SYSTEM
// ══════════════════════════════════════
function getAvatarColor(name) {
  const colors = ['#4f46e5','#7c3aed','#0ea5e9','#16a34a','#d97706','#dc2626','#0891b2','#059669','#c026d3','#ea580c'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function updateAllAvatars(name, photoURL) {
  const initial = name ? name.charAt(0).toUpperCase() : '?';
  const color   = getAvatarColor(name || 'Student');

  // Helper to set one avatar set (img + initial div)
  function setAvatar(imgId, initId) {
    const img  = document.getElementById(imgId);
    const init = document.getElementById(initId);
    if (!img || !init) return;
    if (photoURL && !photoURL.includes('pravatar')) {
      img.src = photoURL;
      img.style.display = 'block';
      init.style.display = 'none';
    } else {
      img.style.display = 'none';
      init.style.display = 'flex';
      init.textContent = initial;
      init.style.background = color;
    }
  }

  // Sidebar avatar
  const sideImg  = document.getElementById('profileImage');
  const sideInit = document.getElementById('profileInitial');
  if (sideImg) {
    if (photoURL && !photoURL.includes('pravatar')) {
      sideImg.src = photoURL;
    }
  }

  setAvatar('topbarAvatar', 'topbarAvatarInitial');
  setAvatar('dropdownAvatar', 'dropdownAvatarInitial');
}

// ══════════════════════════════════════
//  SMART GREETING SYSTEM
// ══════════════════════════════════════
function updateSmartGreeting() {
  const hour = new Date().getHours();
  let emoji, greeting;
  if (hour >= 5 && hour < 12)      { emoji = '☀️'; greeting = 'Good Morning'; }
  else if (hour >= 12 && hour < 17) { emoji = '🌤️'; greeting = 'Good Afternoon'; }
  else if (hour >= 17 && hour < 21) { emoji = '🌆'; greeting = 'Good Evening'; }
  else                               { emoji = '🌙'; greeting = 'Good Night'; }

  const emojiEl = document.getElementById('greetingEmoji');
  const titleEl = document.getElementById('greetingTitle');
  const subEl   = document.getElementById('greetingSub');
  const chipsEl = document.getElementById('greetingChips');

  const name = document.getElementById('dashWelcomeName')?.textContent || 'Student';
  if (emojiEl) emojiEl.textContent = emoji;
  if (titleEl) titleEl.innerHTML = `${greeting}, <span id="dashWelcomeName">${name}</span>!`;

  // Sub text
  const pending = tasks.filter(t => t.status === 'Pending').length;
  const streak  = calcStreak ? calcStreak() : 0;
  const msgs = [];
  if (pending > 0) msgs.push(`You have <strong>${pending}</strong> pending task${pending>1?'s':''} today.`);
  else msgs.push('No pending tasks — great job keeping up! ✅');
  if (streak > 0) msgs.push(`Keep your <strong>${streak}-day</strong> streak alive 🔥`);
  if (subEl) subEl.innerHTML = msgs.join(' ');

  // Chips
  if (chipsEl) {
    const chips = [];
    const todayDate = new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'});
    chips.push(`<span class="greeting-chip"><i class="bi bi-calendar3 me-1"></i>${todayDate}</span>`);
    if (streak >= 3) chips.push(`<span class="greeting-chip" style="background:#fff7ed;color:#ea580c;border-color:#fed7aa"><i class="bi bi-fire me-1"></i>${streak} day streak</span>`);
    chipsEl.innerHTML = chips.join('');
  }
}

// ══════════════════════════════════════
//  PROFILE COMPLETION
// ══════════════════════════════════════
function updateProfileCompletion() {
  const profile  = loadObj('profile');
  const photo    = localStorage.getItem(getKey('profileImg'));
  const fields   = [
    !!profile.name,
    !!profile.email,
    !!profile.course,
    !!profile.roll,
    !!photo
  ];
  const pct = Math.round(fields.filter(Boolean).length / fields.length * 100);
  const fillEl = document.getElementById('profileCompletionFill');
  const pctEl  = document.getElementById('profileCompletionPct');
  if (fillEl) fillEl.style.width = pct + '%';
  if (pctEl)  pctEl.textContent  = pct + '%';
}

// ══════════════════════════════════════
//  COUNT-UP ANIMATION FOR STATS
// ══════════════════════════════════════
function animateCountUp(el, target, duration = 600) {
  if (!el) return;
  const start = performance.now();
  const from  = 0;
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased    = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(from + (target - from) * eased);
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function runDashboardAnimations() {
  // Count up stat numbers
  const compCount = parseInt(document.getElementById('compCount')?.textContent || 0);
  const pendCount = parseInt(document.getElementById('pendCount')?.textContent || 0);
  const subCount  = parseInt(document.getElementById('subCount')?.textContent  || 0);
  animateCountUp(document.getElementById('compCount'), compCount);
  animateCountUp(document.getElementById('pendCount'), pendCount);
  animateCountUp(document.getElementById('subCount'),  subCount);

  // Fade-in cards
  document.querySelectorAll('.content-card').forEach((card, i) => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(12px)';
    setTimeout(() => {
      card.style.transition = 'opacity .35s ease, transform .35s ease';
      card.style.opacity = '1';
      card.style.transform = 'translateY(0)';
    }, i * 40);
  });
}
