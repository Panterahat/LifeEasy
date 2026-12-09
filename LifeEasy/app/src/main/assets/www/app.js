// ============================================================
// STATE & HELPERS
// ============================================================
const STATE = {
    navLayoutMode: 'bottom',
    tasks: [], plans: [], counters: [], money: [], alarms: [], roadmaps: [], steps: [], attendance: [], academic: [],
    attendanceRoutines: [], attendanceLogs: [], accounts: [], expenses: [], notes: [], sleepLogs: [], syncQueue: [], customTags: [], guitarSongs: [],
    vaultFolders: [], vaultFiles: [], links: [], dailyReminders: [], linkCategories: [],

    navPreferences: ['dash', 'planner', 'tasks', 'counter', 'money', 'alarms', 'roadmap', 'attendance', 'academic', 'guitar', 'links', 'vault', 'expenses', 'notes', 'sleep', 'settings'],
    hiddenNavModules: [],

    // UPDATED: Now includes the top 4 stats as removable mini widgets
    dashWidgets: ['pending_tasks', 'todays_events', 'net_money', 'active_counters', 'redzone', 'schedule', 'classes', 'tasks'],
    dashHiddenWidgets: ['alarms', 'sleep', 'roadmap', 'specific_account', 'specific_counter', 'specific_note'],
    dashConfig: { accountId: null, counterId: null, noteId: null },

    selectedDate: '', attSelectedDate: '', activeRoadmap: null, activeAccountId: null, taskFilter: 'active', moneyFilter: 'pending', taskCategories: ['Work', 'Personal'], eventCategories: ['Personal', 'Work', 'Academic'], hiddenNoteTags: [], hiddenLinkCategories: []
};

const WIDGET_DICT = {
    // MINI WIDGETS (Half Size)
    pending_tasks: { icon: '✅', label: 'Pending Tasks (Mini)' },
    todays_events: { icon: '📅', label: 'Today\'s Events (Mini)' },
    net_money: { icon: '💰', label: 'Net Money (Mini)' },
    active_counters: { icon: '🔢', label: 'Active Counters (Mini)' },
    habits_mini: { icon: '🔥', label: 'Habit Streaks (Mini)' },
    alarms: { icon: '⏰', label: 'Active Alarms (Mini)' },
    sleep: { icon: '😴', label: 'Last Night\'s Sleep (Mini)' },
    roadmap: { icon: '🗺️', label: 'Active Roadmap (Mini)' },
    specific_account: { icon: '💳', label: 'Pinned Account (Mini)' },
    specific_counter: { icon: '🔢', label: 'Pinned Counter (Mini)' },
    specific_note: { icon: '📝', label: 'Pinned Note (Mini)' },

    // FULL WIDGETS (Full Width)
    habits_full: { icon: '🔥', label: 'Habit Tracker (Full)' },
    redzone: { icon: '🚨', label: 'Urgent Deadlines (Full)' },
    schedule: { icon: '📅', label: 'Today\'s Schedule (Full)' },
    tasks: { icon: '📋', label: 'Upcoming Tasks (Full)' },
    classes: { icon: '🎓', label: 'Today\'s Classes (Full)' },
    sleep_full: { icon: '😴', label: 'Sleep Tracker Overview (Full)' }
};

// NEW: Master Dictionary of all App Modules
const NAV_MODULES = {
    dash: { icon: '🏠', label: 'Home' },
    planner: { icon: '📅', label: 'Planner' },
    tasks: { icon: '✅', label: 'Tasks' },
    counter: { icon: '🔢', label: 'Counter' },
    money: { icon: '💰', label: 'Money' },
    alarms: { icon: '⏰', label: 'Alarms' },
    roadmap: { icon: '🗺️', label: 'Roadmap' },
    attendance: { icon: '📊', label: 'Attend' },
    academic: { icon: '🎓', label: 'Academic' },
    guitar: { icon: '🎸', label: 'Guitar' },
    links: { icon: '🔗', label: 'Links' },
    vault: { icon: '🔒', label: 'Vault' },
    expenses: { icon: '💸', label: 'Expenses' },
    notes: { icon: '📝', label: 'Notes' },
    sleep: { icon: '😴', label: 'Sleep' },
    settings: { icon: '⚙️', label: 'Settings' }
};

const COLORS = ['#7c6ef5', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7'];
let selectedColors = { plan: '#7c6ef5', counter: '#7c6ef5', roadmap: '#7c6ef5' };
let currentScreen = 'dash';
let toastTimeout;
function toast(message) {
    const toastEl = document.getElementById('toast');
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toastEl.classList.remove('show'); }, 3000);
}

function fmtDate(d) {
    const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
function fmtDisplay(dateStr) {
    const d = new Date(dateStr + 'T00:00:00'); return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

function syncWidgetsToNative() {
    if (window.AndroidInterface && typeof window.AndroidInterface.syncWidgetData === 'function') {
        try {
            const tasksJson = JSON.stringify(STATE.tasks || []);
            const countersJson = JSON.stringify(STATE.counters || []);
            const routinesJson = JSON.stringify(STATE.attendanceRoutines || []);
            const plansJson = JSON.stringify(STATE.plans || []);
            const academicJson = JSON.stringify(STATE.academic || []);
            window.AndroidInterface.syncWidgetData(tasksJson, countersJson, routinesJson, plansJson, academicJson);
        } catch (e) {
            console.warn('syncWidgetsToNative failed', e);
        }
    }
}

function handlePendingWidgetActions(rawJsonStr) {
    if (!rawJsonStr) return;
    try {
        const data = typeof rawJsonStr === 'string' ? JSON.parse(rawJsonStr) : rawJsonStr;
        let modified = false;

        if (Array.isArray(data.tasks)) {
            data.tasks.forEach(action => {
                const taskId = typeof action === 'object' ? action.id : action;
                const t = (STATE.tasks || []).find(x => x.id == taskId);
                if (t) {
                    t.completed = typeof action === 'object' && action.completed !== undefined ? action.completed : !t.completed;
                    modified = true;
                    // Put into syncQueue so load() re-applies if load() finishes after fetch
                    STATE.syncQueue = STATE.syncQueue || [];
                    const existingSync = STATE.syncQueue.find(i => i.endpoint === 'update_task.php' && i.payload?.id == t.id);
                    if (existingSync) {
                        existingSync.payload.completed = t.completed;
                    } else {
                        STATE.syncQueue.push({ endpoint: 'update_task.php', payload: { id: t.id, completed: t.completed } });
                    }
                }
            });
        }

        if (Array.isArray(data.counters)) {
            data.counters.forEach(adj => {
                const c = (STATE.counters || []).find(x => x.id == adj.id);
                if (c) {
                    c.value += (adj.delta || 0);
                    c.lastUpdated = new Date().toISOString();
                    modified = true;
                    STATE.syncQueue = STATE.syncQueue || [];
                    const existingSync = STATE.syncQueue.find(i => i.endpoint === 'update_counter.php' && i.payload?.id == c.id);
                    if (existingSync) {
                        existingSync.payload.value = c.value;
                        existingSync.payload.lastUpdated = c.lastUpdated;
                    } else {
                        STATE.syncQueue.push({ endpoint: 'update_counter.php', payload: { id: c.id, value: c.value, lastUpdated: c.lastUpdated } });
                    }
                }
            });
        }

        if (modified) {
            save();
            renderAll();
            processSyncQueue();
        }
        if (window.AndroidInterface && typeof window.AndroidInterface.ackWidgetActions === 'function') {
            window.AndroidInterface.ackWidgetActions();
        }
    } catch (e) {
        console.warn('handlePendingWidgetActions error', e);
    }
}
window.handlePendingWidgetActions = handlePendingWidgetActions;

function save() {
    if (window.isLoggingOut) {
        localStorage.removeItem('proflow_state');
        return;
    }
    try {
        supabaseClient.auth.getSession().then(({ data }) => {
            if (data?.session?.user && !window.isLoggingOut) {
                localStorage.setItem('proflow_state', JSON.stringify(STATE));
            } else {
                localStorage.removeItem('proflow_state');
            }
        }).catch(() => {});
    } catch (e) { console.warn('save() failed', e); }
    syncWidgetsToNative();
}

let noteCancelled = false;
let guitarSaving = false;

function closeModal(id) {
    const m = document.getElementById(id);
    if (m && m.classList.contains('open')) {
        if (id === 'noteModal' && !noteCancelled) {
            autoSaveNoteOnClose(false);
        }
        if (id === 'guitarModal' && !guitarSaving) {
            if (typeof autoSaveGuitarSongOnClose === 'function') autoSaveGuitarSongOnClose();
        }
        m.classList.remove('open');
    }
}

// ============================================================
// OFFLINE-FIRST ENGINE (POWERED BY SUPABASE & AI CONFIG)
// ============================================================
const DEFAULT_API_CONFIG = {
    groqApiKey: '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',
    groqEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    groqModel: 'llama-3.3-70b-versatile',
    supabaseUrl: 'https://awxqtgaffcdbnxltfdbk.supabase.co',
    supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF3eHF0Z2FmZmNkYm54bHRmZGJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI2NTY4NjcsImV4cCI6MjA5ODIzMjg2N30.4BCLCTVApXkozVkbhvWn251TO0eEiCz6DMxsgCQLSpk'
};

function getApiConfig() {
    try {
        const saved = localStorage.getItem('app_api_credentials');
        if (saved) {
            const parsed = JSON.parse(saved);
            return {
                groqApiKey: parsed.groqApiKey || DEFAULT_API_CONFIG.groqApiKey,
                groqEndpoint: parsed.groqEndpoint || DEFAULT_API_CONFIG.groqEndpoint,
                groqModel: parsed.groqModel || DEFAULT_API_CONFIG.groqModel,
                supabaseUrl: parsed.supabaseUrl || DEFAULT_API_CONFIG.supabaseUrl,
                supabaseAnonKey: parsed.supabaseAnonKey || DEFAULT_API_CONFIG.supabaseAnonKey
            };
        }
    } catch (e) {
        console.error('Error reading app_api_credentials:', e);
    }
    return { ...DEFAULT_API_CONFIG };
}

function saveApiConfig(config) {
    try {
        localStorage.setItem('app_api_credentials', JSON.stringify(config));
        reinitSupabaseClient();
    } catch (e) {
        console.error('Error saving app_api_credentials:', e);
    }
}

let supabaseUrl = getApiConfig().supabaseUrl;
let supabaseAnonKey = getApiConfig().supabaseAnonKey;
let supabaseClient = null;

function reinitSupabaseClient() {
    const cfg = getApiConfig();
    supabaseUrl = cfg.supabaseUrl;
    supabaseAnonKey = cfg.supabaseAnonKey;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
        supabaseClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
    } else {
        supabaseClient = {
            from: () => ({ select: () => Promise.resolve({ data: null, error: { message: 'Supabase SDK not loaded' } }), insert: () => ({ select: () => Promise.resolve({ data: null, error: { message: 'Supabase SDK not loaded' } }) }), update: () => ({ eq: () => ({ select: () => Promise.resolve({ data: null, error: { message: 'Supabase SDK not loaded' } }) }) }), delete: () => ({ eq: () => Promise.resolve({ data: null, error: { message: 'Supabase SDK not loaded' } }) }) }),
            auth: { getSession: () => Promise.resolve({ data: { session: null } }), signInWithPassword: () => Promise.resolve({ error: { message: 'Supabase SDK not loaded' } }), signUp: () => Promise.resolve({ error: { message: 'Supabase SDK not loaded' } }), updateUser: () => Promise.resolve({ error: { message: 'Supabase SDK not loaded' } }), signOut: () => Promise.resolve({}) },
            storage: { from: () => ({ upload: () => Promise.resolve({ data: null, error: { message: 'Supabase SDK not loaded' } }), getPublicUrl: () => ({ data: { publicUrl: '' } }), remove: () => Promise.resolve({ error: { message: 'Supabase SDK not loaded' } }) }) }
        };
    }
}

reinitSupabaseClient();

async function executeSupabaseOperation(endpoint, payload) {
    let table = ''; let action = ''; let data = { ...payload }; let matchField = 'id'; let matchValue = payload.id;
    const { data: sessionData } = await supabaseClient.auth.getSession();
    if (sessionData?.session?.user) data.user_id = sessionData.session.user.id;

    if (endpoint.startsWith('add_')) { action = 'insert'; delete data.id; }
    else if (endpoint.startsWith('update_')) { action = 'update'; delete data.id; }
    else if (endpoint.startsWith('delete_')) { action = 'delete'; }

    switch (endpoint) {
        case 'add_task.php':
        case 'update_task_details.php': {
            table = 'tasks'; matchField = 'task_id';
            data = {
                title: payload.title,
                description: payload.description || '',
                category: payload.category || 'Work',
                priority: payload.priority || 0,
                due_date: (payload.due && payload.due.trim() !== '') ? payload.due : null,
                completed: payload.completed || false
            };
            if (payload.reminder && payload.reminder !== 'none') {
                const customVal = payload.customReminderTime || '';
                const millis = typeof calculateReminderTimestamp === 'function' ? calculateReminderTimestamp(payload.reminder, payload.due, '09:00', customVal) : null;
                if (millis && millis > 0) {
                    data.reminder = new Date(millis).toISOString();
                } else {
                    data.reminder = null;
                }
            } else {
                data.reminder = null;
            }
            break;
        }
        case 'update_task.php': table = 'tasks'; matchField = 'task_id'; data = { completed: payload.completed }; break;
        case 'delete_task.php': table = 'tasks'; matchField = 'task_id'; break;
        case 'add_plan.php':
        case 'update_plan.php':
        case 'delete_plan.php': {
            table = 'plans';
            if (endpoint === 'update_plan.php') {
                const d = {};
                if (payload.title !== undefined) d.title = payload.title;
                if (payload.desc !== undefined) d.desc = payload.desc;
                if (payload.date !== undefined) d.date = payload.date;
                if (payload.time !== undefined) d.time = payload.time;
                if (payload.endTime !== undefined) d.end_time = payload.endTime;
                if (payload.color !== undefined) d.color = payload.color;
                if (payload.category !== undefined) d.category = payload.category;
                if (payload.duration !== undefined) d.duration = payload.duration;
                if (payload.recurrence !== undefined) d.recurrence = payload.recurrence;
                if (payload.repeatDays !== undefined) d.repeat_days = payload.repeatDays;
                if (payload.reminder !== undefined) d.reminder = payload.reminder;
                if (payload.completed !== undefined) d.completed = payload.completed;
                if (payload.excludedDates !== undefined) d.excluded_dates = payload.excludedDates;
                data = d;
            } else if (endpoint === 'add_plan.php') {
                data = {
                    title: payload.title,
                    desc: payload.desc || '',
                    date: payload.date,
                    time: payload.time,
                    end_time: payload.endTime || '09:30',
                    color: payload.color || '#7c6ef5',
                    category: payload.category || 'Personal',
                    duration: payload.duration || '30m',
                    recurrence: payload.recurrence || 'none',
                    repeat_days: payload.repeatDays || null,
                    reminder: payload.reminder || 'none',
                    completed: payload.completed || false,
                    excluded_dates: payload.excludedDates || []
                };
            }
            break;
        }
        case 'add_counter.php': table = 'counters'; data = { name: payload.name, value: payload.value, step: payload.step, color: payload.color, last_updated: payload.lastUpdated || new Date().toISOString(), history: payload.history || null }; break;
        case 'update_counter.php': table = 'counters'; data = { value: payload.value, last_updated: payload.lastUpdated || new Date().toISOString(), history: payload.history || null }; break;
        case 'delete_counter.php': table = 'counters'; break;
        case 'add_money.php': case 'update_money.php': case 'delete_money.php': {
            table = 'money';
            if (endpoint === 'add_money.php' || endpoint === 'update_money.php') {
                const d = {};
                if (payload.person !== undefined) d.person = payload.person;
                if (payload.amount !== undefined) d.amount = payload.amount;
                if (payload.type !== undefined) d.type = payload.type;
                if (payload.note !== undefined) d.note = payload.note;
                if (payload.settled !== undefined) d.settled = payload.settled;
                if (payload.created_at !== undefined) d.created_at = payload.created_at;
                if (payload.date !== undefined) d.created_at = payload.date;
                if (payload.due !== undefined) d.due = (payload.due && payload.due.trim() !== '') ? payload.due : null;
                if (payload.reminder !== undefined) d.reminder = payload.reminder;
                if (payload.customReminderTime !== undefined) d.custom_reminder_time = payload.customReminderTime;
                data = d;
            }
            break;
        }
        case 'add_alarm.php': case 'update_alarm.php': case 'delete_alarm.php': table = 'alarms'; if (endpoint === 'update_alarm.php') data = { enabled: payload.enabled }; break;
        case 'add_roadmap.php': case 'delete_roadmap.php': table = 'roadmaps'; if (endpoint === 'add_roadmap.php') { data = { title: payload.title, desc: payload.desc, category: payload.category, target: (payload.target && payload.target.trim() !== '') ? payload.target : null, color: payload.color }; } break;
        case 'add_step.php': table = 'steps'; data = { title: payload.title, desc: payload.desc, date: (payload.date && payload.date.trim() !== '') ? payload.date : null, order: payload.order, completed: payload.completed || false, roadmap_id: payload.roadmapId }; break;
        case 'update_step.php': table = 'steps'; data = { completed: payload.completed }; break;
        case 'delete_step.php': table = 'steps'; break;
        case 'add_att_routine.php': table = 'attendance_routines'; data = { subject: payload.subject, room: payload.room, start_time: payload.startTime, end_time: payload.endTime, day_of_week: payload.dayOfWeek, reminder: payload.reminder || 'none' }; break;
        case 'update_att_routine.php': table = 'attendance_routines'; data = { subject: payload.subject, room: payload.room, start_time: payload.startTime, end_time: payload.endTime, day_of_week: payload.dayOfWeek, reminder: payload.reminder || 'none' }; break;
        case 'delete_att_routine.php': table = 'attendance_routines'; break;
        case 'add_att_log.php': table = 'attendance_logs'; data = { routine_id: payload.routineId, date: payload.date, status: payload.status }; break;
        case 'update_att_log.php': table = 'attendance_logs'; data = { status: payload.status }; break;
        case 'add_academic.php': case 'update_academic.php': case 'delete_academic.php': {
            table = 'academic';
            if (endpoint === 'add_academic.php' || endpoint === 'update_academic.php') {
                const d = {};
                if (payload.title !== undefined) d.title = payload.title;
                if (payload.subject !== undefined) d.subject = payload.subject;
                if (payload.type !== undefined) d.type = payload.type;
                if (payload.due !== undefined) d.due_date = (payload.due && payload.due.trim() !== '') ? payload.due : null;
                if (payload.date !== undefined) d.date = (payload.date && payload.date.trim() !== '') ? payload.date : null;
                if (payload.time !== undefined) d.time = (payload.time && payload.time.trim() !== '') ? payload.time : null;
                if (payload.room !== undefined) d.room = payload.room;
                if (payload.desc !== undefined) d.desc = payload.desc;
                if (payload.reminder !== undefined) d.reminder = payload.reminder;
                if (payload.customReminderTime !== undefined) d.custom_reminder_time = payload.customReminderTime;
                if (payload.prepared !== undefined) d.prepared = !!payload.prepared;
                data = d;
            }
            break;
        }
        case 'add_guitar.php': case 'update_guitar.php': case 'delete_guitar.php': {
            table = 'guitar_songs';
            if (endpoint === 'add_guitar.php' || endpoint === 'update_guitar.php') {
                const d = {};
                if (payload.title !== undefined) d.title = payload.title;
                if (payload.artist !== undefined) d.artist = payload.artist;
                if (payload.songKey !== undefined) d.song_key = payload.songKey;
                if (payload.capo !== undefined) d.capo = payload.capo;
                if (payload.tempo !== undefined) d.tempo = payload.tempo;
                if (payload.tuning !== undefined) d.tuning = payload.tuning;
                if (payload.content !== undefined) d.content = payload.content;
                if (payload.tags !== undefined) d.tags = payload.tags;
                if (payload.favorite !== undefined) d.favorite = payload.favorite;
                d.updated_at = payload.updatedAt || new Date().toISOString();
                data = d;
            }
            break;
        }
        case 'add_account.php': table = 'accounts'; data = { name: payload.name, balance: payload.balance || 0 }; break;
        case 'delete_account.php': table = 'accounts'; break;
        case 'add_expense.php': case 'update_expense.php': case 'delete_expense.php': {
            table = 'expenses';
            if (endpoint === 'add_expense.php' || endpoint === 'update_expense.php') {
                const d = {};
                if (payload.amount !== undefined) d.amount = payload.amount;
                if (payload.category !== undefined) d.category = payload.category;
                if (payload.note !== undefined) d.note = payload.note || '';
                if (payload.date !== undefined) d.date = payload.date;
                if (payload.time !== undefined) d.time = payload.time;
                if (payload.accountId !== undefined) d.account_id = payload.accountId;
                data = d;
            }
            break;
        }
        case 'add_note.php':
            table = 'notes';
            data = { title: payload.title || '', body: payload.body || '', checklist: payload.checklist || null, tags: payload.tags || null, color: payload.color || null, pinned: payload.pinned || false, archived: payload.archived || false, trashed: payload.trashed || false, updated_at: payload.updatedAt || new Date().toISOString(), is_whiteboard: payload.isWhiteboard || false, wb_data: payload.wbData || null };
            break;
        case 'update_note.php': {
            table = 'notes'; const d = {};
            if (payload.title !== undefined) d.title = payload.title;
            if (payload.body !== undefined) d.body = payload.body;
            if (payload.checklist !== undefined) d.checklist = payload.checklist;
            if (payload.tags !== undefined) d.tags = payload.tags;
            if (payload.color !== undefined) d.color = payload.color;
            if (payload.pinned !== undefined) d.pinned = payload.pinned;
            if (payload.archived !== undefined) d.archived = payload.archived;
            if (payload.trashed !== undefined) d.trashed = payload.trashed;
            if (payload.isWhiteboard !== undefined) d.is_whiteboard = payload.isWhiteboard;
            if (payload.wbData !== undefined) d.wb_data = payload.wbData;
            d.updated_at = payload.updatedAt || new Date().toISOString();
            data = d;
            break;
        }
        case 'delete_note.php': table = 'notes'; break;
        case 'add_sleep.php': table = 'sleep_logs'; data = { date: payload.date, bedtime: payload.bedtime, wake_time: payload.wake, duration_mins: payload.durationMins }; break;
        case 'delete_sleep.php': table = 'sleep_logs'; break;
        case 'add_link.php': table = 'links'; data = { title: payload.title || '', url: payload.url || '', thumbnail: payload.thumbnail || '', note: payload.note || '', category: payload.category || '' }; break;
        case 'update_link.php': {
            table = 'links'; const d = {};
            if (payload.title !== undefined) d.title = payload.title;
            if (payload.url !== undefined) d.url = payload.url;
            if (payload.thumbnail !== undefined) d.thumbnail = payload.thumbnail;
            if (payload.note !== undefined) d.note = payload.note;
            if (payload.category !== undefined) d.category = payload.category;
            data = d;
            break;
        }
        case 'delete_link.php': table = 'links'; break;
        case 'add_daily_reminder.php': table = 'daily_reminders'; data = { id: payload.id, message: payload.message, time: payload.time, enabled: payload.enabled !== false }; break;
        case 'update_daily_reminder.php': table = 'daily_reminders'; data = { enabled: payload.enabled }; break;
        case 'delete_daily_reminder.php': table = 'daily_reminders'; break;
        default: throw new Error(`Unmapped endpoint: ${endpoint}`);
    }

    // CRITICAL FIX: Restore the user_id that was accidentally erased by the switch statement
    if (sessionData?.session?.user && action !== 'delete') {
        data.user_id = sessionData.session.user.id;
    }

    let query = supabaseClient.from(table);
    let response;

    if (action === 'insert') response = await query.insert([data]).select();
    else if (action === 'update') response = await query.update(data).eq(matchField, matchValue).select();
    else if (action === 'delete') response = await query.delete().eq(matchField, matchValue);

    if (response.error) throw response.error;

    if (action === 'insert' && response.data && response.data[0]) {
        const row = response.data[0];
        return { success: true, id: Number(row.id || row.task_id) };
    }
    return { success: true };
}

function ofetch(endpoint, payload, onSuccess) {
    if (navigator.onLine) {
        executeSupabaseOperation(endpoint, payload).then(d => { if (d && d.success) { if (onSuccess) onSuccess(d); save(); } })
            .catch(err => {
                console.warn('Supabase offline fallback triggered:', err);
                STATE.syncQueue = STATE.syncQueue || []; STATE.syncQueue.push({ endpoint, payload: JSON.parse(JSON.stringify(payload)) }); save(); showSyncBadge();
            });
    } else {
        STATE.syncQueue = STATE.syncQueue || []; STATE.syncQueue.push({ endpoint, payload: JSON.parse(JSON.stringify(payload)) }); save(); showSyncBadge();
    }
}

async function processSyncQueue() {
    if (!STATE.syncQueue || STATE.syncQueue.length === 0) return;
    if (!navigator.onLine) return;
    if (window._isSyncingQueue) return;
    window._isSyncingQueue = true;

    let ok = 0, fail = 0; const idMap = {}; const pendingRemaps = [];
    try {
        while (STATE.syncQueue && STATE.syncQueue.length > 0) {
            const item = STATE.syncQueue[0];
            item.retries = item.retries || 0;
            for (const key of ['id', 'accountId', 'roadmapId', 'routineId']) {
                if (item.payload[key] !== undefined && idMap[item.payload[key]] !== undefined) {
                    item.payload[key] = idMap[item.payload[key]];
                }
            }
            try {
                const d = await executeSupabaseOperation(item.endpoint, item.payload);
                if (d && d.success) {
                    ok++;
                    if (item.endpoint.startsWith('add_') && d.id) {
                        const tempId = item.payload.id;
                        idMap[tempId] = d.id;
                        const _pfx = { 'add_task.php': 'task', 'add_plan.php': 'plan', 'add_money.php': 'money', 'add_academic.php': 'acad', 'add_alarm.php': 'alarm', 'add_att_routine.php': 'att' }[item.endpoint];
                        if (_pfx) pendingRemaps.push([_pfx, tempId, d.id]);
                        for (const key of ['tasks', 'plans', 'counters', 'money', 'alarms', 'roadmaps', 'steps', 'attendanceRoutines', 'attendanceLogs', 'academic', 'accounts', 'expenses', 'notes', 'sleepLogs', 'links', 'guitarSongs']) {
                            const arr = STATE[key];
                            if (Array.isArray(arr)) {
                                const rec = arr.find(x => x.id === tempId);
                                if (rec) { rec.id = d.id; rec.pendingSync = false; }
                            }
                        }
                        if (STATE.dashConfig.accountId == tempId) STATE.dashConfig.accountId = String(d.id);
                        if (STATE.dashConfig.counterId == tempId) STATE.dashConfig.counterId = String(d.id);
                        if (STATE.dashConfig.noteId == tempId) STATE.dashConfig.noteId = String(d.id);
                    }
                    STATE.syncQueue.shift();
                    save();
                } else {
                    throw new Error("Sync operation failed");
                }
            } catch (err) {
                item.retries++;
                if (item.retries >= 3) {
                    console.warn("Dropping item after 3 failed retries:", item);
                    toast("A sync operation failed permanently.");
                    STATE.syncQueue.shift();
                    fail++;
                    save();
                } else {
                    fail++;
                    break;
                }
            }
        }
    } finally {
        window._isSyncingQueue = false;
        try { pendingRemaps.forEach(([p, oldId, newId]) => onIdRemapped(p, oldId, newId)); } catch (e) { console.warn('remap error', e); }
    }

    if (ok > 0) { toast(`☁️ Synced ${ok} item${ok > 1 ? 's' : ''} to cloud!`); hideSyncBadge(); load(); }
    if (fail > 0) showSyncBadge();
}

window.addEventListener('online', processSyncQueue);

function showSyncBadge() {
    let b = document.getElementById('syncBadge');
    if (!b) {
        b = document.createElement('div'); b.id = 'syncBadge'; b.title = 'Pending offline changes – will sync when online'; b.innerHTML = '📶 <span id="syncCount"></span>';
        Object.assign(b.style, { position: 'fixed', top: '10px', right: '10px', background: 'var(--accent3)', color: '#fff', fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '20px', zIndex: '99999', cursor: 'pointer', transition: '0.3s' });

        b.onclick = showSyncDetails; // Trigger Inspector instead of silent retry

        document.body.appendChild(b);
    }
    const cnt = (STATE.syncQueue || []).length; document.getElementById('syncCount').textContent = cnt > 0 ? ` ${cnt} pending` : ''; b.style.display = 'flex';
}
function hideSyncBadge() { const b = document.getElementById('syncBadge'); if (b) b.style.display = 'none'; }
// ============================================================
// SYNC INSPECTOR UI
// ============================================================
function showSyncDetails() {
    if (!STATE.syncQueue || STATE.syncQueue.length === 0) return toast('All data is synced! ☁️');

    let html = '<div style="max-height:50vh; overflow-y:auto; margin-bottom:16px;">';

    STATE.syncQueue.forEach((item) => {
        // Beautify the endpoint name (e.g. add_task.php -> ADD TASK)
        const action = item.endpoint.replace('.php', '').replace(/_/g, ' ').toUpperCase();

        // Try to grab the most recognizable name/title from the payload
        const itemName = item.payload.title || item.payload.name || item.payload.subject || (item.payload.amount ? '$' + item.payload.amount : '') || 'Item Data';

        html += `
        <div style="background:var(--surface2); border:1px solid var(--border); padding:12px; border-radius:12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
            <div>
                <div style="font-size:10px; color:var(--text3); font-weight:700;">${action}</div>
                <div style="font-size:14px; font-weight:600; color:var(--text); margin-top:2px;">${escapeHtml(itemName.toString())}</div>
                ${item.retries ? `<div style="font-size:11px; color:var(--red); margin-top:4px;">Failed retries: ${item.retries}/3</div>` : '<div style="font-size:11px; color:var(--accent3); margin-top:4px;">Pending Sync...</div>'}
            </div>
        </div>`;
    });
    html += '</div>';

    // Inject the Modal Dynamically
    let m = document.getElementById('syncDetailsModal');
    if (!m) {
        m = document.createElement('div');
        m.id = 'syncDetailsModal';
        m.className = 'modal-overlay';
        m.innerHTML = `
            <div class="modal">
                <div class="modal-handle"></div>
                <div class="modal-title">Sync Queue Inspector</div>
                <div id="syncDetailsContent"></div>
                <div class="modal-footer">
                    <button class="btn-secondary" onclick="closeModal('syncDetailsModal')">Close</button>
                    <button class="btn-primary" onclick="closeModal('syncDetailsModal'); toast('Forcing Sync...'); processSyncQueue();">Force Retry</button>
                </div>
            </div>
        `;
        document.body.appendChild(m);
        m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); });
    }

    document.getElementById('syncDetailsContent').innerHTML = html;
    m.classList.add('open');
}
async function load() {
    if (window.isLoggingOut) {
        localStorage.removeItem('proflow_state');
        STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
        STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
        STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
        STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
        STATE.vaultFolders = []; STATE.vaultFiles = [];
        renderAll();
        if (typeof updateAuthButton === 'function') updateAuthButton();
        return;
    }
    try {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const user = sessionData?.session?.user;

        if (!user || window.isLoggingOut) {
            localStorage.removeItem('proflow_state');
            STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
            STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
            STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
            STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
            STATE.vaultFolders = []; STATE.vaultFiles = [];
            renderAll();
            if (typeof updateAuthButton === 'function') updateAuthButton();
            return;
        }

        const saved = localStorage.getItem('proflow_state');
        if (saved) { try { Object.assign(STATE, JSON.parse(saved)); } catch (e) { } }
        if (!STATE.moneyFilter || STATE.moneyFilter === 'all') STATE.moneyFilter = 'pending';

        if (!STATE.eventCategories || !Array.isArray(STATE.eventCategories)) {
            STATE.eventCategories = ['Personal', 'Work', 'Academic'];
        } else {
            ['Personal', 'Work', 'Academic'].forEach(defCat => {
                if (!STATE.eventCategories.includes(defCat)) {
                    STATE.eventCategories.unshift(defCat);
                }
            });
        }

        const [rTasks, rCounters, rPlans, rMoney, rAlarms, rRoadmaps, rSteps, rAcademic, rAccounts, rExpenses, rNotes, rSleep, rAttRoutines, rAttLogs, rLinks, rCover, rDaily, rGuitar] = await Promise.all([
            supabaseClient.from('tasks').select('*'),
            supabaseClient.from('counters').select('*'),
            supabaseClient.from('plans').select('*'),
            supabaseClient.from('money').select('*'),
            supabaseClient.from('alarms').select('*'),
            supabaseClient.from('roadmaps').select('*'),
            supabaseClient.from('steps').select('*'),
            supabaseClient.from('academic').select('*'),
            supabaseClient.from('accounts').select('*'),
            supabaseClient.from('expenses').select('*'),
            supabaseClient.from('notes').select('*'),
            supabaseClient.from('sleep_logs').select('*'),
            supabaseClient.from('attendance_routines').select('*'),
            supabaseClient.from('attendance_logs').select('*'),
            supabaseClient.from('links').select('*'),
            supabaseClient.from('cover_templates').select('*'),
            supabaseClient.from('daily_reminders').select('*'),
            supabaseClient.from('guitar_songs').select('*')
        ]);

        if (rTasks.error?.status === 401 || rCounters.error?.status === 401) { document.getElementById('authModal').style.display = 'flex'; return; }

        if (rTasks.data) STATE.tasks = rTasks.data.map(t => ({ ...t, id: Number(t.task_id || t.id), due: t.due_date || t.due }));
        if (rCounters.data) {
            STATE.counters = rCounters.data.map(c => {
                const existingLocal = (STATE.counters || []).find(x => x.id == c.id);
                let parsedHist = c.history;
                if (typeof parsedHist === 'string') {
                    try { parsedHist = JSON.parse(parsedHist); } catch (e) { parsedHist = null; }
                }
                return {
                    ...c,
                    id: Number(c.id),
                    lastUpdated: c.last_updated || c.lastUpdated || c.created_at || c.createdAt || new Date().toISOString(),
                    history: (Array.isArray(parsedHist) && parsedHist.length > 0) ? parsedHist : (existingLocal?.history || [])
                };
            });
        }
        if (rPlans.data) STATE.plans = rPlans.data.map(p => ({ ...p, id: Number(p.id), endTime: p.end_time || p.endTime || '09:30', repeatDays: p.repeat_days || p.repeatDays || null, excludedDates: p.excluded_dates || p.excludedDates || [] }));
        if (rMoney.data) STATE.money = rMoney.data.map(m => ({ ...m, id: Number(m.id), customReminderTime: m.custom_reminder_time || m.customReminderTime || '' }));
        if (rAlarms.data) STATE.alarms = rAlarms.data.map(a => ({ ...a, id: Number(a.id) }));
        if (rRoadmaps.data) STATE.roadmaps = rRoadmaps.data.map(r => ({ ...r, id: Number(r.id) }));
        if (rSteps.data) STATE.steps = rSteps.data.map(s => ({ ...s, id: Number(s.id), roadmapId: Number(s.roadmap_id || s.roadmapId) }));
        if (rAcademic.data) STATE.academic = rAcademic.data.map(a => ({ ...a, id: Number(a.id), customReminderTime: a.custom_reminder_time || a.customReminderTime || '', prepared: !!a.prepared }));
        if (rAccounts.data) STATE.accounts = rAccounts.data.map(a => ({ ...a, id: Number(a.id) }));
        if (rExpenses.data) STATE.expenses = rExpenses.data.map(e => ({ ...e, id: Number(e.id), accountId: Number(e.account_id || e.accountId) }));
        if (rNotes.data) STATE.notes = rNotes.data.map(n => {
            let parsedChecklist = n.checklist;
            if (typeof parsedChecklist === 'string') { try { parsedChecklist = JSON.parse(parsedChecklist); } catch (e) { parsedChecklist = null; } }

            let parsedTags = n.tags;
            if (typeof parsedTags === 'string') { try { parsedTags = JSON.parse(parsedTags); } catch (e) { parsedTags = []; } }

            let parsedWb = n.wb_data;
            if (typeof parsedWb === 'string') { try { parsedWb = JSON.parse(parsedWb); } catch (e) { parsedWb = null; } }

            return {
                ...n,
                id: Number(n.id),
                updatedAt: n.updated_at || n.updatedAt,
                tags: parsedTags || [],
                checklist: Array.isArray(parsedChecklist) ? parsedChecklist : null,
                isWhiteboard: n.is_whiteboard || false,
                wbData: parsedWb
            };
        });
        if (rSleep.data) STATE.sleepLogs = rSleep.data.map(s => ({ ...s, id: Number(s.id), wake: s.wake_time || s.wake, durationMins: s.duration_mins || s.durationMins }));
        if (rLinks && rLinks.data) STATE.links = rLinks.data.map(l => ({ ...l, id: Number(l.id) }));
        if (rCover && rCover.data) STATE.coverTemplates = rCover.data.map(c => ({ ...c, id: Number(c.id), bgData: c.bg_data || c.bgData }));
        if (rAttRoutines && rAttRoutines.data) STATE.attendanceRoutines = rAttRoutines.data.map(r => ({ ...r, id: Number(r.id), dayOfWeek: r.day_of_week !== undefined ? r.day_of_week : r.dayOfWeek, startTime: r.start_time || r.startTime || r.time, endTime: r.end_time || r.endTime || r.time }));
        if (rAttLogs && rAttLogs.data) STATE.attendanceLogs = rAttLogs.data.map(l => ({ ...l, id: Number(l.id), routineId: Number(l.routine_id || l.routineId) }));
        if (rGuitar && rGuitar.data) STATE.guitarSongs = rGuitar.data.map(g => ({ ...g, id: Number(g.id), songKey: g.song_key || g.songKey || '', tags: typeof g.tags === 'string' ? JSON.parse(g.tags) : (g.tags || []), updatedAt: g.updated_at || g.updatedAt }));

        // Re-apply any queued task/counter updates sitting in syncQueue over freshly loaded data
        (STATE.syncQueue || []).forEach(item => {
            if (item.endpoint === 'update_task.php' && item.payload?.id) {
                const t = (STATE.tasks || []).find(x => x.id == item.payload.id);
                if (t && item.payload.completed !== undefined) t.completed = item.payload.completed;
            }
            if (item.endpoint === 'update_counter.php' && item.payload?.id) {
                const c = (STATE.counters || []).find(x => x.id == item.payload.id);
                if (c && item.payload.value !== undefined) c.value = item.payload.value;
            }
        });

        // Derive link categories and custom note tags dynamically
        const linkCatSet = new Set(STATE.linkCategories || []);
        (STATE.links || []).forEach(l => { if (l.category) linkCatSet.add(l.category); });
        STATE.linkCategories = Array.from(linkCatSet);

        const customTagSet = new Set(STATE.customTags || []);
        (STATE.notes || []).forEach(n => { if (n.tags && Array.isArray(n.tags)) n.tags.forEach(t => customTagSet.add(t)); });
        STATE.customTags = Array.from(customTagSet);

        // Daily reminders: DB is the source of truth. If the table does not exist yet (error), keep the local copy.
        if (rDaily && rDaily.data && !rDaily.error) {
            const dbIds = new Set(rDaily.data.map(r => Number(r.id)));
            const queuedIds = new Set((STATE.syncQueue || []).filter(i => i.endpoint === 'add_daily_reminder.php').map(i => Number(i.payload.id)));
            const localOnly = (STATE.dailyReminders || []).filter(r => !dbIds.has(Number(r.id)));
            // one-time upload of reminders created before cloud sync existed
            localOnly.forEach(r => { if (!queuedIds.has(Number(r.id))) ofetch('add_daily_reminder.php', r); });
            STATE.dailyReminders = [
                ...rDaily.data.map(r => ({ id: Number(r.id), message: r.message, time: r.time, enabled: r.enabled !== false, lastFiredDate: '' })),
                ...localOnly
            ];
        }

        save();
        renderAll();
        loadVault();
        if (typeof updateGreeting === 'function') updateGreeting();
        if ((STATE.syncQueue || []).length > 0) showSyncBadge(); else hideSyncBadge();
    } catch (err) {
        console.log('Offline mode — using cached data', err);
        renderAll();
        if ((STATE.syncQueue || []).length > 0) showSyncBadge();
    }
}

// ============================================================
// INITIALIZATION & BOOT ENGINE
// ============================================================
function bootApp() {
    const today = new Date(); const todayStr = fmtDate(today);
    const cachedData = localStorage.getItem('proflow_state');
    if (cachedData) {
        try {
            Object.assign(STATE, JSON.parse(cachedData));
            if (!STATE.moneyFilter || STATE.moneyFilter === 'all') STATE.moneyFilter = 'pending';
            STATE.selectedDate = todayStr; STATE.attSelectedDate = todayStr;
            if (typeof calCurrentDate !== 'undefined') calCurrentDate = new Date(today);
            if (typeof attCurrentDate !== 'undefined') attCurrentDate = new Date(today);
            renderAll();
        } catch (e) { }
    }

    setTimeout(() => {
        const splashEl = document.getElementById('splash');
        const appEl = document.getElementById('app');
        if (splashEl) splashEl.style.opacity = '0';
        setTimeout(() => {
            if (splashEl) splashEl.style.display = 'none';
            if (appEl) appEl.style.display = 'flex';
        }, 400);

        try {
            processSyncQueue().then(load).then(rescheduleAllReminders).catch(() => {});
        } catch (e) { }

        STATE.selectedDate = todayStr; STATE.attSelectedDate = todayStr;
        if (typeof calCurrentDate !== 'undefined') calCurrentDate = new Date(today);
        if (typeof attCurrentDate !== 'undefined') attCurrentDate = new Date(today);

        const pDate = document.getElementById('planDate'); if (pDate) pDate.value = STATE.selectedDate;
        const pTime = document.getElementById('planTime'); if (pTime) pTime.value = `${String(today.getHours()).padStart(2, '0')}:00`;
        const tDue = document.getElementById('taskDue'); if (tDue) tDue.value = todayStr;

        if (typeof updateGreeting === 'function') updateGreeting();
        if (typeof renderCalendar === 'function') renderCalendar();
        if (typeof renderAttCalendar === 'function') renderAttCalendar();
        renderAll();
        if (typeof setupAlarmTicks === 'function') setupAlarmTicks();
        if (typeof rescheduleAllReminders === 'function') rescheduleAllReminders();
        if (typeof initPullToRefresh === 'function') initPullToRefresh();
        if (typeof initKeyboardEngine === 'function') initKeyboardEngine();

        if (window.AndroidInterface && typeof window.AndroidInterface.getPendingWidgetActions === 'function') {
            try {
                const pendingActions = window.AndroidInterface.getPendingWidgetActions();
                if (pendingActions) handlePendingWidgetActions(pendingActions);
            } catch (e) {}
        }

        if (window.AndroidInterface && typeof window.AndroidInterface.getPendingSharedText === 'function') {
            try {
                const shared = window.AndroidInterface.getPendingSharedText();
                if (shared) handleSharedLink(shared);
            } catch (e) {}
        }

        if (window.AndroidInterface && typeof window.AndroidInterface.getPendingSharedFiles === 'function') {
            try {
                const sharedFilesJson = window.AndroidInterface.getPendingSharedFiles();
                if (sharedFilesJson && sharedFilesJson !== '[]') handleSharedFiles(sharedFilesJson);
            } catch (e) {}
        }

        if (window.AndroidInterface && typeof window.AndroidInterface.appReady === 'function') {
            try { window.AndroidInterface.appReady(); } catch (e) {}
        }
    }, 600);
}

if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootApp);
} else {
    bootApp();
}

function renderAll() {
    if (typeof renderNavbar === 'function') renderNavbar();

    renderTasks(); renderPlanner(); renderCounters(); renderMoney(); renderAlarms(); renderRoadmaps();
    renderAttendance(); renderAcademic(); renderDashboard(); renderVault(); renderNotes(); renderSleep();
    if (typeof renderLinks === 'function') renderLinks();
    if (typeof renderGuitarList === 'function') renderGuitarList();
    if (typeof renderDailyReminders === 'function') renderDailyReminders();
    renderAttCalendar(); initColorPickers();
}

// ============================================================
// UI ROUTING & ANDROID BACK GESTURE ENGINE
// ============================================================
function navTo(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const targetScreen = document.getElementById('screen-' + screen);
    if (targetScreen) targetScreen.classList.add('active');

    currentScreen = screen;

    // Call the new render function so the bottom bar highlights correctly
    renderNavbar();

    if (screen === 'roadmap') {
        const rList = document.getElementById('roadmapList-view');
        const rDetail = document.getElementById('roadmapDetail-view');
        if (rList) rList.style.display = 'block';
        if (rDetail) rDetail.style.display = 'none';
        STATE.activeRoadmap = null;
    }
    if (screen !== 'expenses') {
        STATE.activeAccountId = null;
        const dv = document.getElementById('transactionDetailView');
        if (dv) dv.style.display = 'none';
    }

    if (screen === 'dash') renderDashboard();
    if (screen === 'planner') renderPlanner();
    if (screen === 'expenses') renderExpenses();
    if (screen === 'notes') renderNotes();
    if (screen === 'sleep') renderSleep();
    if (screen === 'links') renderLinks();
    if (screen.startsWith('settings')) {
        if (typeof renderNavSettings === 'function') renderNavSettings();
        if (typeof renderDashSettings === 'function') renderDashSettings();
        if (typeof renderDailyReminders === 'function') renderDailyReminders();
        if (typeof renderApiConfigSettings === 'function') renderApiConfigSettings();
    }
    if (screen === 'tasks') { setTaskFilter('active'); }
    if (screen === 'attendance') { STATE.attSelectedDate = fmtDate(new Date()); attCurrentDate = new Date(); renderAttCalendar(); renderAttendance(); }

    const fab = document.querySelector('.fab');
    if (fab) fab.style.display = (screen === 'vault' || screen.startsWith('settings') || screen === 'standby') ? 'none' : 'flex';
    if (screen === 'settings' && typeof renderSettingsSyncQueue === 'function') renderSettingsSyncQueue();
}

function handleAndroidBack() {
    try {
        // 0. Check Side Navigation Drawer
        const sideDrawer = document.getElementById('sideNavDrawer');
        if (sideDrawer && sideDrawer.classList.contains('open')) {
            closeSideNav();
            return 'handled';
        }

        // 1. Check Standby Mode (Zen Clock)
        const standbyEl = document.getElementById('zenStandby');
        if (standbyEl && standbyEl.style.display === 'flex') {
            exitStandby();
            return 'handled';
        }

        // 2. Check open Modals / Overlays
        const openModals = Array.from(document.querySelectorAll('.modal-overlay.open, .modal.open'));
        if (openModals.length > 0) {
            const topModal = openModals[openModals.length - 1];
            if (topModal.id) {
                closeModal(topModal.id);
            } else {
                topModal.classList.remove('open');
            }
            return 'handled';
        }

        // 3. Check Vault sub-folder navigation
        if (typeof currentVaultFolderId !== 'undefined' && currentVaultFolderId !== null) {
            navigateVaultFolder(null);
            return 'handled';
        }

        // 4. Check Money transaction detail view
        const txDetail = document.getElementById('transactionDetailView');
        if (txDetail && txDetail.style.display === 'block') {
            txDetail.style.display = 'none';
            if (typeof STATE !== 'undefined') STATE.activeAccountId = null;
            if (typeof renderExpenses === 'function') renderExpenses();
            return 'handled';
        }

        // 5. Check Roadmap detail view
        const rmDetail = document.getElementById('roadmapDetail-view');
        if (rmDetail && rmDetail.style.display === 'block') {
            const rmList = document.getElementById('roadmapList-view');
            if (rmList) rmList.style.display = 'block';
            rmDetail.style.display = 'none';
            if (typeof STATE !== 'undefined') STATE.activeRoadmap = null;
            return 'handled';
        }

        // 6. Check Active Screen (If on Settings sub-screen, return to main Settings menu)
        const activeScreen = document.querySelector('.screen.active');
        if (activeScreen && activeScreen.id.startsWith('screen-settings-')) {
            navTo('settings');
            return 'handled';
        }
        if (activeScreen && activeScreen.id !== 'screen-dash') {
            navTo('dash');
            return 'handled';
        }

        // 7. Already at Home Dashboard with no overlays open -> Exit app
        return 'exit';
    } catch (e) {
        console.error('Error in handleAndroidBack:', e);
        return 'exit';
    }
}

/* =========================================================
   OFFLINE AI ASSISTANT & NATURAL LANGUAGE PROCESSOR (NLP)
   ========================================================= */

let currentAiParsedIntent = null;
let isAiVoiceListening = false;

function handleFabClick() {
    if (currentScreen === 'tasks') openTaskModal();
    else if (currentScreen === 'planner') openPlannerModal();
    else if (currentScreen === 'counter') openCounterModal();
    else if (currentScreen === 'money') openMoneyModal();
    else if (currentScreen === 'alarms') openAlarmModal();
    else if (currentScreen === 'roadmap') openRoadmapModal();
    else if (currentScreen === 'attendance') openAttRoutineModal();
    else if (currentScreen === 'academic') openAcademicModal();
    else if (currentScreen === 'notes') openNoteModal();
    else if (currentScreen === 'expenses') openTransactionModal();
    else if (currentScreen === 'guitar') openGuitarModal();
    else if (currentScreen === 'sleep') openSleepModal();
    else if (currentScreen === 'vault') document.getElementById('fileInput')?.click();
    else if (currentScreen === 'links') openLinkModal();
    else openAiAssistantModal();
}

function openModalByName(modalName) {
    if (modalName === 'taskModal') openTaskModal();
    else if (modalName === 'transactionModal') openTransactionModal();
    else if (modalName === 'plannerModal') openPlannerModal();
    else if (modalName === 'counterModal') openCounterModal();
    else if (modalName === 'noteModal') openNoteModal();
    else if (modalName === 'linkModal') openLinkModal();
    else if (modalName === 'guitarModal') openGuitarModal();
}
window.openModalByName = openModalByName;

function openAiAssistantModal() {
    resetAiAssistant();
    const modal = document.getElementById('aiAssistantModal');
    if (modal) modal.classList.add('open');
}

function resetAiAssistant() {
    stopAiVoiceListening();
    currentAiParsedIntent = null;
    const input = document.getElementById('aiTextInput');
    if (input) input.value = '';
    const status = document.getElementById('aiVoiceStatus');
    if (status) status.textContent = '';
    const previewContainer = document.getElementById('aiPreviewContainer');
    if (previewContainer) previewContainer.style.display = 'none';
    const previewContent = document.getElementById('aiPreviewContent');
    if (previewContent) previewContent.innerHTML = '';
}

function toggleAiVoiceListening() {
    if (isAiVoiceListening) {
        stopAiVoiceListening();
    } else {
        startAiVoiceListening();
    }
}

function startAiVoiceListening() {
    isAiVoiceListening = true;
    const btn = document.getElementById('aiMicBtn');
    const status = document.getElementById('aiVoiceStatus');

    if (btn) btn.classList.add('listening');
    if (status) status.textContent = 'Listening... Speak now 🎙️';

    if (window.AndroidInterface && typeof window.AndroidInterface.startSpeechToText === 'function') {
        window.AndroidInterface.startSpeechToText();
    } else if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        window._webSpeechRecognizer = new SpeechRecognition();
        window._webSpeechRecognizer.continuous = false;
        window._webSpeechRecognizer.interimResults = true;
        window._webSpeechRecognizer.lang = 'en-US';

        window._webSpeechRecognizer.onresult = (event) => {
            let resultText = '';
            for (let i = event.resultIndex; i < event.results.length; ++i) {
                resultText += event.results[i][0].transcript;
            }
            const input = document.getElementById('aiTextInput');
            if (input && resultText) input.value = resultText;
            if (event.results[0].isFinal) {
                window.onSpeechResult(resultText);
            }
        };

        window._webSpeechRecognizer.onerror = (event) => {
            window.onSpeechError(event.error || 'Speech error');
        };

        window._webSpeechRecognizer.onend = () => {
            stopAiVoiceListening();
        };

        window._webSpeechRecognizer.start();
    } else {
        if (status) status.textContent = 'Speech recognition not supported on this browser';
        stopAiVoiceListening();
    }
}

function stopAiVoiceListening() {
    isAiVoiceListening = false;
    const btn = document.getElementById('aiMicBtn');
    const status = document.getElementById('aiVoiceStatus');
    if (btn) btn.classList.remove('listening');
    if (status && status.textContent.includes('Listening')) status.textContent = '';

    if (window.AndroidInterface && typeof window.AndroidInterface.stopSpeechToText === 'function') {
        window.AndroidInterface.stopSpeechToText();
    }
    if (window._webSpeechRecognizer) {
        try { window._webSpeechRecognizer.stop(); } catch(e){}
        window._webSpeechRecognizer = null;
    }
}

// Global window callbacks for voice input
window.onSpeechListeningStatus = function(state) {
    const status = document.getElementById('aiVoiceStatus');
    if (!status) return;
    if (state === 'listening') status.textContent = 'Listening... Speak now 🎙️';
    else if (state === 'speaking') status.textContent = 'Processing speech... 🗣️';
    else if (state === 'processing') status.textContent = 'Analyzing command... ⚡';
};

window.onSpeechPartialResult = function(text) {
    const input = document.getElementById('aiTextInput');
    if (input && text) input.value = text;
};

window.onSpeechResult = async function(text) {
    stopAiVoiceListening();
    const input = document.getElementById('aiTextInput');
    if (input && text) input.value = text;
    if (text && text.trim()) {
        if (!navigator.onLine) {
            const status = document.getElementById('aiVoiceStatus');
            if (status) status.textContent = 'Device is offline. Connect to internet for AI 📶';
            toast('Device is offline. Connect to internet for AI 📶');
            return;
        }

        const status = document.getElementById('aiVoiceStatus');
        if (status) status.textContent = 'Thinking with AI... ⚡';

        const intent = await queryGroqLlmForAiCommand(text);
        if (status) status.textContent = '';

        if (intent) {
            displayAiPreview(intent);
        }
    }
};

window.onSpeechError = function(errorMsg) {
    stopAiVoiceListening();
    const status = document.getElementById('aiVoiceStatus');
    if (status) status.textContent = typeof errorMsg === 'string' ? errorMsg : 'Speech recognition failed';
};

async function processAiTextInput() {
    const inputEl = document.getElementById('aiTextInput');
    const text = inputEl ? inputEl.value.trim() : '';
    if (!text) {
        toast('Please enter a command first');
        return;
    }

    if (!navigator.onLine) {
        const status = document.getElementById('aiVoiceStatus');
        if (status) status.textContent = 'Device is offline. Connect to internet for AI 📶';
        toast('Device is offline. Connect to internet for AI 📶');
        return;
    }

    const status = document.getElementById('aiVoiceStatus');
    if (status) status.textContent = 'Thinking with AI... ⚡';

    const intent = await queryGroqLlmForAiCommand(text);
    if (status) status.textContent = '';

    if (intent) {
        displayAiPreview(intent);
    }
}

// ---------------------------------------------------------
// GROQ LLM API COMMAND PARSER (FULL APP SCHEMA KNOWLEDGE)
// ---------------------------------------------------------
async function queryGroqLlmForAiCommand(userPrompt) {
    if (!navigator.onLine) {
        return parseAiCommand(userPrompt);
    }
    const cfg = getApiConfig();
    const API_KEY = cfg.groqApiKey;
    const endpoint = cfg.groqEndpoint || 'https://api.groq.com/openai/v1/chat/completions';
    const aiModel = cfg.groqModel || 'llama-3.3-70b-versatile';

    const systemPrompt = `
You are the primary AI intelligence engine for the "Life Easy" student and productivity app.
You possess complete knowledge of all app modules and data schemas. Parse user commands in English, Bengali, or code-switched phrasing into exact structured JSON actions.

Return ONLY a raw valid JSON object. Do NOT use markdown code blocks (\`\`\`json). Do NOT add extra text.

FULL APPLICATION SCHEMA & FIELD GUIDANCE:

1. Routine / Class Schedule (type: "routine"):
   - title: "📚 Add Class Routine"
   - summary: Human readable summary string (e.g. "Class: CSE 101 | Tuesday 10:00 - 11:00 | Room 412")
   - data fields:
     • subject: string (Course code or title, e.g., "CSE 101" or "Physics Lab")
     • room: string (Room number, e.g., "412", "DMSL 102", or "" if none)
     • startTime: string (24-hour "HH:MM", e.g. "10:00")
     • endTime: string (24-hour "HH:MM", e.g. "11:00")
     • dayOfWeek: integer 0 to 6 (0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday)

2. Money Record (type: "money"):
   - title: "💰 Add Money Record"
   - summary: e.g. "Borrowed ৳140 from Utsho" or "Lent ৳500 to Rahim"
   - data fields:
     • person: string (Contact name, e.g., "Utsho")
     • amount: number (e.g., 140)
     • type: string ("borrowed" if user received/took money, "lent" if user gave money)
     • note: string (original text)
     • createdDate: string ("YYYY-MM-DD")

3. Expense (type: "expense"):
   - title: "💸 Add Expense"
   - summary: e.g. "Expense: ৳250 for Food"
   - data fields:
     • amount: number (e.g., 250)
     • category: string ("Food", "Transport", "Shopping", "Bills", "Health", or "General")
     • note: string (description)
     • date: string ("YYYY-MM-DD")

4. Alarm (type: "alarm"):
   - title: "⏰ Set Alarm"
   - summary: e.g. "Alarm at 06:30 - Title: Gym"
   - data fields:
     • time: string (24-hour "HH:MM", e.g. "06:30")
     • title: string (Alarm label, e.g. "Gym")
     • enabled: boolean (true)

5. Note (type: "note"):
   - title: "📝 Save Note"
   - summary: e.g. "Note Title: \"Meeting Summary\""
   - data fields:
     • title: string (Clean concise note title)
     • body: string (Full body content)
     • date: string ("YYYY-MM-DD")

6. Event / Planner (type: "planner"):
   - title: "📅 Add Event"
   - summary: e.g. "Event: \"Doctor Appointment\" at 16:00"
   - data fields:
     • title: string (Event title)
     • time: string (24-hour "HH:MM", e.g. "16:00")
     • date: string ("YYYY-MM-DD")

7. Counter / Habit Tracker (type: "counter"):
   - title: "🔢 Create Counter"
   - summary: e.g. "Counter: \"Drink Water\" (Target: 8)"
   - data fields:
     • name: string (Counter name)
     • target: number (Target value, default 10)

8. Link / Bookmark (type: "link"):
   - title: "🔗 Add Bookmark Link"
   - summary: e.g. "Link: GitHub (https://github.com)"
   - data fields:
     • title: string (Bookmark title)
     • url: string (Valid http/https URL)

9. Task / To-Do (type: "task"):
   - title: "✅ Create Task"
   - summary: e.g. "Task: \"Buy groceries\""
   - data fields:
     • title: string (Actionable task title)
     • description: string (Details or "")
     • priority: integer (0=Low, 1=Medium, 2=High)
     • category: string ("Personal", "Work", "Study", "Health")
     • due: string ("YYYY-MM-DD")

10. Sleep Log (type: "sleep"):
   - title: "😴 Log Sleep"
   - summary: e.g. "Sleep Log: 7.5 hours"
   - data fields:
     • hours: number (e.g., 7.5)
     • quality: string ("Good", "Average", or "Poor")
     • date: string ("YYYY-MM-DD")

11. Academic Course (type: "academic"):
   - title: "🎓 Add Course"
   - summary: e.g. "Course: CSE 101 (3.0 Credits)"
   - data fields:
     • courseCode: string (e.g. "CSE 101")
     • courseName: string (e.g. "Structured Programming")
     • credits: number (e.g. 3.0)
     • grade: string ("A+", "A", "4.0", or "")

EXTRACTION RULES:
- Reference Current Date: ${fmtDate(new Date())} (Day: ${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()]}).
- Calculate relative dates ("tomorrow", "next Tuesday", "this Friday") into exact YYYY-MM-DD and dayOfWeek numbers.
- Convert 12h times ("10:00 am to 11:00 am", "5pm", "6:30am") to 24h HH:MM strings.
- Clean titles by stripping leading command verbs like "add a new task to", "remind me to", "schedule a".
`;

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify({
                model: aiModel,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.1
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        if (data.error) {
            throw new Error(data.error.message);
        }

        let content = data.choices[0].message.content.trim();
        content = content.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            content = jsonMatch[0];
        }

        const parsedJson = JSON.parse(content);
        return parsedJson;

    } catch (err) {
        console.warn('Groq LLM failed, using offline fallback parser:', err);
        return parseAiCommand(userPrompt);
    }
}

// ---------------------------------------------------------
// COMPREHENSIVE OFFLINE AI NATURAL LANGUAGE PARSER
// ---------------------------------------------------------
function parseAiCommand(rawText) {
    const text = rawText.trim();
    const lower = text.toLowerCase();

    // Helper functions for entity extractions
    const extractDayOfWeek = (str) => {
        if (/sunday|sun\b/i.test(str)) return { day: 0, name: 'Sunday' };
        if (/monday|mon\b/i.test(str)) return { day: 1, name: 'Monday' };
        if (/tuesday|tue|tues\b/i.test(str)) return { day: 2, name: 'Tuesday' };
        if (/wednesday|wed\b/i.test(str)) return { day: 3, name: 'Wednesday' };
        if (/thursday|thu|thur|thurs\b/i.test(str)) return { day: 4, name: 'Thursday' };
        if (/friday|fri\b/i.test(str)) return { day: 5, name: 'Friday' };
        if (/saturday|sat\b/i.test(str)) return { day: 6, name: 'Saturday' };
        return null;
    };

    const extractTimes = (str) => {
        // Look for ranges like "10.00 am to 11 am", "10:00am - 11:30am", "10am to 11am"
        const rangeMatch = str.match(/(\d{1,2})[\.:]?(\d{2})?\s*(am|pm)?\s*(?:to|-|until)\s*(\d{1,2})[\.:]?(\d{2})?\s*(am|pm)?/i);
        if (rangeMatch) {
            let h1 = parseInt(rangeMatch[1]);
            let m1 = rangeMatch[2] || '00';
            let p1 = (rangeMatch[3] || '').toLowerCase();
            let h2 = parseInt(rangeMatch[4]);
            let m2 = rangeMatch[5] || '00';
            let p2 = (rangeMatch[6] || p1 || 'am').toLowerCase();

            if (p1 === 'pm' && h1 < 12) h1 += 12;
            if (p1 === 'am' && h1 === 12) h1 = 0;
            if (p2 === 'pm' && h2 < 12) h2 += 12;
            if (p2 === 'am' && h2 === 12) h2 = 0;

            const startStr = `${String(h1).padStart(2, '0')}:${String(m1).padStart(2, '0')}`;
            const endStr = `${String(h2).padStart(2, '0')}:${String(m2).padStart(2, '0')}`;
            return { startTime: startStr, endTime: endStr };
        }

        // Single time like "at 5pm" or "6:30 am"
        const singleMatch = str.match(/(\d{1,2})[\.:]?(\d{2})?\s*(am|pm)/i);
        if (singleMatch) {
            let h = parseInt(singleMatch[1]);
            let m = singleMatch[2] || '00';
            let p = (singleMatch[3] || '').toLowerCase();
            if (p === 'pm' && h < 12) h += 12;
            if (p === 'am' && h === 12) h = 0;
            const startStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
            let endH = (h + 1) % 24;
            const endStr = `${String(endH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
            return { startTime: startStr, endTime: endStr };
        }

        return { startTime: '09:00', endTime: '10:00' };
    };

    const extractNumbers = (str) => {
        const matches = str.match(/\d+(\.\d+)?/g);
        return matches ? matches.map(Number) : [];
    };

    // 1. CLASS ROUTINE / ATTENDANCE
    if (/\b(class|routine|lecture|lab|room)\b/i.test(lower)) {
        const dayInfo = extractDayOfWeek(lower) || { day: 1, name: 'Monday' };
        const times = extractTimes(lower);

        let room = '';
        const roomMatch = lower.match(/(?:room|rm|room number)\s*(?:no\.?|num\.?)?\s*([a-z0-9\-]+)/i);
        if (roomMatch) room = roomMatch[1].toUpperCase();

        let subject = 'Class';
        const subjectMatch = text.match(/(?:add|create|new)?\s*(?:a|an)?\s*(.*?)\s*(?:class|lecture|lab|on|at|room)/i);
        if (subjectMatch && subjectMatch[1] && subjectMatch[1].trim().length > 1 && !/^(add|create|new)$/i.test(subjectMatch[1].trim())) {
            subject = subjectMatch[1].trim();
            subject = subject.replace(/^(add|create)\s+/i, '');
        }

        return {
            type: 'routine',
            title: '📚 Add Class Routine',
            summary: `Class: ${subject} | ${dayInfo.name} ${times.startTime} - ${times.endTime} ${room ? '| Room ' + room : ''}`,
            data: {
                subject: subject || 'Class Routine',
                room: room || '',
                startTime: times.startTime,
                endTime: times.endTime,
                dayOfWeek: dayInfo.day
            }
        };
    }

    // 2. MONEY TRANSACTION (LENT / BORROWED)
    if (/\b(borrowed|lent|borrow|lend|owed|owe|gives?|gave|taken|took|person)\b/i.test(lower) || (/\b(money|tk|taka|\$)\b/i.test(lower) && /\b(from|to|with)\b/i.test(lower))) {
        const numbers = extractNumbers(lower);
        const amount = numbers.length > 0 ? numbers[0] : 100;
        const isBorrowed = /\b(borrowed|borrow|took|taken|from)\b/i.test(lower);
        const type = isBorrowed ? 'borrowed' : 'lent';

        let person = 'Someone';
        const personMatch = text.match(/(?:from|to|with|by|person)\s+([A-Za-z]+)/i);
        if (personMatch) {
            person = personMatch[1].charAt(0).toUpperCase() + personMatch[1].slice(1);
        } else {
            const words = text.split(/\s+/);
            const lastWord = words[words.length - 1];
            if (lastWord && /^[A-Za-z]+$/.test(lastWord) && !/^(borrowed|lent|money|add|taka|tk)$/i.test(lastWord)) {
                person = lastWord.charAt(0).toUpperCase() + lastWord.slice(1);
            }
        }

        return {
            type: 'money',
            title: '💰 Add Money Record',
            summary: `${type === 'borrowed' ? 'Borrowed' : 'Lent'} ৳${amount} ${type === 'borrowed' ? 'from' : 'to'} ${person}`,
            data: {
                person: person,
                amount: amount,
                type: type,
                note: text,
                createdDate: fmtDate(new Date())
            }
        };
    }

    // 3. EXPENSES / ACCOUNTS
    if (/\b(expense|spent|spent|cost|paid|buying|lunch|dinner|breakfast|food|transport)\b/i.test(lower)) {
        const numbers = extractNumbers(lower);
        const amount = numbers.length > 0 ? numbers[0] : 50;
        let category = 'General';
        if (/food|lunch|dinner|breakfast|snack/i.test(lower)) category = 'Food';
        else if (/transport|bus|taxi|rickshaw|uber/i.test(lower)) category = 'Transport';
        else if (/shopping|cloth|buy/i.test(lower)) category = 'Shopping';

        return {
            type: 'expense',
            title: '💸 Add Expense',
            summary: `Expense: ৳${amount} for ${category} (${text})`,
            data: {
                amount: amount,
                category: category,
                note: text,
                date: fmtDate(new Date())
            }
        };
    }

    // 4. ALARMS / REMINDERS
    if (/\b(alarm|wake|remind me at)\b/i.test(lower)) {
        const times = extractTimes(lower);
        let alarmTitle = 'Alarm';
        const titleMatch = text.match(/(?:title|titled|called|for|about)\s+(.+)/i);
        if (titleMatch) alarmTitle = titleMatch[1].trim();

        return {
            type: 'alarm',
            title: '⏰ Set Alarm',
            summary: `Alarm at ${times.startTime} - Title: ${alarmTitle}`,
            data: {
                time: times.startTime,
                title: alarmTitle,
                enabled: true
            }
        };
    }

    // 5. NOTES
    if (/\b(note|memo|write down|take note)\b/i.test(lower)) {
        let title = 'New Note';
        let content = text;
        const titleMatch = text.match(/(?:title|titled|about)\s+([^:\n]+)/i);
        if (titleMatch) {
            title = titleMatch[1].trim();
        } else {
            const words = text.split(/\s+/).slice(0, 5);
            title = words.join(' ');
        }

        return {
            type: 'note',
            title: '📝 Save Note',
            summary: `Note Title: "${title}"`,
            data: {
                title: title,
                body: content,
                date: fmtDate(new Date())
            }
        };
    }

    // 6. PLANNER / EVENTS
    if (/\b(event|meeting|planner|appointment|schedule)\b/i.test(lower)) {
        const dayInfo = extractDayOfWeek(lower);
        const times = extractTimes(lower);
        let eventTitle = text.replace(/^(add|create|schedule)\s+(a|an|event|meeting)?/i, '').trim() || 'Meeting';

        return {
            type: 'planner',
            title: '📅 Add Event',
            summary: `Event: "${eventTitle}" at ${times.startTime}`,
            data: {
                title: eventTitle,
                time: times.startTime,
                date: fmtDate(new Date())
            }
        };
    }

    // 7. COUNTERS / HABITS
    if (/\b(counter|habit|track|count)\b/i.test(lower)) {
        const numbers = extractNumbers(lower);
        const target = numbers.length > 0 ? numbers[0] : 10;
        let counterName = text.replace(/^(add|create|track|counter)\s+/i, '').trim() || 'Habit Tracker';

        return {
            type: 'counter',
            title: '🔢 Create Counter',
            summary: `Counter: "${counterName}" (Target: ${target})`,
            data: {
                name: counterName,
                target: target,
                value: 0
            }
        };
    }

    // 8. QUICK LINKS / BOOKMARKS
    if (/\b(link|bookmark|website|url|http)\b/i.test(lower)) {
        const urlMatch = text.match(/https?:\/\/[^\s]+/i);
        const url = urlMatch ? urlMatch[0] : 'https://google.com';
        let linkTitle = text.replace(/^(add|create|link|bookmark)\s+/i, '').replace(url, '').trim() || 'Web Link';

        return {
            type: 'link',
            title: '🔗 Add Bookmark Link',
            summary: `Link: ${linkTitle} (${url})`,
            data: {
                title: linkTitle,
                url: url
            }
        };
    }

    // 9. DEFAULT / TASK FALLBACK
    let cleanTaskTitle = text.replace(/^(add|create|new|task|todo)\s+/i, '').trim();
    if (!cleanTaskTitle) cleanTaskTitle = text;

    return {
        type: 'task',
        title: '✅ Create Task',
        summary: `Task: "${cleanTaskTitle}"`,
        data: {
            title: cleanTaskTitle,
            description: 'Created via AI Assistant',
            priority: 1,
            category: 'Personal',
            due: fmtDate(new Date())
        }
    };
}

function displayAiPreview(intent) {
    currentAiParsedIntent = intent;
    const container = document.getElementById('aiPreviewContainer');
    const content = document.getElementById('aiPreviewContent');

    if (!container || !content || !intent) return;

    let fieldsHtml = '';
    if (intent.data && typeof intent.data === 'object') {
        const keys = Object.keys(intent.data);
        const fields = keys.map(k => {
            let val = intent.data[k];
            if (val === undefined || val === null) val = '';
            let label = k.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

            let inputType = 'text';
            let extraAttrs = '';
            if (k === 'due' || k === 'date' || k === 'createdDate') {
                inputType = 'date';
            } else if (k === 'time' || k === 'startTime' || k === 'endTime') {
                inputType = 'time';
            } else if (k === 'amount' || k === 'target' || k === 'credits' || k === 'hours' || k === 'priority') {
                inputType = 'number';
                if (k === 'priority') extraAttrs = 'min="0" max="2" step="1"';
                else if (k === 'amount' || k === 'credits' || k === 'hours' || k === 'target') extraAttrs = 'step="any"';
            }

            const isFullWidth = (k === 'title' || k === 'description' || k === 'subject' || k === 'note' || k === 'url' || k === 'courseName');

            if (k === 'dayOfWeek') {
                return `
                    <div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 45%; min-width: 130px;">
                        <label style="font-size: 11px; font-weight: 600; color: #818cf8;">${label}</label>
                        <select class="input" id="ai_edit_${k}" style="width: 100%; padding: 6px 10px; border-radius: 8px; font-size: 13px;">
                            <option value="0" ${Number(val) === 0 ? 'selected' : ''}>Sunday</option>
                            <option value="1" ${Number(val) === 1 ? 'selected' : ''}>Monday</option>
                            <option value="2" ${Number(val) === 2 ? 'selected' : ''}>Tuesday</option>
                            <option value="3" ${Number(val) === 3 ? 'selected' : ''}>Wednesday</option>
                            <option value="4" ${Number(val) === 4 ? 'selected' : ''}>Thursday</option>
                            <option value="5" ${Number(val) === 5 ? 'selected' : ''}>Friday</option>
                            <option value="6" ${Number(val) === 6 ? 'selected' : ''}>Saturday</option>
                        </select>
                    </div>
                `;
            } else if (k === 'type' && intent.type === 'money') {
                return `
                    <div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 45%; min-width: 130px;">
                        <label style="font-size: 11px; font-weight: 600; color: #818cf8;">${label}</label>
                        <select class="input" id="ai_edit_${k}" style="width: 100%; padding: 6px 10px; border-radius: 8px; font-size: 13px;">
                            <option value="borrowed" ${val === 'borrowed' ? 'selected' : ''}>Borrowed</option>
                            <option value="lent" ${val === 'lent' ? 'selected' : ''}>Lent</option>
                        </select>
                    </div>
                `;
            } else if (k === 'quality' && intent.type === 'sleep') {
                return `
                    <div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 45%; min-width: 130px;">
                        <label style="font-size: 11px; font-weight: 600; color: #818cf8;">${label}</label>
                        <select class="input" id="ai_edit_${k}" style="width: 100%; padding: 6px 10px; border-radius: 8px; font-size: 13px;">
                            <option value="Good" ${val === 'Good' ? 'selected' : ''}>Good</option>
                            <option value="Average" ${val === 'Average' ? 'selected' : ''}>Average</option>
                            <option value="Poor" ${val === 'Poor' ? 'selected' : ''}>Poor</option>
                        </select>
                    </div>
                `;
            } else if (k === 'category' && intent.type === 'expense') {
                return `
                    <div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 45%; min-width: 130px;">
                        <label style="font-size: 11px; font-weight: 600; color: #818cf8;">${label}</label>
                        <select class="input" id="ai_edit_${k}" style="width: 100%; padding: 6px 10px; border-radius: 8px; font-size: 13px;">
                            <option value="Food" ${val === 'Food' ? 'selected' : ''}>Food</option>
                            <option value="Transport" ${val === 'Transport' ? 'selected' : ''}>Transport</option>
                            <option value="Shopping" ${val === 'Shopping' ? 'selected' : ''}>Shopping</option>
                            <option value="Bills" ${val === 'Bills' ? 'selected' : ''}>Bills</option>
                            <option value="Health" ${val === 'Health' ? 'selected' : ''}>Health</option>
                            <option value="General" ${val === 'General' ? 'selected' : ''}>General</option>
                        </select>
                    </div>
                `;
            } else {
                return `
                    <div style="display: flex; flex-direction: column; gap: 4px; flex: 1 1 ${isFullWidth ? '100%' : '45%'}; min-width: 130px;">
                        <label style="font-size: 11px; font-weight: 600; color: #818cf8;">${label}</label>
                        <input class="input" type="${inputType}" id="ai_edit_${k}" value="${escapeHtml(String(val))}" ${extraAttrs} style="width: 100%; padding: 6px 10px; border-radius: 8px; font-size: 13px; outline: none; box-sizing: border-box;">
                    </div>
                `;
            }
        }).filter(Boolean);

        if (fields.length > 0) {
            fieldsHtml = `<div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px;">${fields.join('')}</div>`;
        }
    }

    content.innerHTML = `
        <div style="font-weight: 700; font-size: 14px; margin-bottom: 2px; color: var(--text, #fff);">${escapeHtml(intent.title || '')}</div>
        <div style="color: var(--text-muted, #cbd5e1); line-height: 1.4; margin-bottom: 8px; font-size: 12px;">${escapeHtml(intent.summary || '')}</div>
        ${fieldsHtml}
    `;

    container.style.display = 'block';
}

function confirmAndExecuteAiAction() {
    if (!currentAiParsedIntent) return;

    const intent = currentAiParsedIntent;

    if (intent.data && typeof intent.data === 'object') {
        Object.keys(intent.data).forEach(k => {
            const el = document.getElementById(`ai_edit_${k}`);
            if (el) {
                let val = el.value;
                if (k === 'dayOfWeek' || k === 'priority') {
                    intent.data[k] = parseInt(val, 10) || 0;
                } else if (k === 'amount' || k === 'target' || k === 'credits' || k === 'hours') {
                    intent.data[k] = parseFloat(val) || 0;
                } else {
                    intent.data[k] = val;
                }
            }
        });
    }

    const data = intent.data;
    const now = new Date();
    const todayStr = fmtDate(now);
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');

    try {
        if (intent.type === 'routine') {
            const tempId = Date.now();
            const rData = {
                id: tempId,
                subject: data.subject || 'Class',
                room: data.room || '',
                startTime: data.startTime || '09:00',
                endTime: data.endTime || '10:00',
                dayOfWeek: data.dayOfWeek !== undefined ? data.dayOfWeek : 1,
                reminder: 'none'
            };
            STATE.attendanceRoutines.push(rData);
            save();
            if (typeof renderAttCalendar === 'function') renderAttCalendar();
            if (typeof renderAttendance === 'function') renderAttendance();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_att_routine.php', rData);
            toast('Class Routine Added! 📚');
        } else if (intent.type === 'money') {
            const tempId = Date.now();
            const mData = {
                id: tempId,
                person: data.person || 'Someone',
                amount: data.amount || 0,
                type: data.type || 'lent',
                note: data.note || '',
                settled: false,
                createdDate: data.createdDate || todayStr,
                due: data.due || null,
                reminder: 'none'
            };
            STATE.money.push(mData);
            save();
            if (typeof renderMoney === 'function') renderMoney();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_money.php', mData);
            toast('Money Record Saved! 💰');
        } else if (intent.type === 'expense') {
            const accountId = STATE.dashConfig?.accountId || (STATE.accounts && STATE.accounts[0] ? STATE.accounts[0].id : null);
            if (!accountId) {
                toast('⚠️ Please create an account first!');
                return;
            }
            const tempId = Date.now();
            const expData = {
                id: tempId,
                accountId: accountId,
                amount: data.amount || 0,
                category: data.category || 'Food',
                note: data.note || '',
                date: data.date || todayStr,
                time: timeStr
            };
            if (!STATE.expenses) STATE.expenses = [];
            STATE.expenses.push(expData);
            save();
            if (typeof renderTransactions === 'function') renderTransactions(accountId);
            if (typeof renderExpenses === 'function') renderExpenses();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_expense.php', expData);
            toast('Expense Added! 💸');
        } else if (intent.type === 'alarm') {
            const tempId = Date.now();
            const aData = {
                id: tempId,
                time: data.time || '07:00',
                label: data.title || 'Alarm',
                enabled: true,
                days: ''
            };
            if (!STATE.alarms) STATE.alarms = [];
            STATE.alarms.push(aData);
            save();
            if (typeof renderAlarms === 'function') renderAlarms();
            if (typeof renderDashboard === 'function') renderDashboard();
            scheduleNativeAlarm(aData);
            if (typeof ofetch === 'function') ofetch('add_alarm.php', aData, d => {
                const a = STATE.alarms.find(x => x.id === tempId);
                if (a) { a.id = d.id; onIdRemapped('alarm', tempId, d.id); }
                if (typeof renderAlarms === 'function') renderAlarms();
                save();
            });
            toast('Alarm Set! ⏰');
        } else if (intent.type === 'note') {
            const tempId = Date.now();
            const nData = {
                id: tempId,
                title: data.title || 'Note',
                body: data.body || '',
                updatedAt: new Date().toISOString()
            };
            if (!STATE.notes) STATE.notes = [];
            STATE.notes.push(nData);
            save();
            if (typeof renderNotes === 'function') renderNotes();
            if (typeof ofetch === 'function') ofetch('add_note.php', nData);
            toast('Note Saved! 📝');
        } else if (intent.type === 'planner') {
            const tempId = Date.now();
            const pData = {
                id: tempId,
                title: data.title || 'Event',
                time: data.time || '09:00',
                date: data.date || todayStr,
                endTime: data.endTime || '10:00',
                color: '#7c6ef5',
                category: 'Personal',
                duration: '30m',
                recurrence: 'none',
                reminder: 'none',
                completed: false
            };
            if (!STATE.plans) STATE.plans = [];
            STATE.plans.push(pData);
            save();
            if (typeof renderPlanner === 'function') renderPlanner();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_plan.php', pData);
            toast('Event Scheduled! 📅');
        } else if (intent.type === 'counter') {
            const tempId = Date.now();
            const cData = {
                id: tempId,
                name: data.name || 'Counter',
                target: data.target || 10,
                value: 0,
                step: 1,
                lastUpdated: new Date().toISOString()
            };
            if (!STATE.counters) STATE.counters = [];
            STATE.counters.push(cData);
            save();
            if (typeof renderCounters === 'function') renderCounters();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_counter.php', cData);
            toast('Counter Created! 🔢');
        } else if (intent.type === 'link') {
            const tempId = Date.now();
            const lData = {
                id: tempId,
                title: data.title || 'Link',
                url: data.url || 'https://example.com'
            };
            if (!STATE.links) STATE.links = [];
            STATE.links.push(lData);
            save();
            if (typeof renderLinks === 'function') renderLinks();
            if (typeof ofetch === 'function') ofetch('add_link.php', lData);
            toast('Bookmark Added! 🔗');
        } else if (intent.type === 'sleep') {
            const tempId = Date.now();
            const hours = parseFloat(data.hours) || 7;
            const sData = {
                id: tempId,
                date: data.date || todayStr,
                bedtime: '23:00',
                wake: '07:00',
                durationMins: Math.round(hours * 60),
                quality: data.quality || 'Good'
            };
            if (!STATE.sleepLogs) STATE.sleepLogs = [];
            STATE.sleepLogs.push(sData);
            save();
            if (typeof renderSleep === 'function') renderSleep();
            if (typeof ofetch === 'function') ofetch('add_sleep.php', sData);
            toast('Sleep Logged! 😴');
        } else if (intent.type === 'academic') {
            const tempId = Date.now();
            const aData = {
                id: tempId,
                title: data.title || data.courseCode || 'Course',
                subject: data.subject || data.courseName || data.courseCode || 'Academic',
                type: data.type || 'exam',
                due: data.date || data.due || todayStr,
                time: data.time || '09:00',
                room: data.room || '',
                reminder: 'none'
            };
            if (!STATE.academic) STATE.academic = [];
            STATE.academic.push(aData);
            save();
            if (typeof renderAcademic === 'function') renderAcademic();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_academic.php', aData);
            toast('Academic Item Added! 🎓');
        } else {
            const tempId = Date.now();
            const tData = {
                id: tempId,
                title: data.title || 'Task',
                description: data.description || '',
                priority: data.priority || 0,
                category: data.category || 'Work',
                due: data.due || todayStr,
                completed: false,
                reminder: 'none'
            };
            if (!STATE.tasks) STATE.tasks = [];
            STATE.tasks.unshift(tData);
            save();
            if (typeof renderTasks === 'function') renderTasks();
            if (typeof renderDashboard === 'function') renderDashboard();
            if (typeof ofetch === 'function') ofetch('add_task.php', tData);
            toast('Task Added! ✅');
        }

        closeModal('aiAssistantModal');
    } catch (e) {
        console.error('Error executing AI action:', e);
        toast('Action executed! ✅');
        closeModal('aiAssistantModal');
    }
}

async function updateAuthButton() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (!logoutBtn) return;

    try {
        const { data } = await supabaseClient.auth.getSession();
        const session = data?.session;
        if (session && session.user) {
            logoutBtn.textContent = 'Log Out';
            logoutBtn.style.background = 'rgba(245, 100, 124, 0.15)';
            logoutBtn.style.color = 'var(--red)';
            logoutBtn.onclick = logoutUser;
        } else {
            logoutBtn.textContent = 'Log In';
            logoutBtn.style.background = 'rgba(93, 232, 193, 0.15)';
            logoutBtn.style.color = 'var(--green)';
            logoutBtn.onclick = openAuthModal;
        }
    } catch (e) {
        logoutBtn.textContent = 'Log In';
        logoutBtn.onclick = openAuthModal;
    }
}

function openAuthModal() {
    const modal = document.getElementById('authModal');
    if (modal) {
        modal.style.display = 'flex';
        if (typeof switchAuthTab === 'function') switchAuthTab('login');
    }
}

function closeAuthModal() {
    const modal = document.getElementById('authModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

async function updateGreeting() {
    const now = new Date();
    const h = now.getHours();
    const dayName = now.toLocaleDateString('en', { weekday: 'long' }).toLowerCase();
    const dayOfWeek = now.getDay();

    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const dateFormatted = `${dayName} - ${dd}-${mm}-${yyyy}`;

    let greetingText = '';
    let subText = '';

    if (h >= 0 && h < 5) {
        greetingText = 'Working Late? 🌙';
        subText = "don't stay up too late, rest is important! 😴";
    } else if (h >= 5 && h < 12) {
        greetingText = 'Good Morning 👋';
        if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
            subText = 'enjoy holiday, make good use of free time';
        } else {
            subText = 'make today count and stay focused!';
        }
    } else if (h >= 12 && h < 17) {
        greetingText = 'Good Afternoon ☀️';
        if (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0) {
            subText = 'enjoy holiday, make good use of free time';
        } else {
            subText = 'keep up the great momentum!';
        }
    } else if (h >= 17 && h < 21) {
        greetingText = 'Good Evening 🌆';
        subText = 'unwind and reflect on your progress';
    } else {
        greetingText = 'Good Night 🌌';
        subText = 'time to wrap up and prepare for rest';
    }

    let userName = '';
    try {
        const { data } = await supabaseClient.auth.getSession();
        const user = data?.session?.user;
        if (user) {
            let name = user.user_metadata?.name || user.user_metadata?.full_name || (user.email ? user.email.split('@')[0] : '');
            if (name) {
                userName = name.charAt(0).toUpperCase() + name.slice(1);
            }
        }
    } catch (e) {}

    const greetingEl = document.getElementById('greeting');
    const dateEl = document.getElementById('greetingDate');
    const subEl = document.getElementById('greetingSub');

    if (greetingEl) greetingEl.textContent = greetingText;
    if (dateEl) {
        if (userName) {
            dateEl.textContent = `${userName} • ${dateFormatted}`;
        } else {
            dateEl.textContent = dateFormatted;
        }
    }
    if (subEl) subEl.textContent = subText;

    updateAuthButton();
}

// ============================================================
// DASHBOARD WIDGET ENGINE
// ============================================================
function renderDashboard() {
    const today = new Date();
    const todayStr = fmtDate(today);
    const zone = document.getElementById('dashWidgetZone');
    if (!zone) return;

    // FIX 1: Removed the "length === 0" reset. An empty dashboard is now perfectly allowed!
    if (!STATE.dashWidgets) STATE.dashWidgets = ['pending_tasks', 'todays_events', 'net_money', 'active_counters', 'redzone', 'schedule', 'classes', 'tasks'];
    if (!STATE.dashHiddenWidgets) STATE.dashHiddenWidgets = ['alarms', 'sleep', 'roadmap', 'specific_account', 'specific_counter', 'specific_note'];
    if (!STATE.dashConfig) STATE.dashConfig = { accountId: null, counterId: null, noteId: null };

    // FIX 2: Migrate old save data cleanly, preserve exact order, and permanently save it.
    let migrated = false;
    const defaultMini = ['pending_tasks', 'todays_events', 'net_money', 'active_counters'];
    [...defaultMini].reverse().forEach(w => {
        if (!STATE.dashWidgets.includes(w) && !STATE.dashHiddenWidgets.includes(w)) {
            STATE.dashWidgets.unshift(w);
            migrated = true;
        }
    });

    if (!STATE.dashWidgets.includes('sleep_full') && !STATE.dashHiddenWidgets.includes('sleep_full')) {
        STATE.dashWidgets.push('sleep_full');
        migrated = true;
    }

    if (migrated) save();

    let html = '';
    let halfBuffer = [];

    // Helper to group mini widgets side-by-side
    function flushHalf() {
        if (halfBuffer.length > 0) {
            html += `<div class="stats-grid" style="margin-bottom:12px;">${halfBuffer.join('')}</div>`;
            halfBuffer = [];
        }
    }

    STATE.dashWidgets.forEach(widget => {
        const isHalf = ['pending_tasks', 'todays_events', 'net_money', 'active_counters', 'alarms', 'sleep', 'roadmap', 'specific_account', 'specific_counter', 'specific_note'].includes(widget);
        let wHtml = '';

        try {
            switch (widget) {
                /* ------------------ MINI WIDGETS ------------------ */
                case 'pending_tasks': {
                    const activeTasks = STATE.tasks.filter(t => !t.completed).length;
                    wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('tasks')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">✅</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Pending Tasks</span></div><div class="stat-num">${activeTasks}</div></div>`;
                    break;
                }
                case 'todays_events': {
                    wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('planner')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">📅</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Today's Events</span></div><div class="stat-num">${STATE.plans.filter(p => isEventOnDate(p, todayStr)).length}</div></div>`;
                    break;
                }
                case 'net_money': {
                    const lentTotal = STATE.money.filter(m => m.type === 'lent' && !m.settled).reduce((s, m) => s + parseFloat(m.amount || 0), 0);
                    const owedTotal = STATE.money.filter(m => m.type === 'borrowed' && !m.settled).reduce((s, m) => s + parseFloat(m.amount || 0), 0);
                    const netMoney = lentTotal - owedTotal;
                    const netColor = netMoney >= 0 ? 'var(--green)' : 'var(--red)';
                    wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('money')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">💰</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Net Money</span></div><div class="stat-num" style="color:${netColor}">${netMoney >= 0 ? '+' : '-'}${Math.abs(netMoney).toFixed(0)}</div></div>`;
                    break;
                }
                case 'active_counters': {
                    wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('counter')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">🔢</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Active Counters</span></div><div class="stat-num">${STATE.counters.length}</div></div>`;
                    break;
                }
                case 'alarms': {
                    const activeAlarms = STATE.alarms.filter(a => a.enabled && a.time).sort((a, b) => a.time > b.time ? 1 : -1);
                    if (activeAlarms.length === 0) wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('alarms')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">⏰</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Next Alarm</span></div><div class="stat-num" style="font-size:20px; padding:4px 0;">Off</div></div>`;
                    else wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('alarms')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">⏰</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(activeAlarms[0].label || 'Next Alarm')}</span></div><div class="stat-num" style="font-size:22px; padding:2px 0;">${formatTime(activeAlarms[0].time)}</div></div>`;
                    break;
                }
                case 'sleep': {
                    if (STATE.sleepLogs.length === 0) wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('sleep')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">😴</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Last Night</span></div><div class="stat-num" style="font-size:20px; padding:4px 0;">No Data</div></div>`;
                    else {
                        const latest = [...STATE.sleepLogs].sort((a, b) => (a.date || '').localeCompare(b.date || '')).pop();
                        wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('sleep')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">😴</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Last Night</span></div><div class="stat-num" style="color:var(--accent2);">${(latest.durationMins / 60).toFixed(1)}h</div></div>`;
                    }
                    break;
                }
                case 'roadmap': {
                    if (STATE.roadmaps.length === 0) wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('roadmap')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">🗺️</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Active Roadmap</span></div><div class="stat-num" style="font-size:20px; padding:4px 0;">None</div></div>`;
                    else {
                        let bestR = STATE.roadmaps[0]; let bestPct = -1;
                        STATE.roadmaps.forEach(r => {
                            const steps = STATE.steps.filter(s => s.roadmapId === r.id);
                            const done = steps.filter(s => s.completed).length;
                            const pct = steps.length ? Math.round((done / steps.length) * 100) : 0;
                            if (pct > bestPct && pct < 100) { bestPct = pct; bestR = r; }
                        });
                        if (bestPct === -1) { bestR = STATE.roadmaps[0]; bestPct = STATE.steps.filter(s => s.roadmapId === bestR.id && s.completed).length / (STATE.steps.filter(s => s.roadmapId === bestR.id).length || 1) * 100; }
                        wHtml = `<div class="stat-card" style="cursor:pointer;" onclick="navTo('roadmap')"><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">🗺️</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(bestR.title)}</span></div><div class="stat-num" style="font-size:24px; padding:2px 0;">${bestPct.toFixed(0)}%</div></div>`;
                    }
                    break;
                }
                case 'specific_account': {
                    if (!STATE.dashConfig.accountId) wHtml = `<div class="stat-card"><div class="stat-icon">💳</div><select class="input" style="padding:4px; font-size:11px; margin-top:4px;" onchange="STATE.dashConfig.accountId = this.value; save(); renderDashboard();"><option value="">Select Account</option>${STATE.accounts.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}</select></div>`;
                    else {
                        const acc = STATE.accounts.find(a => a.id == STATE.dashConfig.accountId);
                        if (!acc) wHtml = `<div class="stat-card"><div class="stat-icon">💳</div><div class="stat-num" style="font-size:16px; padding:8px 0; color:var(--red);">Deleted</div><div class="stat-label" onclick="STATE.dashConfig.accountId = null; save(); renderDashboard();" style="cursor:pointer; text-decoration:underline;">Reset</div></div>`;
                        else {
                            const bal = typeof getAccountBalance === 'function' ? getAccountBalance(acc.id) : 0;
                            wHtml = `<div class="stat-card" style="position:relative; cursor:pointer;" onclick="navTo('expenses')"><span style="position:absolute; top:8px; right:8px; font-size:10px; opacity:0.5; cursor:pointer;" onclick="event.stopPropagation(); STATE.dashConfig.accountId = null; save(); renderDashboard();">⚙️</span><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px;">💳</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(acc.name)}</span></div><div class="stat-num" style="font-size:20px; padding:4px 0; color:${bal >= 0 ? 'var(--accent2)' : 'var(--red)'};">${bal.toFixed(0)}</div></div>`;
                        }
                    }
                    break;
                }
                case 'specific_counter': {
                    if (!STATE.dashConfig.counterId) wHtml = `<div class="stat-card"><div class="stat-icon">🔢</div><select class="input" style="padding:4px; font-size:11px; margin-top:4px;" onchange="STATE.dashConfig.counterId = this.value; save(); renderDashboard();"><option value="">Select Counter</option>${STATE.counters.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>`;
                    else {
                        const c = STATE.counters.find(x => x.id == STATE.dashConfig.counterId);
                        if (!c) wHtml = `<div class="stat-card"><div class="stat-icon">🔢</div><div class="stat-num" style="font-size:16px; padding:8px 0; color:var(--red);">Deleted</div><div class="stat-label" onclick="STATE.dashConfig.counterId = null; save(); renderDashboard();" style="cursor:pointer; text-decoration:underline;">Reset</div></div>`;
                        else {
                            wHtml = `<div class="stat-card" style="position:relative; cursor:pointer;" onclick="navTo('counter')"><span style="position:absolute; top:8px; right:8px; font-size:10px; opacity:0.5; cursor:pointer;" onclick="event.stopPropagation(); STATE.dashConfig.counterId = null; save(); renderDashboard();">⚙️</span><div style="display:flex; align-items:center; justify-content:flex-start; gap:6px; margin-bottom:4px;"><span style="font-size:16px; color:${c.color};">🔢</span><span style="font-size:11px; font-weight:700; color:var(--text2); text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.name)}</span></div><div class="stat-num" style="font-size:24px; padding:2px 0;">${c.value}</div><div style="display:flex; justify-content:center; gap:4px; margin-top:4px;"><button class="btn-secondary" style="padding:2px 8px; font-size:12px;" onclick="event.stopPropagation(); adjustCounter(${c.id},-1); setTimeout(renderDashboard, 50)">-</button><button class="btn-secondary" style="padding:2px 8px; font-size:12px;" onclick="event.stopPropagation(); adjustCounter(${c.id},1); setTimeout(renderDashboard, 50)">+</button></div></div>`;
                        }
                    }
                    break;
                }
                case 'specific_note': {
                    if (!STATE.dashConfig.noteId) wHtml = `<div class="stat-card"><div class="stat-icon">📝</div><select class="input" style="padding:4px; font-size:11px; margin-top:4px;" onchange="STATE.dashConfig.noteId = this.value; save(); renderDashboard();"><option value="">Select Note</option>${STATE.notes.map(n => `<option value="${n.id}">${n.title || 'Untitled'}</option>`).join('')}</select></div>`;
                    else {
                        const n = STATE.notes.find(x => x.id == STATE.dashConfig.noteId);
                        if (!n) wHtml = `<div class="stat-card"><div class="stat-icon">📝</div><div class="stat-num" style="font-size:16px; padding:8px 0; color:var(--red);">Deleted</div><div class="stat-label" onclick="STATE.dashConfig.noteId = null; save(); renderDashboard();" style="cursor:pointer; text-decoration:underline;">Reset</div></div>`;
                        else {
                            let rawText = n.body || '';
                            if (n.checklist && Array.isArray(n.checklist)) {
                                rawText = n.checklist.map(c => c.text).join('\n');
                            }
                            const preview = escapeHtml(rawText).substring(0, 40) + (rawText.length > 40 ? '...' : '');
                            wHtml = `<div class="stat-card" style="position:relative; text-align:left; display:flex; flex-direction:column; justify-content:space-between; cursor:pointer;" onclick="navTo('notes')"><span style="position:absolute; top:8px; right:8px; font-size:10px; opacity:0.5; cursor:pointer;" onclick="event.stopPropagation(); STATE.dashConfig.noteId = null; save(); renderDashboard();">⚙️</span><div style="font-size:11px; color:var(--text2); text-transform:uppercase; margin-bottom:4px; font-weight:700;">📝 ${escapeHtml(n.title || 'Note')}</div><div style="font-size:11px; line-height:1.4; color:var(--text); white-space:pre-wrap;">${preview}</div></div>`;
                        }
                    }
                    break;
                }

                /* ------------------ FULL WIDGETS ------------------ */
                case 'redzone': {
                    let uHtml = `<div class="card" style="margin-bottom:12px; cursor:pointer;" onclick="navTo('tasks')"><div class="section-header" style="margin-bottom:10px;"><div class="section-title" style="color:var(--red);">🚨 Urgent Deadlines</div></div>`;
                    const limitDate = new Date(); limitDate.setDate(limitDate.getDate() + 3);
                    let urgents = [];
                    STATE.tasks.filter(t => !t.completed && t.due).forEach(t => { if (new Date(t.due) <= limitDate) urgents.push({ type: 'Task', title: t.title, date: t.due }); });
                    STATE.plans.filter(p => !p.completed && p.date).forEach(p => { if (new Date(p.date) <= limitDate && new Date(p.date) >= today) urgents.push({ type: 'Event', title: p.title, date: p.date }); });
                    STATE.academic.forEach(a => { if (a.date && new Date(a.date) <= limitDate && new Date(a.date) >= today) urgents.push({ type: 'Academic', title: a.subject + ' ' + (a.type || ''), date: a.date }); });
                    urgents.sort((a, b) => new Date(a.date) - new Date(b.date));
                    if (urgents.length === 0) uHtml += `<div style="font-size:12px; color:var(--text3); text-align:center; padding:10px;">No urgent deadlines in the next 3 days.</div>`;
                    else uHtml += urgents.map(u => `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border); font-size:13px;"><div><b>[${u.type}]</b> ${u.title}</div><div style="color:var(--red); font-size:11px;">${fmtDisplay(u.date)}</div></div>`).join('');
                    uHtml += `</div>`;
                    wHtml = uHtml;
                    break;
                }
                case 'schedule': {
                    let sHtml = `<div class="card" style="margin-bottom:12px; cursor:pointer;" onclick="navTo('planner')"><div class="section-header" style="margin-bottom:10px;"><div class="section-title">📅 Today's Schedule</div></div>`;
                    const todayPlans = STATE.plans.filter(p => isEventOnDate(p, todayStr) && p.time).sort((a, b) => a.time > b.time ? 1 : -1);
                    if (todayPlans.length === 0) sHtml += `<div style="font-size:12px; color:var(--text3); text-align:center; padding:10px;">Clear schedule today.</div>`;
                    else sHtml += `<div class="today-list">` + todayPlans.map(p => `<div class="today-item"><div class="today-dot" style="background:${p.color || 'var(--accent)'}"></div><div class="today-time">${formatTime(p.time)}</div><div class="today-text ${p.completed ? 'done' : ''}">${p.title}</div></div>`).join('') + `</div>`;
                    sHtml += `</div>`;
                    wHtml = sHtml;
                    break;
                }
                case 'tasks': {
                    let tHtml = `<div class="card" style="margin-bottom:12px; cursor:pointer;" onclick="navTo('tasks')"><div class="section-header" style="margin-bottom:10px;"><div class="section-title">📋 Upcoming Tasks</div></div>`;
                    const upcoming = STATE.tasks.filter(t => !t.completed).slice(0, 5);
                    if (upcoming.length === 0) tHtml += `<div style="font-size:12px; color:var(--text3); text-align:center; padding:10px;">All clear!</div>`;
                    else tHtml += upcoming.map(t => `<div class="task-item" style="margin-bottom:8px; cursor:default;"><div class="priority-dot p${t.priority}" style="margin-top:6px"></div><div class="task-body"><div class="task-title">${t.title}</div><div class="task-due">${t.category} ${t.due ? '· ' + fmtDisplay(t.due) : ''}</div></div></div>`).join('');
                    tHtml += `</div>`;
                    wHtml = tHtml;
                    break;
                }
                case 'classes': {
                    const currentHour = new Date().getHours();
                    const isAfter5PM = currentHour >= 17;
                    const targetDate = new Date();
                    if (isAfter5PM) { targetDate.setDate(targetDate.getDate() + 1); }
                    const dayOfWeek = targetDate.getDay();
                    const sectionTitleStr = isAfter5PM ? "🎓 Tomorrow's Classes" : "🎓 Today's Classes";

                    let cHtml = `<div class="card" style="margin-bottom:12px; cursor:pointer;" onclick="navTo('attendance')"><div class="section-header" style="margin-bottom:10px;"><div class="section-title">${sectionTitleStr}</div></div>`;
                    const targetClasses = STATE.attendanceRoutines.filter(r => parseInt(r.dayOfWeek) === dayOfWeek).sort((a, b) => (a.startTime || a.time) > (b.startTime || b.time) ? 1 : -1);
                    if (targetClasses.length === 0) cHtml += `<div style="font-size:12px; color:var(--text3); text-align:center; padding:10px;">${isAfter5PM ? 'No classes scheduled for tomorrow.' : 'No classes scheduled today.'}</div>`;
                    else cHtml += targetClasses.map(c => {
                        const stats = typeof calculateAttendanceStats === 'function' ? calculateAttendanceStats(c.id) : { pct: 0, attended: 0, missed: 0 };
                        const classTime = (c.startTime && c.endTime && c.startTime !== c.endTime)
                            ? `${formatTime(c.startTime)} - ${formatTime(c.endTime)}`
                            : (c.startTime || c.endTime || c.time ? formatTime(c.startTime || c.endTime || c.time) : 'N/A');
                        return `<div style="padding:10px; background:var(--surface2); border-radius:8px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;"><div><div style="font-weight:700; font-size:14px;">${c.subject}</div><div style="font-size:11px; color:var(--text2);">Room: ${c.room || 'N/A'} | ${classTime}</div></div><div style="font-size:16px; font-weight:800; color:${stats.pct >= 75 ? 'var(--green)' : 'var(--red)'}">${stats.pct.toFixed(0)}%</div></div>`;
                    }).join('');
                    cHtml += `</div>`;
                    wHtml = cHtml;
                    break;
                }
                case 'sleep_full': {
                    const sorted = [...STATE.sleepLogs].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
                    const last7 = sorted.slice(-7).map(e => ({
                        ...e,
                        hours: (e.durationMins || 0) / 60
                    }));

                    const avgHours = last7.length ? (last7.reduce((s, e) => s + e.hours, 0) / last7.length).toFixed(1) : '—';
                    const latest = sorted[sorted.length - 1];

                    const bedtimes = last7.map(e => e.bedtime).filter(Boolean);
                    const waketimes = last7.map(e => e.wake).filter(Boolean);
                    const avgBed = typeof getAvgTime === 'function' ? getAvgTime(bedtimes) : '—';
                    const avgWake = typeof getAvgTime === 'function' ? getAvgTime(waketimes) : '—';

                    let sFullHtml = `<div class="card" style="margin-bottom:12px; cursor:pointer;" onclick="navTo('sleep')">`;
                    sFullHtml += `<div class="section-header" style="margin-bottom:12px;"><div class="section-title" style="display:flex; align-items:center; gap:8px;"><span>😴</span> Sleep Tracker Overview</div><span style="font-size:12px; color:var(--accent); font-weight:700;">View Diary →</span></div>`;
                    sFullHtml += `<div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">`;

                    sFullHtml += `
                        <div style="background:var(--surface2); padding:12px; border-radius:12px; border:1px solid var(--border);">
                            <div style="font-size:10px; color:var(--text3); text-transform:uppercase; font-weight:700;">Last Night Sleep</div>
                            <div style="font-family:'Syne',sans-serif; font-size:22px; font-weight:800; color:var(--text); margin-top:2px;">${latest ? (latest.durationMins / 60).toFixed(1) + 'h' : '—'}</div>
                        </div>

                        <div style="background:var(--surface2); padding:12px; border-radius:12px; border:1px solid var(--border);">
                            <div style="font-size:10px; color:var(--text3); text-transform:uppercase; font-weight:700;">Average Sleep</div>
                            <div style="font-family:'Syne',sans-serif; font-size:22px; font-weight:800; color:var(--accent2); margin-top:2px;">${avgHours}${avgHours !== '—' ? 'h' : ''}</div>
                        </div>

                        <div style="background:var(--surface2); padding:12px; border-radius:12px; border:1px solid var(--border);">
                            <div style="font-size:10px; color:var(--text3); text-transform:uppercase; font-weight:700;">Average Bedtime</div>
                            <div style="font-size:14px; font-weight:800; color:var(--text); margin-top:4px;">🛏 ${avgBed}</div>
                        </div>

                        <div style="background:var(--surface2); padding:12px; border-radius:12px; border:1px solid var(--border);">
                            <div style="font-size:10px; color:var(--text3); text-transform:uppercase; font-weight:700;">Average Wakeup Time</div>
                            <div style="font-size:14px; font-weight:800; color:var(--text); margin-top:4px;">⏰ ${avgWake}</div>
                        </div>
                    `;

                    sFullHtml += `</div></div>`;
                    wHtml = sFullHtml;
                    break;
                }
            }
        } catch (e) {
            console.error("Widget crashed:", widget, e);
        }

        if (isHalf) {
            halfBuffer.push(wHtml);
        } else {
            flushHalf();
            html += wHtml;
        }
    });

    flushHalf();

    // FIX 3: Show a friendly message if the dashboard is intentionally empty!
    if (html === '') {
        html = '<div class="empty-state"><div class="empty-icon">✨</div><p>Your dashboard is clear.<br>Add widgets from Settings to customize this space.</p></div>';
    }

    zone.innerHTML = html;
}
// ============================================================
// DASHBOARD SETTINGS MENU GENERATOR
// ============================================================
function renderDashSettings() {
    const el = document.getElementById('dashSettingsList');
    if (!el) return;

    if (!STATE.dashWidgets) STATE.dashWidgets = ['pending_tasks', 'todays_events', 'net_money', 'active_counters', 'redzone', 'schedule', 'classes', 'tasks', 'sleep_full'];
    if (!STATE.dashHiddenWidgets) STATE.dashHiddenWidgets = ['alarms', 'sleep', 'roadmap', 'specific_account', 'specific_counter', 'specific_note'];

    if (!STATE.dashWidgets.includes('sleep_full') && !STATE.dashHiddenWidgets.includes('sleep_full')) {
        STATE.dashWidgets.push('sleep_full');
        save();
    }

    let html = '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--accent); margin-bottom:10px;">Active on Home Screen</div>';
    //... the rest of the function remains the same
    STATE.dashWidgets.forEach((key, index) => {
        const mod = WIDGET_DICT[key];
        if (!mod) return;

        html += `
        <div style="display:flex; align-items:center; justify-content:space-between; background:var(--surface2); padding:10px 14px; margin-bottom:8px; border-radius:10px; border:1px solid var(--border);">
            <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-size:20px;">${mod.icon}</span>
                <span style="font-size:14px; font-weight:600;">${mod.label}</span>
            </div>
            <div style="display:flex; gap:6px;">
                <button class="btn-secondary" style="padding:6px 10px; font-size:14px;" onclick="moveDashWidget(${index}, -1)" ${index === 0 ? 'disabled style="opacity:0.3"' : ''}>▲</button>
                <button class="btn-secondary" style="padding:6px 10px; font-size:14px;" onclick="moveDashWidget(${index}, 1)" ${index === STATE.dashWidgets.length - 1 ? 'disabled style="opacity:0.3"' : ''}>▼</button>
                <button class="btn-secondary" style="padding:6px 12px; font-size:12px; color:var(--red);" onclick="toggleDashWidget('${key}')">Hide</button>
            </div>
        </div>`;
    });

    if (STATE.dashHiddenWidgets.length > 0) {
        html += '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--text3); margin:20px 0 10px;">Available Widgets</div>';

        STATE.dashHiddenWidgets.forEach(key => {
            const mod = WIDGET_DICT[key];
            if (!mod) return;

            html += `
            <div style="display:flex; align-items:center; justify-content:space-between; background:var(--surface); opacity:0.6; padding:10px 14px; margin-bottom:8px; border-radius:10px; border:1px dashed var(--border);">
                <div style="display:flex; align-items:center; gap:12px;">
                    <span style="font-size:20px; filter:grayscale(1);">${mod.icon}</span>
                    <span style="font-size:14px; font-weight:600;">${mod.label}</span>
                </div>
                <button class="btn-secondary" style="padding:6px 16px; font-size:12px; color:var(--green); border-color:rgba(93,232,193,0.3);" onclick="toggleDashWidget('${key}')">+ Add</button>
            </div>`;
        });
    }

    el.innerHTML = html;
}

function moveDashWidget(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= STATE.dashWidgets.length) return;
    const temp = STATE.dashWidgets[index];
    STATE.dashWidgets[index] = STATE.dashWidgets[newIndex];
    STATE.dashWidgets[newIndex] = temp;
    save(); renderDashSettings(); renderDashboard();
}

function toggleDashWidget(key) {
    if (STATE.dashWidgets.includes(key)) {
        STATE.dashWidgets = STATE.dashWidgets.filter(k => k !== key);
        STATE.dashHiddenWidgets.push(key);
    } else {
        STATE.dashHiddenWidgets = STATE.dashHiddenWidgets.filter(k => k !== key);
        STATE.dashWidgets.push(key);
    }
    save(); renderDashSettings(); renderDashboard();
}

// ============================================================
// AUTH & THEME
// ============================================================
function switchAuthTab(tab) {
    const loginErr = document.getElementById('loginError');
    const regErr = document.getElementById('regError');
    if (loginErr) loginErr.innerText = '';
    if (regErr) regErr.innerText = '';

    const loginForm = document.getElementById('loginForm');
    const regForm = document.getElementById('registerForm');

    if (tab === 'login') {
        if (loginForm) loginForm.style.display = 'block';
        if (regForm) regForm.style.display = 'none';
    } else {
        if (loginForm) loginForm.style.display = 'none';
        if (regForm) regForm.style.display = 'block';
    }
}

async function handleAuth(event, endpoint) {
    event.preventDefault(); const isLogin = endpoint === 'login.php';
    const username = document.getElementById(isLogin ? 'loginUsername' : 'regUsername').value;
    const password = document.getElementById(isLogin ? 'loginPassword' : 'regPassword').value;
    const errorId = isLogin ? 'loginError' : 'regError';
    try {
        if (isLogin) { const { data, error } = await supabaseClient.auth.signInWithPassword({ email: username.includes('@') ? username : username + "@lifeeasy.local", password: password }); if (error) throw error; }
        else { const { data, error } = await supabaseClient.auth.signUp({ email: username.includes('@') ? username : username + "@lifeeasy.local", password: password }); if (error) throw error; toast('Account created! Please log in.'); switchAuthTab('login'); return; }
        document.getElementById('authModal').style.display = 'none'; document.getElementById('loginPassword').value = ''; document.getElementById('regPassword').value = ''; load();
    } catch (err) { document.getElementById(errorId).innerText = err.message || 'Authentication failed.'; }
}

async function logoutUser() {
    window.isLoggingOut = true;
    localStorage.removeItem('proflow_state');
    try { localStorage.clear(); } catch(e) {}
    STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
    STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
    STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
    STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
    STATE.vaultFolders = []; STATE.vaultFiles = [];
    renderAll();
    if (typeof updateAuthButton === 'function') updateAuthButton();
    if (typeof updateGreeting === 'function') updateGreeting();
    const authM = document.getElementById('authModal');
    if (authM) authM.style.display = 'none';

    try {
        await supabaseClient.auth.signOut();
    } catch (e) {
        console.error('Logout error', e);
    } finally {
        window.isLoggingOut = false;
        localStorage.removeItem('proflow_state');
        STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
        STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
        STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
        STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
        STATE.vaultFolders = []; STATE.vaultFiles = [];
        renderAll();
        if (typeof updateAuthButton === 'function') updateAuthButton();
        if (typeof updateGreeting === 'function') updateGreeting();
        toast('Logged out successfully 👋');
    }
}

function toggleTheme(theme) {
    const root = document.documentElement; if (theme === 'auto') { localStorage.removeItem('theme'); root.setAttribute('data-theme', 'light'); } else { localStorage.setItem('theme', theme); root.setAttribute('data-theme', theme); }
    root.style.display = 'none'; root.offsetHeight; root.style.display = '';
}

function initTheme() { const t = localStorage.getItem('theme') || 'light'; document.documentElement.setAttribute('data-theme', t); const sel = document.getElementById('themeSelect'); if (sel) sel.value = t; }

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => { if (!localStorage.getItem('theme')) document.documentElement.setAttribute('data-theme', 'light'); });


// ============================================================
// PERSONAL VAULT & FILE PREVIEW ENGINE
// ============================================================
let activeMovingFileId = null;
let currentVaultFolderId = null;

if (!STATE.vaultFolders) STATE.vaultFolders = [];
if (!STATE.vaultFiles) STATE.vaultFiles = [];

async function loadVault() {
    try {
        const [rFolders, rFiles] = await Promise.all([
            supabaseClient.from('vault_folders').select('*'),
            supabaseClient.from('vault').select('*')
        ]);

        if (rFolders.data) STATE.vaultFolders = rFolders.data.map(f => ({ ...f, id: Number(f.id) }));
        if (rFiles.data) STATE.vaultFiles = rFiles.data.map(f => ({
            ...f,
            id: Number(f.id),
            filename: f.filename || f.name || 'File',
            filepath: f.filepath || f.url || '',
            folder_id: f.folder_id ? Number(f.folder_id) : null
        }));

        save();
        renderVault();
    } catch (e) {
        console.warn('Vault load fallback:', e);
        renderVault();
    }
}

function renderVault() {
    const foldersContainer = document.getElementById('vaultFolders');
    const filesContainer = document.getElementById('vaultFiles');
    const breadcrumb = document.getElementById('vaultBreadcrumb');
    if (!filesContainer || !foldersContainer) return;

    // 1. Breadcrumbs Path
    let crumbs = [{ id: null, name: '🏠 Root Directory' }];
    let currId = currentVaultFolderId;
    let pathList = [];
    while (currId) {
        const f = (STATE.vaultFolders || []).find(x => x.id == currId);
        if (f) {
            pathList.unshift(f);
            currId = f.parent_id;
        } else {
            break;
        }
    }
    crumbs = crumbs.concat(pathList);

    breadcrumb.innerHTML = crumbs.map((c, idx) => {
        const isLast = idx === crumbs.length - 1;
        if (isLast) {
            return `<span style="color:var(--text); font-weight:700;">${escapeHtml(c.name)}</span>`;
        }
        return `<span style="cursor:pointer; color:var(--accent);" onclick="navigateVaultFolder(${c.id})">${escapeHtml(c.name)}</span> <span style="color:var(--text3);">/</span> `;
    }).join('');

    // 2. Filter Subfolders
    const currentSubfolders = (STATE.vaultFolders || []).filter(f => {
        if (!currentVaultFolderId) return !f.parent_id || f.parent_id == 0;
        return f.parent_id == currentVaultFolderId;
    });

    if (currentSubfolders.length === 0) {
        foldersContainer.style.display = 'none';
        foldersContainer.innerHTML = '';
    } else {
        foldersContainer.style.display = 'grid';
        foldersContainer.innerHTML = currentSubfolders.map(f => {
            const count = (STATE.vaultFiles || []).filter(file => file.folder_id == f.id).length;
            const subCount = (STATE.vaultFolders || []).filter(sub => sub.parent_id == f.id).length;
            const subStr = subCount > 0 ? ` · ${subCount} folder${subCount !== 1 ? 's' : ''}` : '';
            return `
            <div onclick="navigateVaultFolder(${f.id})" style="background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-sm); padding:14px; cursor:pointer; position:relative; transition:0.2s;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div style="font-size:24px;">📁</div>
                    <span onclick="deleteVaultFolder(event, ${f.id})" style="color:var(--red); font-size:14px; cursor:pointer; padding:2px;" title="Delete Folder">🗑️</span>
                </div>
                <div style="font-weight:700; font-size:14px; margin-top:8px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(f.name)}</div>
                <div style="font-size:11px; color:var(--text3); margin-top:4px;">${count} file${count !== 1 ? 's' : ''}${subStr}</div>
            </div>`;
        }).join('');
    }

    // 3. Filter Files
    const activeFiles = (STATE.vaultFiles || []).filter(f => {
        if (!currentVaultFolderId) return !f.folder_id;
        return f.folder_id == currentVaultFolderId;
    });

    if (activeFiles.length === 0) {
        filesContainer.innerHTML = `<div class="empty-state" style="padding:20px 0;"><p style="font-size:13px; color:var(--text3);">No files in this location.</p></div>`;
        return;
    }

    // 4. Render Files
    filesContainer.innerHTML = activeFiles.map(f => {
        const ext = f.filename.split('.').pop().toLowerCase();
        let icon = '📄';
        if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext)) icon = '🖼️';
        else if (ext === 'pdf') icon = '📕';
        else if (['ppt', 'pptx'].includes(ext)) icon = '📊';
        else if (['js', 'css', 'html', 'c', 'cpp', 'py', 'java', 'json', 'sql', 'ts'].includes(ext)) icon = '💻';
        else if (ext === 'txt' || ext === 'md') icon = '📝';

        return `
        <div class="card-sm" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; background:var(--surface);">
            <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0; cursor:pointer;" onclick="previewVaultFile('${escapeHtml(f.filename)}', '${f.filepath}')">
                <div style="font-size:22px;">${icon}</div>
                <div style="flex:1; min-width:0;">
                    <div style="font-size:13px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(f.filename)}</div>
                    <div style="font-size:10px; color:var(--text3); margin-top:2px;">${new Date(f.upload_date || Date.now()).toLocaleDateString()}</div>
                </div>
            </div>
            <div style="display:flex; gap:8px; align-items:center;">
                <button onclick="previewVaultFile('${escapeHtml(f.filename)}', '${f.filepath}')" class="btn-secondary" style="padding:4px 8px; font-size:11px; color:var(--accent2);">View</button>
                <button onclick="triggerVaultDownload('${escapeHtml(f.filename)}', '${f.filepath}')" class="btn-secondary" style="padding:4px 8px; font-size:11px;" title="Download File">⬇</button>
                <button onclick="openMoveModal(${f.id})" class="btn-secondary" style="padding:4px 8px; font-size:11px;" title="Move File">📂</button>
                <button onclick="deleteVaultFile(${f.id}, '${f.filepath}')" style="background:none; border:none; color:var(--red); font-size:15px; cursor:pointer; padding:4px;">🗑</button>
            </div>
        </div>`;
    }).join('');
}

function navigateVaultFolder(folderId) {
    currentVaultFolderId = folderId;
    renderVault();
}

function openCreateFolderModal() {
    document.getElementById('vaultFolderName').value = '';
    document.getElementById('vaultFolderModal').classList.add('open');
}

async function saveVaultFolder() {
    const name = document.getElementById('vaultFolderName').value.trim();
    if (!name) return toast('Please enter a folder name');

    const tempId = Date.now();
    const folderPayload = {
        name,
        parent_id: currentVaultFolderId || null
    };

    try {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const userId = sessionData?.session?.user?.id || null;
        if (userId) folderPayload.user_id = userId;

        const { data, error } = await supabaseClient.from('vault_folders').insert([folderPayload]).select();
        if (error) throw error;

        if (data && data[0]) {
            STATE.vaultFolders.push(data[0]);
        } else {
            folderPayload.id = tempId;
            STATE.vaultFolders.push(folderPayload);
        }
        save();
        renderVault();
        closeModal('vaultFolderModal');
        toast('Folder created! 📁');
    } catch (err) {
        console.warn('Supabase folder creation fallback, saving locally:', err);
        folderPayload.id = tempId;
        STATE.vaultFolders.push(folderPayload);
        save();
        renderVault();
        closeModal('vaultFolderModal');
        toast('Folder created! 📁');
    }
}

async function deleteVaultFolder(e, folderId) {
    e.stopPropagation();
    if (!confirm('Delete this folder? Subfolders and files inside will be moved to Parent/Root.')) return;

    try {
        const folderToDelete = (STATE.vaultFolders || []).find(f => f.id == folderId);
        const parentId = folderToDelete ? folderToDelete.parent_id : null;

        await supabaseClient.from('vault').update({ folder_id: parentId }).eq('folder_id', folderId);
        await supabaseClient.from('vault_folders').update({ parent_id: parentId }).eq('parent_id', folderId);
        await supabaseClient.from('vault_folders').delete().eq('id', folderId);

        STATE.vaultFiles.forEach(f => { if (f.folder_id == folderId) f.folder_id = parentId; });
        STATE.vaultFolders.forEach(sub => { if (sub.parent_id == folderId) sub.parent_id = parentId; });
        STATE.vaultFolders = STATE.vaultFolders.filter(f => f.id !== folderId);

        save();
        renderVault();
        toast('Folder deleted 🗑️');
    } catch (err) {
        console.error(err);
        toast('Failed to delete folder.');
    }
}

function openMoveModal(fileId) {
    activeMovingFileId = fileId;
    const select = document.getElementById('vaultMoveFolderSelect');
    select.innerHTML = '<option value="">🏠 Root (No Folder)</option>' +
        (STATE.vaultFolders || []).map(f => `<option value="${f.id}">📁 ${escapeHtml(f.name)}</option>`).join('');

    const file = STATE.vaultFiles.find(f => f.id == fileId);
    if (file && file.folder_id) select.value = file.folder_id;

    document.getElementById('vaultMoveModal').classList.add('open');
}

async function confirmMoveVaultFile() {
    if (!activeMovingFileId) return;
    const targetFolder = document.getElementById('vaultMoveFolderSelect').value || null;

    try {
        const { error } = await supabaseClient.from('vault').update({ folder_id: targetFolder }).eq('id', activeMovingFileId);
        if (error) throw error;

        const file = STATE.vaultFiles.find(f => f.id == activeMovingFileId);
        if (file) file.folder_id = targetFolder;

        save();
        renderVault();
        closeModal('vaultMoveModal');
        toast('File moved! 📂');
    } catch (err) {
        console.error(err);
        toast('Failed to move file.');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const folderInput = document.getElementById('folderInput');
    if (!dropZone) return;
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.style.borderColor = 'var(--green)'; });
    dropZone.addEventListener('dragleave', () => dropZone.style.borderColor = 'var(--accent)');
    dropZone.addEventListener('drop', async e => {
        e.preventDefault();
        dropZone.style.borderColor = 'var(--accent)';
        const files = await getAllFilesFromDataTransfer(e.dataTransfer);
        if (files && files.length) uploadFile(files);
    });
    if (fileInput) fileInput.addEventListener('change', () => { if (fileInput.files.length) uploadFile(fileInput.files); });
    if (folderInput) folderInput.addEventListener('change', () => { if (folderInput.files.length) uploadFile(folderInput.files); });
});

async function getAllFilesFromDataTransfer(dataTransfer) {
    const files = [];
    if (!dataTransfer) return files;
    const items = dataTransfer.items;
    if (!items || !items.length) {
        return Array.from(dataTransfer.files || []);
    }

    async function traverseEntry(item, path = '') {
        return new Promise((resolve) => {
            if (item.isFile) {
                item.file(file => {
                    files.push(file);
                    resolve();
                });
            } else if (item.isDirectory) {
                const dirReader = item.createReader();
                dirReader.readEntries(async (entries) => {
                    for (let entry of entries) {
                        await traverseEntry(entry, path + item.name + '/');
                    }
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }

    const promises = [];
    for (let i = 0; i < items.length; i++) {
        const item = items[i].webkitGetAsEntry ? items[i].webkitGetAsEntry() : null;
        if (item) {
            promises.push(traverseEntry(item));
        } else if (items[i].kind === 'file') {
            const f = items[i].getAsFile();
            if (f) files.push(f);
        }
    }
    await Promise.all(promises);
    return files.length ? files : Array.from(dataTransfer.files || []);
}

function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function showVaultUploadProgress(fileName, fileIndex, totalFiles, percent, loadedBytes, totalBytes, statusMessage, isError = false) {
    const container = document.getElementById('vaultUploadProgressContainer');
    if (!container) return;

    container.style.display = 'block';

    const iconEl = document.getElementById('vaultUploadIcon');
    const nameEl = document.getElementById('vaultUploadFileName');
    const percentEl = document.getElementById('vaultUploadPercent');
    const barEl = document.getElementById('vaultUploadProgressBar');
    const statusEl = document.getElementById('vaultUploadStatusText');
    const countEl = document.getElementById('vaultUploadFileCount');

    if (nameEl) nameEl.textContent = fileName || 'Uploading file...';
    if (percentEl) percentEl.textContent = `${percent}%`;

    if (barEl) {
        barEl.style.width = `${percent}%`;
        if (isError) {
            barEl.style.background = 'var(--red)';
        } else if (percent === 100) {
            barEl.style.background = 'var(--green)';
        } else {
            barEl.style.background = 'linear-gradient(90deg, var(--accent), var(--accent2))';
        }
    }

    if (iconEl) {
        iconEl.textContent = isError ? '❌' : (percent === 100 ? '✅' : '⏳');
    }

    if (countEl) {
        countEl.textContent = totalFiles > 1 ? `File ${fileIndex} of ${totalFiles}` : (loadedBytes && totalBytes ? `${formatFileSize(loadedBytes)} / ${formatFileSize(totalBytes)}` : '1 file');
    }

    if (statusEl) {
        statusEl.textContent = statusMessage || (percent === 100 ? 'Saving file details...' : `Uploading (${percent}%)...`);
        statusEl.style.color = isError ? 'var(--red)' : 'var(--text3)';
    }
}

function hideVaultUploadProgress(delay = 1500) {
    setTimeout(() => {
        const container = document.getElementById('vaultUploadProgressContainer');
        if (container) {
            container.style.display = 'none';
            const barEl = document.getElementById('vaultUploadProgressBar');
            if (barEl) barEl.style.width = '0%';
        }
    }, delay);
}

async function uploadVaultFileWithProgress(file, generatedName, onProgress) {
    const { data: sessionData } = await supabaseClient.auth.getSession();
    const token = sessionData?.session?.access_token || supabaseAnonKey;
    const url = `${supabaseUrl}/storage/v1/object/vault/${encodeURIComponent(generatedName)}`;

    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('apikey', supabaseAnonKey);
        xhr.setRequestHeader('x-upsert', 'true');
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

        if (xhr.upload) {
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable && typeof onProgress === 'function') {
                    const percent = Math.round((e.loaded / e.total) * 100);
                    onProgress(percent, e.loaded, e.total);
                }
            };
        }

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    const res = JSON.parse(xhr.responseText);
                    resolve(res);
                } catch (e) {
                    resolve({ Key: generatedName });
                }
            } else {
                reject(new Error(`Storage Upload Failed (${xhr.status}): ${xhr.responseText}`));
            }
        };

        xhr.onerror = () => reject(new Error('Network error during file upload'));
        xhr.ontimeout = () => reject(new Error('Upload timed out'));

        xhr.send(file);
    });
}

async function uploadFile(files) {
    if (!files || !files.length) return;
    const dz = document.getElementById('dropZone');
    if (dz) dz.style.borderColor = 'var(--accent2)';

    const totalFiles = files.length;

    try {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const userId = sessionData?.session?.user?.id || null;

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileExt = file.name.split('.').pop();
            const generatedName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

            showVaultUploadProgress(
                file.name,
                i + 1,
                totalFiles,
                0,
                0,
                file.size,
                `Uploading ${file.name}...`
            );

            try {
                await uploadVaultFileWithProgress(file, generatedName, (percent, loaded, total) => {
                    showVaultUploadProgress(
                        file.name,
                        i + 1,
                        totalFiles,
                        percent,
                        loaded,
                        total,
                        `Uploading... (${percent}%)`
                    );
                });
            } catch (xhrErr) {
                console.warn('XHR Upload failed, falling back to SDK upload:', xhrErr);
                const { data: sData, error: sErr } = await supabaseClient.storage.from('vault').upload(generatedName, file);
                if (sErr) throw sErr;
            }

            showVaultUploadProgress(
                file.name,
                i + 1,
                totalFiles,
                100,
                file.size,
                file.size,
                'Saving to Vault database...'
            );

            const { data: urlObj } = supabaseClient.storage.from('vault').getPublicUrl(generatedName);

            const payload = {
                user_id: userId,
                filename: file.name,
                filepath: urlObj.publicUrl,
                folder_id: currentVaultFolderId || null
            };

            const { data: tData, error: tErr } = await supabaseClient.from('vault').insert([payload]).select();
            if (tErr) throw tErr;

            if (tData && tData[0]) STATE.vaultFiles.unshift(tData[0]);
        }

        save();
        if (dz) dz.style.borderColor = 'var(--accent)';
        showVaultUploadProgress(
            'Upload Complete!',
            totalFiles,
            totalFiles,
            100,
            0,
            0,
            `Successfully uploaded ${totalFiles} file${totalFiles > 1 ? 's' : ''}! 🎉`
        );
        toast('Uploaded & Saved to Vault! 🔒');
        renderVault();
        hideVaultUploadProgress(2000);
    } catch (err) {
        if (dz) dz.style.borderColor = 'var(--accent)';
        console.error('Upload Error:', err);
        showVaultUploadProgress(
            'Upload Failed',
            1,
            totalFiles,
            0,
            0,
            0,
            `Error: ${err.message || err}`,
            true
        );
        toast('Upload failed ❌');
        hideVaultUploadProgress(4000);
    }
}

async function deleteVaultFile(id, filepath) {
    if (!confirm('Delete this file?')) return;
    try {
        const pathParts = filepath.split('/storage/v1/object/public/vault/');
        if (pathParts.length > 1) {
            await supabaseClient.storage.from('vault').remove([pathParts[1]]);
        }
        await supabaseClient.from('vault').delete().eq('id', id);
        STATE.vaultFiles = (STATE.vaultFiles || []).filter(f => f.id !== id);
        save();
        renderVault();
        toast('File deleted 🗑️');
    } catch (err) {
        console.error(err);
        toast('Failed to delete file.');
    }
}

async function triggerVaultDownload(filename, url) {
    toast(`Preparing download for ${filename}... ⏳`);

    if (window.AndroidInterface && typeof window.AndroidInterface.downloadFile === 'function') {
        try {
            window.AndroidInterface.downloadFile(url, filename);
            return;
        } catch (e) {
            console.warn('Native downloadFile failed, using blob fallback:', e);
        }
    }

    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        const blob = await res.blob();

        if (window.AndroidInterface && typeof window.AndroidInterface.downloadBase64File === 'function') {
            const reader = new FileReader();
            reader.onloadend = () => {
                const base64data = reader.result;
                window.AndroidInterface.downloadBase64File(base64data, filename, blob.type || 'application/octet-stream');
            };
            reader.readAsDataURL(blob);
            return;
        }

        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename || 'downloaded_file';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
        toast(`Downloaded ${filename}! 📥`);
    } catch (e) {
        console.warn('Blob download failed, opening URL:', e);
        window.open(url, '_blank');
    }
}

async function previewVaultFile(filename, url) {
    const ext = filename.split('.').pop().toLowerCase();
    const titleEl = document.getElementById('vaultViewerTitle');
    const bodyEl = document.getElementById('vaultViewerBody');
    const downloadBtn = document.getElementById('vaultViewerDownloadBtn');

    if (titleEl) titleEl.textContent = filename;
    if (downloadBtn) {
        downloadBtn.onclick = (e) => {
            e.preventDefault();
            triggerVaultDownload(filename, url);
        };
    }

    const imageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'bmp', 'ico'];
    const videoExts = ['mp4', 'webm', 'mov', 'mkv', 'avi'];
    const audioExts = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'];
    const officeExts = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
    const codeExtensions = [
        'txt', 'js', 'css', 'html', 'json', 'c', 'cpp', 'h', 'hpp',
        'py', 'java', 'sql', 'md', 'xml', 'sh', 'bat', 'php', 'ts', 'jsx', 'tsx', 'csv'
    ];

    if (imageExts.includes(ext)) {
        bodyEl.innerHTML = `<img src="${url}" style="max-width:100%; max-height:100%; object-fit:contain; border-radius:8px;" alt="${escapeHtml(filename)}">`;
    } else if (videoExts.includes(ext)) {
        bodyEl.innerHTML = `<video src="${url}" controls autoplay style="max-width:100%; max-height:100%; border-radius:8px; outline:none;"></video>`;
    } else if (audioExts.includes(ext)) {
        bodyEl.innerHTML = `<div style="text-align:center; padding:30px; background:var(--surface); border-radius:16px; border:1px solid var(--border);"><div style="font-size:52px; margin-bottom:16px;">🎵</div><div style="font-weight:700; font-size:15px; margin-bottom:12px;">${escapeHtml(filename)}</div><audio src="${url}" controls autoplay style="width:100%; min-width:280px;"></audio></div>`;
    } else if (ext === 'pdf') {
        const gDocsUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
        bodyEl.innerHTML = `<iframe src="${gDocsUrl}" style="width:100%; height:100%; border:none; background:#fff;" title="${escapeHtml(filename)}"></iframe>`;
    } else if (officeExts.includes(ext)) {
        const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
        bodyEl.innerHTML = `<iframe src="${officeViewerUrl}" style="width:100%; height:100%; border:none; background:#fff;" title="${escapeHtml(filename)}"></iframe>`;
    } else if (codeExtensions.includes(ext)) {
        bodyEl.innerHTML = `<div style="color:var(--text2); font-size:13px;">Loading text content... ⏳</div>`;
        document.getElementById('vaultViewerModal').classList.add('open');

        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error('Could not read file.');
            const fileContent = await res.text();

            bodyEl.innerHTML = `
                <div style="width:100%; height:100%; overflow:auto; background:#181824; padding:20px; text-align:left;">
                    <pre style="margin:0; font-family:'Courier New', Consolas, monospace; font-size:13px; line-height:1.6; color:#5de8c1; white-space:pre; overflow-x:auto;"><code>${escapeHtml(fileContent)}</code></pre>
                </div>
            `;
        } catch (err) {
            bodyEl.innerHTML = `
                <div style="text-align:center; padding:20px;">
                    <p style="font-size:13px; color:var(--red); margin-bottom:12px;">Failed to load file text.</p>
                    <button onclick="triggerVaultDownload('${escapeHtml(filename)}', '${url}')" class="btn-primary" style="padding:8px 16px;">⬇ Download File</button>
                </div>`;
        }
        return;
    } else {
        bodyEl.innerHTML = `
            <div style="text-align:center; padding:20px;">
                <p style="font-size:14px; margin-bottom:12px;">No live preview for <strong>.${ext}</strong> files.</p>
                <button onclick="triggerVaultDownload('${escapeHtml(filename)}', '${url}')" class="btn-primary" style="padding:10px 20px;">⬇ Download File</button>
            </div>`;
    }

    document.getElementById('vaultViewerModal').classList.add('open');
}

// ============================================================
// DATE NAV, CALENDAR & PLANNER
// ============================================================
function goToDate() { const val = document.getElementById('goToDateInput').value; if (!val) return toast('Please select a date'); calCurrentDate = new Date(val + 'T00:00:00'); STATE.selectedDate = val; renderCalendar(); renderPlanner(); toast(`Jumped to ${fmtDisplay(val)}`); }
function goToToday() { const today = new Date(); const str = fmtDate(today); calCurrentDate = today; STATE.selectedDate = str; document.getElementById('goToDateInput').value = ''; renderCalendar(); renderPlanner(); toast('Jumped to today 📅'); }

let calCurrentDate = new Date();
function renderCalendar() {
    const grid = document.getElementById('calendarGrid'); const monthYear = document.getElementById('calendarMonthYear'); grid.innerHTML = '';
    const year = calCurrentDate.getFullYear(); const month = calCurrentDate.getMonth();
    monthYear.textContent = new Date(year, month).toLocaleDateString('en', { month: 'long', year: 'numeric' });
    const firstDay = new Date(year, month, 1).getDay(); const daysInMonth = new Date(year, month + 1, 0).getDate(); const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = firstDay - 1; i >= 0; i--) grid.appendChild(createCalDay(year, month - 1, prevMonthDays - i, true));
    for (let i = 1; i <= daysInMonth; i++) grid.appendChild(createCalDay(year, month, i, false));
    const totalCells = firstDay + daysInMonth; const remaining = (Math.ceil(totalCells / 7) * 7) - totalCells;
    for (let i = 1; i <= remaining; i++) grid.appendChild(createCalDay(year, month + 1, i, true));
}
function createCalDay(y, m, d, isOtherMonth) {
    const dateObj = new Date(y, m, d); const dateStr = fmtDate(dateObj);
    const el = document.createElement('div'); el.className = 'cal-day';
    if (isOtherMonth) el.classList.add('other-month'); if (dateStr === fmtDate(new Date())) el.classList.add('today'); if (dateStr === STATE.selectedDate) el.classList.add('selected');
    el.textContent = dateObj.getDate();
    if (STATE.plans.some(p => isEventOnDate(p, dateStr)) || STATE.academic.some(a => a.date === dateStr)) { const dot = document.createElement('div'); dot.className = 'cal-dot'; el.appendChild(dot); }
    el.onclick = () => { STATE.selectedDate = dateStr; calCurrentDate = new Date(y, m, d); document.getElementById('planDate').value = dateStr; renderCalendar(); renderPlanner(); };
    return el;
}
function prevMonth() { calCurrentDate.setMonth(calCurrentDate.getMonth() - 1); renderCalendar(); }
function nextMonth() { calCurrentDate.setMonth(calCurrentDate.getMonth() + 1); renderCalendar(); }

function isEventOnDate(plan, checkDateStr) {
    if (!plan.recurrence || plan.recurrence === 'none') return plan.date === checkDateStr;

    if (plan.excludedDates && Array.isArray(plan.excludedDates) && plan.excludedDates.includes(checkDateStr)) {
        return false;
    }

    const pDate = new Date(plan.date + 'T00:00:00');
    const cDate = new Date(checkDateStr + 'T00:00:00');
    if (cDate < pDate) return false;

    if (plan.recurrence === 'daily') return true;
    if (plan.recurrence === 'custom') {
        const dayIndex = cDate.getDay();
        return Array.isArray(plan.repeatDays) ? plan.repeatDays.includes(dayIndex) : true;
    }
    if (plan.recurrence === 'weekly') return pDate.getDay() === cDate.getDay();
    if (plan.recurrence === 'monthly') return pDate.getDate() === cDate.getDate();
    if (plan.recurrence === 'yearly') return pDate.getDate() === cDate.getDate() && pDate.getMonth() === cDate.getMonth();
    return false;
}

function toggleCustomDaysPicker() {
    const recSelect = document.getElementById('planRecurrence');
    const customDaysRow = document.getElementById('planCustomDaysRow');
    if (!recSelect || !customDaysRow) return;
    customDaysRow.style.display = (recSelect.value === 'custom') ? 'block' : 'none';
}

function getSelectedCustomDays() {
    const container = document.getElementById('planCustomDaysContainer');
    if (!container) return [1, 2, 3, 4, 5];
    const chips = container.querySelectorAll('.day-chip.active');
    const days = [];
    chips.forEach(c => {
        const val = parseInt(c.dataset.day, 10);
        if (!isNaN(val)) days.push(val);
    });
    return days;
}

function setSelectedCustomDays(daysArray = [1, 2, 3, 4, 5]) {
    const container = document.getElementById('planCustomDaysContainer');
    if (!container) return;
    const chips = container.querySelectorAll('.day-chip');
    chips.forEach(c => {
        const val = parseInt(c.dataset.day, 10);
        if (daysArray && daysArray.includes(val)) {
            c.classList.add('active');
        } else {
            c.classList.remove('active');
        }
    });
}

function toggleDayChip(btn) {
    if (!btn) return;
    btn.classList.toggle('active');
}

function openPlannerModal(id = null) {
    const titleEl = document.querySelector('#plannerModal .modal-title');
    const titleInput = document.getElementById('planTitle');
    const descInput = document.getElementById('planDesc');
    const dateInput = document.getElementById('planDate');
    const timeInput = document.getElementById('planTime');
    const endTimeInput = document.getElementById('planEndTime');
    const recSelect = document.getElementById('planRecurrence');
    const remOptEl = document.getElementById('planReminderOpt');

    let selCat = 'Personal';
    let selColor = COLORS[0];
    if (id) {
        const p = STATE.plans.find(x => x.id === id);
        if (p) {
            if (titleEl) titleEl.textContent = 'Edit Event';
            if (titleInput) titleInput.value = p.title || '';
            if (descInput) descInput.value = p.desc || '';
            if (dateInput) dateInput.value = p.date || STATE.selectedDate;
            if (timeInput) timeInput.value = p.time || '09:00';
            if (endTimeInput) endTimeInput.value = p.endTime || computeEndTimeFromDuration(p.time || '09:00', p.duration || '30m');
            selCat = p.category || 'Personal';
            selColor = p.color || COLORS[0];
            if (recSelect) recSelect.value = p.recurrence || 'none';
            toggleCustomDaysPicker();
            if (p.recurrence === 'custom') {
                setSelectedCustomDays(p.repeatDays || [0, 1, 2, 3, 4, 5, 6]);
            }
            setReminderUI('plan', p.reminder);
            document.getElementById('plannerModal').dataset.editId = p.id;
        }
    } else {
        if (titleEl) titleEl.textContent = 'Add Event';
        if (titleInput) titleInput.value = '';
        if (descInput) descInput.value = '';
        if (dateInput) dateInput.value = STATE.selectedDate;
        if (timeInput) timeInput.value = '09:00';
        if (endTimeInput) endTimeInput.value = '09:30';
        selCat = 'Personal';
        selColor = COLORS[0];
        if (recSelect) recSelect.value = 'none';
        toggleCustomDaysPicker();
        setSelectedCustomDays([1, 2, 3, 4, 5]);
        if (remOptEl) remOptEl.value = 'none';
        delete document.getElementById('plannerModal').dataset.editId;
    }

    renderCategoryOptions(selCat);
    renderColorPicker('planColorPicker', 'plan', selColor);
    document.getElementById('plannerModal').classList.add('open');
}

function savePlan() {
    const title = document.getElementById('planTitle').value.trim();
    if (!title) return toast('Please enter a title');

    const editId = document.getElementById('plannerModal').dataset.editId;
    const startTime = document.getElementById('planTime').value || '09:00';
    const endTime = document.getElementById('planEndTime')?.value || '09:30';
    const calcDuration = getDurationBetween(startTime, endTime);
    const recVal = document.getElementById('planRecurrence').value;
    const repeatDays = (recVal === 'custom') ? getSelectedCustomDays() : null;

    const planData = {
        title,
        desc: document.getElementById('planDesc').value,
        date: document.getElementById('planDate').value,
        time: startTime,
        endTime: endTime,
        color: selectedColors.plan || COLORS[0],
        category: document.getElementById('planCategory')?.value || 'Personal',
        duration: calcDuration,
        recurrence: recVal,
        repeatDays: repeatDays,
        reminder: persistReminderValue(document.getElementById('planReminderOpt')?.value || 'none', document.getElementById('planCustomPicker')?.value || '')
    };

    const remOpt = document.getElementById('planReminderOpt')?.value || 'none';
    const customVal = document.getElementById('planCustomPicker')?.value || '';
    const triggerAtMillis = calculateReminderTimestamp(remOpt, planData.date, planData.time, customVal);

    if (editId) {
        planData.id = parseInt(editId);
        const idx = STATE.plans.findIndex(x => x.id === planData.id);
        if (idx >= 0) {
            planData.completed = STATE.plans[idx].completed;
            planData.excludedDates = STATE.plans[idx].excludedDates || [];
            STATE.plans[idx] = planData;
        }
        scheduleItemNotification(`plan_${planData.id}`, "Event Reminder 📅", planData.title, triggerAtMillis);
        renderCalendar(); renderPlanner(); renderDashboard(); closeModal('plannerModal'); save(); toast('Event updated! ✏️');
        ofetch('update_plan.php', planData);
    } else {
        const tempId = Date.now();
        planData.id = tempId;
        planData.completed = false;
        planData.excludedDates = [];
        STATE.plans.push(planData);
        scheduleItemNotification(`plan_${tempId}`, "Event Reminder 📅", planData.title, triggerAtMillis);
        renderCalendar(); renderPlanner(); renderDashboard(); closeModal('plannerModal'); save(); toast('Event added 📅');
        ofetch('add_plan.php', planData, d => {
            const p = STATE.plans.find(x => x.id === tempId);
            if (p) { p.id = d.id; onIdRemapped('plan', tempId, d.id); }
            renderCalendar(); renderPlanner(); renderDashboard(); save();
        });
    }
}
function togglePlan(e, id) { if (e) e.stopPropagation(); const p = STATE.plans.find(x => x.id === id); if (!p) return; p.completed = !p.completed; renderPlanner(); renderDashboard(); save(); ofetch('update_plan.php', { id, completed: p.completed }); }

function deletePlan(e, id, targetDate = null) {
    if (e) e.stopPropagation();
    const plan = STATE.plans.find(x => x.id === id);
    if (!plan) return;

    const dateToDelete = targetDate || STATE.selectedDate || plan.date;

    if (!plan.recurrence || plan.recurrence === 'none') {
        if (!confirm('Are you sure you want to delete this event?')) return;
        STATE.plans = STATE.plans.filter(x => x.id !== id);
        scheduleItemNotification(`plan_${id}`, null, null, null);
        renderCalendar(); renderPlanner(); renderDashboard(); save(); toast('Event deleted 🗑️');
        ofetch('delete_plan.php', { id });
        return;
    }

    const modal = document.getElementById('deleteRecurrenceModal');
    const btnThis = document.getElementById('btnDelThisInstance');
    const btnAll = document.getElementById('btnDelAllInstances');

    if (!modal || !btnThis || !btnAll) {
        if (confirm('Delete all instances of this repeating event?')) {
            STATE.plans = STATE.plans.filter(x => x.id !== id);
            renderCalendar(); renderPlanner(); renderDashboard(); save(); toast('All instances deleted 🗑️');
            ofetch('delete_plan.php', { id });
        }
        return;
    }

    btnThis.onclick = () => {
        closeModal('deleteRecurrenceModal');
        plan.excludedDates = plan.excludedDates || [];
        if (!plan.excludedDates.includes(dateToDelete)) {
            plan.excludedDates.push(dateToDelete);
        }
        renderCalendar(); renderPlanner(); renderDashboard(); save();
        toast('This instance deleted 🗑️');
        ofetch('update_plan.php', { id: plan.id, excludedDates: plan.excludedDates });
    };

    btnAll.onclick = () => {
        closeModal('deleteRecurrenceModal');
        STATE.plans = STATE.plans.filter(x => x.id !== id);
        renderCalendar(); renderPlanner(); renderDashboard(); save();
        toast('All instances deleted 🗑️');
        ofetch('delete_plan.php', { id });
    };

    modal.classList.add('open');
}

// ============================================================
// PLANNER VIEW SWITCHER & WEEKLY PLANNER
// ============================================================
let weeklyBaseDate = new Date();
let weeklySwipeInit = false;

function setPlannerView(mode) {
    STATE.plannerView = mode;
    save();

    const btnMonthly = document.getElementById('btnPlannerMonthly');
    const btnWeekly = document.getElementById('btnPlannerWeekly');
    const monthlyView = document.getElementById('monthlyPlannerView');
    const weeklyView = document.getElementById('weeklyPlannerView');

    if (mode === 'weekly') {
        if (btnMonthly) btnMonthly.classList.remove('active');
        if (btnWeekly) btnWeekly.classList.add('active');
        if (monthlyView) monthlyView.style.setProperty('display', 'none', 'important');
        if (weeklyView) weeklyView.style.setProperty('display', 'block', 'important');
        if (!weeklyBaseDate) {
            weeklyBaseDate = new Date();
            STATE.selectedDate = fmtDate(weeklyBaseDate);
            calCurrentDate = new Date();
        }
        renderWeeklyPlanner();
    } else {
        if (btnWeekly) btnWeekly.classList.remove('active');
        if (btnMonthly) btnMonthly.classList.add('active');
        if (weeklyView) weeklyView.style.setProperty('display', 'none', 'important');
        if (monthlyView) monthlyView.style.setProperty('display', '', 'important');
        renderCalendar();
        renderMonthlyPlanner();
    }
}

function renderPlanner() {
    if (!STATE.plannerView) STATE.plannerView = 'monthly';
    const btnMonthly = document.getElementById('btnPlannerMonthly');
    const btnWeekly = document.getElementById('btnPlannerWeekly');
    const monthlyView = document.getElementById('monthlyPlannerView');
    const weeklyView = document.getElementById('weeklyPlannerView');

    if (STATE.plannerView === 'weekly') {
        if (btnMonthly) btnMonthly.classList.remove('active');
        if (btnWeekly) btnWeekly.classList.add('active');
        if (monthlyView) monthlyView.style.setProperty('display', 'none', 'important');
        if (weeklyView) weeklyView.style.setProperty('display', 'block', 'important');
        if (!weeklyBaseDate) weeklyBaseDate = new Date();
        renderWeeklyPlanner();
    } else {
        if (btnWeekly) btnWeekly.classList.remove('active');
        if (btnMonthly) btnMonthly.classList.add('active');
        if (weeklyView) weeklyView.style.setProperty('display', 'none', 'important');
        if (monthlyView) monthlyView.style.setProperty('display', '', 'important');
        renderCalendar();
        renderMonthlyPlanner();
    }
}

function getWeekDays(baseDate) {
    const d = new Date(baseDate);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const mon = new Date(d);
    mon.setDate(diff);
    mon.setHours(0, 0, 0, 0);

    const days = [];
    for (let i = 0; i < 7; i++) {
        const next = new Date(mon);
        next.setDate(mon.getDate() + i);
        days.push(next);
    }
    return days;
}

function prevWeek() {
    weeklyBaseDate.setDate(weeklyBaseDate.getDate() - 7);
    STATE.selectedDate = fmtDate(weeklyBaseDate);
    renderWeeklyPlanner();
}

function nextWeek() {
    weeklyBaseDate.setDate(weeklyBaseDate.getDate() + 7);
    STATE.selectedDate = fmtDate(weeklyBaseDate);
    renderWeeklyPlanner();
}

function goToTodayWeek() {
    weeklyBaseDate = new Date();
    STATE.selectedDate = fmtDate(weeklyBaseDate);
    calCurrentDate = new Date();
    renderWeeklyPlanner();
}

function initWeeklySwipeGesture() {
    if (weeklySwipeInit) return;
    const el = document.getElementById('weeklyDaysStrip');
    if (!el) return;
    weeklySwipeInit = true;

    let startX = 0, startY = 0;
    el.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
    }, { passive: true });

    el.addEventListener('touchend', (e) => {
        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const diffX = endX - startX;
        const diffY = endY - startY;

        if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
            if (diffX < 0) {
                nextWeek();
            } else {
                prevWeek();
            }
        }
    }, { passive: true });
}

function scrollToCurrentTimeSlot() {
    const selDateStr = STATE.selectedDate || fmtDate(new Date());
    const todayStr = fmtDate(new Date());
    if (selDateStr === todayStr) {
        const now = new Date();
        const currentMins = now.getHours() * 60 + now.getMinutes();
        const currentSeqMins = getSeqMins(currentMins);
        const HOUR_HEIGHT = 120;
        const currentY = (currentSeqMins / 60) * HOUR_HEIGHT;

        setTimeout(() => {
            const screenEl = document.getElementById('screen-planner');
            if (screenEl) {
                screenEl.scrollTop = Math.max(0, currentY - 150);
            }
        }, 60);
    }
}

function renderWeeklyPlanner() {
    initWeeklySwipeGesture();

    if (STATE.selectedDate) {
        const selObj = new Date(STATE.selectedDate + 'T00:00:00');
        if (!isNaN(selObj.getTime())) {
            const weekDays = getWeekDays(weeklyBaseDate);
            const inCurrentWeek = weekDays.some(d => fmtDate(d) === STATE.selectedDate);
            if (!inCurrentWeek) {
                weeklyBaseDate = selObj;
            }
        }
    }

    renderWeeklyStrip();
    renderWeeklyQuickChips();
    renderWeeklyTimeline();
    scrollToCurrentTimeSlot();
}

function renderWeeklyStrip() {
    const days = getWeekDays(weeklyBaseDate);
    const titleEl = document.getElementById('weeklyMonthYear');

    const m1 = days[0].toLocaleDateString('en', { month: 'short' });
    const m2 = days[6].toLocaleDateString('en', { month: 'short' });
    const y1 = days[0].getFullYear();
    const y2 = days[6].getFullYear();

    if (titleEl) {
        if (m1 === m2) {
            titleEl.textContent = `${days[0].toLocaleDateString('en', { month: 'long' })} ${y1}`;
        } else {
            titleEl.textContent = `${m1} - ${m2} ${y1 !== y2 ? y2 : y1}`;
        }
    }

    const strip = document.getElementById('weeklyDaysStrip');
    if (!strip) return;

    const todayStr = fmtDate(new Date());
    const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    strip.innerHTML = days.map((d, i) => {
        const dateStr = fmtDate(d);
        const isSelected = dateStr === STATE.selectedDate;
        const isToday = dateStr === todayStr;
        const hasEvents = STATE.plans.some(p => isEventOnDate(p, dateStr)) || STATE.academic.some(a => a.date === dateStr);

        return `
            <div class="weekly-day-col ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}" onclick="selectWeeklyDay('${dateStr}')">
                <div class="weekly-day-name">${dayNames[i]}</div>
                <div class="weekly-day-num">${d.getDate()}</div>
                ${hasEvents ? '<div class="weekly-day-dot"></div>' : '<div style="height:9px;"></div>'}
            </div>
        `;
    }).join('');
}

function selectWeeklyDay(dateStr) {
    STATE.selectedDate = dateStr;
    const dObj = new Date(dateStr + 'T00:00:00');
    if (!isNaN(dObj.getTime())) calCurrentDate = dObj;
    renderWeeklyPlanner();
}

function renderWeeklyQuickChips() {
    const container = document.getElementById('weeklyQuickChips');
    if (!container) return;

    const selDateStr = STATE.selectedDate;
    const dayPlans = STATE.plans.filter(p => isEventOnDate(p, selDateStr)).sort((a, b) => a.time > b.time ? 1 : -1);
    const dayAcad = STATE.academic.filter(a => a.date === selDateStr);

    if (dayPlans.length === 0 && dayAcad.length === 0) {
        container.innerHTML = `
            <div style="font-size: 13px; color: var(--text3); font-weight: 500; padding: 6px 4px;">
                (No events)
            </div>
        `;
        return;
    }

    let html = '';
    dayPlans.forEach(p => {
        const cat = p.category || 'Personal';
        const icon = getCategoryIcon(cat);
        html += `
            <div class="weekly-chip ${p.completed ? 'done' : ''}" style="border-color:${p.completed ? '#10b981' : (p.color || 'var(--accent)')};" onclick="openPlannerModal(${p.id})">
                <div class="weekly-chip-icon" style="background:${p.completed ? 'rgba(16,185,129,0.2)' : (p.color || 'var(--accent)') + '22'}; color:${p.completed ? '#10b981' : 'inherit'};">${p.completed ? '✔' : icon}</div>
                <span>${escapeHtml(p.title)}</span>
            </div>
        `;
    });

    dayAcad.forEach(a => {
        html += `
            <div class="weekly-chip" style="border-color:var(--accent3);" onclick="navTo('academic'); openAcademicModalById(${a.id})">
                <div class="weekly-chip-icon" style="background:var(--accent3)22;">🎓</div>
                <span>${escapeHtml(a.subject)}</span>
            </div>
        `;
    });

    container.innerHTML = html;
}

function getCategoryIcon(cat) {
    switch (cat) {
        case 'Work': return '💼';
        case 'Personal': return '📅';
        case 'Academic': return '🎓';
        case 'Wellness': return '🧘';
        case 'Calendar': return '🗓️';
        case 'Meal': return '🍔';
        case 'Reminder': return '⏰';
        default: return '🏷️';
    }
}

document.addEventListener('click', (e) => {
    const dd = document.getElementById('catDropdown');
    if (dd && !dd.contains(e.target)) {
        const menu = document.getElementById('catDropdownMenu');
        if (menu) menu.style.display = 'none';
    }
});

function toggleCategoryDropdown(e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('catDropdownMenu');
    if (!menu) return;
    const isOpen = menu.style.display !== 'none';
    menu.style.display = isOpen ? 'none' : 'flex';
}

function selectCategory(catName) {
    const hiddenInput = document.getElementById('planCategory');
    const triggerText = document.getElementById('catTriggerText');
    if (hiddenInput) hiddenInput.value = catName;
    if (triggerText) {
        const icon = getCategoryIcon(catName);
        triggerText.textContent = `${icon} ${catName}`;
    }
    const menu = document.getElementById('catDropdownMenu');
    if (menu) menu.style.display = 'none';
    renderCategoryOptions(catName);
}

function renderCategoryOptions(selectedVal = 'Personal') {
    const hiddenInput = document.getElementById('planCategory');
    const triggerText = document.getElementById('catTriggerText');
    const menuEl = document.getElementById('catDropdownMenu');

    if (!STATE.eventCategories || !Array.isArray(STATE.eventCategories)) {
        STATE.eventCategories = ['Personal', 'Work', 'Academic'];
    }

    if (selectedVal && !STATE.eventCategories.includes(selectedVal) && selectedVal !== '__ADD_NEW__') {
        STATE.eventCategories.push(selectedVal);
    }

    const defaultCats = ['Personal', 'Work', 'Academic'];
    const currentCat = (selectedVal && STATE.eventCategories.includes(selectedVal)) ? selectedVal : (STATE.eventCategories[0] || 'Personal');

    if (hiddenInput) hiddenInput.value = currentCat;
    if (triggerText) {
        const icon = getCategoryIcon(currentCat);
        triggerText.textContent = `${icon} ${currentCat}`;
    }

    if (menuEl) {
        let html = '';
        STATE.eventCategories.forEach(cat => {
            const icon = getCategoryIcon(cat);
            const isDefault = defaultCats.includes(cat);
            const isActive = cat === currentCat;
            html += `
                <div class="cat-menu-item ${isActive ? 'active' : ''}" onclick="selectCategory('${escapeHtml(cat)}')">
                    <span>${icon} ${escapeHtml(cat)}</span>
                    ${!isDefault ? `<button type="button" class="cat-del-btn" onclick="event.stopPropagation(); deleteCategory('${escapeHtml(cat)}')" title="Delete Category">🗑</button>` : ''}
                </div>
            `;
        });
        html += `
            <div class="cat-menu-item add-btn-item" onclick="event.stopPropagation(); addNewCategoryPrompt()">
                <span>➕ Add Category...</span>
            </div>
        `;
        menuEl.innerHTML = html;
    }
}

function addNewCategoryPrompt() {
    const menu = document.getElementById('catDropdownMenu');
    if (menu) menu.style.display = 'none';
    const name = prompt('Enter new category name:');
    if (!name || !name.trim()) return;
    const cleanName = name.trim();
    if (!STATE.eventCategories.includes(cleanName)) {
        STATE.eventCategories.push(cleanName);
        save();
        toast(`Category "${cleanName}" added! ✨`);
    } else {
        toast(`Category "${cleanName}" already exists.`);
    }
    selectCategory(cleanName);
}

function deleteCategory(catName) {
    if (['Personal', 'Work', 'Academic'].includes(catName)) {
        toast('Default categories (Personal, Work, Academic) cannot be deleted.');
        return;
    }
    if (!confirm(`Delete category "${catName}"?`)) return;

    STATE.eventCategories = STATE.eventCategories.filter(c => c !== catName);
    save();
    toast(`Category "${catName}" deleted. 🗑`);

    const hiddenInput = document.getElementById('planCategory');
    const currentVal = hiddenInput ? hiddenInput.value : 'Personal';
    const nextCat = (currentVal === catName) ? 'Personal' : currentVal;
    selectCategory(nextCat);
}

function getEventCardStyle(plan) {
    const c = plan.color || '#7c6ef5';
    return {
        bg: `${c}1e`,
        border: c,
        text: 'var(--text)',
        tagBg: `${c}33`,
        tagText: c
    };
}

function getDurationBetween(startTimeStr, endTimeStr) {
    if (!startTimeStr || !endTimeStr) return '30m';
    const [sh, sm] = startTimeStr.split(':').map(Number);
    const [eh, em] = endTimeStr.split(':').map(Number);
    let startMins = (sh || 0) * 60 + (sm || 0);
    let endMins = (eh || 0) * 60 + (em || 0);
    if (endMins < startMins) {
        endMins += 24 * 60;
    }
    const diff = endMins - startMins;
    if (diff <= 0) return '0m';
    if (diff < 60) return `${diff}m`;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function computeEndTimeFromDuration(timeStr, durationStr) {
    if (!timeStr || typeof timeStr !== 'string') return '09:30';
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10) || 9;
    let m = parseInt(mStr, 10) || 0;
    let addMins = 30;
    if (durationStr && typeof durationStr === 'string') {
        if (durationStr === '15m') addMins = 15;
        else if (durationStr === '30m') addMins = 30;
        else if (durationStr === '45m') addMins = 45;
        else if (durationStr === '60m') addMins = 60;
        else if (durationStr === '75m') addMins = 75;
        else if (durationStr === '90m') addMins = 90;
        else if (durationStr === '120m') addMins = 120;
    }
    let total = h * 60 + m + addMins;
    let endH = Math.floor(total / 60) % 24;
    let endM = total % 60;
    return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

function formatTimeRange(timeStr, durationStr, endTimeStr) {
    if (!timeStr || typeof timeStr !== 'string') return '';
    const startFormatted = formatTime(timeStr);
    if (endTimeStr && typeof endTimeStr === 'string') {
        return `${startFormatted} - ${formatTime(endTimeStr)}`;
    }
    if (!timeStr.includes(':')) return startFormatted;
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10) || 0;
    let m = parseInt(mStr, 10) || 0;

    let addMins = 30;
    if (durationStr && typeof durationStr === 'string') {
        if (durationStr === '15m') addMins = 15;
        else if (durationStr === '30m') addMins = 30;
        else if (durationStr === '45m') addMins = 45;
        else if (durationStr === '60m') addMins = 60;
        else if (durationStr === '75m') addMins = 75;
        else if (durationStr === '90m') addMins = 90;
        else if (durationStr === '120m') addMins = 120;
        else if (durationStr === 'All Day') return 'All Day';
    }

    let endTotal = h * 60 + m + addMins;
    let endH = Math.floor(endTotal / 60) % 24;
    let endM = endTotal % 60;
    const endStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    const endFormatted = formatTime(endStr);

    return `${startFormatted} - ${endFormatted}`;
}

function parseTimeToMins(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return 9 * 60;
    const parts = timeStr.split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    return h * 60 + m;
}

function parseDurationMins(durationStr, startMins, endTimeStr) {
    if (endTimeStr && typeof endTimeStr === 'string') {
        let endMins = parseTimeToMins(endTimeStr);
        if (endMins <= startMins) endMins += 24 * 60;
        return Math.max(endMins - startMins, 15);
    }
    if (!durationStr || typeof durationStr !== 'string') return 30;
    if (durationStr === 'All Day') return 24 * 60;
    if (durationStr === '15m') return 15;
    if (durationStr === '30m') return 30;
    if (durationStr === '45m') return 45;
    if (durationStr === '60m') return 60;
    if (durationStr === '75m') return 75;
    if (durationStr === '90m') return 90;
    if (durationStr === '120m') return 120;
    const match = durationStr.match(/(\d+)/);
    if (match) return parseInt(match[1], 10) || 30;
    return 30;
}

function getSeqMins(minsFromMidnight) {
    if (minsFromMidnight >= 360) {
        return minsFromMidnight - 360;
    } else {
        return minsFromMidnight + (24 * 60 - 360);
    }
}

function renderWeeklyTimeline() {
    const timelineEl = document.getElementById('weeklyTimeline');
    if (!timelineEl) return;

    const selDateStr = STATE.selectedDate || fmtDate(new Date());
    const dayPlans = (STATE.plans || []).filter(p => isEventOnDate(p, selDateStr));
    const dayAcad = (STATE.academic || []).filter(a => a.date === selDateStr);

    const HOUR_HEIGHT = 120;

    function calcYPosition(seqMins) {
        return (seqMins / 60) * HOUR_HEIGHT;
    }

    const allItems = [];

    dayPlans.forEach(p => {
        const startMins = parseTimeToMins(p.time || '09:00');
        const durMins = parseDurationMins(p.duration, startMins, p.endTime);
        const startSeqMins = getSeqMins(startMins);
        const endSeqMins = startSeqMins + durMins;

        allItems.push({
            ...p,
            isAcad: false,
            startMins,
            durMins,
            startSeqMins,
            endSeqMins,
            colIndex: 0,
            totalCols: 1,
            leftPct: 0,
            widthPct: 100
        });
    });

    dayAcad.forEach(a => {
        const startMins = parseTimeToMins(a.time || '10:00');
        const durMins = 60;
        const startSeqMins = getSeqMins(startMins);
        const endSeqMins = startSeqMins + durMins;

        allItems.push({
            ...a,
            isAcad: true,
            title: a.subject,
            color: 'var(--accent3)',
            startMins,
            durMins,
            startSeqMins,
            endSeqMins,
            colIndex: 0,
            totalCols: 1,
            leftPct: 0,
            widthPct: 100
        });
    });

    if (allItems.length > 0) {
        allItems.sort((a, b) => {
            if (a.startSeqMins !== b.startSeqMins) return a.startSeqMins - b.startSeqMins;
            return (b.endSeqMins - b.startSeqMins) - (a.endSeqMins - a.startSeqMins);
        });

        const clusters = [];
        let currentCluster = [];
        let clusterEnd = -1;

        allItems.forEach(item => {
            if (currentCluster.length === 0) {
                currentCluster.push(item);
                clusterEnd = item.endSeqMins;
            } else if (item.startSeqMins < clusterEnd) {
                currentCluster.push(item);
                if (item.endSeqMins > clusterEnd) clusterEnd = item.endSeqMins;
            } else {
                clusters.push(currentCluster);
                currentCluster = [item];
                clusterEnd = item.endSeqMins;
            }
        });
        if (currentCluster.length > 0) clusters.push(currentCluster);

        clusters.forEach(cluster => {
            const columns = [];

            cluster.forEach(item => {
                let assigned = false;
                for (let i = 0; i < columns.length; i++) {
                    if (columns[i] <= item.startSeqMins) {
                        columns[i] = item.endSeqMins;
                        item.colIndex = i;
                        assigned = true;
                        break;
                    }
                }
                if (!assigned) {
                    item.colIndex = columns.length;
                    columns.push(item.endSeqMins);
                }
            });

            const totalCols = columns.length;

            cluster.forEach(item => {
                const overlapping = cluster.filter(other =>
                    other.startSeqMins < item.endSeqMins && other.endSeqMins > item.startSeqMins
                );
                const maxColInGroup = Math.max(...overlapping.map(o => o.colIndex)) + 1;
                const groupCols = Math.max(totalCols, maxColInGroup);

                item.totalCols = groupCols;
                if (groupCols === 1) {
                    item.leftPct = 0;
                    item.widthPct = 100;
                } else if (groupCols === 2) {
                    item.widthPct = 68;
                    item.leftPct = item.colIndex * 32;
                } else {
                    const colWidth = Math.max(100 / groupCols, 52);
                    item.widthPct = colWidth;
                    item.leftPct = item.colIndex * ((100 - colWidth) / (groupCols - 1));
                }
            });
        });
    }

    const hoursSequence = [
        '06:00', '07:00', '08:00', '09:00', '10:00', '11:00',
        '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
        '18:00', '19:00', '20:00', '21:00', '22:00', '23:00',
        '00:00', '01:00', '02:00', '03:00', '04:00', '05:00'
    ];

    let gridHtml = '<div class="timeline-bg-grid">';
    hoursSequence.forEach(hourLabel => {
        gridHtml += `
            <div class="timeline-hour-row">
                <div class="timeline-time-label">${hourLabel}</div>
                <div class="timeline-hour-line"></div>
            </div>
        `;
    });
    gridHtml += '</div>';

    let overlayHtml = '<div class="timeline-events-overlay">';
    const todayStr = fmtDate(new Date());
    if (selDateStr === todayStr) {
        const now = new Date();
        const currentMins = now.getHours() * 60 + now.getMinutes();
        const currentSeqMins = getSeqMins(currentMins);
        const currentTopY = calcYPosition(currentSeqMins);
        overlayHtml += `
            <div class="timeline-current-time-bar" style="top: ${currentTopY}px;">
                <div class="timeline-current-time-dot"></div>
                <div class="timeline-current-time-line"></div>
            </div>
        `;
    }
    allItems.forEach(item => {
        const topY = calcYPosition(item.startSeqMins);
        const rawEndY = calcYPosition(item.endSeqMins);
        const calculatedHeight = rawEndY - topY;
        const heightPx = Math.max(calculatedHeight, 30);

        const leftStyle = `left: calc(${item.leftPct}% + 1px);`;
        const widthStyle = `width: calc(${item.widthPct}% - 2px);`;
        const posStyle = `top: ${topY}px; height: ${heightPx}px; ${leftStyle} ${widthStyle}`;

        if (item.isAcad) {
            overlayHtml += `
                <div class="timeline-event-card" data-plan-id="${item.id}" style="${posStyle} background:#f3e5f5; border-color:var(--accent3);" onclick="if(!this.dataset.wasDragged || this.dataset.wasDragged === 'false') { navTo('academic'); openAcademicModalById(${item.id}); }">
                    <div class="timeline-card-top-row">
                        <div class="timeline-title-and-cat">
                            <span class="timeline-category-pill" style="background:#f3e8ff; color:#7e22ce;">🎓 Academic</span>
                            <span class="timeline-event-title">${escapeHtml(item.subject)}</span>
                        </div>
                        <div class="timeline-event-actions">
                            <span class="timeline-action-btn" onclick="event.stopPropagation(); delAcademic(event, ${item.id})" title="Delete">🗑</span>
                        </div>
                    </div>
                    <div class="timeline-card-sub-row">
                        <span class="timeline-duration-pill">${escapeHtml(item.type || 'Class')}</span>
                        ${item.topic ? `<span class="timeline-event-desc">📌 ${escapeHtml(item.topic)}</span>` : ''}
                    </div>
                </div>
            `;
        } else {
            const style = getEventCardStyle(item);
            const duration = item.endTime ? getDurationBetween(item.time, item.endTime) : (item.duration || '30m');
            const cat = item.category || 'Personal';
            const icon = getCategoryIcon(cat);
            const timeRangeStr = formatTimeRange(item.time, item.duration, item.endTime);

            overlayHtml += `
                <div class="timeline-event-card ${item.completed ? 'done' : ''}" data-plan-id="${item.id}" style="${posStyle} background:${item.completed ? 'rgba(16,185,129,0.08)' : style.bg}; border-color:${item.completed ? '#10b981' : style.border};" onclick="if(!this.dataset.wasDragged || this.dataset.wasDragged === 'false') togglePlan(event, ${item.id})">
                    <div class="timeline-card-top-row">
                        <div class="timeline-title-and-cat">
                            <span class="timeline-category-pill" style="background:${style.tagBg}; color:${style.tagText};">${icon} ${escapeHtml(cat)}</span>
                            <span class="timeline-event-title" style="color:${style.text};">${escapeHtml(item.title)}</span>
                        </div>
                        <div class="timeline-event-actions">
                            <div class="timeline-check-btn ${item.completed ? 'checked' : ''}" onclick="togglePlan(event, ${item.id})" title="${item.completed ? 'Mark incomplete' : 'Mark complete'}">
                                ${item.completed ? '✔' : ''}
                            </div>
                            <span class="timeline-action-btn" onclick="event.stopPropagation(); openPlannerModal(${item.id})" title="Edit">✏️</span>
                            <span class="timeline-action-btn" onclick="event.stopPropagation(); deletePlan(event, ${item.id}, '${selDateStr}')" title="Delete">🗑</span>
                        </div>
                    </div>
                    <div class="timeline-card-sub-row">
                        <span class="timeline-event-time">🕒 ${timeRangeStr}</span>
                        ${duration ? `<span class="timeline-duration-pill">${escapeHtml(duration)}</span>` : ''}
                    </div>
                    ${item.desc ? `<div class="timeline-event-desc">📍 ${escapeHtml(item.desc)}</div>` : ''}
                </div>
            `;
        }
    });
    overlayHtml += '</div>';

    timelineEl.innerHTML = `<div class="weekly-timeline-grid">${gridHtml}${overlayHtml}</div>`;
    initTimelineDragAndDrop();
}

function minsToTimeStr(mins) {
    const h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function initTimelineDragAndDrop() {
    const gridEl = document.querySelector('.weekly-timeline-grid');
    if (!gridEl || gridEl.dataset.dragInit) return;
    gridEl.dataset.dragInit = 'true';

    let activeCard = null;
    let planId = null;
    let startTouchY = 0;
    let initialTopY = 0;
    let initialSeqMins = 0;
    let durMins = 30;
    let isDragging = false;
    let currentNewSeqMins = 0;

    const HOUR_HEIGHT = 120;

    function handleStart(e) {
        const card = e.target.closest('.timeline-event-card');
        if (!card) return;

        if (e.target.closest('.timeline-check-btn') || e.target.closest('.timeline-action-btn')) {
            return;
        }

        activeCard = card;
        planId = Number(card.dataset.planId);
        if (!planId) return;

        card.dataset.wasDragged = 'false';

        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        startTouchY = clientY;

        initialTopY = parseFloat(card.style.top) || 0;

        const plan = STATE.plans.find(p => p.id === planId);
        if (!plan) return;

        const startMins = parseTimeToMins(plan.time || '09:00');
        durMins = parseDurationMins(plan.duration, startMins, plan.endTime);
        initialSeqMins = getSeqMins(startMins);
        currentNewSeqMins = initialSeqMins;
        isDragging = false;
    }

    function handleMove(e) {
        if (!activeCard) return;

        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const deltaY = clientY - startTouchY;

        if (!isDragging && Math.abs(deltaY) > 6) {
            isDragging = true;
            activeCard.dataset.wasDragged = 'true';
            activeCard.classList.add('dragging');
        }

        if (!isDragging) return;

        if (e.cancelable) e.preventDefault();

        const deltaMins = (deltaY / HOUR_HEIGHT) * 60;
        const snappedDeltaMins = Math.round(deltaMins / 15) * 15;

        currentNewSeqMins = Math.max(0, Math.min(1440 - durMins, initialSeqMins + snappedDeltaMins));

        const newTopY = (currentNewSeqMins / 60) * HOUR_HEIGHT;
        activeCard.style.top = `${newTopY}px`;

        const newStartMins = (currentNewSeqMins + 360) % 1440;
        const newStartStr = minsToTimeStr(newStartMins);
        const newEndMins = (newStartMins + durMins) % 1440;
        const newEndStr = minsToTimeStr(newEndMins);
        const rangeText = `${formatTime(newStartStr)} - ${formatTime(newEndStr)}`;

        let badge = activeCard.querySelector('.drag-time-badge');
        if (!badge) {
            badge = document.createElement('div');
            badge.className = 'drag-time-badge';
            activeCard.appendChild(badge);
        }
        badge.textContent = `🕒 ${rangeText}`;
    }

    function handleEnd(e) {
        if (!activeCard) return;

        if (isDragging) {
            activeCard.classList.remove('dragging');
            const badge = activeCard.querySelector('.drag-time-badge');
            if (badge) badge.remove();

            const plan = STATE.plans.find(p => p.id === planId);
            if (plan && currentNewSeqMins !== initialSeqMins) {
                const newStartMins = (currentNewSeqMins + 360) % 1440;
                const newStartStr = minsToTimeStr(newStartMins);
                const newEndMins = (newStartMins + durMins) % 1440;
                const newEndStr = minsToTimeStr(newEndMins);

                plan.time = newStartStr;
                if (plan.endTime) {
                    plan.endTime = newEndStr;
                }

                save();
                ofetch('update_plan.php', { id: plan.id, time: plan.time, endTime: plan.endTime });
                toast(`Event moved to ${formatTime(newStartStr)} 🕒`);
                renderWeeklyTimeline();
                renderDashboard();
            } else {
                renderWeeklyTimeline();
            }
        }

        activeCard = null;
        isDragging = false;
    }

    gridEl.addEventListener('touchstart', handleStart, { passive: false });
    gridEl.addEventListener('touchmove', handleMove, { passive: false });
    gridEl.addEventListener('touchend', handleEnd);
    gridEl.addEventListener('touchcancel', handleEnd);

    gridEl.addEventListener('mousedown', handleStart);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
}

function renderMonthlyPlanner() {
    const el = document.getElementById('plannerEvents');
    if (!el) return;

    const selDateStr = STATE.selectedDate || fmtDate(new Date());
    const selDateObj = new Date(selDateStr + 'T00:00:00');
    const selDisplay = isNaN(selDateObj.getTime())
        ? selDateStr
        : selDateObj.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });

    let html = `<div class="section-header"><div class="section-title">Events on ${selDisplay}</div></div>`;

    const selPlans = (STATE.plans || []).filter(p => isEventOnDate(p, selDateStr)).sort((a, b) => (a.time || '').localeCompare(b.time || ''));

    if (selPlans.length === 0) {
        html += `<div style="text-align:center; color:var(--text3); font-size:13px; margin-bottom:24px;">No events scheduled for this day.</div>`;
    } else {
        html += selPlans.map(p => {
            const c = p.color || '#7c6ef5';
            const cat = p.category || 'Personal';
            const icon = typeof getCategoryIcon === 'function' ? getCategoryIcon(cat) : '🗓️';
            return `
                <div class="time-slot">
                    <div class="time-label">${formatTime(p.time)}</div>
                    <div class="time-line" style="background:${c}"></div>
                    <div class="time-events" style="flex:1">
                        <div class="event-block ${p.completed ? 'done' : ''}" style="border-color:${p.completed ? '#10b981' : c}; background:${p.completed ? 'rgba(16,185,129,0.1)' : c + '1e'};" onclick="togglePlan(event, ${p.id})">
                            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                                <div>
                                    <div class="event-title">${icon} ${escapeHtml(p.title)}</div>
                                    ${p.desc ? `<div class="event-desc">${escapeHtml(p.desc)}</div>` : ''}
                                </div>
                                <div class="timeline-check-btn ${p.completed ? 'checked' : ''}" style="flex-shrink:0;" onclick="togglePlan(event, ${p.id})" title="${p.completed ? 'Mark incomplete' : 'Mark complete'}">
                                    ${p.completed ? '✔' : ''}
                                </div>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
                                <span style="font-size:11px; font-weight:${p.completed ? '700' : '400'}; color:${p.completed ? '#10b981' : 'var(--text3)'}">
                                    ${p.completed ? '✔ Completed' : (p.recurrence && p.recurrence !== 'none' ? '🔁 ' + p.recurrence : '⏰ ' + formatTime(p.time))}
                                </span>
                                <div style="display:flex; gap:6px; align-items:center;">
                                    <span onclick="event.stopPropagation(); openPlannerModal(${p.id})" style="font-size:16px; color:var(--text3); cursor:pointer; padding:4px;" title="Edit Event">✏️</span>
                                    <span onclick="deletePlan(event, ${p.id}, '${selDateStr}')" style="font-size:16px; color:var(--text3); cursor:pointer; padding:4px;" title="Delete Event">🗑</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    html += `<div class="section-header" style="margin-top:24px; border-top:1px solid var(--border); padding-top:16px;"><div class="section-title">Upcoming (Next 2 Months)</div></div>`;

    const todayObj = new Date();
    todayObj.setHours(0, 0, 0, 0);
    const twoMonthsObj = new Date(todayObj);
    twoMonthsObj.setDate(todayObj.getDate() + 60);

    let allUpcoming = [];
    let curDate = new Date(todayObj);

    while (curDate <= twoMonthsObj) {
        const checkDateStr = fmtDate(curDate);

        (STATE.plans || []).forEach(p => {
            if (isEventOnDate(p, checkDateStr)) {
                allUpcoming.push({ ...p, virtualDate: checkDateStr, isAcad: false });
            }
        });

        (STATE.academic || []).forEach(a => {
            if (a.date === checkDateStr) {
                allUpcoming.push({ ...a, virtualDate: checkDateStr, title: a.subject, isAcad: true });
            }
        });

        curDate.setDate(curDate.getDate() + 1);
    }

    // Safe string sorting for virtualDate and time
    allUpcoming.sort((a, b) => {
        if (a.virtualDate !== b.virtualDate) {
            return a.virtualDate.localeCompare(b.virtualDate);
        }
        const tA = a.time || '00:00';
        const tB = b.time || '00:00';
        return tA.localeCompare(tB);
    });

    if (allUpcoming.length === 0) {
        html += `<div style="text-align:center; color:var(--text3); font-size:13px; padding-bottom:20px;">No upcoming events.</div>`;
    } else {
        let lastDate = '';
        allUpcoming.forEach(e => {
            if (e.virtualDate !== lastDate) {
                const dispObj = new Date(e.virtualDate + 'T00:00:00');
                const disp = isNaN(dispObj.getTime())
                    ? e.virtualDate
                    : dispObj.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' });

                html += `<div style="font-size:11px; font-weight:700; color:var(--accent); margin:16px 0 8px 0; text-transform:uppercase; letter-spacing:1px;">${disp}</div>`;
                lastDate = e.virtualDate;
            }

            if (e.isAcad) {
                html += `
                    <div class="event-block" style="border-color:var(--accent3); margin-bottom:8px; cursor:pointer;" onclick="navTo('academic'); openAcademicModalById(${e.id})">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div style="font-size:10px; color:var(--accent3); font-weight:600; text-transform:uppercase;">🎓 ${escapeHtml(e.type || 'Class')}</div>
                            <span onclick="delAcademic(event, ${e.id})" style="font-size:16px; color:var(--text3); cursor:pointer; padding:4px;">🗑</span>
                        </div>
                        <div class="event-title">${escapeHtml(e.subject)}</div>
                        ${e.topic ? `<div class="event-desc">${escapeHtml(e.topic)}</div>` : ''}
                    </div>
                `;
            } else {
                const c = e.color || '#7c6ef5';
                const cat = e.category || 'Personal';
                const icon = typeof getCategoryIcon === 'function' ? getCategoryIcon(cat) : '🗓️';
                html += `
                    <div class="event-block ${e.completed ? 'done' : ''}" style="border-color:${e.completed ? '#10b981' : c}; background:${e.completed ? 'rgba(16,185,129,0.1)' : c + '1e'}; margin-bottom:8px;" onclick="togglePlan(event, ${e.id})">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <div class="event-title">${icon} ${escapeHtml(e.title)}</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <div class="timeline-check-btn ${e.completed ? 'checked' : ''}" style="flex-shrink:0;" onclick="togglePlan(event, ${e.id})" title="${e.completed ? 'Mark incomplete' : 'Mark complete'}">
                                    ${e.completed ? '✔' : ''}
                                </div>
                                <div style="font-size:10px; color:var(--text3)">${e.recurrence && e.recurrence !== 'none' ? '🔁' : '⏰'} ${formatTime(e.time)}</div>
                                <span onclick="event.stopPropagation(); openPlannerModal(${e.id})" style="font-size:16px; color:var(--text3); cursor:pointer; padding:4px;" title="Edit Event">✏️</span>
                                <span onclick="deletePlan(event, ${e.id}, '${e.virtualDate}')" style="font-size:16px; color:var(--text3); cursor:pointer; padding:4px;" title="Delete Event">🗑</span>
                            </div>
                        </div>
                    </div>
                `;
            }
        });
    }
    el.innerHTML = html;
}
function formatTime(t) { if (!t || typeof t !== 'string' || !t.includes(':')) return t || ''; const [h, m] = t.split(':'); const hr = parseInt(h, 10); if (isNaN(hr)) return t; return `${hr > 12 ? hr - 12 : hr === 0 ? 12 : hr}:${m}${hr >= 12 ? 'pm' : 'am'}`; }

// ============================================================
// TASKS
// ============================================================
function renderTaskCategories() {
    if (!STATE.taskCategories || !Array.isArray(STATE.taskCategories) || STATE.taskCategories.length === 0) {
        STATE.taskCategories = ['Work', 'Personal'];
    }

    const catSelect = document.getElementById('taskCategory');
    if (catSelect) {
        const curVal = catSelect.value;
        catSelect.innerHTML = STATE.taskCategories.map(c => `<option value="${c}">${c}</option>`).join('');
        if (STATE.taskCategories.includes(curVal)) {
            catSelect.value = curVal;
        }
    }

    const container = document.getElementById('taskFilters');
    if (!container) return;

    let html = `
        <div class="filter-tab ${STATE.taskFilter === 'all' ? 'active' : ''}" data-filter="all" onclick="setTaskFilter('all',this)">All</div>
        <div class="filter-tab ${STATE.taskFilter === 'active' ? 'active' : ''}" data-filter="active" onclick="setTaskFilter('active',this)">Active</div>
        <div class="filter-tab ${STATE.taskFilter === 'done' ? 'active' : ''}" data-filter="done" onclick="setTaskFilter('done',this)">Done</div>
        <div class="filter-tab ${STATE.taskFilter === 'high' ? 'active' : ''}" data-filter="high" onclick="setTaskFilter('high',this)">🔴 High</div>
    `;

    STATE.taskCategories.forEach(cat => {
        const isActive = (STATE.taskFilter || '').toLowerCase() === cat.toLowerCase() ? 'active' : '';
        const isCustom = cat !== 'Work' && cat !== 'Personal';
        html += `<div class="filter-tab ${isActive}" data-filter="${cat}" onclick="setTaskFilter('${cat}',this)">${cat}${isCustom ? `<span onclick="event.stopPropagation(); removeTaskCategory('${cat}')" style="margin-left:6px; opacity:0.6; font-size:12px; cursor:pointer;" title="Remove Category">✕</span>` : ''}</div>`;
    });

    html += `<div class="filter-tab add-cat-btn" onclick="addNewTaskCategory()" style="padding: 4px 10px; cursor: pointer; font-weight: 800; background: var(--accent); color: #000; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 14px;" title="Add Category">+</div>`;

    container.innerHTML = html;
}

function addNewTaskCategory() {
    const newCat = prompt('Enter new task category name:');
    if (!newCat || !newCat.trim()) return;
    const cleanCat = newCat.trim();
    if (!STATE.taskCategories || !Array.isArray(STATE.taskCategories)) {
        STATE.taskCategories = ['Work', 'Personal'];
    }
    if (STATE.taskCategories.some(c => c.toLowerCase() === cleanCat.toLowerCase())) {
        return toast('Category already exists!');
    }
    STATE.taskCategories.push(cleanCat);
    save();
    renderTaskCategories();
    setTaskFilter(cleanCat);
    toast(`Category "${cleanCat}" added! 🎉`);
}

function removeTaskCategory(cat) {
    if (!confirm(`Delete category "${cat}"?`)) return;
    STATE.taskCategories = (STATE.taskCategories || []).filter(c => c !== cat);
    if ((STATE.taskFilter || '').toLowerCase() === cat.toLowerCase()) {
        STATE.taskFilter = 'active';
    }
    save();
    renderTaskCategories();
    renderTasks();
    toast(`Category "${cat}" removed`);
}

function openTaskModal() {
    renderTaskCategories();
    document.getElementById('taskModalTitle').textContent = 'New Task';
    document.getElementById('taskTitle').value = '';
    document.getElementById('taskDesc').value = '';
    document.getElementById('taskDue').value = fmtDate(new Date());

    const remOptEl = document.getElementById('taskReminderOpt');
    if (remOptEl) remOptEl.value = 'none';
    const customPickerEl = document.getElementById('taskCustomPicker');
    if (customPickerEl) customPickerEl.value = '';
    const customRowEl = document.getElementById('taskCustomPickerRow');
    if (customRowEl) customRowEl.style.display = 'none';

    delete document.getElementById('taskModal').dataset.editId;
    document.getElementById('taskModal').classList.add('open');
}

function openTaskModalById(id) {
    renderTaskCategories();
    const t = STATE.tasks.find(x => x.id === id);
    if (!t) return;
    document.getElementById('taskModalTitle').textContent = 'Edit Task';
    document.getElementById('taskTitle').value = t.title || '';
    document.getElementById('taskDesc').value = t.description || '';
    document.getElementById('taskCategory').value = t.category || 'Work';
    document.getElementById('taskPriority').value = t.priority || 0;
    document.getElementById('taskDue').value = t.due || '';

    setReminderUI('task', t.reminder);

    document.getElementById('taskModal').dataset.editId = t.id;
    document.getElementById('taskModal').classList.add('open');
}

function saveTask() {
    const title = document.getElementById('taskTitle').value.trim();
    if (!title) return toast('Please enter a task title');
    const editId = document.getElementById('taskModal').dataset.editId;
    const taskData = {
        title,
        description: document.getElementById('taskDesc').value,
        category: document.getElementById('taskCategory').value,
        priority: parseInt(document.getElementById('taskPriority').value),
        due: document.getElementById('taskDue').value,
        reminder: persistReminderValue(document.getElementById('taskReminderOpt')?.value || 'none', document.getElementById('taskCustomPicker')?.value || '')
    };

    const remOpt = document.getElementById('taskReminderOpt')?.value || 'none';
    const customVal = document.getElementById('taskCustomPicker')?.value || '';
    const triggerAtMillis = calculateReminderTimestamp(remOpt, taskData.due, '09:00', customVal);

    if (editId) {
        taskData.id = parseInt(editId);
        const idx = STATE.tasks.findIndex(x => x.id === taskData.id);
        if (idx >= 0) {
            taskData.completed = STATE.tasks[idx].completed;
            STATE.tasks[idx] = taskData;
        }
        scheduleItemNotification(`task_${taskData.id}`, "Task Reminder 📋", taskData.title, triggerAtMillis);
        renderTasks(); renderDashboard(); closeModal('taskModal'); save(); ofetch('update_task_details.php', taskData, () => toast('Task updated! ✅'));
    } else {
        const tempId = Date.now();
        taskData.id = tempId;
        taskData.completed = false;
        STATE.tasks.unshift(taskData);
        scheduleItemNotification(`task_${tempId}`, "Task Reminder 📋", taskData.title, triggerAtMillis);
        renderTasks(); renderDashboard(); closeModal('taskModal'); save(); toast('Saved! ✅');
        ofetch('add_task.php', taskData, d => { const t = STATE.tasks.find(x => x.id === tempId); if (t) { t.id = Number(d.id); onIdRemapped('task', tempId, t.id); } renderTasks(); save(); });
    }
    if (taskData.reminder) scheduleReminderToast(taskData);
}

function toggleTask(e, id) {
    if (e) e.stopPropagation();
    const t = STATE.tasks.find(x => x.id === id);
    if (!t) return;
    t.completed = !t.completed;
    if (t.completed) scheduleItemNotification(`task_${id}`, null, null, null); else rescheduleAllReminders();
    renderTasks(); renderDashboard(); save(); toast(t.completed ? 'Task done! 🎉' : 'Task reopened');
    ofetch('update_task.php', { id, completed: t.completed });
}

function deleteTask(e, id) {
    if (e) e.stopPropagation();
    if (!confirm('Are you sure you want to delete this task?')) return;
    STATE.tasks = STATE.tasks.filter(t => t.id !== id);
    scheduleItemNotification(`task_${id}`, null, null, null);
    renderTasks(); renderDashboard(); save(); toast('Task deleted 🗑️');
    ofetch('delete_task.php', { id });
}

function setTaskFilter(f, el) {
    STATE.taskFilter = f || 'active';
    renderTaskCategories();
    renderTasks();
}

function renderTasks() {
    renderTaskCategories();
    let tasks = [...STATE.tasks];
    const tf = (STATE.taskFilter || 'active').toLowerCase();
    if (tf === 'active') {
        tasks = tasks.filter(t => !t.completed);
    } else if (tf === 'done') {
        tasks = tasks.filter(t => t.completed);
    } else if (tf === 'high') {
        tasks = tasks.filter(t => t.priority === 2 && !t.completed);
    } else if (tf !== 'all') {
        tasks = tasks.filter(t => (t.category || '').toLowerCase() === tf);
    }
    const el = document.getElementById('taskList');
    if (tasks.length === 0) return el.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><p>No tasks here</p></div>';
    el.innerHTML = tasks.map(t => `<div class="task-item ${t.completed ? 'done' : ''}" onclick="openTaskModalById(${t.id})" style="cursor:pointer;"><div class="task-check ${t.completed ? 'checked' : ''}" onclick="toggleTask(event, ${t.id})"></div><div class="task-body"><div class="task-title">${t.title}</div><div class="task-meta"><span class="priority-dot p${t.priority}"></span><span class="pill pill-accent" style="font-size:10px;padding:2px 7px">${t.category}</span>${t.due ? `<span class="task-due">📅 ${fmtDisplay(t.due)}</span>` : ''} ${t.priority === 2 ? '<span style="font-size:11px;color:var(--red)">🔴 High</span>' : ''}</div></div><div class="task-delete" onclick="deleteTask(event, ${t.id})">🗑</div></div>`).join('');
}

// ============================================================
// COUNTERS
// ============================================================
function addCounterHistory(c, type, before, change, after) {
    if (!c) return;
    if (!c.history || !Array.isArray(c.history)) c.history = [];
    c.history.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        type, // 'increment', 'decrement', 'reset', 'initial'
        before,
        change,
        after,
        timestamp: new Date().toISOString()
    });
    if (c.history.length > 200) {
        c.history = c.history.slice(-200);
    }
}

function saveCounter() {
    const name = document.getElementById('counterName').value.trim();
    if (!name) return toast('Enter a name');
    const nowIso = new Date().toISOString();
    const startVal = parseInt(document.getElementById('counterStart').value) || 0;
    const cData = {
        name,
        value: startVal,
        step: parseInt(document.getElementById('counterStep').value) || 1,
        color: selectedColors.counter,
        lastUpdated: nowIso,
        createdAt: nowIso,
        history: []
    };
    addCounterHistory(cData, 'initial', 0, startVal, startVal);
    const tempId = Date.now();
    cData.id = tempId;
    STATE.counters.push(cData);
    renderCounters();
    closeModal('counterModal');
    save();
    toast('Counter created 🔢');
    ofetch('add_counter.php', cData, d => {
        const c = STATE.counters.find(x => x.id === tempId);
        if (c) c.id = d.id;
        if (STATE.dashConfig.counterId == tempId) STATE.dashConfig.counterId = String(d.id);
        renderCounters(); renderDashboard(); save();
    });
}

function adjustCounter(id, dir) {
    const c = STATE.counters.find(x => x.id === id);
    if (!c) return;
    const before = c.value;
    const change = dir * c.step;
    c.value += change;
    const after = c.value;
    c.lastUpdated = new Date().toISOString();
    addCounterHistory(c, dir > 0 ? 'increment' : 'decrement', before, change, after);
    renderCounters();
    save();
    ofetch('update_counter.php', { id, value: c.value, lastUpdated: c.lastUpdated, history: c.history });
}

function resetCounter(id) {
    const c = STATE.counters.find(x => x.id === id);
    if (!c) return;
    const before = c.value;
    const change = 0 - before;
    c.value = 0;
    const after = 0;
    c.lastUpdated = new Date().toISOString();
    addCounterHistory(c, 'reset', before, change, after);
    renderCounters();
    save();
    ofetch('update_counter.php', { id, value: 0, lastUpdated: c.lastUpdated, history: c.history });
}

function deleteCounter(e, id) {
    if (e) e.stopPropagation();
    if (!confirm('Are you sure you want to delete this counter?')) return;
    STATE.counters = STATE.counters.filter(x => x.id !== id);
    renderCounters();
    save();
    toast('Counter deleted 🗑️');
    ofetch('delete_counter.php', { id });
}

function openCounterModal() {
    document.getElementById('counterName').value = '';
    document.getElementById('counterStep').value = '1';
    document.getElementById('counterStart').value = '0';
    document.getElementById('counterModal').classList.add('open');
}

function formatCounterDateTime(val) {
    const d = parseCounterDate(val) || new Date(val);
    if (!d || isNaN(d.getTime())) return { date: 'Unknown', time: '', full: 'Unknown' };
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    const secs = String(d.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const strHours = String(hours).padStart(2, '0');
    const dateStr = `${day} ${month} ${year}`;
    const timeStr = `${strHours}:${mins}:${secs} ${ampm}`;
    return { date: dateStr, time: timeStr, full: `${dateStr}, ${timeStr}` };
}

function parseCounterDate(val) {
    if (!val) return null;
    if (typeof val === 'number') {
        if (val < 10000000000) val = val * 1000;
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
    }
    if (typeof val === 'string') {
        let str = val.trim();
        if (/^\d+$/.test(str)) {
            let num = parseInt(str, 10);
            if (num < 10000000000) num = num * 1000;
            const d = new Date(num);
            return isNaN(d.getTime()) ? null : d;
        }
        if (str.includes(' ') && !str.includes('T') && !str.includes(',')) {
            str = str.replace(' ', 'T');
        }
        const d = new Date(str);
        return isNaN(d.getTime()) ? null : d;
    }
    return null;
}

function timeSince(dateInput) {
    if (!dateInput) return 'Just now';
    const date = dateInput instanceof Date ? dateInput : parseCounterDate(dateInput);
    if (!date || isNaN(date.getTime())) return 'Just now';

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();

    if (diffMs <= 0 || diffMs < 60000) return 'Just now';

    const diffMins = diffMs / (1000 * 60);
    if (diffMins < 60) return Math.floor(diffMins) + ' mins ago';

    const diffHours = diffMins / 60;
    if (diffHours < 24) return Math.floor(diffHours) + ' hours ago';

    const diffDays = diffHours / 24;
    let daysStr = diffDays.toFixed(1);
    if (daysStr.endsWith('.0')) daysStr = daysStr.slice(0, -2);

    return daysStr + ' days ago';
}

function openCounterHistory(id) {
    const c = STATE.counters.find(x => x.id === id);
    if (!c) return;

    const modalTitle = document.getElementById('counterHistoryTitle');
    const modalSub = document.getElementById('counterHistorySubtitle');
    const listEl = document.getElementById('counterHistoryList');

    if (!modalTitle || !listEl) return;

    modalTitle.textContent = `${c.name} — History`;

    if (!c.history || !Array.isArray(c.history) || c.history.length === 0) {
        c.history = [{
            id: Date.now(),
            type: 'initial',
            before: 0,
            change: c.value,
            after: c.value,
            timestamp: c.createdAt || c.lastUpdated || new Date().toISOString()
        }];
        save();
    }

    const totalCount = c.history.length;
    const entries = [...c.history].reverse().slice(0, 100);
    if (modalSub) modalSub.textContent = `Showing last ${entries.length} entries (Total: ${totalCount})`;

    listEl.innerHTML = entries.map((item, index) => {
        const serialNum = totalCount - index;

        let badgeBg = 'var(--accent-glow)';
        let badgeColor = 'var(--accent)';
        let typeLabel = 'Initial Value';
        let changeStr = item.change >= 0 ? `+${item.change}` : `${item.change}`;

        if (item.type === 'increment') {
            badgeBg = 'rgba(46, 204, 113, 0.15)';
            badgeColor = '#2ecc71';
            typeLabel = 'Increment';
        } else if (item.type === 'decrement') {
            badgeBg = 'rgba(231, 76, 60, 0.15)';
            badgeColor = '#e74c3c';
            typeLabel = 'Decrement';
        } else if (item.type === 'reset') {
            badgeBg = 'rgba(241, 196, 15, 0.15)';
            badgeColor = '#f1c40f';
            typeLabel = 'Reset';
        }

        const dateObj = parseCounterDate(item.timestamp) || new Date(item.timestamp);
        const dtInfo = formatCounterDateTime(dateObj);
        const relativeTime = timeSince(dateObj);

        return `
        <div style="background:var(--surface2); border-radius:14px; padding:12px 14px; border:1px solid var(--border);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:11px; font-weight:700; background:var(--surface3); color:var(--text2); padding:2px 8px; border-radius:6px;">#${serialNum}</span>
                    <span style="font-size:11px; font-weight:700; background:${badgeBg}; color:${badgeColor}; padding:2px 8px; border-radius:12px;">
                        ${typeLabel} (${changeStr})
                    </span>
                </div>
                <span style="font-size:11px; color:var(--text3); font-weight:600;">${dtInfo.time}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; background:var(--surface); padding:8px 12px; border-radius:8px;">
                <div style="color:var(--text2);">
                    Before: <strong style="color:var(--text); font-size:14px;">${item.before}</strong>
                </div>
                <div style="color:var(--text3); font-size:12px;">➔</div>
                <div>
                    After: <strong style="color:${c.color || 'var(--accent)'}; font-size:15px;">${item.after}</strong>
                </div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--text3); margin-top:8px;">
                <span>📅 ${dtInfo.date}</span>
                <span>⏱️ ${relativeTime}</span>
            </div>
        </div>`;
    }).join('');

    const modal = document.getElementById('counterHistoryModal');
    if (modal) modal.classList.add('open');
}

function renderCounters() {
    const el = document.getElementById('counterGrid');
    if (STATE.counters.length === 0) return el.innerHTML = '<div class="empty-state" style="grid-column:span 2"><div class="empty-icon">🔢</div><p>Create your first counter</p></div>';

    el.innerHTML = STATE.counters.map(c => {
        let editInfo = 'Created recently';
        const dateVal = c.lastUpdated || c.createdAt;
        const d = parseCounterDate(dateVal);
        if (d) {
            const exactDate = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
            const exactTime = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            const relativeTime = timeSince(d);
            editInfo = `Last edited on ${exactDate} at ${exactTime}<br><span style="opacity: 0.7;">${relativeTime}</span>`;
        }

        return `
        <div class="counter-card" onclick="openCounterHistory(${c.id})" style="cursor:pointer;" title="Click card to view history">
            <div class="counter-name">${escapeHtml(c.name)}</div>
            <div class="counter-val" style="color:${c.color}">${c.value}</div>
            <div class="counter-controls">
                <button class="c-btn c-btn-minus" onclick="event.stopPropagation(); adjustCounter(${c.id},-1)">−</button>
                <button class="c-btn c-btn-reset" onclick="event.stopPropagation(); resetCounter(${c.id})">↺</button>
                <button class="c-btn c-btn-plus" onclick="event.stopPropagation(); adjustCounter(${c.id},1)">+</button>
            </div>
            <div class="counter-step">step: ${c.step}</div>
            <div style="font-size:11px; color:var(--text2); margin-top:8px; line-height:1.4;">${editInfo}</div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
                <span style="font-size:11px; color:var(--accent); font-weight:600;" onclick="event.stopPropagation(); openCounterHistory(${c.id})">Tap card to view history ➔</span>
                <span onclick="event.stopPropagation(); deleteCounter(event, ${c.id})" style="font-size:16px;color:var(--text3);cursor:pointer;padding:4px;" title="Delete counter">🗑</span>
            </div>
        </div>`;
    }).join('');
}
// ============================================================
// MONEY
// ============================================================
let editingMoneyId = null;

function getMoneyCreatedDate(m) {
    if (m.created_at) return m.created_at.split('T')[0];
    if (m.createdDate) return m.createdDate.split('T')[0];
    if (m.date) return m.date.split('T')[0];
    if (m.createdAt) return m.createdAt.split('T')[0];
    const numId = Number(m.id);
    if (!isNaN(numId) && numId > 1600000000000) {
        return fmtDate(new Date(numId));
    }
    return null;
}
function saveMoney() {
    const person = document.getElementById('moneyPerson').value.trim();
    const amount = parseFloat(document.getElementById('moneyAmount').value);
    if (!person || !amount) return toast('Fill required fields');
    const createdDate = document.getElementById('moneyCreatedDate')?.value || fmtDate(new Date());
    const type = document.getElementById('moneyType').value;
    const note = document.getElementById('moneyNote').value;
    const due = document.getElementById('moneyDue').value;
    const remOpt = document.getElementById('moneyReminderOpt')?.value || 'none';
    const customVal = document.getElementById('moneyCustomPicker')?.value || '';
    const reminder = persistReminderValue(remOpt, customVal);

    if (editingMoneyId !== null) {
        const m = STATE.money.find(x => x.id === editingMoneyId);
        if (m) {
            m.person = person;
            m.amount = amount;
            m.type = type;
            m.note = note;
            m.created_at = createdDate;
            m.date = createdDate;
            m.due = due;
            m.reminder = reminder;
            const triggerAtMillis = calculateReminderTimestamp(remOpt, due, '09:00', customVal);
            scheduleItemNotification(`money_${m.id}`, "Money Record Reminder 💰", `${person} - ${note || 'Money Record'}`, triggerAtMillis);
            renderMoney();
            renderDashboard();
            closeModal('moneyModal');
            save();
            toast('Record updated 💰');
            ofetch('update_money.php', { id: m.id, person, amount, type, note, date: createdDate, due, reminder, customReminderTime: customVal });
        }
        editingMoneyId = null;
        return;
    }

    const mData = { person, amount, type, note, created_at: createdDate, date: createdDate, due, reminder };
    const tempId = Date.now(); mData.id = tempId; mData.settled = false; STATE.money.push(mData);

    const triggerAtMillis = calculateReminderTimestamp(remOpt, mData.due, '09:00', customVal);
    scheduleItemNotification(`money_${tempId}`, "Money Record Reminder 💰", `${person} - ${mData.note || 'Money Record'}`, triggerAtMillis);

    renderMoney(); renderDashboard(); closeModal('moneyModal'); save(); toast('Saved 💰');
    ofetch('add_money.php', mData, d => { const m = STATE.money.find(x => x.id === tempId); if (m) { m.id = d.id; onIdRemapped('money', tempId, d.id); } renderMoney(); renderDashboard(); save(); });
}
function settleMoney(e, id) {
    if (e) e.stopPropagation();
    const m = STATE.money.find(x => x.id === id);
    if (!m) return;
    m.settled = !m.settled;
    if (m.settled) {
        scheduleItemNotification(`money_${id}`, null, null, null);
    }
    renderMoney();
    renderDashboard();
    save();
    toast(m.settled ? 'Settled ✓' : 'Marked as Pending');
    ofetch('update_money.php', { id: m.id, settled: m.settled });
}
function deleteMoney(e, id) { if (e) e.stopPropagation(); if (!confirm('Are you sure you want to delete this money record?')) return; STATE.money = STATE.money.filter(x => x.id !== id); scheduleItemNotification(`money_${id}`, null, null, null); renderMoney(); renderDashboard(); save(); toast('Deleted 🗑️'); ofetch('delete_money.php', { id }); }

function openMoneyModal() {
    editingMoneyId = null;
    const titleEl = document.querySelector('#moneyModal .modal-title');
    if (titleEl) titleEl.textContent = 'Add Record';
    document.getElementById('moneyPerson').value = '';
    document.getElementById('moneyAmount').value = '';
    document.getElementById('moneyType').value = 'lent';
    document.getElementById('moneyNote').value = '';
    if (document.getElementById('moneyCreatedDate')) document.getElementById('moneyCreatedDate').value = fmtDate(new Date());
    document.getElementById('moneyDue').value = '';
    if (document.getElementById('moneyReminderOpt')) document.getElementById('moneyReminderOpt').value = 'none';
    if (document.getElementById('moneyCustomPicker')) document.getElementById('moneyCustomPicker').value = '';
    if (document.getElementById('moneyCustomPickerRow')) document.getElementById('moneyCustomPickerRow').style.display = 'none';
    document.getElementById('moneyModal').classList.add('open');
}

function editMoney(e, id) {
    if (e) e.stopPropagation();
    const m = STATE.money.find(x => x.id === id);
    if (!m) return;
    editingMoneyId = id;
    const titleEl = document.querySelector('#moneyModal .modal-title');
    if (titleEl) titleEl.textContent = 'Edit Record';
    document.getElementById('moneyPerson').value = m.person || '';
    document.getElementById('moneyAmount').value = m.amount || '';
    document.getElementById('moneyType').value = m.type || 'lent';
    document.getElementById('moneyNote').value = m.note || '';
    const createdStr = getMoneyCreatedDate(m);
    if (document.getElementById('moneyCreatedDate')) {
        document.getElementById('moneyCreatedDate').value = createdStr || fmtDate(new Date());
    }
    document.getElementById('moneyDue').value = m.due || '';
    if (document.getElementById('moneyReminderOpt')) {
        const rem = m.reminder || 'none';
        if (['none', 'date_9am', '1day_before_9am', '1week_before_9am'].includes(rem)) {
            document.getElementById('moneyReminderOpt').value = rem;
            if (document.getElementById('moneyCustomPickerRow')) document.getElementById('moneyCustomPickerRow').style.display = 'none';
        } else {
            document.getElementById('moneyReminderOpt').value = 'custom';
            if (document.getElementById('moneyCustomPicker')) document.getElementById('moneyCustomPicker').value = rem;
            if (document.getElementById('moneyCustomPickerRow')) document.getElementById('moneyCustomPickerRow').style.display = 'block';
        }
    }
    document.getElementById('moneyModal').classList.add('open');
}

function setMoneyFilter(f, el) { STATE.moneyFilter = f; document.querySelectorAll('#screen-money .filter-tab').forEach(t => t.classList.remove('active')); el.classList.add('active'); renderMoney(); }
function renderMoney() { const filter = STATE.moneyFilter || 'pending'; const tabs = document.querySelectorAll('#screen-money .filter-tab'); tabs.forEach(t => { const onclick = t.getAttribute('onclick') || ''; if (onclick.includes(`'${filter}'`)) t.classList.add('active'); else t.classList.remove('active'); }); let records = [...STATE.money]; if (filter === 'lent') records = records.filter(m => m.type === 'lent'); else if (filter === 'borrowed') records = records.filter(m => m.type === 'borrowed'); else if (filter === 'pending') records = records.filter(m => !m.settled); else if (filter === 'settled') records = records.filter(m => m.settled); const lentTotal = STATE.money.filter(m => m.type === 'lent' && !m.settled).reduce((s, m) => s + parseFloat(m.amount || 0), 0); const owedTotal = STATE.money.filter(m => m.type === 'borrowed' && !m.settled).reduce((s, m) => s + parseFloat(m.amount || 0), 0); document.getElementById('totalLent').textContent = Math.round(lentTotal); document.getElementById('totalOwed').textContent = Math.round(owedTotal); const el = document.getElementById('moneyList'); if (records.length === 0) return el.innerHTML = '<div class="empty-state"><div class="empty-icon">💰</div><p>No records found</p></div>'; el.innerHTML = records.map(m => { const amtVal = Math.round(parseFloat(m.amount) || 0); const createdStr = getMoneyCreatedDate(m); const createdFormatted = createdStr ? fmtDisplay(createdStr) : ''; const noteText = m.note ? m.note : (m.type === 'lent' ? 'You lent' : 'You borrowed'); const createdPrefix = createdFormatted ? `📅 ${createdFormatted} · ` : ''; const dueFormatted = m.due ? ' · Due ' + fmtDisplay(m.due) : ''; return `<div class="money-item ${m.settled ? 'money-settled' : ''}"><div class="money-avatar ${m.type}">${m.person[0].toUpperCase()}</div><div class="money-info"><div class="money-name">${escapeHtml(m.person)} ${m.settled ? '<span class="pill pill-green" style="font-size:9px">Settled</span>' : ''}</div><div class="money-note">${createdPrefix}${escapeHtml(noteText)}${dueFormatted}</div></div><div style="text-align:right; min-width:85px; width:85px; flex-shrink:0;"><div class="money-amount ${m.type}">${m.type === 'lent' ? '+' : '-'}${amtVal}</div><button class="settle-btn" style="${m.settled ? 'background:var(--surface2); color:var(--text2);' : ''}" onclick="settleMoney(event, ${m.id})">${m.settled ? 'Unsettle' : 'Settle'}</button><div style="display:flex; justify-content:flex-end; gap:6px; margin-top:4px;"><span onclick="editMoney(event, ${m.id})" style="font-size:15px;color:var(--text2);cursor:pointer;padding:2px;" title="Edit">✏️</span><span onclick="deleteMoney(event, ${m.id})" style="font-size:15px;color:var(--text3);cursor:pointer;padding:2px;" title="Delete">🗑️</span></div></div></div>`; }).join(''); }

// ============================================================
// ALARMS
// ============================================================
function saveAlarm() { const time = document.getElementById('alarmTime').value; if (!time) return toast('Please set a time'); const days = [...document.querySelectorAll('.day-btn.selected')].map(b => b.dataset.day).join(''); const [h, m] = time.split(':').map(Number); const aData = { time, hour: h, minute: m, label: document.getElementById('alarmLabel').value || 'Alarm', days }; const tempId = Date.now(); aData.id = tempId; aData.enabled = true; STATE.alarms.push(aData); scheduleNativeAlarm(aData); renderAlarms(); closeModal('alarmModal'); save(); toast('Alarm set ⏰'); ofetch('add_alarm.php', aData, d => { const a = STATE.alarms.find(x => x.id === tempId); if (a) { a.id = d.id; onIdRemapped('alarm', tempId, d.id); } renderAlarms(); renderDashboard(); save(); }); }
function toggleAlarm(e, id) { if (e) e.stopPropagation(); const a = STATE.alarms.find(x => x.id === id); if (!a) return; a.enabled = !a.enabled; if (a.enabled) { if (STATE.alarmArmed) delete STATE.alarmArmed[a.id]; scheduleNativeAlarm(a); } else { cancelNativeAlarm(a.id); if (STATE.alarmArmed) delete STATE.alarmArmed[a.id]; } renderAlarms(); renderDashboard(); save(); toast(a.enabled ? 'Alarm enabled' : 'Alarm disabled'); ofetch('update_alarm.php', { id, enabled: a.enabled }); }
function deleteAlarm(e, id) { if (e) e.stopPropagation(); if (!confirm('Are you sure you want to delete this alarm?')) return; cancelNativeAlarm(id); if (STATE.alarmArmed) delete STATE.alarmArmed[id]; STATE.alarms = STATE.alarms.filter(x => x.id !== id); renderAlarms(); renderDashboard(); save(); toast('Alarm deleted 🗑️'); ofetch('delete_alarm.php', { id }); }
function openAlarmModal() { document.getElementById('alarmTime').value = ''; document.getElementById('alarmLabel').value = ''; document.querySelectorAll('.day-btn').forEach(b => b.classList.remove('selected')); document.getElementById('alarmModal').classList.add('open'); }
function toggleDay(el) { el.classList.toggle('selected'); }
function renderAlarms() { const el = document.getElementById('alarmList'); if (STATE.alarms.length === 0) return el.innerHTML = '<div class="empty-state"><div class="empty-icon">⏰</div><p>No alarms set</p></div>'; el.innerHTML = STATE.alarms.map(a => { const [h, m] = a.time.split(':').map(Number); const ampm = h >= 12 ? 'PM' : 'AM'; const displayH = h > 12 ? h - 12 : h === 0 ? 12 : h; const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']; const daysStr = a.days ? a.days.split('').map(d => dayNames[parseInt(d)]).join(' ') : 'Once'; return `<div class="alarm-item ${!a.enabled ? 'money-settled' : ''}"><div style="flex:1"><div class="alarm-time">${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')}<span class="alarm-time-ampm">${ampm}</span></div><div class="alarm-label">${a.label}</div><div class="alarm-days">${daysStr}</div></div><label class="alarm-toggle"><input type="checkbox" ${a.enabled ? 'checked' : ''} onchange="toggleAlarm(event, ${a.id})"><span class="toggle-slider"></span></label><div class="alarm-delete" onclick="deleteAlarm(event, ${a.id})">🗑</div></div>`; }).join(''); }
function setupAlarmTicks() { setInterval(() => { const now = new Date(); const h = now.getHours(), m = now.getMinutes(), s = now.getSeconds(); if (s === 0 && !window.AndroidInterface) { STATE.alarms.filter(a => a.enabled && a.time).forEach(a => { const [ah, am] = a.time.split(':').map(Number); if (ah !== h || am !== m) return; const dayOfWeek = now.getDay().toString(); if (!a.days || a.days === '' || a.days.includes(dayOfWeek)) { sendSystemNotification("Alarm: " + a.label, formatTime(a.time)); try { new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAA==').play(); } catch (e) { } } }); } if (typeof checkDailyReminders === 'function') checkDailyReminders(); }, 1000); }

// ============================================================
// ROADMAPS
// ============================================================
function saveRoadmap() { const title = document.getElementById('roadmapTitle').value.trim(); if (!title) return toast('Please enter a title'); const rData = { title, desc: document.getElementById('roadmapDesc').value, category: document.getElementById('roadmapCategory').value, target: document.getElementById('roadmapTarget').value, color: selectedColors.roadmap }; const tempId = Date.now(); rData.id = tempId; rData.pendingSync = true; STATE.roadmaps.push(rData); renderRoadmaps(); closeModal('roadmapModal'); save(); toast('Roadmap created 🗺️'); ofetch('add_roadmap.php', rData, d => { const r = STATE.roadmaps.find(x => x.id === tempId); if (r) { r.id = d.id; r.pendingSync = false; } renderRoadmaps(); renderDashboard(); save(); }); }
function deleteRoadmap(e, id) { if (e) e.stopPropagation(); if (!confirm('Are you sure you want to delete this entire roadmap? All steps will be lost.')) return; STATE.roadmaps = STATE.roadmaps.filter(r => r.id !== id); STATE.steps = STATE.steps.filter(s => s.roadmapId !== id); document.getElementById('roadmapDetail-view').style.display = 'none'; document.getElementById('roadmapList-view').style.display = 'block'; renderRoadmaps(); save(); toast('Roadmap Deleted! 🗑️'); ofetch('delete_roadmap.php', { id }); }
function saveStep() { const title = document.getElementById('stepTitle').value.trim(); if (!title) return toast('Please enter a title'); const rid = parseInt(document.getElementById('stepModal').dataset.roadmapId); const order = STATE.steps.filter(s => s.roadmapId === rid).length; const sData = { roadmapId: rid, title, desc: document.getElementById('stepDesc').value, date: document.getElementById('stepDate').value, order }; const tempId = Date.now(); sData.id = tempId; sData.completed = false; STATE.steps.push(sData); closeModal('stepModal'); renderRoadmapDetail(STATE.roadmaps.find(r => r.id === rid)); renderRoadmaps(); save(); toast('Step added 🏁'); ofetch('add_step.php', sData, d => { const s = STATE.steps.find(x => x.id === tempId); if (s) s.id = d.id; renderRoadmapDetail(STATE.roadmaps.find(r => r.id === rid)); save(); }); }
function toggleStep(e, id, rid) { if (e) e.stopPropagation(); const s = STATE.steps.find(x => x.id === id); if (!s) return; s.completed = !s.completed; renderRoadmapDetail(STATE.roadmaps.find(r => r.id === rid)); renderRoadmaps(); save(); ofetch('update_step.php', { id, completed: s.completed }); }
function deleteStep(e, id, rid) { if (e) e.stopPropagation(); if (!confirm('Are you sure you want to delete this milestone?')) return; STATE.steps = STATE.steps.filter(s => s.id !== id); renderRoadmapDetail(STATE.roadmaps.find(r => r.id === rid)); renderRoadmaps(); save(); toast('Step deleted! 🗑️'); ofetch('delete_step.php', { id }); }
function openRoadmapModal() { document.getElementById('roadmapTitle').value = ''; document.getElementById('roadmapDesc').value = ''; document.getElementById('roadmapTarget').value = ''; document.getElementById('roadmapModal').classList.add('open'); }
function renderRoadmaps() { const el = document.getElementById('roadmapList'); if (STATE.roadmaps.length === 0) return el.innerHTML = '<div class="empty-state"><div class="empty-icon">🗺️</div><p>Create your first roadmap</p></div>'; el.innerHTML = STATE.roadmaps.map(r => { const steps = STATE.steps.filter(s => s.roadmapId === r.id); const done = steps.filter(s => s.completed).length; const pct = steps.length ? Math.round(done / steps.length * 100) : 0; return `<div class="roadmap-item" onclick="openRoadmapDetail(${r.id})"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div><div class="roadmap-title">${r.title}</div><div class="roadmap-desc">${r.desc || r.category}</div></div><span class="pill pill-accent">${r.category}</span></div><div class="roadmap-progress"><div class="roadmap-progress-fill" style="width:${pct}%;background:${r.color}"></div></div><div class="roadmap-meta"><span class="roadmap-steps-count">${done}/${steps.length} steps ${pct}%</span>${r.target ? `<span style="font-size:11px;color:var(--text3)">🎯 ${fmtDisplay(r.target)}</span>` : ''}</div></div>`; }).join(''); }
function openRoadmapDetail(id) { STATE.activeRoadmap = id; const r = STATE.roadmaps.find(r => r.id === id); document.getElementById('roadmapList-view').style.display = 'none'; const detail = document.getElementById('roadmapDetail-view'); detail.style.display = 'block'; renderRoadmapDetail(r); }
function renderRoadmapDetail(r) { const steps = STATE.steps.filter(s => s.roadmapId === r.id).sort((a, b) => a.order - b.order); const done = steps.filter(s => s.completed).length; const pct = steps.length ? Math.round(done / steps.length * 100) : 0; document.getElementById('roadmapDetail-view').innerHTML = `<div class="back-btn" onclick="navTo('roadmap')">← Back to Roadmaps</div><div class="card" style="border-color:${r.color}20;background:${r.color}0a"><div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px"><div><div style="font-family:'Syne',sans-serif;font-size:20px;font-weight:800">${r.title}</div><div style="font-size:13px;color:var(--text2);margin-top:2px">${r.desc || ''}</div></div><span class="pill pill-accent">${pct}%</span></div><div class="roadmap-progress" style="height:6px"><div class="roadmap-progress-fill" style="width:${pct}%;background:${r.color}"></div></div><div style="display:flex;justify-content:space-between;margin-top:8px"><span style="font-size:11px;color:var(--text2)">${done}/${steps.length} milestones</span>${r.target ? `<span style="font-size:11px;color:var(--text3)">Target: ${fmtDisplay(r.target)}</span>` : ''}</div></div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><div class="section-title">Milestones</div><button class="btn-add" onclick="openStepModal(${r.id})">+ Step</button></div>${steps.length === 0 ? '<div class="empty-state"><div class="empty-icon">🏁</div><p>Add your first milestone</p></div>' : `<div class="step-timeline"><div class="step-line"></div>${steps.map((s, i) => `<div class="step-item"><div class="step-dot ${s.completed ? 'done' : i === done ? 'active' : ''}" onclick="toggleStep(event, ${s.id},${r.id})"></div><div class="step-content ${s.completed ? 'done' : ''}"><div style="display:flex;justify-content:space-between"><div class="step-content-title">${s.title}</div><span onclick="deleteStep(event, ${s.id},${r.id})" style="font-size:16px;color:var(--text3);cursor:pointer;padding:4px;">🗑</span></div>${s.desc ? `<div class="step-content-desc">${s.desc}</div>` : ''}${s.date ? `<div style="font-size:10px;color:var(--text3);margin-top:4px">📅 ${fmtDisplay(s.date)}</div>` : ''}</div></div>`).join('')}</div>`}<div style="margin-top:16px"><button onclick="deleteRoadmap(event, ${r.id})" style="width:100%;padding:12px;border-radius:var(--radius-sm);border:1px solid rgba(245,100,124,.3);background:rgba(245,100,124,.08);color:var(--red);font-size:13px;cursor:pointer">Delete Roadmap</button></div>`; }
function openStepModal(roadmapId) { const r = STATE.roadmaps.find(r => r.id === roadmapId); if (navigator.onLine && r && r.pendingSync) return toast('⏳ Waiting for cloud sync. Try again in a second!'); document.getElementById('stepTitle').value = ''; document.getElementById('stepDesc').value = ''; document.getElementById('stepDate').value = ''; document.getElementById('stepModal').dataset.roadmapId = roadmapId; document.getElementById('stepModal').classList.add('open'); }

// ============================================================
// ATTENDANCE
// ============================================================
let attCurrentDate = new Date();
function openAttRoutineModal() {
    document.getElementById('attRoutineModalTitle').textContent = 'Add Weekly Class Routine';
    document.getElementById('attRoutineSubject').value = '';
    document.getElementById('attRoutineRoom').value = '';
    document.getElementById('attRoutineStartTime').value = '09:00';
    document.getElementById('attRoutineEndTime').value = '10:30';
    document.getElementById('attRoutineDay').value = new Date(STATE.attSelectedDate + 'T00:00:00').getDay() || '0';
    if (document.getElementById('attReminderOpt')) document.getElementById('attReminderOpt').value = 'none';
    delete document.getElementById('attRoutineModal').dataset.editId;
    document.getElementById('attRoutineModal').classList.add('open');
}
function openAttRoutineModalById(id) {
    const r = STATE.attendanceRoutines.find(x => x.id === id);
    if (!r) return;
    document.getElementById('attRoutineModalTitle').textContent = 'Edit Class Routine';
    document.getElementById('attRoutineSubject').value = r.subject;
    document.getElementById('attRoutineRoom').value = r.room || '';
    document.getElementById('attRoutineStartTime').value = r.startTime || r.time || '09:00';
    document.getElementById('attRoutineEndTime').value = r.endTime || r.time || '10:30';
    document.getElementById('attRoutineDay').value = r.dayOfWeek;
    if (document.getElementById('attReminderOpt')) document.getElementById('attReminderOpt').value = r.reminder || 'none';
    document.getElementById('attRoutineModal').dataset.editId = r.id;
    document.getElementById('attRoutineModal').classList.add('open');
}
function deleteAttRoutine(e, id) {
    if (e) e.stopPropagation();
    if (!confirm('Delete this class routine entirely? This removes it from your schedule forever.')) return;
    STATE.attendanceRoutines = STATE.attendanceRoutines.filter(r => r.id !== id);
    STATE.attendanceLogs = STATE.attendanceLogs.filter(l => l.routineId !== id);
    scheduleItemNotification(`att_${id}`, null, null, null);
    renderAttCalendar(); renderAttendance(); save(); toast('Class Deleted! 🗑️');
    ofetch('delete_att_routine.php', { id });
}
function saveAttRoutine() {
    const subject = document.getElementById('attRoutineSubject').value.trim();
    if (!subject) return toast('Need a class name!');
    const reminderOpt = document.getElementById('attReminderOpt')?.value || 'none';
    const rData = {
        subject,
        room: document.getElementById('attRoutineRoom').value.trim(),
        startTime: document.getElementById('attRoutineStartTime').value || '09:00',
        endTime: document.getElementById('attRoutineEndTime').value || '10:30',
        dayOfWeek: parseInt(document.getElementById('attRoutineDay').value),
        reminder: reminderOpt
    };
    const editId = document.getElementById('attRoutineModal').dataset.editId;
    if (editId) {
        rData.id = parseInt(editId);
        const idx = STATE.attendanceRoutines.findIndex(x => x.id === rData.id);
        if (idx >= 0) STATE.attendanceRoutines[idx] = rData;
        scheduleClassNotification(rData);
        closeModal('attRoutineModal'); save(); renderAttCalendar(); renderAttendance(); toast('Routine Updated! ✏️');
        ofetch('update_att_routine.php', rData);
    } else {
        const tempId = Date.now();
        rData.id = tempId;
        STATE.attendanceRoutines.push(rData);
        scheduleClassNotification(rData);
        closeModal('attRoutineModal'); save(); renderAttCalendar(); renderAttendance(); toast('Routine Added! 📅');
        ofetch('add_att_routine.php', rData, d => {
            const r = STATE.attendanceRoutines.find(x => x.id === tempId);
            if (r) { r.id = d.id; onIdRemapped('att', tempId, d.id); }
            save();
        });
    }
}
function renderAttCalendar() { if (!STATE.attSelectedDate) STATE.attSelectedDate = fmtDate(new Date()); const grid = document.getElementById('attCalendarGrid'); const monthYear = document.getElementById('attCalendarMonthYear'); if (!grid) return; grid.innerHTML = ''; const year = attCurrentDate.getFullYear(); const month = attCurrentDate.getMonth(); monthYear.textContent = new Date(year, month).toLocaleDateString('en', { month: 'long', year: 'numeric' }); const firstDay = new Date(year, month, 1).getDay(); const daysInMonth = new Date(year, month + 1, 0).getDate(); const prevMonthDays = new Date(year, month, 0).getDate(); for (let i = firstDay - 1; i >= 0; i--) grid.appendChild(createAttCalDay(year, month - 1, prevMonthDays - i, true)); for (let i = 1; i <= daysInMonth; i++) grid.appendChild(createAttCalDay(year, month, i, false)); const totalCells = firstDay + daysInMonth; const remaining = (Math.ceil(totalCells / 7) * 7) - totalCells; for (let i = 1; i <= remaining; i++) grid.appendChild(createAttCalDay(year, month + 1, i, true)); }
function createAttCalDay(y, m, d, isOtherMonth) { const dateObj = new Date(y, m, d); const dateStr = fmtDate(dateObj); const dayOfWeek = dateObj.getDay(); const el = document.createElement('div'); el.className = 'cal-day'; if (isOtherMonth) el.classList.add('other-month'); if (dateStr === fmtDate(new Date())) el.classList.add('today'); if (dateStr === STATE.attSelectedDate) el.classList.add('selected'); el.textContent = dateObj.getDate(); const hasRoutine = STATE.attendanceRoutines.some(r => parseInt(r.dayOfWeek) === dayOfWeek); if (hasRoutine) { const dot = document.createElement('div'); dot.className = 'cal-dot'; dot.style.backgroundColor = 'var(--accent4)'; el.appendChild(dot); } el.onclick = () => { STATE.attSelectedDate = dateStr; attCurrentDate = new Date(y, m, d); renderAttCalendar(); renderAttendance(); }; return el; }
function prevAttMonth() { attCurrentDate.setMonth(attCurrentDate.getMonth() - 1); renderAttCalendar(); }
function nextAttMonth() { attCurrentDate.setMonth(attCurrentDate.getMonth() + 1); renderAttCalendar(); }
function goToAttDate() { const val = document.getElementById('attGoToDateInput').value; if (!val) return toast('Please select a date'); attCurrentDate = new Date(val + 'T00:00:00'); STATE.attSelectedDate = val; renderAttCalendar(); renderAttendance(); toast(`Jumped to ${fmtDisplay(val)}`); }
function goToAttToday() { const today = new Date(); attCurrentDate = today; STATE.attSelectedDate = fmtDate(today); document.getElementById('attGoToDateInput').value = ''; renderAttCalendar(); renderAttendance(); toast('Jumped to today 📅'); }
function calculateAttendanceStats(routineId) { const logs = STATE.attendanceLogs.filter(l => l.routineId === routineId); const attended = logs.filter(l => l.status === 'attended').length; const missed = logs.filter(l => l.status === 'missed').length; const total = attended + missed; const pct = total === 0 ? 0 : (attended / total) * 100; let statsMsg = ""; if (total === 0) { statsMsg = "No classes recorded yet."; } else if (pct < 75) { const needed = (3 * total) - (4 * attended); statsMsg = `You need to attend **${needed}** consecutive classes to reach 75%.`; } else { const canMiss = Math.floor((4 / 3 * attended) - total); statsMsg = `You are safe! You can miss **${canMiss}** classes and stay above 75%.`; } return { pct, statsMsg, total, attended, missed }; }
function updateAttLog(routineId, status) { const date = STATE.attSelectedDate; let log = STATE.attendanceLogs.find(l => l.routineId === routineId && l.date === date); if (log) { log.status = status; save(); renderAttendance(); ofetch('update_att_log.php', { id: log.id, status }); } else { const tempId = Date.now(); const lData = { id: tempId, routineId, date, status }; STATE.attendanceLogs.push(lData); save(); renderAttendance(); ofetch('add_att_log.php', lData, d => { const l = STATE.attendanceLogs.find(x => x.id === tempId); if (l) l.id = d.id; save(); }); } }
function renderAttendance() { const el = document.getElementById('attendanceList'); if (!el) return; if (!STATE.attSelectedDate) STATE.attSelectedDate = fmtDate(new Date()); const selDateObj = new Date(STATE.attSelectedDate + 'T00:00:00'); const dayOfWeek = selDateObj.getDay(); const todaysRoutines = STATE.attendanceRoutines.filter(r => parseInt(r.dayOfWeek) === dayOfWeek).sort((a, b) => (a.startTime || a.time) > (b.startTime || b.time) ? 1 : -1); let html = `<div class="section-header" style="margin-top:20px;"><div class="section-title">Classes for ${selDateObj.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</div></div>`; if (todaysRoutines.length === 0) { html += '<div class="empty-state"><div class="empty-icon">🏖️</div><p>No classes scheduled for today.</p></div>'; } else { html += todaysRoutines.map(r => { const log = STATE.attendanceLogs.find(l => l.routineId === r.id && l.date === STATE.attSelectedDate); const currentStatus = log ? log.status : null; const stats = calculateAttendanceStats(r.id); const timeStr = (r.startTime && r.endTime && r.startTime !== r.endTime) ? `${formatTime(r.startTime)} - ${formatTime(r.endTime)}` : (r.startTime || r.endTime || r.time ? formatTime(r.startTime || r.endTime || r.time) : '00:00'); return `<div class="att-card" style="border-left: 4px solid var(--accent); position: relative;"><div style="position: absolute; top: 16px; right: 16px; display: flex; gap: 8px;"><span onclick="openAttRoutineModalById(${r.id})" style="font-size:16px; color:var(--text3); cursor:pointer;" title="Edit Class">✏️</span><span onclick="deleteAttRoutine(event, ${r.id})" style="font-size:16px; color:var(--text3); cursor:pointer;" title="Delete Class">🗑</span></div><div class="att-header" style="padding-right: 50px;"><div class="att-title">${r.subject}</div></div><div style="font-size:12px; color:var(--text2); margin-top:4px;">⏰ ${timeStr} &nbsp;|&nbsp; 🏫 Room: ${r.room || 'N/A'}</div><div style="display:flex; justify-content:space-between; margin-top:12px; margin-bottom:8px; font-size:11px; color:var(--text2); font-family: 'Syne', sans-serif;"><span><b>Total Classes:</b> <span style="color:var(--text); font-size: 13px;">${stats.total}</span></span><span><b>Attended:</b> <span style="color:var(--green); font-size: 13px;">${stats.attended}</span></span><span><b>Missed:</b> <span style="color:var(--red); font-size: 13px;">${stats.missed}</span></span></div><div class="att-bar-bg" style="height: 4px;"><div class="att-bar-fill" style="width:${stats.pct}%; background: ${stats.pct >= 75 ? 'var(--green)' : 'var(--red)'}"></div></div><div style="display: flex; justify-content: space-between; font-size:11px; color:var(--text3); margin-bottom:12px;"><span>${stats.statsMsg}</span><span style="font-weight: 700; color: ${stats.pct >= 75 ? 'var(--green)' : 'var(--red)'};">${stats.pct.toFixed(1)}%</span></div><div class="att-controls" style="display:flex; gap:8px;"><button class="btn-secondary" style="flex:1; padding:8px; font-size:12px; background: ${currentStatus === 'attended' ? 'var(--green)' : 'var(--surface2)'}; color: ${currentStatus === 'attended' ? '#000' : 'var(--text)'};" onclick="updateAttLog(${r.id}, 'attended')">✅ Attended</button><button class="btn-secondary" style="flex:1; padding:8px; font-size:12px; background: ${currentStatus === 'missed' ? 'var(--red)' : 'var(--surface2)'}; color: ${currentStatus === 'missed' ? '#fff' : 'var(--text)'};" onclick="updateAttLog(${r.id}, 'missed')">❌ Missed</button><button class="btn-secondary" style="flex:1; padding:8px; font-size:12px; background: ${currentStatus === 'cancelled' ? 'var(--accent3)' : 'var(--surface2)'}; color: ${currentStatus === 'cancelled' ? '#000' : 'var(--text)'};" onclick="updateAttLog(${r.id}, 'cancelled')">⏸️ Cancel</button></div></div>`; }).join(''); } el.innerHTML = html; }

// ============================================================
// ACADEMIC
// ============================================================
let activeAcademicFilter = 'all';

function setAcademicFilter(filter) {
    activeAcademicFilter = filter;
    renderAcademic();
}

function toggleAcademicPrepared(e, id) {
    if (e) e.stopPropagation();
    const a = STATE.academic.find(x => x.id === id);
    if (!a) return;
    a.prepared = !a.prepared;
    save();
    renderAcademic();
    renderDashboard();
    renderPlanner();
    ofetch('update_academic.php', { id, prepared: a.prepared });
    toast(a.prepared ? 'Marked as Prepared! ✅' : 'Marked as Not Prepared');
}

function saveAcademic() {
    const subject = document.getElementById('acadSubject').value.trim();
    if (!subject) return toast('Need a subject / course code!');
    const editId = document.getElementById('academicModal').dataset.editId;
    const reminder = document.getElementById('acadReminderOpt')?.value || 'none';
    const customVal = document.getElementById('acadCustomPicker')?.value || '';
    const preparedChecked = document.getElementById('acadPrepared')?.checked || false;
    const aData = {
        subject,
        type: document.getElementById('acadType').value,
        date: document.getElementById('acadDate').value,
        time: document.getElementById('acadTime')?.value || '',
        room: document.getElementById('acadRoom')?.value || '',
        desc: document.getElementById('acadDesc').value,
        note: document.getElementById('acadNote').value,
        reminder: persistReminderValue(reminder, customVal),
        customReminderTime: customVal,
        prepared: preparedChecked
    };
    if (editId) {
        aData.id = parseInt(editId);
        const idx = STATE.academic.findIndex(x => x.id === aData.id);
        if (idx >= 0) STATE.academic[idx] = aData;
        scheduleAcademicNotification(aData);
        renderCalendar(); renderAcademic(); renderDashboard(); renderPlanner(); closeModal('academicModal'); save(); toast('Updated! 🎓');
        ofetch('update_academic.php', aData);
    } else {
        const tempId = Date.now();
        aData.id = tempId;
        STATE.academic.push(aData);
        scheduleAcademicNotification(aData);
        renderCalendar(); renderAcademic(); renderDashboard(); renderPlanner(); closeModal('academicModal'); save(); toast('Saved! 🎓');
        ofetch('add_academic.php', aData, d => {
            const a = STATE.academic.find(x => x.id === tempId);
            if (a) { a.id = d.id; onIdRemapped('acad', tempId, d.id); }
            renderCalendar(); renderAcademic(); renderDashboard(); renderPlanner(); save();
        });
    }
}
function delAcademic(e, id) {
    if (e) e.stopPropagation();
    if (!confirm('Are you sure you want to delete this academic event?')) return;
    STATE.academic = STATE.academic.filter(a => a.id !== id);
    scheduleItemNotification(`acad_${id}`, null, null, null);
    renderCalendar(); renderAcademic(); renderDashboard(); renderPlanner(); save(); toast('Deleted!');
    ofetch('delete_academic.php', { id });
}
function openAcademicModal() {
    document.getElementById('academicModalTitle').textContent = 'New Academic Event';
    document.getElementById('acadSubject').value = '';
    document.getElementById('acadDate').value = '';
    if (document.getElementById('acadTime')) document.getElementById('acadTime').value = '';
    if (document.getElementById('acadRoom')) document.getElementById('acadRoom').value = '';
    document.getElementById('acadDesc').value = '';
    document.getElementById('acadNote').value = '';
    if (document.getElementById('acadPrepared')) document.getElementById('acadPrepared').checked = false;
    if (document.getElementById('acadReminderOpt')) document.getElementById('acadReminderOpt').value = 'none';
    if (document.getElementById('acadCustomPickerRow')) document.getElementById('acadCustomPickerRow').style.display = 'none';
    delete document.getElementById('academicModal').dataset.editId;
    document.getElementById('academicModal').classList.add('open');
}
function openAcademicModalById(id) {
    const a = STATE.academic.find(x => x.id === id);
    if (!a) return;
    document.getElementById('academicModalTitle').textContent = 'Edit Academic Event';
    document.getElementById('acadSubject').value = a.subject;
    document.getElementById('acadType').value = a.type;
    document.getElementById('acadDate').value = a.date || '';
    if (document.getElementById('acadTime')) document.getElementById('acadTime').value = a.time || '';
    if (document.getElementById('acadRoom')) document.getElementById('acadRoom').value = a.room || '';
    document.getElementById('acadDesc').value = a.desc || '';
    document.getElementById('acadNote').value = a.note || '';
    if (document.getElementById('acadPrepared')) document.getElementById('acadPrepared').checked = !!a.prepared;
    setReminderUI('acad', a.reminder);
    if (document.getElementById('acadCustomPicker')) document.getElementById('acadCustomPicker').value = a.customReminderTime || '';
    document.getElementById('academicModal').dataset.editId = a.id;
    document.getElementById('academicModal').classList.add('open');
}
function renderAcademic() {
    const el = document.getElementById('academicList');
    if (!el) return;

    const countEl = document.getElementById('acadComingUpCount');
    if (countEl) {
        const upcoming = STATE.academic.filter(a => !a.date || new Date(a.date + 'T23:59:59') >= new Date());
        const prepCount = upcoming.filter(a => a.prepared).length;
        countEl.textContent = `${prepCount} of ${upcoming.length} prepared`;
    }

    if (!STATE.academic.length) {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">🎓</div><p>No upcoming exams or projects.<br>Tap <strong>+</strong> to add one!</p></div>';
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let filtered = [...STATE.academic];
    if (activeAcademicFilter === 'prepared') filtered = filtered.filter(a => a.prepared);
    else if (activeAcademicFilter === 'unprepared') filtered = filtered.filter(a => !a.prepared);

    const sorted = filtered.sort((a, b) => new Date(a.date || '9999-12-31') - new Date(b.date || '9999-12-31'));

    const next7Days = [];
    const later = [];
    const past = [];

    sorted.forEach(a => {
        if (!a.date) {
            later.push(a);
            return;
        }
        const evDate = new Date(a.date + 'T00:00:00');
        const diffTime = evDate - today;
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
            past.push(a);
        } else if (diffDays <= 7) {
            next7Days.push({ a, diffDays });
        } else {
            later.push({ a, diffDays });
        }
    });

    let html = `<div style="display:flex; gap:8px; margin-bottom:12px;">
        <div class="filter-tab ${activeAcademicFilter === 'all' ? 'active' : ''}" onclick="setAcademicFilter('all')">All</div>
        <div class="filter-tab ${activeAcademicFilter === 'prepared' ? 'active' : ''}" onclick="setAcademicFilter('prepared')">✅ Prepared</div>
        <div class="filter-tab ${activeAcademicFilter === 'unprepared' ? 'active' : ''}" onclick="setAcademicFilter('unprepared')">⏳ Not Prepared</div>
    </div>`;

    const renderCard = (itemObj) => {
        const a = itemObj.a || itemObj;
        const diffDays = itemObj.diffDays !== undefined ? itemObj.diffDays : null;

        let monthName = 'OCT';
        let dayNum = '12';
        let dayOfWeek = 'MON';

        if (a.date) {
            try {
                const dObj = new Date(a.date + 'T00:00:00');
                monthName = dObj.toLocaleDateString('en', { month: 'short' }).toUpperCase();
                dayNum = dObj.getDate();
                dayOfWeek = dObj.toLocaleDateString('en', { weekday: 'short' }).toUpperCase();
            } catch (e) {}
        }

        let countdownText = '';
        if (diffDays !== null) {
            if (diffDays === 0) countdownText = 'Today';
            else if (diffDays === 1) countdownText = 'Tomorrow';
            else if (diffDays > 1) countdownText = `in ${diffDays} days`;
            else countdownText = `${Math.abs(diffDays)} days ago`;
        }

        let badgeColor = '#7c6ef5';
        const typeLower = (a.type || '').toLowerCase();
        if (typeLower.includes('quiz') || typeLower.includes('test')) badgeColor = '#f5a623';
        else if (typeLower.includes('report') || typeLower.includes('assignment') || typeLower.includes('presentation')) badgeColor = '#f5647c';
        else if (typeLower.includes('midterm') || typeLower.includes('ct')) badgeColor = '#7c6ef5';
        else if (typeLower.includes('final') || typeLower.includes('exam')) badgeColor = '#3b82f6';
        else if (typeLower.includes('project') || typeLower.includes('lab')) badgeColor = '#10b981';

        let typeIcon = '📋';
        if (typeLower.includes('quiz')) typeIcon = '❓';
        else if (typeLower.includes('report') || typeLower.includes('assignment')) typeIcon = '📝';
        else if (typeLower.includes('midterm') || typeLower.includes('final') || typeLower.includes('exam')) typeIcon = '🎓';
        else if (typeLower.includes('project')) typeIcon = '💻';

        const cardBorder = a.prepared ? 'border:1px solid var(--green);' : '';
        const prepBadge = a.prepared ? `<span style="background:rgba(16,185,129,0.15); color:var(--green); font-size:11px; font-weight:700; padding:2px 8px; border-radius:10px;">Prepared ✅</span>` : (diffDays !== null && diffDays <= 7 && diffDays >= 0 ? `<span style="background:rgba(245,158,11,0.15); color:var(--yellow); font-size:11px; font-weight:600; padding:2px 8px; border-radius:10px;">Not prepared</span>` : '');

        return `<div class="card" style="display:flex; gap:14px; align-items:flex-start; cursor:pointer; position:relative; transition:transform 0.15s ease; ${cardBorder}" onclick="openAcademicModalById(${a.id})">
            <div style="background:${badgeColor}; color:#ffffff; border-radius:14px; padding:10px 8px; text-align:center; min-width:52px; flex-shrink:0; box-shadow:0 4px 12px rgba(0,0,0,0.15);">
                <div style="font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; opacity:0.9;">${monthName}</div>
                <div style="font-size:22px; font-weight:800; line-height:1.1; margin:2px 0;">${dayNum}</div>
                <div style="font-size:9px; font-weight:700; text-transform:uppercase; opacity:0.9;">${dayOfWeek}</div>
            </div>
            <div style="flex:1; min-width:0;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span style="font-size:13px;">${typeIcon}</span>
                        <span style="font-size:12px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:0.5px;">${escapeHtml(a.type || 'Exam')}</span>
                        ${prepBadge}
                    </div>
                    <div style="display:flex; align-items:center; gap:8px;">
                        ${countdownText ? `<span style="background:var(--surface2); color:var(--text2); font-size:11px; font-weight:600; padding:3px 8px; border-radius:12px; border:1px solid var(--border);">${countdownText}</span>` : ''}
                        <button class="btn-secondary" onclick="toggleAcademicPrepared(event, ${a.id})" style="font-size:11px; padding:3px 8px; background:${a.prepared ? 'var(--green)' : 'var(--surface2)'}; color:${a.prepared ? '#000' : 'var(--text)'}; border-radius:8px;">${a.prepared ? '✓ Prepared' : 'Mark Prepared'}</button>
                        <span onclick="delAcademic(event, ${a.id})" style="color:var(--text3); font-size:14px; cursor:pointer; padding:2px;" title="Delete">🗑️</span>
                    </div>
                </div>
                <div style="font-size:15px; font-weight:700; color:var(--text); margin-bottom:2px; line-height:1.3;">${escapeHtml(a.subject)}</div>
                ${(a.time || a.room) ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:8px;">
                    ${a.time ? `<span style="background:var(--surface2); color:var(--text); font-size:11px; font-weight:600; padding:4px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;">🕒 ${formatTime(a.time)}</span>` : ''}
                    ${a.room ? `<span style="background:var(--surface2); color:var(--text); font-size:11px; font-weight:600; padding:4px 8px; border-radius:8px; display:inline-flex; align-items:center; gap:4px;">🚪 ${escapeHtml(a.room)}</span>` : ''}
                </div>` : ''}
                ${a.desc ? `<div style="font-size:12px; color:var(--text2); margin-top:8px; line-height:1.4;">${escapeHtml(a.desc)}</div>` : ''}
                ${a.note ? `<div style="font-size:11px; color:var(--text3); margin-top:6px; font-style:italic; border-top:1px dashed var(--border); padding-top:4px;">${escapeHtml(a.note)}</div>` : ''}
            </div>
        </div>`;
    };

    if (next7Days.length > 0) {
        html += `<div style="font-size:11px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:1px; margin:4px 0 10px; padding:0 4px;">Next 7 Days</div>`;
        html += next7Days.map(renderCard).join('');
    }

    if (later.length > 0) {
        html += `<div style="font-size:11px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:1px; margin:20px 0 10px; padding:0 4px;">Later</div>`;
        html += later.map(renderCard).join('');
    }

    if (past.length > 0) {
        html += `<div style="font-size:11px; font-weight:700; color:var(--text3); text-transform:uppercase; letter-spacing:1px; margin:20px 0 10px; padding:0 4px;">Past</div>`;
        html += past.map(renderCard).join('');
    }

    el.innerHTML = html;
}

// ============================================================
// EXPENSES
// ============================================================
function getAccountBalance(accountId) { const acc = STATE.accounts.find(a => a.id == accountId); const opening = parseFloat(acc ? acc.balance : 0) || 0; const txSum = STATE.expenses.filter(e => e.accountId == accountId).reduce((s, e) => s - (parseFloat(e.amount) || 0), 0); return opening + txSum; }
function renderExpenses() {
    if (!STATE.activeAccountId) {
        const mv = document.getElementById('expensesMainView');
        const dv = document.getElementById('transactionDetailView');
        if (mv) mv.style.display = 'block';
        if (dv) dv.style.display = 'none';
    }
    const el = document.getElementById('accountDisplay');
    if (!el) return;
    if (!STATE.accounts || STATE.accounts.length === 0) {
        el.innerHTML = `<div class="empty-state" style="grid-column:span 2"><div class="empty-icon">💳</div><p>No accounts yet.<br>Tap <strong>+ Account</strong> to create one.</p></div>`;
        return;
    }
    const q = (document.getElementById('accountSearchInput')?.value || '').toLowerCase().trim();
    let accountsList = STATE.accounts;
    if (q) {
        accountsList = accountsList.filter(acc => (acc.name || '').toLowerCase().includes(q));
    }
    if (accountsList.length === 0) {
        el.innerHTML = `<div class="empty-state" style="grid-column:span 2"><div class="empty-icon">💳</div><p>No matching accounts found.</p></div>`;
        return;
    }
    el.innerHTML = accountsList.map(acc => {
        const txCount = STATE.expenses.filter(e => e.accountId == acc.id).length;
        const bal = getAccountBalance(acc.id);
        return `<div onclick="openAccountDetail(${acc.id})" style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:18px;cursor:pointer;transition:all 0.2s;min-width:0;"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">Account</div><div style="font-family:'Syne',sans-serif;font-size:18px;font-weight:700;margin-bottom:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(acc.name)}</div><div style="font-family:'Syne',sans-serif;font-size:26px;font-weight:800;color:${bal >= 0 ? 'var(--accent2)' : 'var(--red)'};">${bal >= 0 ? '' : '-'}${Math.abs(Math.round(bal))}</div><div style="font-size:10px;color:var(--text3);margin-top:8px;">${txCount} transaction${txCount !== 1 ? 's' : ''}</div></div>`;
    }).join('');
}
function openAccountModal() { const m = document.getElementById('accountModal'); if (!m) return; document.getElementById('accountName').value = ''; document.getElementById('accountInitial').value = '0'; m.classList.add('open'); }
function saveAccount() {
    const name = document.getElementById('accountName').value.trim();
    const balance = parseFloat(document.getElementById('accountInitial').value) || 0;
    if (!name) return toast('Please enter an account name');
    const tempId = Date.now();
    const accData = { id: tempId, name, balance, pendingSync: true };
    STATE.accounts.push(accData);
    renderExpenses();
    closeModal('accountModal');
    save();
    toast('Account created! 💳');
    ofetch('add_account.php', { id: tempId, name, balance }, d => {
        const a = STATE.accounts.find(x => x.id === tempId);
        if (a) { a.id = d.id; a.pendingSync = false; }
        if (STATE.dashConfig.accountId == tempId) STATE.dashConfig.accountId = String(d.id); // Reconcile Pin
        renderExpenses(); closeModal('accountModal'); renderDashboard(); save();
    });
} // <--- THIS WAS THE FATAL MISSING BRACKET

let activeExpenseCategoryFilter = 'all';
let activeExpenseSort = 'date-desc';

function filterExpenseCategory(cat, accountId) {
    if (activeExpenseCategoryFilter === cat) {
        activeExpenseCategoryFilter = 'all';
    } else {
        activeExpenseCategoryFilter = cat;
    }
    renderTransactions(accountId);
}

function setExpenseSort(sortVal, accountId) {
    activeExpenseSort = sortVal;
    renderTransactions(accountId);
}

function hideTransactionDetail() {
    const txDetail = document.getElementById('transactionDetailView');
    const expMain = document.getElementById('expensesMainView');
    if (txDetail) txDetail.style.display = 'none';
    if (expMain) expMain.style.display = 'block';
    STATE.activeAccountId = null;
    const searchEl = document.getElementById('expenseSearchInput');
    if (searchEl) searchEl.value = '';
    if (typeof renderExpenses === 'function') renderExpenses();
}

function openAccountDetail(id) {
    STATE.activeAccountId = id;
    activeExpenseCategoryFilter = 'all';
    activeExpenseSort = 'date-desc';
    const acc = STATE.accounts.find(a => a.id == id);
    if (!acc) return;
    document.getElementById('expensesMainView').style.display = 'none';
    document.getElementById('transactionDetailView').style.display = 'block';
    document.getElementById('accountNameTitle').innerHTML = `${escapeHtml(acc.name)} <span onclick="deleteAccount(${acc.id})" style="font-size:16px;cursor:pointer;color:var(--red);margin-left:12px;padding:4px;" title="Delete Account">🗑️</span>`;
    const searchEl = document.getElementById('expenseSearchInput');
    if (searchEl) searchEl.value = '';
    const sortEl = document.getElementById('expenseSortSelect');
    if (sortEl) sortEl.value = 'date-desc';
    renderTransactions(id);
}

let editingExpenseId = null;

function openTransactionModal() {
    if (!STATE.accounts || STATE.accounts.length === 0) {
        toast('No accounts found. Please create an account first!');
        openAccountModal();
        return;
    }

    editingExpenseId = null;
    const titleEl = document.querySelector('#transactionModal .modal-title');
    if (titleEl) titleEl.textContent = 'Add Expense';

    const selEl = document.getElementById('transAccountSelect');
    if (selEl) {
        let options = '';
        STATE.accounts.forEach(acc => {
            const isSelected = STATE.activeAccountId ? (acc.id == STATE.activeAccountId) : (acc.id == (STATE.dashConfig.accountId || STATE.accounts[0]?.id));
            options += `<option value="${acc.id}" ${isSelected ? 'selected' : ''}>${escapeHtml(acc.name)}</option>`;
        });
        selEl.innerHTML = options;
    }

    const m = document.getElementById('transactionModal');
    if (!m) return toast('Modal not found!');
    document.getElementById('transAmount').value = '';
    document.getElementById('transNote').value = '';
    document.getElementById('transCategory').value = 'Food';
    m.classList.add('open');
}

function editExpense(id) {
    const exp = STATE.expenses.find(e => e.id == id);
    if (!exp) return toast('Expense entry not found');
    editingExpenseId = id;

    const titleEl = document.querySelector('#transactionModal .modal-title');
    if (titleEl) titleEl.textContent = 'Edit Expense';

    const selEl = document.getElementById('transAccountSelect');
    if (selEl) {
        let options = '';
        STATE.accounts.forEach(acc => {
            const isSelected = (acc.id == exp.accountId);
            options += `<option value="${acc.id}" ${isSelected ? 'selected' : ''}>${escapeHtml(acc.name)}</option>`;
        });
        selEl.innerHTML = options;
    }

    const m = document.getElementById('transactionModal');
    if (!m) return toast('Modal not found!');

    document.getElementById('transAmount').value = Math.abs(parseFloat(exp.amount) || 0);
    document.getElementById('transNote').value = exp.note || '';

    const catSelect = document.getElementById('transCategory');
    if (catSelect) {
        let found = false;
        for (let i = 0; i < catSelect.options.length; i++) {
            if (catSelect.options[i].value === exp.category) {
                catSelect.selectedIndex = i;
                found = true;
                break;
            }
        }
        if (!found && exp.category) {
            const opt = document.createElement('option');
            opt.value = exp.category;
            opt.textContent = exp.category;
            catSelect.appendChild(opt);
            catSelect.value = exp.category;
        }
    }
    m.classList.add('open');
}

function openAddFundModal() { const acc = STATE.accounts.find(a => a.id == STATE.activeAccountId); if (navigator.onLine && acc && acc.pendingSync) return toast('⏳ Waiting for cloud sync. Try again in a second!'); const m = document.getElementById('addFundModal'); if (!m) return toast('Fund modal not found!'); document.getElementById('fundAmount').value = ''; document.getElementById('fundNote').value = ''; m.classList.add('open'); }
function saveAddFund() { const amount = parseFloat(document.getElementById('fundAmount').value); const note = document.getElementById('fundNote').value.trim(); const accountId = STATE.activeAccountId; if (!amount || amount <= 0) return toast('Enter a valid amount'); if (!accountId) return toast('No account selected'); const now = new Date(); const dateStr = fmtDate(now); const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0'); const storedAmount = -Math.abs(amount); const tempId = Date.now(); const expenseData = { id: tempId, accountId, amount: storedAmount, category: 'Deposit', note: note || 'Added Funds', date: dateStr, time: timeStr }; STATE.expenses.push(expenseData); save(); renderTransactions(accountId); renderExpenses(); renderDashboard(); closeModal('addFundModal'); toast('Funds added! 💰'); ofetch('add_expense.php', expenseData, d => { const exp = STATE.expenses.find(e => e.id === tempId); if (exp) { exp.id = Number(d.id); save(); renderTransactions(accountId); } }); }

function saveTransaction() {
    const amount = parseFloat(document.getElementById('transAmount').value);
    const category = document.getElementById('transCategory').value;
    const note = document.getElementById('transNote').value.trim();

    const selAccount = document.getElementById('transAccountSelect')?.value;
    const accountId = selAccount ? parseInt(selAccount) : STATE.activeAccountId;

    if (!amount || amount <= 0) return toast('Enter a valid amount');
    if (!accountId) return toast('Please select or create an account first!');

    if (editingExpenseId !== null) {
        const exp = STATE.expenses.find(e => e.id == editingExpenseId);
        if (exp) {
            const isIncome = parseFloat(exp.amount) < 0 || exp.category === 'Deposit';
            exp.amount = isIncome ? -Math.abs(amount) : Math.abs(amount);
            exp.category = category;
            exp.note = note;
            exp.accountId = accountId;

            save();
            if (STATE.activeAccountId) renderTransactions(STATE.activeAccountId);
            renderExpenses();
            renderDashboard();
            closeModal('transactionModal');
            toast('Transaction updated! ✅');
            ofetch('update_expense.php', exp);
        }
        editingExpenseId = null;
        return;
    }

    const now = new Date();
    const dateStr = fmtDate(now);
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');
    const tempId = Date.now();
    const expenseData = { id: tempId, accountId, amount, category, note, date: dateStr, time: timeStr };

    STATE.expenses.push(expenseData);
    save();
    if (STATE.activeAccountId) renderTransactions(STATE.activeAccountId);
    renderExpenses();
    renderDashboard();
    closeModal('transactionModal');
    toast('Saved! ✅');
    ofetch('add_expense.php', expenseData, d => {
        const exp = STATE.expenses.find(e => e.id === tempId);
        if (exp) {
            exp.id = Number(d.id);
            save();
            if (STATE.activeAccountId) renderTransactions(STATE.activeAccountId);
        }
    });
}
function deleteExpense(btn) { const expenseId = btn.getAttribute('data-expense-id'); const accountId = btn.getAttribute('data-account-id'); if (!expenseId || expenseId === 'undefined') return toast('Cannot delete: missing ID.'); if (!confirm('Delete this transaction?')) return; STATE.expenses = STATE.expenses.filter(ex => ex.id != expenseId); renderTransactions(accountId); renderExpenses(); renderDashboard(); save(); toast('Transaction deleted 🗑️'); ofetch('delete_expense.php', { id: expenseId }); }
function deleteAccount(id) { if (!confirm('Delete this account and all its transactions? This cannot be undone.')) return; STATE.accounts = STATE.accounts.filter(a => a.id != id); STATE.expenses = STATE.expenses.filter(e => e.accountId != id); renderExpenses(); hideTransactionDetail(); renderDashboard(); save(); toast('Account deleted 🗑️'); ofetch('delete_account.php', { id }); }

function renderTransactions(accountId) {
    const list = document.getElementById('transactionList');
    if (!list) return;
    const acc = STATE.accounts.find(a => a.id == accountId);
    if (!acc) return;

    let trans = STATE.expenses.filter(e => e.accountId == accountId);

    const expensesOnly = trans.filter(t => parseFloat(t.amount) > 0);
    const totalSpent = expensesOnly.reduce((s, t) => s + parseFloat(t.amount || 0), 0);
    const bal = getAccountBalance(accountId);

    const categoryIcons = {
        'Food': '🍔', 'Transport': '🚗', 'Rent': '🏠', 'Shopping': '🛍️',
        'Health': '💊', 'Entertainment': '🎮', 'Education': '📚',
        'Utilities': '💡', 'Other': '📌', 'Deposit': '💰'
    };
    const catColors = ['#7c6ef5', '#5de8c1', '#f5a623', '#f5647c', '#64c8f5', '#c87cf5', '#f57c64'];

    const catTotals = {};
    expensesOnly.forEach(t => {
        catTotals[t.category] = (catTotals[t.category] || 0) + parseFloat(t.amount || 0);
    });
    const catEntries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);

    let html = `<div style="background:linear-gradient(135deg,rgba(124,110,245,0.12),rgba(93,232,193,0.06));border:1px solid rgba(124,110,245,0.25);border-radius:var(--radius);padding:20px;margin-bottom:16px;">
        <div style="font-size:10px;color:var(--text2);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">Current Balance</div>
        <div style="font-family:'Syne',sans-serif;font-size:38px;font-weight:800;color:${bal >= 0 ? 'var(--accent2)' : 'var(--red)'};line-height:1;">${bal.toFixed(2)}</div>
        <div style="display:flex;gap:24px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
            <div><div style="font-size:10px;color:var(--text3);text-transform:uppercase;">Total Spent</div><div style="font-size:18px;font-weight:700;color:var(--red);margin-top:2px;">-${totalSpent.toFixed(2)}</div></div>
            <div><div style="font-size:10px;color:var(--text3);text-transform:uppercase;">Transactions</div><div style="font-size:18px;font-weight:700;color:var(--text);margin-top:2px;">${trans.length}</div></div>
        </div>
    </div>`;

    if (catEntries.length > 0) {
        html += `<div style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <div style="font-family:'Syne',sans-serif;font-size:14px;font-weight:700;">Spending by Category</div>
                <div style="font-size:11px; color:var(--text3);">Tap category to filter</div>
            </div>`;

        catEntries.forEach(([cat, amt], i) => {
            const pct = totalSpent > 0 ? (amt / totalSpent * 100) : 0;
            const color = catColors[i % catColors.length];
            const icon = categoryIcons[cat] || '📌';
            const isSelected = activeExpenseCategoryFilter === cat;

            html += `<div onclick="filterExpenseCategory('${escapeHtml(cat)}', ${accountId})" style="margin-bottom:10px; padding:8px 10px; border-radius:8px; cursor:pointer; background:${isSelected ? 'rgba(124,110,245,0.18)' : 'transparent'}; border:${isSelected ? '1px solid var(--accent)' : '1px solid transparent'}; transition:all 0.15s ease;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <div style="display:flex;align-items:center;gap:6px;font-size:13px;">
                        <span>${icon}</span>
                        <span style="font-weight:${isSelected ? '700' : '500'}; color:${isSelected ? 'var(--accent2)' : 'var(--text)'};">${escapeHtml(cat)}</span>
                    </div>
                    <div>
                        <span style="font-size:13px;font-weight:700;color:var(--red);">${parseFloat(amt).toFixed(2)}</span>
                        <span style="font-size:10px;color:var(--text3);margin-left:6px;">${pct.toFixed(0)}%</span>
                    </div>
                </div>
                <div style="height:6px;background:var(--surface3);border-radius:3px;overflow:hidden;">
                    <div style="height:100%;width:${pct}%;background:${color};border-radius:3px;transition:width 0.5s;"></div>
                </div>
            </div>`;
        });
        html += `</div>`;
    }

    const searchVal = document.getElementById('expenseSearchInput')?.value || '';

    if (activeExpenseCategoryFilter !== 'all') {
        trans = trans.filter(t => t.category === activeExpenseCategoryFilter);
    }

    const q = searchVal.trim().toLowerCase();
    if (q) {
        trans = trans.filter(t =>
            (t.note || '').toLowerCase().includes(q) ||
            (t.category || '').toLowerCase().includes(q) ||
            (t.date || '').includes(q) ||
            (t.time || '').includes(q) ||
            (t.amount || '').toString().includes(q)
        );
    }

    if (activeExpenseSort === 'date-asc') {
        trans.sort((a, b) => new Date((a.date || '1970-01-01') + 'T' + (a.time || '00:00:00')) - new Date((b.date || '1970-01-01') + 'T' + (b.time || '00:00:00')));
    } else if (activeExpenseSort === 'amount-desc') {
        trans.sort((a, b) => Math.abs(parseFloat(b.amount || 0)) - Math.abs(parseFloat(a.amount || 0)));
    } else if (activeExpenseSort === 'amount-asc') {
        trans.sort((a, b) => Math.abs(parseFloat(a.amount || 0)) - Math.abs(parseFloat(b.amount || 0)));
    } else if (activeExpenseSort === 'category') {
        trans.sort((a, b) => (a.category || '').localeCompare(b.category || ''));
    } else {
        trans.sort((a, b) => new Date((b.date || '1970-01-01') + 'T' + (b.time || '00:00:00')) - new Date((a.date || '1970-01-01') + 'T' + (a.time || '00:00:00')));
    }

    if (trans.length === 0) {
        html += `<div class="empty-state"><div class="empty-icon">💸</div><p>No matching expenses found.</p></div>`;
    } else {
        if (activeExpenseSort === 'date-desc' || activeExpenseSort === 'date-asc') {
            const groups = {};
            trans.forEach(t => {
                const d = t.date || 'Unknown';
                if (!groups[d]) groups[d] = [];
                groups[d].push(t);
            });
            const todayStr = fmtDate(new Date());
            const sortedDates = Object.keys(groups).sort((a, b) => activeExpenseSort === 'date-asc' ? new Date(a) - new Date(b) : new Date(b) - new Date(a));

            sortedDates.forEach(date => {
                const dayTotal = groups[date].filter(t => t.amount > 0).reduce((s, t) => s + parseFloat(t.amount || 0), 0);
                let displayDate;
                try {
                    displayDate = date === todayStr ? 'Today' : new Date(date + 'T00:00:00').toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
                } catch (e) {
                    displayDate = date;
                }
                html += `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:1px;margin:16px 0 8px;padding:0 4px;">
                    <span>${displayDate}</span>
                    <span style="color:var(--red);">-${dayTotal.toFixed(2)}</span>
                </div>`;
                groups[date].forEach(t => {
                    html += renderSingleTransactionCard(t, accountId, categoryIcons);
                });
            });
        } else {
            trans.forEach(t => {
                html += renderSingleTransactionCard(t, accountId, categoryIcons);
            });
        }
    }

    list.innerHTML = html;
}

function renderSingleTransactionCard(t, accountId, categoryIcons) {
    const isIncome = parseFloat(t.amount) < 0;
    const displayAmt = Math.abs(parseFloat(t.amount)).toFixed(2);
    const amtSign = isIncome ? '+' : '-';
    const amtColor = isIncome ? 'var(--green)' : 'var(--red)';
    const icon = isIncome ? '💰' : (categoryIcons[t.category] || '📌');
    let timeDisplay = '';
    if (t.time) {
        const [h, m] = t.time.split(':').map(Number);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const dh = h > 12 ? h - 12 : h === 0 ? 12 : h;
        timeDisplay = `${dh}:${String(m).padStart(2, '0')} ${ampm}`;
    }
    return `<div style="display:flex;align-items:center;gap:12px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;margin-bottom:8px;">
        <div style="width:44px;height:44px;border-radius:12px;background:${isIncome ? 'rgba(93,232,193,0.1)' : 'rgba(245,100,124,0.1)'};flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:22px;">${icon}</div>
        <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:600;">${escapeHtml(t.category)}</div>
            <div style="font-size:11px;color:var(--text2);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.note || 'No note')}</div>
            ${timeDisplay ? `<div style="font-size:10px;color:var(--text3);margin-top:3px;">🕐 ${timeDisplay} ${t.date ? ' • ' + escapeHtml(t.date) : ''}</div>` : ''}
        </div>
        <div style="text-align:right;flex-shrink:0;">
            <div style="font-family:'Syne',sans-serif;font-size:16px;font-weight:700;color:${amtColor};">${amtSign}${displayAmt}</div>
            <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:4px;">
                <button onclick="editExpense(${t.id})" style="background:none;border:none;font-size:16px;color:var(--text2);cursor:pointer;padding:2px;" title="Edit">✏️</button>
                <button data-expense-id="${t.id}" data-account-id="${accountId}" onclick="deleteExpense(this)" style="background:none;border:none;font-size:16px;color:var(--text3);cursor:pointer;padding:2px;" title="Delete">🗑</button>
            </div>
        </div>
    </div>`;
}

// ===================== NOTES (Google Keep style) =====================
const NOTE_COLORS = ['', '#7c6ef5', '#10b981', '#f59e0b', '#f5647c', '#06b6d4', '#c87cf5', '#f57c64', '#3b82f6', '#fb7185', '#34d399', '#fbbf24', '#38bdf8', '#c084fc'];
let noteChecklistMode = false;
let noteChecklistItems = [];
let noteColor = '';
let notesView = 'active';
let activeNoteTag = 'all';

// Ensure customTags exists in STATE
if (!STATE.customTags) STATE.customTags = [];

function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

function promptAddNewTag() {
    const t = prompt("Enter a new custom tag:");
    if (t && t.trim()) {
        const tag = t.trim().toLowerCase().replace(/^#+/, '');
        if (!STATE.customTags) STATE.customTags = [];
        if (!STATE.customTags.includes(tag)) {
            STATE.customTags.push(tag);
            save();
            renderNotes();
            toast(`Tag #${tag} added!`);
        }
    }
}

// NEW: Function to delete a tag globally
function deleteNoteTag(e, tagToDelete) {
    e.stopPropagation();
    if (!confirm(`Delete the tag #${tagToDelete}? This will remove it from all your notes.`)) return;

    // 1. Remove from saved custom tags list
    if (STATE.customTags) {
        STATE.customTags = STATE.customTags.filter(t => t !== tagToDelete);
    }

    // 2. Strip it from any existing notes
    STATE.notes.forEach(n => {
        if (n.tags && n.tags.includes(tagToDelete)) {
            n.tags = n.tags.filter(t => t !== tagToDelete);
            // Sync the updated note to the cloud
            ofetch('update_note.php', { id: n.id, tags: n.tags });
        }
    });

    // 3. Reset view if we were currently looking at the deleted tag
    if (activeNoteTag === tagToDelete) activeNoteTag = 'all';

    save();
    renderNotes();
    toast(`Tag #${tagToDelete} deleted.`);
}

function toggleHideNoteTag(e, tag) {
    e.stopPropagation();
    if (!STATE.hiddenNoteTags) STATE.hiddenNoteTags = [];
    const idx = STATE.hiddenNoteTags.indexOf(tag);
    if (idx !== -1) {
        STATE.hiddenNoteTags.splice(idx, 1);
        toast(`Tag #${tag} shown in All`);
    } else {
        STATE.hiddenNoteTags.push(tag);
        toast(`Tag #${tag} hidden from All`);
    }
    save();
    renderNotes();
}

function toggleHideLinkCategory(e, cat) {
    e.stopPropagation();
    if (!STATE.hiddenLinkCategories) STATE.hiddenLinkCategories = [];
    const idx = STATE.hiddenLinkCategories.indexOf(cat);
    if (idx !== -1) {
        STATE.hiddenLinkCategories.splice(idx, 1);
        toast(`Category #${cat} shown in All`);
    } else {
        STATE.hiddenLinkCategories.push(cat);
        toast(`Category #${cat} hidden from All`);
    }
    save();
    renderLinks();
}

function setNoteTagFilter(tag) {
    activeNoteTag = tag;
    renderNotes();
}

function renderNoteModalTags(selectedTags = []) {
    const container = document.getElementById('noteModalTagSelector');
    if (!container) return;

    const allTags = new Set(STATE.customTags || []);
    STATE.notes.forEach(n => { if (n.tags) n.tags.forEach(t => allTags.add(t)); });

    container.innerHTML = Array.from(allTags).map(tag => {
        const isSelected = selectedTags.includes(tag);
        return `<label class="pill ${isSelected ? 'pill-accent' : ''}" style="border:1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}; cursor:pointer; font-size:11px; user-select:none; transition: 0.2s;">
                    <input type="checkbox" value="${escapeHtml(tag)}" ${isSelected ? 'checked' : ''} style="display:none;"
                           onchange="this.parentElement.classList.toggle('pill-accent', this.checked); this.parentElement.style.borderColor = this.checked ? 'var(--accent)' : 'var(--border)';">
                    #${escapeHtml(tag)}
                </label>`;
    }).join('');
}

function openNoteModal(id) {
    noteCancelled = false;
    const modal = document.getElementById('noteModal');
    let currentTags = [];

    if (id) {
        const n = STATE.notes.find(x => x.id === id);
        if (!n) return;
        modal.dataset.editId = n.id;
        document.getElementById('noteTitle').value = n.title || '';
        document.getElementById('noteBody').value = n.body || '';

        currentTags = n.tags || [];
        noteChecklistMode = !!n.checklist;
        noteChecklistItems = n.checklist ? JSON.parse(JSON.stringify(n.checklist)) : [];
        noteColor = n.color || '';
    } else {
        delete modal.dataset.editId;
        document.getElementById('noteTitle').value = '';
        document.getElementById('noteBody').value = '';

        currentTags = [];
        noteChecklistMode = false;
        noteChecklistItems = [];
        noteColor = '';
    }

    renderNoteModalTags(currentTags);
    renderNoteChecklistEditor();
    renderNoteColorPicker();
    if (typeof updateNoteStats === 'function') updateNoteStats();
    modal.classList.add('open');
}

function toggleNoteMode() { noteChecklistMode = !noteChecklistMode; renderNoteChecklistEditor(); }

function addNoteChecklistItem() {
    const input = document.getElementById('noteChecklistInput');
    const text = input.value.trim();
    if (!text) return;
    noteChecklistItems.push({ text, done: false });
    input.value = '';
    renderNoteChecklistEditor();
}
function updateNoteChecklistItemText(idx, newText) {
    if (noteChecklistItems[idx]) {
        noteChecklistItems[idx].text = newText;
    }
}
function removeNoteChecklistItem(idx) { noteChecklistItems.splice(idx, 1); renderNoteChecklistEditor(); }
function toggleNoteChecklistItemEditor(idx) { noteChecklistItems[idx].done = !noteChecklistItems[idx].done; renderNoteChecklistEditor(); }

function renderNoteChecklistEditor() {
    const bodyEl = document.getElementById('noteBody');
    const editorEl = document.getElementById('noteChecklistEditor');
    if (bodyEl) bodyEl.style.display = noteChecklistMode ? 'none' : 'block';
    if (editorEl) editorEl.style.display = noteChecklistMode ? 'block' : 'none';

    const listEl = document.getElementById('noteChecklistItemsList');
    if (listEl) {
        listEl.innerHTML = noteChecklistItems.map((it, i) => `
                <div class="checklist-row">
                    <input type="checkbox" ${it.done ? 'checked' : ''} onchange="toggleNoteChecklistItemEditor(${i})">
                    <input type="text" class="checklist-text-input ${it.done ? 'done' : ''}" value="${escapeHtml(it.text)}" oninput="updateNoteChecklistItemText(${i}, this.value)" placeholder="Checklist item...">
                    <span class="remove-x" onclick="removeNoteChecklistItem(${i})">✕</span>
                </div>`).join('');
    }
    const modeBtn = document.getElementById('noteModeBtn');
    if (modeBtn) modeBtn.textContent = noteChecklistMode ? '📝 Switch to Text' : '☑️ Switch to Checklist';
}

function renderNoteColorPicker() {
    const picker = document.getElementById('noteColorPicker');
    if (picker) {
        picker.innerHTML = NOTE_COLORS.map(c => `
                <div class="color-swatch ${c === noteColor ? 'selected' : ''}"
                     style="background:${c || 'var(--surface2)'}"
                     onclick="pickNoteColor('${c}')"></div>`).join('');
    }
}
function pickNoteColor(c) { noteColor = c; renderNoteColorPicker(); }

function cancelNote() {
    noteCancelled = true;
    closeModal('noteModal');
}

function autoSaveNoteOnClose(isExplicitSave = false) {
    const titleEl = document.getElementById('noteTitle');
    const bodyEl = document.getElementById('noteBody');
    if (!titleEl) return;
    const title = titleEl.value.trim();
    const body = bodyEl ? bodyEl.value.trim() : '';

    const tagsNodeList = document.querySelectorAll('#noteModalTagSelector input[type="checkbox"]:checked');
    const tags = Array.from(tagsNodeList).map(cb => cb.value);
    const checklist = noteChecklistMode ? JSON.parse(JSON.stringify(noteChecklistItems)) : null;

    if (!title && !body && (!checklist || !checklist.length) && !tags.length) return;

    const modal = document.getElementById('noteModal');
    const editId = modal.dataset.editId ? Number(modal.dataset.editId) : null;
    const now = new Date().toISOString();

    if (editId) {
        const n = STATE.notes.find(x => x.id === editId);
        if (!n) return;
        n.title = title; n.body = noteChecklistMode ? '' : body;
        n.checklist = checklist; n.color = noteColor; n.tags = tags; n.updatedAt = now;
        renderNotes(); save();
        if (isExplicitSave) toast('Note saved 📝');
        ofetch('update_note.php', { id: editId, title: n.title, body: n.body, checklist: n.checklist, tags: n.tags, color: n.color, pinned: n.pinned, archived: n.archived, trashed: n.trashed, updatedAt: now });
    } else {
        const tempId = Date.now();
        const nData = { id: tempId, title, body: noteChecklistMode ? '' : body, checklist, tags, color: noteColor || null, pinned: false, archived: false, trashed: false, updatedAt: now };
        STATE.notes.unshift(nData);
        modal.dataset.editId = tempId;
        renderNotes(); save();
        if (isExplicitSave) toast('Note saved 📝');
        ofetch('add_note.php', nData, d => {
            const n = STATE.notes.find(x => x.id === tempId);
            if (n) n.id = d.id;
            modal.dataset.editId = n.id;
            if (STATE.dashConfig.noteId == tempId) STATE.dashConfig.noteId = String(d.id);
            renderNotes(); renderDashboard(); save();
        });
    }
}

function saveNote() {
    noteCancelled = true;
    const title = document.getElementById('noteTitle').value.trim();
    const body = document.getElementById('noteBody').value.trim();
    const tagsNodeList = document.querySelectorAll('#noteModalTagSelector input[type="checkbox"]:checked');
    const tags = Array.from(tagsNodeList).map(cb => cb.value);

    if (!title && !body && !noteChecklistItems.length && !tags.length) return toast('Note is empty!');

    autoSaveNoteOnClose(true);
    closeModal('noteModal');
}

function toggleNotePin(e, id) { e.stopPropagation(); const n = STATE.notes.find(x => x.id === id); if (!n) return; n.pinned = !n.pinned; renderNotes(); save(); ofetch('update_note.php', { id, pinned: n.pinned }); }
function toggleNoteArchive(e, id) { e.stopPropagation(); const n = STATE.notes.find(x => x.id === id); if (!n) return; n.archived = !n.archived; n.pinned = false; renderNotes(); save(); toast(n.archived ? 'Note archived 🗄' : 'Note unarchived'); ofetch('update_note.php', { id, archived: n.archived, pinned: n.pinned }); }
function toggleNoteTrash(e, id) { e.stopPropagation(); const n = STATE.notes.find(x => x.id === id); if (!n) return; n.trashed = !n.trashed; n.pinned = false; n.archived = false; renderNotes(); save(); toast(n.trashed ? 'Moved to trash 🗑' : 'Note restored ♻️'); ofetch('update_note.php', { id, trashed: n.trashed, pinned: n.pinned, archived: n.archived }); }
function deleteNoteForever(e, id) { e.stopPropagation(); if (!confirm('Delete this note permanently? This cannot be undone.')) return; STATE.notes = STATE.notes.filter(x => x.id !== id); renderNotes(); save(); toast('Note deleted'); ofetch('delete_note.php', { id }); }
function toggleChecklistItemInline(e, noteId, idx) { e.stopPropagation(); const n = STATE.notes.find(x => x.id === noteId); if (!n || !n.checklist) return; n.checklist[idx].done = !n.checklist[idx].done; renderNotes(); save(); ofetch('update_note.php', { id: noteId, checklist: n.checklist }); }

function setNotesView(v) {
    notesView = v;
    document.querySelectorAll('.notes-tab').forEach(t => t.classList.remove('active'));
    document.getElementById('notesTab-' + v).classList.add('active');
    renderNotes();
}

function renderNotes() {
    const el = document.getElementById('notesGrid');
    const tagsFilterEl = document.getElementById('noteTagsFilter');
    if (!el) return;

    // 1. Build Tag Filter Bar Dynamically with Delete Buttons
    const allTags = new Set(STATE.customTags || []);
    STATE.notes.forEach(n => {
        if (!n.trashed && n.tags) {
            n.tags.forEach(t => allTags.add(t));
        }
    });

    if (tagsFilterEl) {
        if (!STATE.hiddenNoteTags) STATE.hiddenNoteTags = [];
        let tagsHtml = `<div class="filter-tab ${activeNoteTag === 'all' ? 'active' : ''}" onclick="setNoteTagFilter('all')">All</div>`;
        Array.from(allTags).sort().forEach(tag => {
            const isHidden = (STATE.hiddenNoteTags || []).includes(tag);
            tagsHtml += `<div class="filter-tab ${activeNoteTag === tag ? 'active' : ''}" onclick="setNoteTagFilter('${tag}')" style="display:flex; align-items:center; gap:6px;">
                        <span>#${escapeHtml(tag)}</span>
                        <span style="opacity:${isHidden ? '1' : '0.4'}; font-size:13px; cursor:pointer;" onclick="toggleHideNoteTag(event, '${tag}')" title="${isHidden ? 'Show in All' : 'Hide from All'}">${isHidden ? '👁‍🗨' : '👁'}</span>
                        <span style="opacity:0.5; font-size:14px; line-height:1; cursor:pointer;" onclick="deleteNoteTag(event, '${tag}')" title="Delete tag">✕</span>
                    </div>`;
        });
        tagsFilterEl.innerHTML = tagsHtml;
    }

    // 2. Filter Notes List
    const q = (document.getElementById('noteSearch')?.value || '').toLowerCase();
    let list = STATE.notes.filter(n => {
        if (notesView === 'active') { if (n.archived || n.trashed) return false; }
        else if (notesView === 'archived') { if (!n.archived || n.trashed) return false; }
        else if (notesView === 'trashed') { if (!n.trashed) return false; }

        if (activeNoteTag === 'all') {
            if (n.tags && n.tags.some(t => (STATE.hiddenNoteTags || []).includes(t))) return false;
        } else {
            if (!n.tags || !n.tags.includes(activeNoteTag)) return false;
        }

        return true;
    });

    if (q) list = list.filter(n => (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q) || (n.tags || []).join(' ').includes(q) || (n.checklist || []).some(c => c.text.toLowerCase().includes(q)));
    list = [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));

    if (!list.length) {
        const msg = notesView === 'trashed' ? 'Trash is empty' : notesView === 'archived' ? 'No archived notes' : 'No notes found';
        el.innerHTML = `<div class="empty-state"><div class="empty-icon">📝</div><p>${msg}</p></div>`;
        return;
    }

    // 3. Render Cards
    el.innerHTML = list.map(n => {
        if (n.isWhiteboard) {
            const actions = n.trashed ? `<span onclick="toggleNoteTrash(event,${n.id})" title="Restore">♻️</span><span onclick="deleteNoteForever(event,${n.id})" title="Delete forever">🗑</span>` : `<span onclick="toggleNotePin(event,${n.id})" title="Pin">${n.pinned ? '📌' : '📍'}</span><span onclick="toggleNoteArchive(event,${n.id})" title="Archive">🗄</span><span onclick="toggleNoteTrash(event,${n.id})" title="Trash">🗑</span>`;
            return `<div class="note-card" style="border-left:4px solid var(--accent); background:var(--surface2);" onclick="${n.trashed ? '' : `if(typeof openWhiteboardModal === 'function') openWhiteboardModal(${n.id})`}">
                        ${n.pinned ? '<div class="note-pin-badge">📌</div>' : ''}
                        <div class="note-content">
                            <div class="note-title" style="color:var(--accent2);">🎨 ${escapeHtml(n.title)}</div>
                            <div class="note-body">Canvas Note</div>
                        </div>
                        <div class="note-actions">${actions}</div>
                    </div>`;
        }

        // Check if it's a guitar tab so we can apply monospace font
        const isGuitar = n.tags && n.tags.includes('guitar');

        const checklistHtml = n.checklist ? `<div class="note-checklist">${n.checklist.map((c, i) => `<div class="checklist-row" onclick="toggleChecklistItemInline(event,${n.id},${i})"><input type="checkbox" ${c.done ? 'checked' : ''} readonly><span class="${c.done ? 'done' : ''}">${escapeHtml(c.text)}</span></div>`).join('')}</div>` : '';

        // Note body: Applies monospace styling if the tag includes 'guitar'
        const bodyHtml = n.body ? `<div class="note-body" style="${isGuitar ? "font-family: monospace, 'Courier New'; white-space: pre; overflow-x: auto;" : ""}">${escapeHtml(n.body)}</div>` : '';

        const tagsHtml = n.tags && n.tags.length ? `<div style="margin-top:8px; display:flex; gap:6px; flex-wrap:wrap;">${n.tags.map(t => `<span class="pill" style="font-size:9px; background:rgba(255,255,255,0.05); color:var(--accent2); border: 1px solid rgba(255,255,255,0.1);">#${t}</span>`).join('')}</div>` : '';
        const actions = n.trashed ? `<span onclick="toggleNoteTrash(event,${n.id})" title="Restore">♻️</span><span onclick="deleteNoteForever(event,${n.id})" title="Delete forever">🗑</span>` : `<span onclick="toggleNotePin(event,${n.id})" title="Pin">${n.pinned ? '📌' : '📍'}</span><span onclick="toggleNoteArchive(event,${n.id})" title="Archive">🗄</span><span onclick="toggleNoteTrash(event,${n.id})" title="Trash">🗑</span>`;

        return `<div class="note-card" style="${n.color ? `background:${n.color}55; border:2px solid ${n.color}; box-shadow:0 4px 16px ${n.color}40;` : ''}" onclick="${n.trashed ? '' : `openNoteModal(${n.id})`}">
                ${n.pinned ? '<div class="note-pin-badge">📌</div>' : ''}
                <div class="note-content">
                    ${n.title ? `<div class="note-title">${escapeHtml(n.title)}</div>` : ''}
                    ${bodyHtml}${checklistHtml}${tagsHtml}
                </div>
                <div class="note-actions">${actions}</div>
            </div>`;
    }).join('');
}

// ============================================================
// RICH INFINITE WHITEBOARD ENGINE
// ============================================================
let wbCanvas, wbCtx;
let wbTool = 'pen';
let wbColor = '#000000';
let wbSize = 4;
let wbSizeName = 'M';
let wbLineStyle = 'solid';
let wbFillStyle = 'none';
let isDrawing = false;
let isPanning = false;
let startX = 0, startY = 0;
let drawStartX = 0, drawStartY = 0;
let scale = 1;
let panX = 0, panY = 0;
let activeWbNoteId = null;

let wbActivePage = 0;
let wbPages = [
    { paths: [], shapes: [], texts: [], stickies: [], images: [] }
];

let wbUndoStack = [];
let wbRedoStack = [];

let wbSelectedObjs = [];
let isDraggingGroup = false;
let groupLastDragPos = { x: 0, y: 0 };
let isMarqueeSelecting = false;
let marqueeStartPos = { x: 0, y: 0 };
let marqueeCurrentPos = { x: 0, y: 0 };
let isResizingObj = false;
let resizeLastPos = { x: 0, y: 0 };
let pinchStartDist = 0;

let wbStylePanelCollapsed = false;

const WB_SWATCHES = [
    '#000000', '#6b7280', '#a855f7', '#3b82f6',
    '#06b6d4', '#10b981', '#22c55e', '#f59e0b',
    '#ff6b6b', '#ef4444', '#ffffff'
];

function toggleWbStylePanel() {
    wbStylePanelCollapsed = !wbStylePanelCollapsed;
    const panel = document.getElementById('wbRightPanel');
    const icon = document.getElementById('wbPanelToggleIcon');
    if (panel) {
        if (wbStylePanelCollapsed) panel.classList.add('collapsed');
        else panel.classList.remove('collapsed');
    }
    if (icon) icon.textContent = wbStylePanelCollapsed ? '▲' : '▼';
}

function getCurrentWbPage() {
    if (!wbPages[wbActivePage]) {
        wbPages[wbActivePage] = { paths: [], shapes: [], texts: [], stickies: [], images: [] };
    }
    return wbPages[wbActivePage];
}

function saveWbUndoState() {
    wbUndoStack.push(JSON.parse(JSON.stringify(wbPages)));
    wbRedoStack = [];
}

function undoWb() {
    if (wbUndoStack.length === 0) return toast('Nothing to undo');
    wbRedoStack.push(JSON.parse(JSON.stringify(wbPages)));
    wbPages = wbUndoStack.pop();
    if (wbActivePage >= wbPages.length) wbActivePage = wbPages.length - 1;
    renderWbPageSelect();
    redrawWb();
}

function redoWb() {
    if (wbRedoStack.length === 0) return toast('Nothing to redo');
    wbUndoStack.push(JSON.parse(JSON.stringify(wbPages)));
    wbPages = wbRedoStack.pop();
    if (wbActivePage >= wbPages.length) wbActivePage = wbPages.length - 1;
    renderWbPageSelect();
    redrawWb();
}

function addWbPage() {
    saveWbUndoState();
    wbPages.push({ paths: [], shapes: [], texts: [], stickies: [], images: [] });
    wbActivePage = wbPages.length - 1;
    renderWbPageSelect();
    redrawWb();
    toast(`Page ${wbActivePage + 1} added! 📄`);
}

function changeWbPage(idx) {
    wbActivePage = Math.max(0, Math.min(idx, wbPages.length - 1));
    renderWbPageSelect();
    redrawWb();
}

function renderWbPageSelect() {
    const sel = document.getElementById('wbPageSelect');
    if (!sel) return;
    sel.innerHTML = wbPages.map((_, i) => `<option value="${i}" ${i === wbActivePage ? 'selected' : ''}>Page ${i + 1}</option>`).join('');
}

function renderWbSwatches() {
    const el = document.getElementById('wbColorSwatches');
    if (!el) return;
    el.innerHTML = WB_SWATCHES.map(c => `
        <div class="wb-color-swatch ${c === wbColor ? 'active' : ''}" style="background:${c}; ${c === '#ffffff' ? 'border:1px solid #ccc;' : ''}" onclick="setWbColor('${c}')"></div>
    `).join('');
}

function setWbColor(c) {
    wbColor = c;
    renderWbSwatches();

    if (wbSelectedObjs && wbSelectedObjs.length > 0) {
        saveWbUndoState();
        wbSelectedObjs.forEach(item => {
            const obj = item.obj;
            if (item.type === 'path' || item.type === 'shape' || item.type === 'text') {
                obj.color = c;
            } else if (item.type === 'sticky') {
                obj.bgColor = c;
            }
        });
        redrawWb();
    }
}

function setWbSize(sizeName) {
    wbSizeName = sizeName;
    const sizeMap = { 'S': 2, 'M': 4, 'L': 8, 'XL': 16 };
    wbSize = sizeMap[sizeName] || 4;
    ['S', 'M', 'L', 'XL'].forEach(s => {
        const btn = document.getElementById('wbSize' + s);
        if (btn) btn.className = `wb-size-btn ${s === sizeName ? 'active' : ''}`;
    });
}

function setWbLineStyle(style) {
    wbLineStyle = style;
    ['solid', 'dashed', 'dotted'].forEach(s => {
        const name = s.charAt(0).toUpperCase() + s.slice(1);
        const btn = document.getElementById('wbStyle' + name);
        if (btn) btn.className = `wb-size-btn ${s === style ? 'active' : ''}`;
    });
}

function setWbFillStyle(style) {
    wbFillStyle = style;
    ['none', 'semi', 'solid'].forEach(s => {
        const name = s.charAt(0).toUpperCase() + s.slice(1);
        const btn = document.getElementById('wbFill' + name);
        if (btn) btn.className = `wb-size-btn ${s === style ? 'active' : ''}`;
    });
}

function setWbTool(tool) {
    wbTool = tool;
    wbSelectedObjs = [];

    const tools = ['select', 'pan', 'pen', 'eraser', 'arrow', 'text', 'sticky', 'rect', 'circle'];
    tools.forEach(t => {
        const name = t.charAt(0).toUpperCase() + t.slice(1);
        const btn = document.getElementById('wbTool' + name);
        if (btn) btn.className = `wb-tool-btn ${t === tool ? 'active' : ''}`;
    });

    const container = document.getElementById('wbContainer');
    if (container) {
        if (tool === 'pan') container.style.cursor = 'grab';
        else if (tool === 'select') container.style.cursor = 'default';
        else if (tool === 'text') container.style.cursor = 'text';
        else container.style.cursor = 'crosshair';
    }
    redrawWb();
}

function handleWbImageSelect(files) {
    if (!files || !files.length) return;
    for (let f of files) {
        addWbImageBlob(f);
    }
}

function addWbImageBlob(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            saveWbUndoState();
            const curPage = getCurrentWbPage();
            if (!curPage.images) curPage.images = [];
            let maxDim = 320;
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
                if (w > h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
                else { w = Math.round(w * (maxDim / h)); h = maxDim; }
            }
            const centerX = (-panX + (wbCanvas ? wbCanvas.width / 2 : 300)) / scale - w / 2;
            const centerY = (-panY + (wbCanvas ? wbCanvas.height / 2 : 300)) / scale - h / 2;

            curPage.images.push({
                id: Date.now() + Math.random(),
                src: e.target.result,
                imgObj: img,
                x: centerX,
                y: centerY,
                w: w,
                h: h
            });
            redrawWb();
            toast('Image added! 🖼️');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

window.addEventListener('paste', (e) => {
    const modal = document.getElementById('whiteboardModal');
    if (!modal || !modal.classList.contains('open')) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let item of items) {
        if (item.type.indexOf('image') !== -1) {
            const blob = item.getAsFile();
            if (blob) addWbImageBlob(blob);
        }
    }
});

function openWhiteboardModal(noteId = null) {
    const modal = document.getElementById('whiteboardModal');
    wbCanvas = document.getElementById('wbCanvas');
    wbCtx = wbCanvas.getContext('2d');
    activeWbNoteId = noteId;
    scale = 1; panX = 0; panY = 0;
    wbUndoStack = [];
    wbRedoStack = [];
    wbSelectedObjs = [];

    if (noteId) {
        const n = STATE.notes.find(x => x.id === noteId);
        document.getElementById('wbTitle').value = n.title || 'Untitled Board';
        if (n.wbData) {
            wbActivePage = n.wbData.activePage || 0;
            if (Array.isArray(n.wbData.pages) && n.wbData.pages.length) {
                wbPages = JSON.parse(JSON.stringify(n.wbData.pages));
            } else if (n.wbData.paths || n.wbData.texts) {
                wbPages = [{
                    paths: n.wbData.paths || [],
                    shapes: n.wbData.shapes || [],
                    texts: n.wbData.texts || [],
                    stickies: n.wbData.stickies || [],
                    images: []
                }];
            } else {
                wbPages = [{ paths: [], shapes: [], texts: [], stickies: [], images: [] }];
            }
        } else {
            wbActivePage = 0;
            wbPages = [{ paths: [], shapes: [], texts: [], stickies: [], images: [] }];
        }
    } else {
        document.getElementById('wbTitle').value = 'New Whiteboard';
        wbActivePage = 0;
        wbPages = [{ paths: [], shapes: [], texts: [], stickies: [], images: [] }];
    }

    wbPages.forEach(p => {
        (p.images || []).forEach(imgData => {
            if (imgData.src && !imgData.imgObj) {
                const img = new Image();
                img.onload = () => redrawWb();
                img.src = imgData.src;
                imgData.imgObj = img;
            }
        });
    });

    renderWbSwatches();
    setWbTool('pen');
    setWbSize('M');
    setWbLineStyle('solid');
    setWbFillStyle('none');
    renderWbPageSelect();

    modal.classList.add('open');
    setTimeout(() => {
        const container = document.getElementById('wbContainer');
        wbCanvas.width = container.clientWidth;
        wbCanvas.height = container.clientHeight;
        initWbEvents();
        redrawWb();
    }, 350);
}

function zoomWb(factor) {
    scale *= factor;
    scale = Math.max(0.2, Math.min(scale, 5));
    const zoomEl = document.getElementById('wbZoomLevel');
    if (zoomEl) zoomEl.textContent = `${Math.round(scale * 100)}%`;
    redrawWb();
}

function resetWbView() {
    scale = 1;
    panX = 0;
    panY = 0;
    const zoomEl = document.getElementById('wbZoomLevel');
    if (zoomEl) zoomEl.textContent = '100%';
    redrawWb();
}

function clearWbCanvas() {
    if (!confirm('Clear canvas on this page?')) return;
    saveWbUndoState();
    const cur = getCurrentWbPage();
    cur.paths = [];
    cur.shapes = [];
    cur.texts = [];
    cur.stickies = [];
    cur.images = [];
    wbSelectedObjs = [];
    redrawWb();
}

function exportWbImage() {
    if (!wbCanvas) return;
    const off = document.createElement('canvas');
    off.width = wbCanvas.width;
    off.height = wbCanvas.height;
    const ctx = off.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);

    ctx.drawImage(wbCanvas, 0, 0);

    const title = document.getElementById('wbTitle').value.trim() || 'whiteboard';
    const filename = `${title.toLowerCase().replace(/\s+/g, '_')}_page${wbActivePage + 1}.png`;
    const dataUrl = off.toDataURL('image/png');

    if (window.AndroidInterface && typeof window.AndroidInterface.downloadBase64File === 'function') {
        window.AndroidInterface.downloadBase64File(dataUrl, filename, 'image/png');
        toast('Saved whiteboard to Downloads! 📥');
        return;
    }

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Exported PNG! 📷');
}

function findWbObjectAt(pos) {
    const curPage = getCurrentWbPage();

    if (curPage.images) {
        for (let i = curPage.images.length - 1; i >= 0; i--) {
            const img = curPage.images[i];
            if (pos.x >= img.x && pos.x <= img.x + img.w && pos.y >= img.y && pos.y <= img.y + img.h) {
                return { obj: img, type: 'image' };
            }
        }
    }

    if (curPage.stickies) {
        for (let i = curPage.stickies.length - 1; i >= 0; i--) {
            const st = curPage.stickies[i];
            const w = st.w || 140; const h = st.h || 140;
            if (pos.x >= st.x && pos.x <= st.x + w && pos.y >= st.y && pos.y <= st.y + h) {
                return { obj: st, type: 'sticky' };
            }
        }
    }

    if (curPage.texts) {
        for (let i = curPage.texts.length - 1; i >= 0; i--) {
            const t = curPage.texts[i];
            const size = t.size || 18;
            if (Math.hypot(t.x - pos.x, t.y - pos.y) < size * 2) {
                return { obj: t, type: 'text' };
            }
        }
    }

    if (curPage.shapes) {
        for (let i = curPage.shapes.length - 1; i >= 0; i--) {
            const s = curPage.shapes[i];
            if (s.type === 'arrow') {
                if (Math.hypot(s.x1 - pos.x, s.y1 - pos.y) < 25 || Math.hypot(s.x2 - pos.x, s.y2 - pos.y) < 25) {
                    return { obj: s, type: 'shape' };
                }
            } else {
                const minX = Math.min(s.x, s.x + s.w); const maxX = Math.max(s.x, s.x + s.w);
                const minY = Math.min(s.y, s.y + s.h); const maxY = Math.max(s.y, s.y + s.h);
                if (pos.x >= minX && pos.x <= maxX && pos.y >= minY && pos.y <= maxY) {
                    return { obj: s, type: 'shape' };
                }
            }
        }
    }

    if (curPage.paths) {
        for (let i = curPage.paths.length - 1; i >= 0; i--) {
            const p = curPage.paths[i];
            if (p.points && p.points.some(pt => Math.hypot(pt.x - pos.x, pt.y - pos.y) < 15)) {
                return { obj: p, type: 'path' };
            }
        }
    }

    return null;
}

function findWbObjectsInBox(p1, p2) {
    const curPage = getCurrentWbPage();
    const result = [];
    const minX = Math.min(p1.x, p2.x); const maxX = Math.max(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y); const maxY = Math.max(p1.y, p2.y);

    function intersects(x, y, w, h) {
        return (x + w >= minX && x <= maxX && y + h >= minY && y <= maxY);
    }

    (curPage.images || []).forEach(img => {
        if (intersects(img.x, img.y, img.w, img.h)) result.push({ obj: img, type: 'image' });
    });

    (curPage.stickies || []).forEach(st => {
        if (intersects(st.x, st.y, st.w || 140, st.h || 140)) result.push({ obj: st, type: 'sticky' });
    });

    (curPage.texts || []).forEach(t => {
        const size = t.size || 18;
        if (intersects(t.x, t.y - size, size * 5, size)) result.push({ obj: t, type: 'text' });
    });

    (curPage.shapes || []).forEach(s => {
        if (s.type === 'arrow') {
            const sx = Math.min(s.x1, s.x2); const sw = Math.abs(s.x2 - s.x1);
            const sy = Math.min(s.y1, s.y2); const sh = Math.abs(s.y2 - s.y1);
            if (intersects(sx, sy, sw, sh)) result.push({ obj: s, type: 'shape' });
        } else {
            const sx = Math.min(s.x, s.x + s.w); const sw = Math.abs(s.w);
            const sy = Math.min(s.y, s.y + s.h); const sh = Math.abs(s.h);
            if (intersects(sx, sy, sw, sh)) result.push({ obj: s, type: 'shape' });
        }
    });

    (curPage.paths || []).forEach(p => {
        if (p.points && p.points.some(pt => pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY)) {
            result.push({ obj: p, type: 'path' });
        }
    });

    return result;
}

function drawWbItemBoundingBox(ctx, item) {
    const obj = item.obj;
    if (item.type === 'image') {
        ctx.strokeRect(obj.x - 2, obj.y - 2, obj.w + 4, obj.h + 4);
    } else if (item.type === 'sticky') {
        ctx.strokeRect(obj.x - 2, obj.y - 2, (obj.w || 140) + 4, (obj.h || 140) + 4);
    } else if (item.type === 'text') {
        const fontH = obj.size || 18;
        const metrics = ctx.measureText(obj.text || '');
        ctx.strokeRect(obj.x - 2, obj.y - fontH, metrics.width + 4, fontH + 6);
    } else if (item.type === 'shape') {
        if (obj.type === 'arrow') {
            ctx.strokeRect(Math.min(obj.x1, obj.x2) - 4, Math.min(obj.y1, obj.y2) - 4, Math.abs(obj.x2 - obj.x1) + 8, Math.abs(obj.y2 - obj.y1) + 8);
        } else {
            ctx.strokeRect(Math.min(obj.x, obj.x + obj.w) - 4, Math.min(obj.y, obj.y + obj.h) - 4, Math.abs(obj.w) + 8, Math.abs(obj.h) + 8);
        }
    } else if (item.type === 'path') {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        (obj.points || []).forEach(pt => {
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.y > maxY) maxY = pt.y;
        });
        if (minX !== Infinity) {
            ctx.strokeRect(minX - 4, minY - 4, (maxX - minX) + 8, (maxY - minY) + 8);
        }
    }
}

function getWbGroupBounds(items) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(item => {
        const obj = item.obj;
        if (item.type === 'image' || item.type === 'sticky') {
            const w = obj.w || 140; const h = obj.h || 140;
            minX = Math.min(minX, obj.x); maxX = Math.max(maxX, obj.x + w);
            minY = Math.min(minY, obj.y); maxY = Math.max(maxY, obj.y + h);
        } else if (item.type === 'text') {
            const size = obj.size || 18;
            minX = Math.min(minX, obj.x); maxX = Math.max(maxX, obj.x + size * 4);
            minY = Math.min(minY, obj.y - size); maxY = Math.max(maxY, obj.y);
        } else if (item.type === 'shape') {
            if (obj.type === 'arrow') {
                minX = Math.min(minX, obj.x1, obj.x2); maxX = Math.max(maxX, obj.x1, obj.x2);
                minY = Math.min(minY, obj.y1, obj.y2); maxY = Math.max(maxY, obj.y1, obj.y2);
            } else {
                minX = Math.min(minX, obj.x, obj.x + obj.w); maxX = Math.max(maxX, obj.x, obj.x + obj.w);
                minY = Math.min(minY, obj.y, obj.y + obj.h); maxY = Math.max(maxY, obj.y, obj.y + obj.h);
            }
        } else if (item.type === 'path') {
            (obj.points || []).forEach(pt => {
                minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x);
                minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y);
            });
        }
    });
    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function initWbEvents() {
    const container = document.getElementById('wbContainer');
    const getPos = (e) => {
        const rect = wbCanvas.getBoundingClientRect();
        let clientX = e.clientX;
        let clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }
        return {
            x: (clientX - rect.left - panX) / scale,
            y: (clientY - rect.top - panY) / scale
        };
    };

    const startAction = (e) => {
        if (e.target.closest('.wb-dock-bottom, .wb-dock-right, button, select, input')) {
            return;
        }

        if (e.touches && e.touches.length === 2) {
            isDrawing = false;
            isPanning = false;
            pinchStartDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            return;
        }

        if (e.button === 1 || wbTool === 'pan' || (e.touches && e.touches.length > 2)) {
            isPanning = true;
            let clientX = e.touches ? e.touches[0].clientX : e.clientX;
            let clientY = e.touches ? e.touches[0].clientY : e.clientY;
            startX = clientX - panX;
            startY = clientY - panY;
            container.style.cursor = 'grabbing';
            return;
        }

        const pos = getPos(e);
        const curPage = getCurrentWbPage();

        if (wbTool === 'select') {
            // Check if user clicked on corner resize handle of single selection
            if (wbSelectedObjs && wbSelectedObjs.length === 1) {
                const bounds = getWbGroupBounds(wbSelectedObjs);
                if (bounds) {
                    const handleX = bounds.x + bounds.w + 4;
                    const handleY = bounds.y + bounds.h + 4;
                    if (Math.hypot(pos.x - handleX, pos.y - handleY) < 18 / scale) {
                        isResizingObj = true;
                        resizeLastPos = pos;
                        return;
                    }
                }
            }

            const found = findWbObjectAt(pos);
            if (found) {
                const isAlreadySelected = wbSelectedObjs.some(item => item.obj === found.obj);
                if (e.shiftKey) {
                    if (isAlreadySelected) {
                        wbSelectedObjs = wbSelectedObjs.filter(item => item.obj !== found.obj);
                    } else {
                        wbSelectedObjs.push(found);
                    }
                } else if (!isAlreadySelected) {
                    wbSelectedObjs = [found];
                }
                isDraggingGroup = true;
                groupLastDragPos = pos;
            } else {
                if (!e.shiftKey) {
                    wbSelectedObjs = [];
                }
                isMarqueeSelecting = true;
                marqueeStartPos = pos;
                marqueeCurrentPos = pos;
            }
            redrawWb();
            return;
        }

        if (wbTool === 'text') {
            const txt = prompt('Enter text:');
            if (txt && txt.trim()) {
                saveWbUndoState();
                if (!curPage.texts) curPage.texts = [];
                curPage.texts.push({
                    text: txt.trim(),
                    x: pos.x,
                    y: pos.y,
                    color: wbColor,
                    size: wbSize * 4.5
                });
                redrawWb();
            }
            setWbTool('select');
            return;
        }

        if (wbTool === 'sticky') {
            const txt = prompt('Enter sticky note text:');
            if (txt && txt.trim()) {
                saveWbUndoState();
                if (!curPage.stickies) curPage.stickies = [];
                const stickyColors = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa'];
                const randomBg = stickyColors[Math.floor(Math.random() * stickyColors.length)];
                curPage.stickies.push({
                    text: txt.trim(),
                    x: pos.x - 70,
                    y: pos.y - 70,
                    w: 140,
                    h: 140,
                    color: '#1e293b',
                    bgColor: randomBg
                });
                redrawWb();
            }
            setWbTool('select');
            return;
        }

        if (wbTool === 'eraser') {
            saveWbUndoState();
            eraseWbAtPos(pos.x, pos.y);
            isDrawing = true;
            return;
        }

        saveWbUndoState();
        isDrawing = true;
        drawStartX = pos.x;
        drawStartY = pos.y;

        if (wbTool === 'pen') {
            if (!curPage.paths) curPage.paths = [];
            curPage.paths.push({
                color: wbColor,
                size: wbSize,
                lineStyle: wbLineStyle,
                points: [{ x: pos.x, y: pos.y }]
            });
        } else if (['rect', 'circle', 'arrow'].includes(wbTool)) {
            if (!curPage.shapes) curPage.shapes = [];
            curPage.shapes.push({
                type: wbTool,
                x: pos.x,
                y: pos.y,
                w: 0,
                h: 0,
                x1: pos.x,
                y1: pos.y,
                x2: pos.x,
                y2: pos.y,
                color: wbColor,
                size: wbSize,
                lineStyle: wbLineStyle,
                fillStyle: wbFillStyle
            });
        }
    };

    const moveAction = (e) => {
        if (e.touches && e.touches.length === 2 && pinchStartDist > 0) {
            e.preventDefault();
            const newDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            const factor = newDist / pinchStartDist;
            pinchStartDist = newDist;
            zoomWb(factor);
            return;
        }

        if (isPanning) {
            e.preventDefault();
            let clientX = e.touches ? e.touches[0].clientX : e.clientX;
            let clientY = e.touches ? e.touches[0].clientY : e.clientY;
            panX = clientX - startX;
            panY = clientY - startY;
            redrawWb();
            return;
        }

        if (isResizingObj && wbSelectedObjs && wbSelectedObjs.length === 1) {
            e.preventDefault();
            const pos = getPos(e);
            const dx = pos.x - resizeLastPos.x;
            const dy = pos.y - resizeLastPos.y;
            resizeLastPos = pos;

            const item = wbSelectedObjs[0];
            const obj = item.obj;

            if (item.type === 'image') {
                obj.w = Math.max(30, obj.w + dx);
                obj.h = Math.max(30, obj.h + dy);
            } else if (item.type === 'sticky') {
                obj.w = Math.max(60, (obj.w || 140) + dx);
                obj.h = Math.max(60, (obj.h || 140) + dy);
            } else if (item.type === 'text') {
                obj.size = Math.max(10, (obj.size || 18) + dx * 0.3);
            } else if (item.type === 'shape') {
                if (obj.type === 'arrow') {
                    obj.x2 += dx; obj.y2 += dy;
                } else {
                    obj.w += dx; obj.h += dy;
                }
            } else if (item.type === 'path') {
                let minX = Infinity, maxX = -Infinity;
                (obj.points || []).forEach(pt => {
                    if (pt.x < minX) minX = pt.x;
                    if (pt.x > maxX) maxX = pt.x;
                });
                const currentWidth = Math.max(10, maxX - minX);
                const scaleX = (currentWidth + dx) / currentWidth;
                (obj.points || []).forEach(pt => {
                    pt.x = minX + (pt.x - minX) * scaleX;
                });
            }
            redrawWb();
            return;
        }

        if (isDraggingGroup && wbSelectedObjs.length > 0) {
            e.preventDefault();
            const pos = getPos(e);
            const dx = pos.x - groupLastDragPos.x;
            const dy = pos.y - groupLastDragPos.y;
            groupLastDragPos = pos;

            wbSelectedObjs.forEach(item => {
                const obj = item.obj;
                if (item.type === 'path') {
                    (obj.points || []).forEach(pt => { pt.x += dx; pt.y += dy; });
                } else if (item.type === 'shape' && obj.type === 'arrow') {
                    obj.x1 += dx; obj.y1 += dy;
                    obj.x2 += dx; obj.y2 += dy;
                } else {
                    obj.x = (obj.x || 0) + dx;
                    obj.y = (obj.y || 0) + dy;
                }
            });
            redrawWb();
            return;
        }

        if (isMarqueeSelecting) {
            e.preventDefault();
            const pos = getPos(e);
            marqueeCurrentPos = pos;
            wbSelectedObjs = findWbObjectsInBox(marqueeStartPos, marqueeCurrentPos);
            redrawWb();
            return;
        }

        if (!isDrawing) return;
        e.preventDefault();
        const pos = getPos(e);
        const curPage = getCurrentWbPage();

        if (wbTool === 'eraser') {
            eraseWbAtPos(pos.x, pos.y);
            redrawWb();
            return;
        }

        if (wbTool === 'pen') {
            const currentPath = curPage.paths[curPage.paths.length - 1];
            if (currentPath) {
                currentPath.points.push({ x: pos.x, y: pos.y });
                redrawWb();
            }
        } else if (['rect', 'circle', 'arrow'].includes(wbTool)) {
            const currentShape = curPage.shapes[curPage.shapes.length - 1];
            if (currentShape) {
                if (wbTool === 'arrow') {
                    currentShape.x2 = pos.x;
                    currentShape.y2 = pos.y;
                } else {
                    currentShape.w = pos.x - drawStartX;
                    currentShape.h = pos.y - drawStartY;
                }
                redrawWb();
            }
        }
    };

    const endAction = () => {
        isDrawing = false;
        isPanning = false;
        isDraggingGroup = false;
        isMarqueeSelecting = false;
        isResizingObj = false;
        pinchStartDist = 0;
        container.style.cursor = wbTool === 'pan' ? 'grab' : wbTool === 'select' ? 'default' : wbTool === 'text' ? 'text' : 'crosshair';
    };

    container.onmousedown = startAction;
    container.onmousemove = moveAction;
    container.onmouseup = container.onmouseleave = endAction;
    container.ontouchstart = startAction;
    container.ontouchmove = moveAction;
    container.ontouchend = container.ontouchcancel = endAction;
    container.onwheel = (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
        zoomWb(zoomFactor);
    };
}

function eraseWbAtPos(x, y) {
    const curPage = getCurrentWbPage();
    const threshold = 20 / scale;

    if (curPage.paths) {
        curPage.paths = curPage.paths.filter(p => {
            return !p.points.some(pt => Math.hypot(pt.x - x, pt.y - y) < threshold);
        });
    }

    if (curPage.shapes) {
        curPage.shapes = curPage.shapes.filter(s => {
            if (s.type === 'arrow') {
                const d1 = Math.hypot(s.x1 - x, s.y1 - y);
                const d2 = Math.hypot(s.x2 - x, s.y2 - y);
                return d1 > threshold && d2 > threshold;
            }
            return !(x >= Math.min(s.x, s.x + s.w) && x <= Math.max(s.x, s.x + s.w) &&
                     y >= Math.min(s.y, s.y + s.h) && y <= Math.max(s.y, s.y + s.h));
        });
    }

    if (curPage.texts) {
        curPage.texts = curPage.texts.filter(t => Math.hypot(t.x - x, t.y - y) > threshold * 1.5);
    }

    if (curPage.stickies) {
        curPage.stickies = curPage.stickies.filter(st => {
            return !(x >= st.x && x <= st.x + (st.w || 140) && y >= st.y && y <= st.y + (st.h || 140));
        });
    }

    if (curPage.images) {
        curPage.images = curPage.images.filter(img => {
            return !(x >= img.x && x <= img.x + img.w && y >= img.y && y <= img.y + img.h);
        });
    }
}

function drawWbArrow(ctx, x1, y1, x2, y2, color, size) {
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(12, size * 2.5);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function wrapWbText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = (text || '').split(' ');
    let line = '';
    for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
            ctx.fillText(line, x, y);
            line = words[n] + ' ';
            y += lineHeight;
        } else {
            line = testLine;
        }
    }
    ctx.fillText(line, x, y);
}

function redrawWb() {
    if (!wbCtx) return;
    wbCtx.clearRect(0, 0, wbCanvas.width, wbCanvas.height);
    wbCtx.save();

    wbCtx.translate(panX, panY);
    wbCtx.scale(scale, scale);

    const currentPage = getCurrentWbPage();

    // 1. Render Images
    (currentPage.images || []).forEach(imgData => {
        if (imgData.imgObj && imgData.imgObj.complete) {
            wbCtx.drawImage(imgData.imgObj, imgData.x, imgData.y, imgData.w, imgData.h);
        }
    });

    // 2. Render Shapes (rect, circle, arrow)
    (currentPage.shapes || []).forEach(shape => {
        wbCtx.save();
        wbCtx.strokeStyle = shape.color;
        wbCtx.lineWidth = shape.size;

        if (shape.lineStyle === 'dashed') wbCtx.setLineDash([10, 8]);
        else if (shape.lineStyle === 'dotted') wbCtx.setLineDash([3, 6]);
        else wbCtx.setLineDash([]);

        if (shape.type === 'rect') {
            if (shape.fillStyle === 'solid') {
                wbCtx.fillStyle = shape.color;
                wbCtx.fillRect(shape.x, shape.y, shape.w, shape.h);
            } else if (shape.fillStyle === 'semi') {
                wbCtx.fillStyle = shape.color + '44';
                wbCtx.fillRect(shape.x, shape.y, shape.w, shape.h);
            }
            wbCtx.strokeRect(shape.x, shape.y, shape.w, shape.h);
        } else if (shape.type === 'circle') {
            const rx = shape.w / 2;
            const ry = shape.h / 2;
            const cx = shape.x + rx;
            const cy = shape.y + ry;
            wbCtx.beginPath();
            wbCtx.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, 2 * Math.PI);
            if (shape.fillStyle === 'solid') {
                wbCtx.fillStyle = shape.color;
                wbCtx.fill();
            } else if (shape.fillStyle === 'semi') {
                wbCtx.fillStyle = shape.color + '44';
                wbCtx.fill();
            }
            wbCtx.stroke();
        } else if (shape.type === 'arrow') {
            drawWbArrow(wbCtx, shape.x1, shape.y1, shape.x2, shape.y2, shape.color, shape.size);
        }
        wbCtx.restore();
    });

    // 3. Render Stickies
    (currentPage.stickies || []).forEach(st => {
        wbCtx.save();
        wbCtx.shadowColor = 'rgba(0,0,0,0.15)';
        wbCtx.shadowBlur = 8;
        wbCtx.shadowOffsetY = 4;

        wbCtx.fillStyle = st.bgColor || '#fef08a';
        wbCtx.fillRect(st.x, st.y, st.w || 140, st.h || 140);
        wbCtx.shadowColor = 'transparent';

        wbCtx.fillStyle = st.color || '#1e293b';
        wbCtx.font = "14px 'Syne', sans-serif";
        wrapWbText(wbCtx, st.text, st.x + 12, st.y + 24, (st.w || 140) - 24, 18);
        wbCtx.restore();
    });

    // 4. Render Freehand Paths
    (currentPage.paths || []).forEach(path => {
        if (!path.points || path.points.length < 1) return;
        wbCtx.save();
        wbCtx.beginPath();
        wbCtx.strokeStyle = path.color;
        wbCtx.lineWidth = path.size;
        wbCtx.lineCap = 'round';
        wbCtx.lineJoin = 'round';

        if (path.lineStyle === 'dashed') wbCtx.setLineDash([10, 8]);
        else if (path.lineStyle === 'dotted') wbCtx.setLineDash([3, 6]);

        wbCtx.moveTo(path.points[0].x, path.points[0].y);
        for (let i = 1; i < path.points.length; i++) {
            wbCtx.lineTo(path.points[i].x, path.points[i].y);
        }
        wbCtx.stroke();
        wbCtx.restore();
    });

    // 5. Render Texts
    (currentPage.texts || []).forEach(t => {
        wbCtx.save();
        wbCtx.font = `${t.size || 18}px 'Syne', sans-serif`;
        wbCtx.fillStyle = t.color;
        wbCtx.fillText(t.text, t.x, t.y);
        wbCtx.restore();
    });

    // 6. Render Marquee Drag Selection Box
    if (isMarqueeSelecting && marqueeStartPos && marqueeCurrentPos) {
        wbCtx.save();
        wbCtx.strokeStyle = '#3b82f6';
        wbCtx.fillStyle = 'rgba(59, 130, 246, 0.12)';
        wbCtx.lineWidth = 1.5 / scale;
        const mx = Math.min(marqueeStartPos.x, marqueeCurrentPos.x);
        const my = Math.min(marqueeStartPos.y, marqueeCurrentPos.y);
        const mw = Math.abs(marqueeCurrentPos.x - marqueeStartPos.x);
        const mh = Math.abs(marqueeCurrentPos.y - marqueeStartPos.y);
        wbCtx.fillRect(mx, my, mw, mh);
        wbCtx.strokeRect(mx, my, mw, mh);
        wbCtx.restore();
    }

    // 7. Render Group Selection Bounding Boxes & Resize Corner Handle
    if (wbSelectedObjs && wbSelectedObjs.length > 0) {
        wbCtx.save();
        wbCtx.strokeStyle = '#3b82f6';
        wbCtx.lineWidth = 2 / scale;
        wbCtx.setLineDash([6, 4]);

        wbSelectedObjs.forEach(item => {
            drawWbItemBoundingBox(wbCtx, item);
        });

        const bounds = getWbGroupBounds(wbSelectedObjs);
        if (bounds) {
            if (wbSelectedObjs.length > 1) {
                wbCtx.strokeStyle = '#2563eb';
                wbCtx.lineWidth = 2 / scale;
                wbCtx.setLineDash([]);
                wbCtx.strokeRect(bounds.x - 4, bounds.y - 4, bounds.w + 8, bounds.h + 8);
            }

            // Draw Resize Handle at bottom-right corner for selection
            wbCtx.fillStyle = '#2563eb';
            wbCtx.strokeStyle = '#ffffff';
            wbCtx.lineWidth = 2 / scale;
            wbCtx.setLineDash([]);
            wbCtx.beginPath();
            wbCtx.arc(bounds.x + bounds.w + 4, bounds.y + bounds.h + 4, 7 / scale, 0, Math.PI * 2);
            wbCtx.fill();
            wbCtx.stroke();
        }
        wbCtx.restore();
    }

    wbCtx.restore();
}

function saveWhiteboardNote() {
    const title = document.getElementById('wbTitle').value.trim() || 'Untitled Board';
    const now = new Date().toISOString();

    const serializablePages = wbPages.map(p => ({
        paths: p.paths || [],
        shapes: p.shapes || [],
        texts: p.texts || [],
        stickies: p.stickies || [],
        images: (p.images || []).map(img => ({
            id: img.id,
            src: img.src,
            x: img.x,
            y: img.y,
            w: img.w,
            h: img.h
        }))
    }));

    const wbData = {
        activePage: wbActivePage,
        pages: serializablePages
    };

    if (activeWbNoteId) {
        const n = STATE.notes.find(x => x.id === activeWbNoteId);
        if (n) {
            n.title = title;
            n.wbData = wbData;
            n.updatedAt = now;
            save();
            renderNotes();
            ofetch('update_note.php', { id: n.id, title: n.title, isWhiteboard: true, wbData: n.wbData, updatedAt: now });
        }
    } else {
        const tempId = Date.now();
        const nData = {
            id: tempId,
            title: title,
            body: '[Whiteboard Note]',
            isWhiteboard: true,
            wbData: wbData,
            pinned: false,
            archived: false,
            trashed: false,
            updatedAt: now
        };
        STATE.notes.unshift(nData);
        save();
        renderNotes();
        ofetch('add_note.php', nData, d => {
            const n = STATE.notes.find(x => x.id === tempId);
            if (n) n.id = d.id;
            save();
            renderNotes();
        });
    }
    closeModal('whiteboardModal');
    toast('Whiteboard saved! 🎨');
}

// ============================================================
// SLEEP TRACKER
// ============================================================
function computeSleepDuration(bed, wake) {
    if (!bed || !wake || typeof bed !== 'string' || typeof wake !== 'string') return 480;
    const [bh, bm] = bed.split(':').map(Number);
    const [wh, wm] = wake.split(':').map(Number);
    let diff = ((wh || 0) * 60 + (wm || 0)) - ((bh || 0) * 60 + (bm || 0));
    if (diff <= 0) diff += 24 * 60;
    return diff;
}

function sleepQuality(mins, bedtime) {
    const hours = mins / 60;
    const bh = bedtime && typeof bedtime === 'string' ? Number(bedtime.split(':')[0]) : 23;
    const isLate = bh >= 0 && bh < 4;
    let label, tag;
    if (hours < 6) { label = 'Too little sleep'; tag = 'low'; }
    else if (hours > 9.5) { label = 'Too much sleep'; tag = 'high'; }
    else { label = 'Good sleep'; tag = 'good'; }
    if (isLate) label += ' • Late bedtime';
    return { label, tag, isLate, hours };
}

function openSleepModal() {
    document.getElementById('sleepDate').value = fmtDate(new Date());
    document.getElementById('sleepBed').value = '23:00';
    document.getElementById('sleepWake').value = '07:00';
    document.getElementById('sleepModal').classList.add('open');
}

function saveSleepLog() {
    const date = document.getElementById('sleepDate').value;
    const bedtime = document.getElementById('sleepBed').value;
    const wake = document.getElementById('sleepWake').value;
    if (!date || !bedtime || !wake) return toast('Fill in all fields!');
    const durationMins = computeSleepDuration(bedtime, wake);
    const tempId = Date.now();
    const sData = { id: tempId, date, bedtime, wake, durationMins };
    STATE.sleepLogs.push(sData);
    renderSleep();
    closeModal('sleepModal');
    save();
    toast('Sleep logged 😴');
    ofetch('add_sleep.php', sData, d => {
        const s = STATE.sleepLogs.find(x => x.id === tempId);
        if (s) s.id = d.id;
        renderSleep();
        save();
    });
}

function deleteSleepLog(id) {
    if (!confirm("Delete this diary entry?")) return;
    STATE.sleepLogs = STATE.sleepLogs.filter(x => x.id !== id);
    renderSleep();
    save();
    toast('Entry deleted');
    ofetch('delete_sleep.php', { id });
}

function renderSleepChart(containerId, entries, maxHours) {
    maxHours = maxHours || 12;
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!entries.length) {
        el.innerHTML = '<div class="empty-state" style="padding:16px 0"><p style="font-size:13px">No data yet</p></div>';
        return;
    }
    const barW = entries.length > 14 ? '3px' : '10%';
    el.innerHTML = `<div class="sleep-chart"><div class="sleep-ideal-line" style="bottom:${Math.min(95, (8 / maxHours) * 100)}%"></div>${entries.map(e => { const pct = Math.min(100, (e.hours / maxHours) * 100); const color = e.tag === 'good' ? 'var(--accent2)' : e.tag === 'low' ? 'var(--accent4)' : 'var(--accent3)'; return `<div class="sleep-bar-col" title="${e.date}: ${e.hours.toFixed(1)}h — ${e.label}"><div class="sleep-bar" style="height:${pct}%; background:${color}; width:${barW}"></div>${entries.length <= 14 ? `<div class="sleep-bar-label">${e.dateLabel}</div>` : ''}</div>`; }).join('')}</div>`;
}

function getAvgTime(timeArray) {
    if (!timeArray || !Array.isArray(timeArray) || !timeArray.length) return '—';
    const validTimes = timeArray.filter(t => t && typeof t === 'string' && t.includes(':'));
    if (!validTimes.length) return '—';

    let sinSum = 0;
    let cosSum = 0;

    validTimes.forEach(t => {
        const [h, m] = t.split(':').map(Number);
        const totalMins = ((h || 0) * 60) + (m || 0);
        const rad = (totalMins / 1440) * 2 * Math.PI;
        sinSum += Math.sin(rad);
        cosSum += Math.cos(rad);
    });

    let avgRad = Math.atan2(sinSum, cosSum);
    if (avgRad < 0) avgRad += 2 * Math.PI;

    let avgMins = Math.round((avgRad / (2 * Math.PI)) * 1440) % 1440;
    const h = Math.floor(avgMins / 60) % 24;
    const m = avgMins % 60;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const dispH = h % 12 === 0 ? 12 : h % 12;
    return `${dispH}:${String(m).padStart(2, '0')} ${ampm}`;
}

function renderSleep() {
    if (!document.getElementById('sleepMeterCard')) return;
    const sorted = [...STATE.sleepLogs].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const withQuality = sorted.map(e => {
        const durMins = e.durationMins !== undefined && !isNaN(e.durationMins) ? e.durationMins : computeSleepDuration(e.bedtime || '23:00', e.wake || '07:00');
        return {
            ...e,
            durationMins: durMins,
            ...sleepQuality(durMins, e.bedtime || '23:00'),
            dateLabel: fmtDisplay(e.date || fmtDate(new Date()))
        };
    });

    const last7 = withQuality.slice(-7);
    const last30 = withQuality.slice(-30);
    const avg = arr => arr.length ? (arr.reduce((s, e) => s + e.hours, 0) / arr.length) : 0;
    const latest = withQuality[withQuality.length - 1];

    const meterEl = document.getElementById('sleepMeterCard');
    if (!latest) {
        meterEl.innerHTML = '<div class="empty-state"><div class="empty-icon">😴</div><p>Log your first night to see your sleep meter</p></div>';
    } else {
        const color = latest.tag === 'good' ? 'var(--accent2)' : latest.tag === 'low' ? 'var(--accent4)' : 'var(--accent3)';
        meterEl.innerHTML = `<div class="stat-card"><div style="font-size:13px;color:var(--text2)">Last logged night (${fmtDisplay(latest.date)})</div><div style="font-size:30px;font-weight:800;margin:6px 0;">${latest.hours.toFixed(1)}h</div><div style="color:${color};font-weight:700">${latest.label}</div><div style="font-size:12px;color:var(--text2);margin-top:6px">🛏 ${latest.bedtime} → ⏰ ${latest.wake}</div></div>`;
    }

    if (document.getElementById('sleepAvgWeek')) document.getElementById('sleepAvgWeek').textContent = last7.length ? avg(last7).toFixed(1) + 'h' : '—';
    if (document.getElementById('sleepAvgMonth')) document.getElementById('sleepAvgMonth').textContent = last30.length ? avg(last30).toFixed(1) + 'h' : '—';

    const bedtimes = last7.map(e => e.bedtime).filter(Boolean);
    const waketimes = last7.map(e => e.wake).filter(Boolean);

    if (document.getElementById('sleepAvgBed')) document.getElementById('sleepAvgBed').textContent = getAvgTime(bedtimes);
    if (document.getElementById('sleepAvgWake')) document.getElementById('sleepAvgWake').textContent = getAvgTime(waketimes);

    renderSleepChart('sleepWeekChart', last7, 12);
    renderSleepChart('sleepMonthChart', last30, 12);

    const listEl = document.getElementById('sleepList');
    if (listEl) {
        if (!withQuality.length) {
            listEl.innerHTML = '<div class="empty-state"><div class="empty-icon">😴</div><p>No sleep logs yet</p></div>';
        } else {
            const color = e => e.tag === 'good' ? 'var(--accent2)' : e.tag === 'low' ? 'var(--accent4)' : 'var(--accent3)';
            listEl.innerHTML = [...withQuality].reverse().map(e => `<div class="card" style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-weight:700">${fmtDisplay(e.date)}</div><div style="font-size:12px;color:var(--text2)">🛏 ${e.bedtime} → ⏰ ${e.wake} · ${e.hours.toFixed(1)}h</div><div style="font-size:12px;color:${color(e)}">${e.label}</div></div><span onclick="deleteSleepLog(${e.id})" style="color:var(--text3);cursor:pointer;font-size:16px">🗑</span></div>`).join('');
        }
    }
}

// ============================================================
// EXPORT / IMPORT
// ============================================================
function exportData() { const localData = { ...STATE }; delete localData.syncQueue; const uri = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(localData)); const a = document.createElement('a'); a.href = uri; a.download = 'lifeeasy_supabase_backup.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Backup Exported Locally! 💾'); }
function importData(event) { const file = event.target.files[0]; if (!file) return; toast('Reading backup file...'); const reader = new FileReader(); reader.onload = async e => { try { const jsonData = JSON.parse(e.target.result); Object.assign(STATE, jsonData); save(); toast('Local cache restored! Uploading modifications...'); setTimeout(() => location.reload(), 1500); } catch { toast('Invalid backup file! ❌'); } }; reader.readAsText(file); event.target.value = ''; }

// ============================================================
// COLOR PICKERS & NOTIFICATIONS
// ============================================================
document.querySelectorAll('.modal-overlay').forEach(m => { m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); }); });
function renderColorPicker(pickerId, key, currentColor) {
    const el = document.getElementById(pickerId);
    if (!el) return;
    const activeColor = currentColor || COLORS[0];
    selectedColors[key] = activeColor;

    let html = COLORS.map(c => {
        const isSel = c.toLowerCase() === activeColor.toLowerCase();
        return `<div class="color-opt ${isSel ? 'selected' : ''}" style="background:${c}" onclick="selectColor('${key}','${c}',this)"></div>`;
    }).join('');

    const isCustom = !COLORS.some(c => c.toLowerCase() === activeColor.toLowerCase());
    html += `
        <label class="color-opt ${isCustom ? 'selected' : ''}" style="background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); display:inline-flex; align-items:center; justify-content:center; position:relative; overflow:hidden;" title="Custom Color">
            <input type="color" id="${key}CustomColorInput" value="${activeColor.startsWith('#') ? activeColor : '#7c6ef5'}" style="position:absolute; opacity:0; inset:0; width:100%; height:100%; cursor:pointer;" onchange="selectColor('${key}', this.value, this.parentElement)">
        </label>
    `;

    el.innerHTML = html;
}

function initColorPickers() {
    renderColorPicker('planColorPicker', 'plan', selectedColors.plan);
    renderColorPicker('counterColorPicker', 'counter', selectedColors.counter);
    renderColorPicker('roadmapColorPicker', 'roadmap', selectedColors.roadmap);
}

function selectColor(key, color, el) {
    selectedColors[key] = color;
    if (el && el.parentElement) {
        el.parentElement.querySelectorAll('.color-opt').forEach(o => o.classList.remove('selected'));
        el.classList.add('selected');
    }
}
const reminderTimers = {};
function scheduleReminderToast(task) {
    if (window.AndroidInterface) return;
    if (reminderTimers[task.id]) clearTimeout(reminderTimers[task.id]);
    if (!task.reminder || task.reminder === 'none') return;
    const diff = new Date(task.reminder) - new Date();
    if (diff > 0 && diff < 86400000) {
        reminderTimers[task.id] = setTimeout(() => sendSystemNotification("Task Reminder 📋", task.title), diff);
    }
}
function rescheduleAllReminders() {
    (STATE.tasks || []).forEach(t => {
        if (t.reminder && t.reminder !== 'none' && !t.completed) {
            const customVal = t.customReminderTime || '';
            const triggerAtMillis = calculateReminderTimestamp(t.reminder, t.due, '09:00', customVal);
            scheduleItemNotification(`task_${t.id}`, "Task Reminder 📋", t.title, triggerAtMillis);
        }
    });
    (STATE.plans || []).forEach(p => {
        if (p.reminder && p.reminder !== 'none') {
            const customVal = p.customReminderTime || '';
            const triggerAtMillis = calculateReminderTimestamp(p.reminder, p.date, p.time, customVal);
            scheduleItemNotification(`plan_${p.id}`, "Event Reminder 📅", p.title, triggerAtMillis);
        }
    });
    (STATE.money || []).forEach(m => {
        if (m.reminder && m.reminder !== 'none' && !m.settled) {
            const customVal = m.customReminderTime || '';
            const triggerAtMillis = calculateReminderTimestamp(m.reminder, m.due, '09:00', customVal);
            scheduleItemNotification(`money_${m.id}`, "Money Record Reminder 💰", `${m.person} - ${m.note || 'Money Record'}`, triggerAtMillis);
        }
    });
    (STATE.attendanceRoutines || []).forEach(r => {
        if (r.reminder && r.reminder !== 'none') {
            scheduleClassNotification(r);
        }
    });
    (STATE.academic || []).forEach(a => {
        if (a.reminder && a.reminder !== 'none') {
            scheduleAcademicNotification(a);
        }
    });
    (STATE.alarms || []).forEach(a => { if (a.enabled) scheduleNativeAlarm(a); });
    if (typeof rescheduleAllDailyReminders === 'function') rescheduleAllDailyReminders();
}
function requestNotificationPermission() { if ("Notification" in window) { if (Notification.permission !== "granted" && Notification.permission !== "denied") { Notification.requestPermission(); } } }
function sendSystemNotification(title, bodyText) { if (window.AndroidInterface && typeof window.AndroidInterface.sendNotification === 'function') { try { window.AndroidInterface.sendNotification(title, bodyText || ""); return; } catch(e) { console.error("Native notification failed:", e); } } toast(`🔔 ${title} ${bodyText ? '- ' + bodyText : ''}`); if ("Notification" in window && Notification.permission === "granted") { try { if (navigator.serviceWorker) { navigator.serviceWorker.ready.then(function (registration) { registration.showNotification(title, { body: bodyText, vibrate: [200, 100, 200] }); }).catch(function () { new Notification(title, { body: bodyText }); }); } else { new Notification(title, { body: bodyText }); } } catch (e) { console.log("Notification failed", e); } } }

// ============================================================
// ITEM NOTIFICATION REMINDER ENGINE
// ============================================================
function toggleCustomReminderPicker(prefix) {
    const optEl = document.getElementById(prefix + 'ReminderOpt');
    const rowEl = document.getElementById(prefix + 'CustomPickerRow');
    if (optEl && rowEl) {
        rowEl.style.display = (optEl.value === 'custom') ? 'block' : 'none';
    }
}

function calculateNextClassReminderMillis(option, dayOfWeek, startTime) {
    if (!option || option === 'none') return null;
    const now = new Date();
    const targetDay = parseInt(dayOfWeek);
    if (isNaN(targetDay)) return null;

    const [h, m] = (startTime || '09:00').split(':').map(Number);
    const target = new Date();
    target.setHours(h || 9, m || 0, 0, 0);

    let currentDay = now.getDay();
    let daysToAdd = (targetDay - currentDay + 7) % 7;
    target.setDate(now.getDate() + daysToAdd);

    let offsetMillis = 0;
    if (option === '10m_before') offsetMillis = 10 * 60 * 1000;
    else if (option === '30m_before') offsetMillis = 30 * 60 * 1000;
    else if (option === '1h_before') offsetMillis = 60 * 60 * 1000;
    else if (option === 'date_9am') {
        target.setHours(9, 0, 0, 0);
        offsetMillis = 0;
    }

    let triggerTime = target.getTime() - offsetMillis;
    if (triggerTime <= now.getTime() + 1000) {
        target.setDate(target.getDate() + 7);
        triggerTime = target.getTime() - offsetMillis;
    }

    return triggerTime;
}

function scheduleClassNotification(r) {
    if (!r || !r.id) return;
    const notificationId = `att_${r.id}`;
    const triggerAtMillis = calculateNextClassReminderMillis(r.reminder || 'none', r.dayOfWeek, r.startTime);
    if (triggerAtMillis) {
        const timeStr = formatTime(r.startTime || '09:00');
        const roomStr = r.room ? ` (Room: ${r.room})` : '';
        const msg = `${r.subject}${roomStr} - Class starts at ${timeStr}`;
        scheduleItemNotification(notificationId, "Class Reminder 🎓", msg, triggerAtMillis, true, String(new Date(triggerAtMillis).getDay()));
    } else {
        scheduleItemNotification(notificationId, null, null, null);
    }
}

function scheduleAcademicNotification(a) {
    if (!a || !a.id) return;
    const notificationId = `acad_${a.id}`;
    const customVal = a.customReminderTime || '';
    const triggerAtMillis = calculateReminderTimestamp(a.reminder || 'none', a.date, '08:00', customVal);
    if (triggerAtMillis) {
        const typeStr = a.type || 'Academic Event';
        const topicStr = a.topic ? ` (${a.topic})` : '';
        const msg = `${typeStr}: ${a.subject}${topicStr}`;
        scheduleItemNotification(notificationId, "Academic Reminder 🎓", msg, triggerAtMillis);
    } else {
        scheduleItemNotification(notificationId, null, null, null);
    }
}

function calculateReminderTimestamp(option, baseDateStr, baseTimeStr, customDateTimeValue) {
    if (!option || option === 'none') return null;

    if (typeof option === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(option)) {
        const t = new Date(option).getTime();
        return isNaN(t) ? null : t;
    }

    if (option === 'custom') {
        if (!customDateTimeValue) return null;
        const dt = new Date(customDateTimeValue);
        return isNaN(dt.getTime()) ? null : dt.getTime();
    }

    if (!baseDateStr) return null;

    const [year, month, day] = baseDateStr.split('-').map(Number);
    const [hour, minute] = (baseTimeStr || '09:00').split(':').map(Number);
    const baseDt = new Date(year, month - 1, day, hour || 0, minute || 0, 0, 0);
    if (isNaN(baseDt.getTime())) return null;

    switch (option) {
        case '10m_before':
            return baseDt.getTime() - (10 * 60 * 1000);
        case '30m_before':
            return baseDt.getTime() - (30 * 60 * 1000);
        case '1h_before':
            return baseDt.getTime() - (60 * 60 * 1000);

        case 'date_9am':
            return new Date(year, month - 1, day, 9, 0, 0, 0).getTime();
        case 'date_8am':
            return new Date(year, month - 1, day, 8, 0, 0, 0).getTime();

        case '1day_before_9am':
            return new Date(year, month - 1, day - 1, 9, 0, 0, 0).getTime();
        case '1day_before_9pm':
            return new Date(year, month - 1, day - 1, 21, 0, 0, 0).getTime();
        case '1day_before_8am':
            return new Date(year, month - 1, day - 1, 8, 0, 0, 0).getTime();
        case '1day_before_8pm':
            return new Date(year, month - 1, day - 1, 20, 0, 0, 0).getTime();

        case '1week_before_9am':
            return new Date(year, month - 1, day - 7, 9, 0, 0, 0).getTime();

        default:
            return null;
    }
}

function scheduleItemNotification(id, title, message, triggerAtMillis, isRecurring, days) {
    if (!triggerAtMillis) {
        cancelNativeById(id);
        return;
    }

    if (triggerAtMillis > Date.now()) {
        nativeScheduleAlarm(id, triggerAtMillis, title, message, !!isRecurring, days || '');
    }
}

// ------------------------------------------------------------
// Native alarm bridge helpers
// ------------------------------------------------------------
// IMPORTANT: Android's WebView matches @JavascriptInterface methods by NAME + ARGUMENT COUNT.
// Kotlin's scheduleAlarm() takes exactly 6 params. Calling it with 5 throws
// "Method scheduleAlarm is not available" (which the old code swallowed in try/catch).
function nativeScheduleAlarm(rawId, triggerAtMillis, title, message, isRecurring, days) {
    if (!(window.AndroidInterface && typeof window.AndroidInterface.scheduleAlarm === 'function')) return false;
    try {
        window.AndroidInterface.scheduleAlarm(
            String(rawId), Math.round(triggerAtMillis), String(title || ''), String(message || ''), !!isRecurring, String(days || '')
        );
        return true;
    } catch (e) { console.warn('scheduleAlarm error:', e); return false; }
}

function cancelNativeById(rawId) {
    if (window.AndroidInterface && typeof window.AndroidInterface.cancelAlarm === 'function') {
        try { window.AndroidInterface.cancelAlarm(String(rawId)); } catch (e) { }
    }
}
function cancelNativeAlarm(id) { cancelNativeById(`alarm_${id}`); }

// Next time the alarm should ring. days = string of digits (0=Sun..6=Sat), '' = once.
function calculateAlarmTriggerMillis(timeStr, days) {
    const { h, m } = parseTimeHHMM(timeStr);
    const allowed = String(days || '').split('').map(Number).filter(n => !isNaN(n));
    const now = Date.now();
    for (let i = 0; i <= 7; i++) {
        const d = new Date();
        d.setDate(d.getDate() + i);
        d.setHours(h, m, 0, 0);
        if (d.getTime() <= now + 2000) continue;
        if (allowed.length === 0 || allowed.includes(d.getDay())) return d.getTime();
    }
    return null;
}

// Schedule a native (AlarmManager) alarm for an item from the Alarms screen.
function scheduleNativeAlarm(a) {
    if (!a || !a.enabled || !a.time) return;
    const days = a.days || '';
    STATE.alarmArmed = STATE.alarmArmed || {};

    // A one-time alarm whose armed time has already passed has fired: switch it off
    // instead of re-arming it for tomorrow.
    if (days === '' && STATE.alarmArmed[a.id] && STATE.alarmArmed[a.id] <= Date.now()) {
        a.enabled = false;
        delete STATE.alarmArmed[a.id];
        save();
        ofetch('update_alarm.php', { id: a.id, enabled: false });
        if (typeof renderAlarms === 'function') renderAlarms();
        return;
    }

    const trigger = calculateAlarmTriggerMillis(a.time, days);
    if (!trigger) return;
    if (nativeScheduleAlarm(`alarm_${a.id}`, trigger, 'Alarm: ' + (a.label || 'Alarm'), formatTime(a.time), days !== '', days)) {
        if (days === '') STATE.alarmArmed[a.id] = trigger;
    }
}

// When the server assigns a real id to an item created offline/optimistically,
// the native alarm registered under the temporary id must be cancelled and re-registered.
function onIdRemapped(prefix, oldId, newId) {
    if (prefix === 'alarm' && STATE.alarmArmed && STATE.alarmArmed[oldId] !== undefined) {
        STATE.alarmArmed[newId] = STATE.alarmArmed[oldId];
        delete STATE.alarmArmed[oldId];
    }
    cancelNativeById(`${prefix}_${oldId}`);
    rescheduleAllReminders();
}

// ------------------------------------------------------------
// Reminder persistence helpers
// ------------------------------------------------------------
// A "custom" reminder needs its date/time stored. The old code stored the word 'custom'
// and dropped the picked time, so after a reload the reminder vanished.
// We now store the picked time as an ISO string in the same `reminder` column
// (calculateReminderTimestamp already understands ISO strings) - no DB change needed.
function persistReminderValue(opt, customVal) {
    if (opt === 'custom') {
        if (!customVal) return 'none';
        const t = new Date(customVal).getTime();
        return isNaN(t) ? 'none' : new Date(t).toISOString();
    }
    return opt || 'none';
}

// Fill the reminder dropdown + custom picker in an edit modal from a stored value.
function setReminderUI(prefix, value) {
    const sel = document.getElementById(prefix + 'ReminderOpt');
    const row = document.getElementById(prefix + 'CustomPickerRow');
    const pick = document.getElementById(prefix + 'CustomPicker');
    if (!sel) return;
    const isIso = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value);
    if (isIso) {
        sel.value = 'custom';
        const d = new Date(value);
        if (pick && !isNaN(d.getTime())) {
            const p2 = n => String(n).padStart(2, '0');
            pick.value = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
        }
        if (row) row.style.display = 'block';
    } else {
        sel.value = value || 'none';
        if (row) row.style.display = (value === 'custom') ? 'block' : 'none';
    }
}

// ============================================================
// STANDBY MODE LOGIC
// ============================================================
let standbyClockInterval, standbyPomoInterval; let pomoTimeLeft = 25 * 60; let isPomoRunning = false;
function openStandby() {
    document.getElementById('zenStandby').style.display = 'flex';
    if (window.AndroidInterface) {
        if (typeof window.AndroidInterface.lockLandscape === 'function') {
            window.AndroidInterface.lockLandscape();
        }
        if (typeof window.AndroidInterface.hideSystemBars === 'function') {
            window.AndroidInterface.hideSystemBars();
        }
    }
    try {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { });
    } catch (e) { }
    switchStandbyMode('clock');
}

function exitStandby() {
    document.getElementById('zenStandby').style.display = 'none';
    clearInterval(standbyClockInterval);
    clearInterval(standbyPomoInterval);

    if (window.AndroidInterface) {
        if (typeof window.AndroidInterface.unlockOrientation === 'function') {
            window.AndroidInterface.unlockOrientation();
        }
    }
    try {
        if (document.exitFullscreen && document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
        if (screen.orientation && screen.orientation.unlock) {
            screen.orientation.unlock();
        }
    } catch (e) { }

    setTimeout(() => {
        if (window.AndroidInterface && typeof window.AndroidInterface.showSystemBars === 'function') {
            window.AndroidInterface.showSystemBars();
        }
    }, 100);
}

function setStandbyTheme(themeClass, el) { document.getElementById('zenStandby').className = themeClass; document.querySelectorAll('.zen-theme-dot').forEach(d => { d.classList.remove('active'); d.style.borderColor = 'transparent'; }); el.classList.add('active'); el.style.borderColor = '#fff'; }

function switchStandbyMode(mode) {
    document.getElementById('nav-clock').classList.remove('active');
    document.getElementById('nav-pomo').classList.remove('active');
    document.getElementById('nav-' + mode).classList.add('active');
    if (mode === 'clock') {
        document.getElementById('zenClock').style.display = 'flex';
        document.getElementById('zenPomo').style.display = 'none';
        clearInterval(standbyClockInterval);
        standbyClockInterval = setInterval(updateStandbyClock, 1000);
        updateStandbyClock();
    } else {
        document.getElementById('zenClock').style.display = 'none';
        document.getElementById('zenPomo').style.display = 'flex';
        clearInterval(standbyClockInterval);
        updatePomoDisplay();
    }
}

function setPomoPreset(mins) {
    pomoTimeLeft = mins * 60;
    isPomoRunning = false;
    clearInterval(standbyPomoInterval);
    const btn = document.getElementById('zenPomoBtn');
    const presetsEl = document.getElementById('zenPomoPresets');
    if (btn) btn.textContent = 'Start';
    if (presetsEl) presetsEl.style.display = 'flex';
    updatePomoDisplay();
    toast(`Pomodoro set to ${mins} minutes ⏱️`);
}

function updateStandbyClock() {
    const d = new Date();
    const timeEl = document.getElementById('zenTimeDisplay');
    const secEl = document.getElementById('zenSecDisplay');
    const dateEl = document.getElementById('zenDateDisplay');

    if (timeEl) timeEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (secEl) secEl.textContent = String(d.getSeconds()).padStart(2, '0');
    if (dateEl) dateEl.textContent = d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

function togglePomodoro() {
    isPomoRunning = !isPomoRunning;
    const btn = document.getElementById('zenPomoBtn');
    const presetsEl = document.getElementById('zenPomoPresets');

    if (btn) btn.textContent = isPomoRunning ? 'Pause' : 'Start';
    if (presetsEl) presetsEl.style.display = isPomoRunning ? 'none' : 'flex';

    if (isPomoRunning) {
        standbyPomoInterval = setInterval(() => {
            if (pomoTimeLeft > 0) {
                pomoTimeLeft--;
                updatePomoDisplay();
            } else {
                resetPomodoro();
                toast('Focus Session Complete! 🍅');
            }
        }, 1000);
    } else {
        clearInterval(standbyPomoInterval);
    }
}

function resetPomodoro() {
    isPomoRunning = false;
    clearInterval(standbyPomoInterval);
    const btn = document.getElementById('zenPomoBtn');
    const presetsEl = document.getElementById('zenPomoPresets');
    if (btn) btn.textContent = 'Start';
    if (presetsEl) presetsEl.style.display = 'flex';
    pomoTimeLeft = 25 * 60;
    updatePomoDisplay();
}
function updatePomoDisplay() { const m = Math.floor(pomoTimeLeft / 60); const s = pomoTimeLeft % 60; document.getElementById('zenPomoDisplay').textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; const C = 282.74; const offset = C - (pomoTimeLeft / (25 * 60)) * C; document.getElementById('zenPomoRing').style.strokeDasharray = C; document.getElementById('zenPomoRing').style.strokeDashoffset = offset; }

// ============================================================
// DYNAMIC NAVIGATION & SIDE DRAWER ENGINE
// ============================================================
function setNavLayoutMode(mode) {
    STATE.navLayoutMode = mode;
    save();
    applyNavLayoutMode();
    renderNavbar();
    renderNavSettings();
    toast(`Navigation set to ${mode === 'side' ? 'Side Panel' : mode === 'bottom' ? 'Bottom Bar' : 'Both (Bottom + Side)'}! 🧭`);
}

function applyNavLayoutMode() {
    const mode = STATE.navLayoutMode || 'bottom';
    const nav = document.getElementById('mainBottomNav');
    const dotBtns = document.querySelectorAll('.menu-dots-btn');
    const bottomNavCard = document.getElementById('bottomNavSelectionCard');

    if (nav) {
        if (mode === 'side') {
            nav.classList.add('nav-hidden');
            nav.classList.remove('nav-mode-both');
        } else if (mode === 'bottom') {
            nav.classList.remove('nav-hidden');
            nav.classList.remove('nav-mode-both');
        } else if (mode === 'both') {
            nav.classList.remove('nav-hidden');
            nav.classList.add('nav-mode-both');
        }
    }

    dotBtns.forEach(btn => {
        if (mode === 'bottom') {
            btn.style.display = 'none';
        } else {
            btn.style.display = 'inline-flex';
        }
    });

    if (bottomNavCard) {
        bottomNavCard.style.display = (mode === 'both') ? 'block' : 'none';
    }

    const sel = document.getElementById('navLayoutSelect');
    if (sel) sel.value = mode;
}

function openSideNav() {
    const drawer = document.getElementById('sideNavDrawer');
    const overlay = document.getElementById('sideNavOverlay');
    if (drawer) drawer.classList.add('open');
    if (overlay) overlay.classList.add('open');
    renderSideNavItems();
}

function closeSideNav() {
    const drawer = document.getElementById('sideNavDrawer');
    const overlay = document.getElementById('sideNavOverlay');
    if (drawer) drawer.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
}

function toggleSideNav() {
    const drawer = document.getElementById('sideNavDrawer');
    if (drawer && drawer.classList.contains('open')) {
        closeSideNav();
    } else {
        openSideNav();
    }
}

function renderSideNavItems() {
    const body = document.getElementById('sideNavBody');
    if (!body) return;

    if (!STATE.navPreferences || STATE.navPreferences.length === 0) {
        STATE.navPreferences = Object.keys(NAV_MODULES);
        STATE.hiddenNavModules = [];
        save();
    }

    if (!STATE.hiddenNavModules) STATE.hiddenNavModules = [];
    Object.keys(NAV_MODULES).forEach(key => {
        if (!STATE.navPreferences.includes(key) && !STATE.hiddenNavModules.includes(key)) {
            STATE.navPreferences.push(key);
        }
    });

    const mode = STATE.navLayoutMode || 'bottom';
    const safeNavs = STATE.navPreferences.filter(key => NAV_MODULES[key]);

    const defaultBottomItems = ['dash', 'planner', 'tasks', 'money', 'links'];
    const currentBottomItems = STATE.bottomNavItems || defaultBottomItems;

    const sideDrawerKeys = mode === 'both'
        ? safeNavs.filter(k => !currentBottomItems.includes(k))
        : safeNavs;

    if (sideDrawerKeys.length === 0) {
        body.innerHTML = '<div style="font-size:12px; color:var(--text3); text-align:center; padding:16px;">All items are in the bottom bar!</div>';
        return;
    }

    body.innerHTML = sideDrawerKeys.map(key => {
        const mod = NAV_MODULES[key];
        const isActive = currentScreen === key ? 'active' : '';
        return `
            <div class="drawer-item ${isActive}" onclick="navTo('${key}'); closeSideNav();">
                <span class="drawer-icon">${mod.icon}</span>
                <span>${mod.label}</span>
            </div>
        `;
    }).join('');
}

function renderNavbar() {
    applyNavLayoutMode();

    const mode = STATE.navLayoutMode || 'bottom';
    const nav = document.getElementById('mainBottomNav');
    if (!nav) return;

    if (!STATE.navPreferences || STATE.navPreferences.length === 0) {
        STATE.navPreferences = Object.keys(NAV_MODULES);
        STATE.hiddenNavModules = [];
        save();
    }

    if (!STATE.hiddenNavModules) STATE.hiddenNavModules = [];
    Object.keys(NAV_MODULES).forEach(key => {
        if (!STATE.navPreferences.includes(key) && !STATE.hiddenNavModules.includes(key)) {
            STATE.navPreferences.push(key);
        }
    });

    if (!STATE.bottomNavItems || STATE.bottomNavItems.length === 0) {
        STATE.bottomNavItems = ['dash', 'planner', 'tasks', 'money', 'links'];
    }

    const safeNavs = STATE.navPreferences.filter(key => NAV_MODULES[key]);

    if (mode === 'bottom' || mode === 'both') {
        const bottomNavKeys = mode === 'both'
            ? safeNavs.filter(k => STATE.bottomNavItems.includes(k))
            : safeNavs;

        nav.innerHTML = bottomNavKeys.map(key => {
            const mod = NAV_MODULES[key];
            const isActive = currentScreen === key ? 'active' : '';
            return `
                <div class="nav-item ${isActive}" onclick="navTo('${key}')">
                    <div class="nav-icon">${mod.icon}</div>
                    <div class="nav-label">${mod.label}</div>
                </div>
            `;
        }).join('');
    }

    renderSideNavItems();
}

function renderBottomNavSelectionSettings() {
    const el = document.getElementById('bottomNavSelectionList');
    if (!el) return;

    if (!STATE.bottomNavItems || !STATE.bottomNavItems.length) {
        STATE.bottomNavItems = ['dash', 'planner', 'tasks', 'money', 'links'];
    }

    const enabledNavs = (STATE.navPreferences || []).filter(key => NAV_MODULES[key]);

    el.innerHTML = enabledNavs.map(key => {
        const mod = NAV_MODULES[key];
        const isChecked = STATE.bottomNavItems.includes(key);
        return `
            <label style="display:flex; align-items:center; justify-content:space-between; background:var(--surface2); padding:10px 14px; border-radius:10px; border:1px solid var(--border); cursor:pointer;">
                <div style="display:flex; align-items:center; gap:10px;">
                    <span style="font-size:18px;">${mod.icon}</span>
                    <span style="font-size:13px; font-weight:600;">${mod.label}</span>
                </div>
                <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="toggleBottomNavItem('${key}')" style="width:18px; height:18px; cursor:pointer;">
            </label>
        `;
    }).join('');
}

function toggleBottomNavItem(key) {
    if (!STATE.bottomNavItems) STATE.bottomNavItems = ['dash', 'planner', 'tasks', 'money', 'links'];

    if (STATE.bottomNavItems.includes(key)) {
        if (STATE.bottomNavItems.length <= 1) return toast('Bottom bar must have at least 1 item');
        STATE.bottomNavItems = STATE.bottomNavItems.filter(k => k !== key);
    } else {
        if (STATE.bottomNavItems.length >= 6) return toast('Maximum 6 items allowed in bottom bar');
        STATE.bottomNavItems.push(key);
    }

    save();
    renderNavbar();
    renderBottomNavSelectionSettings();
}

function renderNavSettings() {
    if (typeof renderBottomNavSelectionSettings === 'function') renderBottomNavSelectionSettings();
    const el = document.getElementById('navSettingsList');
    if (!el) return;

    // Safety check arrays
    if (!STATE.navPreferences) STATE.navPreferences = Object.keys(NAV_MODULES);
    if (!STATE.hiddenNavModules) STATE.hiddenNavModules = [];

    let html = '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--accent); margin-bottom:10px;">Visible in Menu</div>';

    STATE.navPreferences.forEach((key, index) => {
        const mod = NAV_MODULES[key];
        if (!mod) return;

        // Lock Home and Settings so they can never be hidden
        const isLocked = (key === 'dash' || key === 'settings');

        html += `
        <div style="display:flex; align-items:center; justify-content:space-between; background:var(--surface2); padding:10px 14px; margin-bottom:8px; border-radius:10px; border:1px solid var(--border);">
            <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-size:20px;">${mod.icon}</span>
                <span style="font-size:14px; font-weight:600;">${mod.label}</span>
            </div>
            <div style="display:flex; gap:6px;">
                <button class="btn-secondary" style="padding:6px 10px; font-size:14px;" onclick="moveNavModule(${index}, -1)" ${index === 0 ? 'disabled style="opacity:0.3"' : ''}>▲</button>
                <button class="btn-secondary" style="padding:6px 10px; font-size:14px;" onclick="moveNavModule(${index}, 1)" ${index === STATE.navPreferences.length - 1 ? 'disabled style="opacity:0.3"' : ''}>▼</button>
                ${!isLocked ? `<button class="btn-secondary" style="padding:6px 12px; font-size:12px; color:var(--red);" onclick="toggleNavModuleVisibility('${key}')">Hide</button>` : `<div style="padding:6px 12px; width:54px;"></div>`}
            </div>
        </div>`;
    });

    if (STATE.hiddenNavModules.length > 0) {
        html += '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--text3); margin:20px 0 10px;">Hidden Modules</div>';

        STATE.hiddenNavModules.forEach(key => {
            const mod = NAV_MODULES[key];
            if (!mod) return;

            html += `
            <div style="display:flex; align-items:center; justify-content:space-between; background:var(--surface); opacity:0.6; padding:10px 14px; margin-bottom:8px; border-radius:10px; border:1px dashed var(--border);">
                <div style="display:flex; align-items:center; gap:12px;">
                    <span style="font-size:20px; filter:grayscale(1);">${mod.icon}</span>
                    <span style="font-size:14px; font-weight:600; text-decoration:line-through;">${mod.label}</span>
                </div>
                <button class="btn-secondary" style="padding:6px 16px; font-size:12px; color:var(--green); border-color:rgba(93,232,193,0.3);" onclick="toggleNavModuleVisibility('${key}')">+ Add Back</button>
            </div>`;
        });
    }

    el.innerHTML = html;
}

function moveNavModule(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= STATE.navPreferences.length) return;

    // Swap the elements in the array
    const temp = STATE.navPreferences[index];
    STATE.navPreferences[index] = STATE.navPreferences[newIndex];
    STATE.navPreferences[newIndex] = temp;

    save();
    renderNavSettings();
    renderNavbar();
}

// ============================================================
// LINKS MANAGER MODULE
// ============================================================
let activeEditLinkId = null;
let activeLinkCategory = 'all';

function setLinkCategoryFilter(cat) {
    activeLinkCategory = cat;
    renderLinks();
}

function promptAddNewLinkCategory() {
    const t = prompt("Enter a new category/tag:");
    if (t && t.trim()) {
        const cat = t.trim();
        if (!STATE.linkCategories) STATE.linkCategories = [];
        if (!STATE.linkCategories.includes(cat)) {
            STATE.linkCategories.push(cat);
            save();
            renderLinks();
            toast(`Category '#${cat}' added!`);
        }
    }
}

function deleteLinkCategory(e, tagToDelete) {
    e.stopPropagation();
    if (!confirm(`Delete category #${tagToDelete}? This will remove it from saved links.`)) return;

    if (STATE.linkCategories) {
        STATE.linkCategories = STATE.linkCategories.filter(t => t !== tagToDelete);
    }

    (STATE.links || []).forEach(l => {
        if (l.category === tagToDelete) {
            l.category = '';
            ofetch('update_link.php', { id: l.id, category: '' });
        }
    });

    if (activeLinkCategory === tagToDelete) activeLinkCategory = 'all';

    save();
    renderLinks();
    toast(`Category #${tagToDelete} deleted.`);
}

function renderLinkCategorySelect(selectedCategory = '') {
    const sel = document.getElementById('linkCategorySelect');
    if (!sel) return;
    const cats = STATE.linkCategories || [];
    let opts = `<option value="">(No Category)</option>`;
    cats.forEach(c => {
        opts += `<option value="${escapeHtml(c)}" ${c === selectedCategory ? 'selected' : ''}>#${escapeHtml(c)}</option>`;
    });
    sel.innerHTML = opts;
}

function getLinkThumbnail(url) {
    if (!url) return '';

    const ytReg = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
    const match = url.match(ytReg);
    if (match && match[1]) {
        return `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg`;
    }

    try {
        const domain = new URL(url).hostname;
        return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    } catch (e) {
        return '';
    }
}

function handleSharedLink(sharedText) {
    if (!sharedText || !sharedText.trim()) return;

    const text = sharedText.trim();

    const urlMatch = text.match(/(https?:\/\/[^\s]+)/i);
    const url = urlMatch ? urlMatch[0] : null;
    if (!url) {
        toast('No URL found in shared text');
        return;
    }

    let title = 'Shared Link';
    let cleanText = text.replace(url, '').replace(/Check out this video on YouTube/i, '').replace(/[-–—:]+$/, '').trim();
    if (cleanText) {
        title = cleanText;
    } else {
        try {
            const domain = new URL(url).hostname.replace(/^www\./, '');
            title = `Link: ${domain}`;
        } catch (e) {
            title = 'Shared Link';
        }
    }

    const thumb = getLinkThumbnail(url);
    const now = new Date().toISOString();
    const tempId = Date.now();

    if (!STATE.links) STATE.links = [];

    const linkData = {
        id: tempId,
        title: title,
        url: url,
        thumbnail: thumb,
        category: '',
        note: '',
        createdAt: now
    };

    STATE.links.unshift(linkData);
    save();

    ofetch('add_link.php', linkData, d => {
        const l = STATE.links.find(x => x.id === tempId);
        if (l) l.id = d.id;
        save();
        if (currentScreen === 'links') renderLinks();
    });

    navTo('links');
    renderLinks();
    toast('Link saved to Links! 🔗');
}

function openLinkModal(linkId = null) {
    activeEditLinkId = linkId;
    const modal = document.getElementById('linkModal');
    const titleEl = document.getElementById('linkModalTitle');
    const urlInput = document.getElementById('linkUrl');
    const titleInput = document.getElementById('linkTitle');
    const noteInput = document.getElementById('linkNote');

    if (linkId) {
        const l = (STATE.links || []).find(x => x.id === linkId);
        if (l) {
            if (titleEl) titleEl.textContent = 'Edit Link';
            if (urlInput) urlInput.value = l.url || '';
            if (titleInput) titleInput.value = l.title || '';
            if (noteInput) noteInput.value = l.note || '';
            renderLinkCategorySelect(l.category || '');
        }
    } else {
        if (titleEl) titleEl.textContent = 'Save New Link';
        if (urlInput) urlInput.value = '';
        if (titleInput) titleInput.value = '';
        if (noteInput) noteInput.value = '';
        renderLinkCategorySelect('');
    }

    if (modal) modal.classList.add('open');
}

function saveLink() {
    const url = document.getElementById('linkUrl').value.trim();
    let title = document.getElementById('linkTitle').value.trim();
    const category = document.getElementById('linkCategorySelect')?.value || '';
    const note = document.getElementById('linkNote').value.trim();

    if (!url) return toast('Please enter a valid URL');

    if (!title) {
        try {
            const domain = new URL(url).hostname.replace(/^www\./, '');
            title = `Link: ${domain}`;
        } catch (e) {
            title = 'Saved Link';
        }
    }

    const thumb = getLinkThumbnail(url);
    const now = new Date().toISOString();

    if (!STATE.links) STATE.links = [];

    if (activeEditLinkId) {
        const l = STATE.links.find(x => x.id === activeEditLinkId);
        if (l) {
            l.title = title;
            l.url = url;
            l.thumbnail = thumb;
            l.category = category;
            l.note = note;
            save();
            renderLinks();
            ofetch('update_link.php', { id: l.id, title, url, thumbnail: thumb, category, note });
            toast('Link updated! 🔗');
        }
    } else {
        const tempId = Date.now();
        const linkData = {
            id: tempId,
            title: title,
            url: url,
            thumbnail: thumb,
            category: category,
            note: note,
            createdAt: now
        };
        STATE.links.unshift(linkData);
        save();
        renderLinks();
        ofetch('add_link.php', linkData, d => {
            const l = STATE.links.find(x => x.id === tempId);
            if (l) l.id = d.id;
            save();
            renderLinks();
        });
        toast('Link saved! 🔗');
    }

    closeModal('linkModal');
}

function deleteLink(id) {
    if (!confirm('Delete this saved link?')) return;
    STATE.links = (STATE.links || []).filter(x => x.id !== id);
    save();
    renderLinks();
    toast('Link deleted 🗑️');
    ofetch('delete_link.php', { id });
}

function openExternalLink(url) {
    if (!url) return;
    if (window.AndroidInterface && typeof window.AndroidInterface.openExternalUrl === 'function') {
        try {
            window.AndroidInterface.openExternalUrl(url);
            return;
        } catch (e) {
            console.warn('Native openExternalUrl failed, using fallback:', e);
        }
    }
    window.open(url, '_system') || window.open(url, '_blank');
}

function renderLinks() {
    const grid = document.getElementById('linksGrid');
    if (!grid) return;

    if (!STATE.linkCategories) STATE.linkCategories = [];

    const catFilterEl = document.getElementById('linkCategoryFilter');
    if (catFilterEl) {
        if (!STATE.hiddenLinkCategories) STATE.hiddenLinkCategories = [];
        const categories = new Set(STATE.linkCategories || []);
        (STATE.links || []).forEach(l => { if (l.category) categories.add(l.category); });

        let catHtml = `<div class="filter-tab ${activeLinkCategory === 'all' ? 'active' : ''}" onclick="setLinkCategoryFilter('all')">All</div>`;
        Array.from(categories).sort().forEach(cat => {
            const isHidden = (STATE.hiddenLinkCategories || []).includes(cat);
            catHtml += `<div class="filter-tab ${activeLinkCategory === cat ? 'active' : ''}" onclick="setLinkCategoryFilter('${escapeHtml(cat)}')" style="display:flex; align-items:center; gap:6px;">
                            <span>#${escapeHtml(cat)}</span>
                            <span style="opacity:${isHidden ? '1' : '0.4'}; font-size:13px; cursor:pointer;" onclick="toggleHideLinkCategory(event, '${escapeHtml(cat)}')" title="${isHidden ? 'Show in All' : 'Hide from All'}">${isHidden ? '👁‍🗨' : '👁'}</span>
                            <span style="opacity:0.5; font-size:14px; line-height:1; cursor:pointer;" onclick="deleteLinkCategory(event, '${escapeHtml(cat)}')" title="Delete category">✕</span>
                        </div>`;
        });
        catFilterEl.innerHTML = catHtml;
    }

    const q = (document.getElementById('linkSearch')?.value || '').toLowerCase();
    let list = STATE.links || [];

    if (activeLinkCategory === 'all') {
        list = list.filter(l => !l.category || !(STATE.hiddenLinkCategories || []).includes(l.category));
    } else {
        list = list.filter(l => (l.category || '').toLowerCase() === activeLinkCategory.toLowerCase());
    }

    if (q) {
        list = list.filter(l => (l.title || '').toLowerCase().includes(q) || (l.url || '').toLowerCase().includes(q) || (l.note || '').toLowerCase().includes(q) || (l.category || '').toLowerCase().includes(q));
    }

    if (!list.length) {
        grid.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1;"><div class="empty-icon">🔗</div><p>No saved links found.<br>Tap + Add Link or share links from YouTube/Chrome!</p></div>';
        return;
    }

    grid.innerHTML = list.map(l => {
        const isYt = (l.url || '').includes('youtu.be') || (l.url || '').includes('youtube.com');
        let domain = 'link';
        try {
            domain = new URL(l.url).hostname.replace(/^www\./, '');
        } catch (e) {
            domain = (l.url || '').replace(/^https?:\/\//i, '').split('/')[0] || 'link';
        }

        return `
            <div class="card" style="padding:0; overflow:hidden; display:flex; flex-direction:column; background:var(--surface); border:1px solid var(--border); border-radius:16px;">
                ${l.thumbnail ? `
                    <div style="width:100%; height:150px; background:#000; position:relative; overflow:hidden; display:flex; align-items:center; justify-content:center; cursor:pointer;" onclick="openExternalLink('${escapeHtml(l.url)}')">
                        <img src="${escapeHtml(l.thumbnail)}" style="width:100%; height:100%; object-fit:${isYt ? 'cover' : 'contain'}; padding:${isYt ? '0' : '20px'}; background:${isYt ? '#000' : 'var(--surface2)'};" onerror="this.style.display='none';">
                        ${isYt ? `<div style="position:absolute; width:44px; height:44px; border-radius:50%; background:rgba(239,68,68,0.9); display:flex; align-items:center; justify-content:center; color:#fff; font-size:18px; box-shadow:0 4px 12px rgba(0,0,0,0.4);">▶</div>` : ''}
                    </div>
                ` : ''}

                <div style="padding:16px; flex:1; display:flex; flex-direction:column;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                        <div style="font-family:'Syne',sans-serif; font-size:15px; font-weight:700; color:var(--text); line-height:1.3; flex:1;" onclick="openExternalLink('${escapeHtml(l.url)}')">${escapeHtml(l.title || 'Untitled Link')}</div>
                        <span class="badge" style="font-size:10px; font-weight:700; background:var(--surface2); color:var(--accent); text-transform:lowercase;">${escapeHtml(domain)}</span>
                    </div>

                    ${l.category ? `<div style="margin-bottom:6px;"><span class="badge" style="font-size:10px; font-weight:700; background:var(--surface3); color:var(--text2);">#${escapeHtml(l.category)}</span></div>` : ''}

                    ${l.note ? `<div style="font-size:12px; color:var(--text2); margin:6px 0 10px; background:var(--surface2); padding:8px 10px; border-radius:8px; line-height:1.4;">📝 ${escapeHtml(l.note)}</div>` : ''}

                    <div style="margin-top:auto; padding-top:12px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
                        <button class="btn-primary" style="padding:6px 12px; font-size:12px;" onclick="openExternalLink('${escapeHtml(l.url)}')">🔗 Open Link</button>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-secondary" style="padding:6px 10px; font-size:12px;" onclick="openLinkModal(${l.id})">✏️</button>
                            <button class="btn-secondary" style="padding:6px 10px; font-size:12px; color:var(--red);" onclick="deleteLink(${l.id})">🗑️</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function toggleNavModuleVisibility(key) {
    if (STATE.navPreferences.includes(key)) {
        // Hide it
        STATE.navPreferences = STATE.navPreferences.filter(k => k !== key);
        STATE.hiddenNavModules.push(key);
    } else {
        // Show it
        STATE.hiddenNavModules = STATE.hiddenNavModules.filter(k => k !== key);
        STATE.navPreferences.push(key);
    }

    save();
    renderNavSettings();
    renderNavbar();
}

// ============================================================
// DAILY REMINDERS MODULE (SYSTEM NOTIFICATIONS)
// ============================================================
function formatTimeDisplay(timeStr) {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const dispH = h % 12 === 0 ? 12 : h % 12;
    return `${dispH}:${String(m).padStart(2, '0')} ${ampm}`;
}

function parseTimeHHMM(timeStr) {
    if (!timeStr) return { h: 12, m: 0 };
    const str = String(timeStr).trim();
    const isPM = /pm/i.test(str);
    const isAM = /am/i.test(str);
    const cleanStr = str.replace(/[^\d:]/g, '');
    const parts = cleanStr.split(':').map(Number);
    let h = isNaN(parts[0]) ? 12 : parts[0];
    let m = isNaN(parts[1]) ? 0 : parts[1];

    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;

    return { h: Math.min(23, Math.max(0, h)), m: Math.min(59, Math.max(0, m)) };
}

function calculateNextAlarmMillis(timeStr) {
    const { h, m } = parseTimeHHMM(timeStr);
    const now = new Date();
    const target = new Date();
    target.setHours(h, m, 0, 0);

    if (target.getTime() <= now.getTime() + 1000) {
        target.setDate(target.getDate() + 1);
    }
    return target.getTime();
}

function scheduleDailyReminderAlarm(reminder) {
    if (!reminder || !reminder.enabled) return;

    const triggerAtMillis = calculateNextAlarmMillis(reminder.time);
    if (!triggerAtMillis || triggerAtMillis <= Date.now() + 2000) return;

    if (window.AndroidInterface && typeof window.AndroidInterface.scheduleAlarm === 'function') {
        try {
            window.AndroidInterface.scheduleAlarm(
                `daily_${reminder.id}`,
                triggerAtMillis,
                "Daily Reminder 🔔",
                reminder.message,
                true,
                ''
            );
        } catch (e) {
            console.warn('Native scheduleAlarm failed:', e);
        }
    }
}

function cancelDailyReminderAlarm(reminderId) {
    if (window.AndroidInterface && typeof window.AndroidInterface.cancelAlarm === 'function') {
        try {
            window.AndroidInterface.cancelAlarm(`daily_${reminderId}`);
        } catch (e) {
            console.warn('Native cancelAlarm failed:', e);
        }
    }
}

function addDailyReminder() {
    const msgInput = document.getElementById('dailyReminderMsg');
    const timeInput = document.getElementById('dailyReminderTime');

    const msg = msgInput ? msgInput.value.trim() : '';
    const time = timeInput ? timeInput.value : '';

    if (!msg) return toast('Please enter a reminder message');
    if (!time) return toast('Please select a time');

    if (!STATE.dailyReminders) STATE.dailyReminders = [];

    const tempId = Date.now(); // client-generated id (stable, also used as the DB primary key)
    const reminder = {
        id: tempId,
        message: msg,
        time: time,
        enabled: true,
        lastFiredDate: ''
    };

    STATE.dailyReminders.push(reminder);
    save();
    renderDailyReminders();
    ofetch('add_daily_reminder.php', reminder);

    scheduleDailyReminderAlarm(reminder);

    if (msgInput) msgInput.value = '';
    toast(`Daily reminder '${msg}' added for ${formatTimeDisplay(time)}! 🔔`);
    requestNotificationPermission();
}

function toggleDailyReminder(id) {
    if (!STATE.dailyReminders) return;
    const r = STATE.dailyReminders.find(x => x.id === id);
    if (r) {
        r.enabled = !r.enabled;
        save();
        renderDailyReminders();
        ofetch('update_daily_reminder.php', { id: r.id, enabled: r.enabled });
        if (r.enabled) {
            scheduleDailyReminderAlarm(r);
            toast('Reminder enabled 🔔');
        } else {
            cancelDailyReminderAlarm(r.id);
            toast('Reminder paused ⏸️');
        }
    }
}

function deleteDailyReminder(id) {
    if (!confirm('Delete this daily reminder?')) return;
    cancelDailyReminderAlarm(id);
    STATE.dailyReminders = (STATE.dailyReminders || []).filter(x => x.id !== id);
    save();
    renderDailyReminders();
    ofetch('delete_daily_reminder.php', { id });
    toast('Reminder deleted 🗑️');
}

function renderDailyReminders() {
    const listEl = document.getElementById('dailyRemindersList');
    if (!listEl) return;

    const list = STATE.dailyReminders || [];
    if (!list.length) {
        listEl.innerHTML = '<div style="font-size:12px; color:var(--text3); text-align:center; padding:8px;">No daily reminders set yet.</div>';
        return;
    }

    listEl.innerHTML = list.map(r => `
        <div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface2); border:1px solid var(--border); padding:10px 14px; border-radius:12px;">
            <div>
                <div style="font-size:14px; font-weight:700; color:var(--text);">${escapeHtml(r.message)}</div>
                <div style="font-size:12px; color:var(--accent); font-weight:600; margin-top:2px;">🔔 Every day at ${formatTimeDisplay(r.time)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                <button class="btn-secondary" style="padding:4px 10px; font-size:11px; ${r.enabled ? 'color:var(--green); border-color:var(--green);' : 'opacity:0.5;'}" onclick="toggleDailyReminder(${r.id})">${r.enabled ? 'Active' : 'Paused'}</button>
                <button class="btn-secondary" style="padding:4px 8px; font-size:12px; color:var(--red);" onclick="deleteDailyReminder(${r.id})">🗑️</button>
            </div>
        </div>
    `).join('');
}

function rescheduleAllDailyReminders() {
    (STATE.dailyReminders || []).forEach(r => {
        if (r.enabled) {
            scheduleDailyReminderAlarm(r);
        }
    });
}

function checkDailyReminders() {
    // When running inside Android app, native AlarmManager handles notifications via AlarmReceiver
    if (window.AndroidInterface) return;

    if (!STATE.dailyReminders || !STATE.dailyReminders.length) return;

    const now = new Date();
    const todayStr = fmtDate(now);
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    STATE.dailyReminders.forEach(r => {
        if (r.enabled && r.time === currentHHMM && r.lastFiredDate !== todayStr) {
            r.lastFiredDate = todayStr;
            save();
            sendSystemNotification("Daily Reminder 🔔", r.message);
        }
    });
}

// ============================================================
// AI ROUTINE PARSER ENGINE
// ============================================================
// NOTE ON THE BUG THIS SECTION FIXES:
// pdf.js's getTextContent() returns text items in the order they appear in the
// PDF's content stream, NOT in true left-to-right/top-to-bottom reading order.
// For a table with empty cells (e.g. a day with only 2 of 6 slots filled),
// there is no placeholder for the empty cells, so the flattened text silently
// shifts everything left. The AI then has no way to know which slot a course
// actually belongs to and guesses -- which is why classes were landing on the
// wrong day/time. Fix: use each text item's real (x, y) position on the page
// to deterministically bucket it into its actual (Day, Slot) cell BEFORE
// asking the AI to do anything. The AI is only ever asked to clean up the
// subject/room text for a cell whose day and time we already know for certain.

const DAY_NAME_TO_NUM = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

function to24Hour(t) {
    const m = String(t).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (!m) return null;
    let h = parseInt(m[1]); const min = m[2]; const period = m[3].toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
}

function parseTimeRangeText(str) {
    const matches = String(str).match(/\d{1,2}:\d{2}\s*(?:AM|PM)/gi) || [];
    if (matches.length < 2) return null;
    const start = to24Hour(matches[0]); const end = to24Hour(matches[1]);
    if (!start || !end) return null;
    return { start, end };
}

// Reconstructs the routine as a list of geometrically-correct {day, time, text} cells
// by using each PDF text item's real x/y coordinates instead of stream order.
async function buildRoutineGrid(pdf) {
    const cells = [];
    let cellIdCounter = 0;

    for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const items = content.items
            .map(it => ({ text: (it.str || '').trim(), x: it.transform[4], y: it.transform[5] }))
            .filter(it => it.text.length > 0);
        if (items.length === 0) continue;

        // 1. Find the "Slot N" header items — used only as a ROUGH first pass, because
        // header labels are centered in their column while body text below is left-aligned,
        // so a header-based boundary can misclassify body text by a fraction of a point
        // right at the edge of a narrow column.
        const roughSlotAnchors = [];
        for (let i = 0; i < items.length; i++) {
            const m = items[i].text.match(/^Slot\s*(\d+)$/i);
            if (m) { roughSlotAnchors.push({ slot: parseInt(m[1]), x: items[i].x, y: items[i].y }); continue; }
            if (/^Slot$/i.test(items[i].text) && items[i + 1] && /^\d+$/.test(items[i + 1].text)) {
                roughSlotAnchors.push({ slot: parseInt(items[i + 1].text), x: items[i].x, y: items[i].y });
            }
        }
        if (roughSlotAnchors.length === 0) continue; // can't geometrically map this page -- caller will fall back

        roughSlotAnchors.sort((a, b) => a.x - b.x);
        const headerY = roughSlotAnchors[0].y;
        const dayHeaderItem = items.find(it => /^Day$/i.test(it.text) && Math.abs(it.y - headerY) < 3);
        const roughColumnAnchors = [{ slot: 0, x: dayHeaderItem ? dayHeaderItem.x : 0 }, ...roughSlotAnchors];

        function nearest(anchors, x) {
            let best = anchors[0], bestDist = Infinity;
            for (const c of anchors) { const d = Math.abs(x - c.x); if (d < bestDist) { bestDist = d; best = c; } }
            return best.slot;
        }

        // 2. Read the time-range row (e.g. "09:00 AM - 10:05 AM") using the rough anchors,
        // then take each column's MINIMUM x from that row as its true left edge — time text
        // is reliably left-aligned near the real column border, unlike the header label.
        const timeRowItems = items.filter(it => it.y < headerY - 2 && it.y > headerY - 25);
        const slotTimeText = {};
        const preciseMinX = {};
        timeRowItems.forEach(it => {
            const col = nearest(roughColumnAnchors, it.x);
            if (col === 0) return;
            slotTimeText[col] = (slotTimeText[col] || '') + ' ' + it.text;
            preciseMinX[col] = Math.min(preciseMinX[col] === undefined ? Infinity : preciseMinX[col], it.x);
        });
        preciseMinX[0] = dayHeaderItem ? dayHeaderItem.x : 0;
        const columnAnchors = Object.keys(preciseMinX).map(s => ({ slot: parseInt(s), x: preciseMinX[s] })).sort((a, b) => a.x - b.x);

        function nearestColumn(x) { return nearest(columnAnchors, x); }

        // 4. Find day-row labels (Saturday..Friday) in the Day column -- these define row bands
        const dayRows = items
            .filter(it => nearestColumn(it.x) === 0 && DAY_NAME_TO_NUM.hasOwnProperty(it.text.toLowerCase()))
            .sort((a, b) => b.y - a.y); // PDF y increases upward, so descending = top-to-bottom
        if (dayRows.length === 0) continue;

        // 5. Bucket every other item into its (day band, slot column)
        const buckets = {};
        for (const it of items) {
            const col = nearestColumn(it.x);
            if (col === 0) continue; // the day-name label itself
            if (it.y >= dayRows[0].y + 3) continue; // header area

            let dayIdx = -1;
            for (let i = 0; i < dayRows.length; i++) {
                const top = dayRows[i].y + 3;
                const bottom = i + 1 < dayRows.length ? dayRows[i + 1].y + 3 : -Infinity;
                if (it.y <= top && it.y > bottom) { dayIdx = i; break; }
            }
            if (dayIdx === -1) continue;

            const key = `${dayIdx}_${col}`;
            (buckets[key] = buckets[key] || []).push(it);
        }

        // 6. Assemble each bucket's text and attach its now-certain day + time
        Object.keys(buckets).forEach(key => {
            const [dayIdxStr, colStr] = key.split('_');
            const dayIdx = parseInt(dayIdxStr), col = parseInt(colStr);
            const dayName = dayRows[dayIdx].text.toLowerCase();
            const cellItems = buckets[key].sort((a, b) => (b.y - a.y) || (a.x - b.x));
            const text = cellItems.map(it => it.text).join(' ').replace(/\s+/g, ' ').trim();
            if (!text) return;

            // A real class cell always contains a course-code-like token (e.g. "CSE 3101").
            // Anything shorter without one is almost certainly a wrapped word that spilled
            // a fraction of a point past a column border — skip it rather than create a
            // phantom class with a garbage subject name.
            const looksLikeCourse = /[A-Za-z]{2,6}\s*\d{3,4}/.test(text);
            if (!looksLikeCourse && text.split(/\s+/).length < 4) return;

            const timeRange = parseTimeRangeText(slotTimeText[col] || '') || { start: '09:00', end: '10:00' };
            cells.push({
                id: `c${cellIdCounter++}`,
                dayOfWeek: DAY_NAME_TO_NUM[dayName],
                startTime: timeRange.start,
                endTime: timeRange.end,
                text
            });
        });
    }

    return cells;
}

async function handleRoutineUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    toast('Reading PDF... Please wait ⏳');

    try {
        const fileReader = new FileReader();
        fileReader.onload = async function () {
            const typedarray = new Uint8Array(this.result);
            const pdf = await pdfjsLib.getDocument(typedarray).promise;

            const cells = await buildRoutineGrid(pdf);

            if (cells.length > 0) {
                // Geometry extraction worked -- day/time are already 100% correct.
                toast('Processing with AI... 🤖');
                await sendCellsToAI(cells);
            } else {
                // Fallback for a PDF layout we couldn't geometrically map: use the
                // old raw-text approach so upload still works, just less reliably.
                let fullText = '';
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();
                    fullText += textContent.items.map(item => item.str).join(' ') + '\n';
                }
                toast('Processing with AI (fallback mode)... 🤖');
                await sendRawTextToAI(fullText);
            }
        };
        fileReader.readAsArrayBuffer(file);
    } catch (error) {
        toast('Failed to read PDF! ❌');
        console.error(error);
    }
    event.target.value = ''; // input reset
}

// Primary path: day/time are already known from PDF geometry. The AI only
// extracts subject/room text per cell -- it can no longer get the day or time wrong.
async function sendCellsToAI(cells) {
    toast('Reading course names with AI... 🤖');

    const cfg = getApiConfig();
    const API_KEY = cfg.groqApiKey;
    const endpoint = cfg.groqEndpoint;
    const aiModel = cfg.groqModel;

    const cellsBlock = cells.map(c => `[${c.id}] ${c.text}`).join('\n');
    const prompt = `
    Below are text blocks extracted from individual cells of a university class routine table.
    Each cell's Day and Time are ALREADY KNOWN and correct -- do not guess or output them.
    Your only job: for each cell id, extract:
    - subject: the course code and course title combined (string)
    - room: the room number only, e.g. "408" or "103 DMSL" (string, or "" if none)

    Return ONLY a valid JSON array like [{"id":"c0","subject":"...","room":"..."}], no markdown, no extra text.

    Cells:
    ${cellsBlock}
    `;

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
            body: JSON.stringify({
                model: aiModel,
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.1
            })
        });

        const data = await response.json();
        if (data.error) { console.error("Groq API Error:", data.error); toast('API Error: ' + data.error.message); return; }

        let jsonString = data.choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(jsonString);

        const byId = {};
        cells.forEach(c => byId[c.id] = c);

        const classes = parsed.map(p => {
            const cell = byId[p.id];
            if (!cell) return null;
            // dayOfWeek/startTime/endTime come from OUR geometry extraction, never from the AI.
            return {
                subject: p.subject || 'Unknown Class',
                room: p.room || '',
                startTime: cell.startTime,
                endTime: cell.endTime,
                dayOfWeek: cell.dayOfWeek
            };
        }).filter(Boolean);

        saveExtractedRoutines(classes);
    } catch (error) {
        toast('Failed to process routine! ❌');
        console.error("API Error:", error);
    }
}

// Fallback path only (geometry extraction failed on this PDF's layout) -- same
// behavior as before, AI has to infer day/time from possibly-scrambled text.
async function sendRawTextToAI(rawText) {
    const cfg = getApiConfig();
    const API_KEY = cfg.groqApiKey;
    const endpoint = cfg.groqEndpoint;
    const aiModel = cfg.groqModel;

    const prompt = `
    You are an expert university routine parser. I am giving you raw text extracted from a university class routine PDF.
    Because it is a table grid, the text order might be scrambled. Carefully map each course to its correct Day and Time Slot.

    Extract all classes and return ONLY a valid JSON array of objects. Do not use any markdown formatting like \`\`\`json or extra text. Each object must have:
    - subject: Course code and name (string)
    - room: Room number (string, e.g., "408" or "103 DMSL", or "")
    - startTime: 24-hour HH:MM format (string)
    - endTime: 24-hour HH:MM format (string)
    - dayOfWeek: Number (0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday)

    Routine Raw Text:
    ${rawText}
    `;

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
            body: JSON.stringify({
                model: aiModel,
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.1
            })
        });

        const data = await response.json();
        if (data.error) { console.error("Groq API Error:", data.error); toast('API Error: ' + data.error.message); return; }

        let jsonString = data.choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
        const classes = JSON.parse(jsonString);
        saveExtractedRoutines(classes);
    } catch (error) {
        toast('Failed to process routine! ❌');
        console.error("API Error:", error);
    }
}

function saveExtractedRoutines(classes) {
    if (!Array.isArray(classes) || classes.length === 0) {
        return toast('No classes found in this document.');
    }

    let addedCount = 0;

    classes.forEach(cls => {
        const tempId = Date.now() + Math.floor(Math.random() * 1000);
        const rData = {
            id: tempId,
            subject: cls.subject || 'Unknown Class',
            room: cls.room || '',
            startTime: cls.startTime || '09:00',
            endTime: cls.endTime || '10:00',
            dayOfWeek: parseInt(cls.dayOfWeek) || 0
        };

        // লোকাল স্টেটে পুশ করা
        STATE.attendanceRoutines.push(rData);
        addedCount++;

        // ব্যাকগ্রাউন্ডে Supabase-এ সিঙ্ক করা
        ofetch('add_att_routine.php', rData, d => {
            const r = STATE.attendanceRoutines.find(x => x.id === tempId);
            if (r) r.id = d.id;
            save();
        });
    });

    save();
    renderAttCalendar();
    renderAttendance();
    toast(`Successfully added ${addedCount} classes! 🎉`);
}


function testInstantNotification() {
    sendSystemNotification("🔔 LifeEasy Test", "Instant test notification working properly!");
    toast("Instant notification sent! Check your status bar 🔔");
}

function testScheduledNotification() {
    const targetTime = Date.now() + 5000;
    const testId = 99999;
    if (window.AndroidInterface && typeof window.AndroidInterface.scheduleAlarm === 'function') {
        try {
            window.AndroidInterface.scheduleAlarm(
                String(testId),
                targetTime,
                "⏱️ Scheduled Test",
                "5-second scheduled test notification working properly!",
                false,
                ''
            );
            toast("Scheduled notification set for 5 seconds from now! ⏱️");
        } catch(e) {
            console.error("Schedule error:", e);
            toast("Error scheduling notification: " + e.message);
        }
    } else {
        sendSystemNotification("⏱️ Scheduled Test", "5-second scheduled test notification working properly!");
        toast("Notification sent! ⏱️");
    }
}

// ============================================================
// SECURITY & PASSWORD CHANGE MODULE
// ============================================================
async function openChangePasswordModal() {
    try {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        if (!sessionData?.session) {
            toast('🔒 Please log in first to change your account password!');
            if (typeof openAuthModal === 'function') openAuthModal();
            return;
        }
    } catch (e) { }

    const modal = document.getElementById('changePasswordModal');
    const p1 = document.getElementById('newPasswordInput');
    const p2 = document.getElementById('confirmPasswordInput');
    if (p1) p1.value = '';
    if (p2) p2.value = '';
    if (modal) modal.classList.add('open');
}

async function changeUserPassword() {
    const newPass = document.getElementById('newPasswordInput').value.trim();
    const confirmPass = document.getElementById('confirmPasswordInput').value.trim();

    if (!newPass || newPass.length < 6) return toast('Password must be at least 6 characters!');
    if (newPass !== confirmPass) return toast('Passwords do not match!');

    try {
        if (!supabaseClient || !supabaseClient.auth || typeof supabaseClient.auth.updateUser !== 'function') {
            return toast('Authentication service unavailable. Check connection.');
        }

        const { data: sessionData } = await supabaseClient.auth.getSession();
        if (!sessionData?.session) {
            closeModal('changePasswordModal');
            toast('🔒 Session expired. Please log in first to change your password!');
            if (typeof openAuthModal === 'function') openAuthModal();
            return;
        }

        const { data, error } = await supabaseClient.auth.updateUser({ password: newPass });
        if (error) {
            if (error.message && (error.message.includes('Auth session missing') || error.message.includes('session'))) {
                closeModal('changePasswordModal');
                toast('🔒 Session expired. Please log in first to change your password!');
                if (typeof openAuthModal === 'function') openAuthModal();
                return;
            }
            throw error;
        }

        toast('Password changed successfully! 🔒');
        closeModal('changePasswordModal');
        document.getElementById('newPasswordInput').value = '';
        document.getElementById('confirmPasswordInput').value = '';
    } catch (err) {
        toast('Failed to update password: ' + (err.message || 'Error occurred'));
    }
}

// ============================================================
// OFFLINE SYNC QUEUE & TWO-WAY CLOUD SYNC
// ============================================================
function renderSettingsSyncQueue() {
    const listEl = document.getElementById('settingsSyncQueueList');
    if (!listEl) return;

    const queue = STATE.syncQueue || [];

    if (queue.length === 0) {
        listEl.innerHTML = '<div style="font-size:12px; color:var(--green); text-align:center; padding:10px; background:rgba(93,232,193,0.1); border-radius:10px; border:1px solid rgba(93,232,193,0.2);">✓ All data is synced with the cloud!</div>';
        return;
    }

    listEl.innerHTML = `
        <div style="font-size:11px; color:var(--accent3); font-weight:700; margin-bottom:8px;">${queue.length} item(s) pending cloud upload:</div>
        <div style="display:flex; flex-direction:column; gap:6px; max-height:200px; overflow-y:auto;">
            ${queue.map(item => {
                const action = item.endpoint.replace('.php', '').replace(/_/g, ' ').toUpperCase();
                const name = item.payload.title || item.payload.name || item.payload.subject || (item.payload.amount ? 'Record ' + item.payload.amount : '') || 'Item Data';
                return `
                    <div style="background:var(--surface2); border:1px solid var(--border); padding:8px 12px; border-radius:10px; display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                        <div>
                            <span style="font-size:10px; color:var(--text3); font-weight:700; text-transform:uppercase;">${action}</span>
                            <div style="font-weight:600;">${escapeHtml(name.toString())}</div>
                        </div>
                        <span style="font-size:10px; color:var(--red); font-weight:700;">Retries: ${item.retries || 0}/3</span>
                    </div>
                `;
            }).join('')}
        </div>
    `;
}

async function triggerFullTwoWaySync() {
    if (window.isLoggingOut) {
        localStorage.removeItem('proflow_state');
        STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
        STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
        STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
        STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
        STATE.vaultFolders = []; STATE.vaultFiles = [];
        renderAll();
        if (typeof updateAuthButton === 'function') updateAuthButton();
        toast('Logged out — Log in to sync cloud data 🔒');
        return;
    }

    try {
        const { data: sessionData } = await supabaseClient.auth.getSession();
        const user = sessionData?.session?.user;

        if (!user || window.isLoggingOut) {
            localStorage.removeItem('proflow_state');
            STATE.tasks = []; STATE.plans = []; STATE.counters = []; STATE.money = [];
            STATE.alarms = []; STATE.roadmaps = []; STATE.steps = []; STATE.academic = [];
            STATE.accounts = []; STATE.expenses = []; STATE.notes = []; STATE.sleepLogs = [];
            STATE.attendanceRoutines = []; STATE.attendanceLogs = []; STATE.links = [];
            STATE.vaultFolders = []; STATE.vaultFiles = [];
            renderAll();
            if (typeof updateAuthButton === 'function') updateAuthButton();
            toast('Logged out — Log in to sync cloud data 🔒');
            return;
        }

        toast('Syncing with cloud... ☁️');
        await processSyncQueue();
        await load();
        renderSettingsSyncQueue();
        toast('Sync Complete! ☁️');
    } catch (e) {
        toast('Sync failed: ' + (e.message || 'Error occurred'));
    }
}

// ============================================================
// PULL-TO-REFRESH & SWIPE DOWN CLOUD SYNC ENGINE
// ============================================================
function initPullToRefresh() {
    let startY = 0;
    let currentY = 0;
    let isPulling = false;
    let isRefreshing = false;
    const PULL_THRESHOLD = 160;

    const ptrIndicator = document.getElementById('ptrIndicator');
    const ptrIcon = ptrIndicator ? ptrIndicator.querySelector('.ptr-icon') : null;
    const ptrText = ptrIndicator ? ptrIndicator.querySelector('.ptr-text') : null;

    document.addEventListener('touchstart', (e) => {
        if (isRefreshing) return;
        if (typeof getTopmostOpenModal === 'function' && getTopmostOpenModal()) return;

        const activeScreen = document.querySelector('.screen.active');
        if (!activeScreen) return;

        // Require touch to start in top 180px region of screen when screen is at top
        const touchY = e.touches[0].clientY;
        if (activeScreen.scrollTop <= 0 && touchY <= 180) {
            startY = touchY;
            isPulling = true;
        } else {
            isPulling = false;
        }
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
        if (!isPulling || isRefreshing) return;

        const activeScreen = document.querySelector('.screen.active');
        if (!activeScreen || activeScreen.scrollTop > 0) {
            isPulling = false;
            if (ptrIndicator) {
                ptrIndicator.style.height = '0px';
                ptrIndicator.classList.remove('active');
            }
            return;
        }

        currentY = e.touches[0].clientY;
        const diffY = currentY - startY;

        if (diffY > 0) {
            const pullHeight = Math.min(diffY * 0.45, 90);

            if (ptrIndicator) {
                ptrIndicator.classList.add('active');
                ptrIndicator.style.height = `${pullHeight}px`;

                if (diffY >= PULL_THRESHOLD) {
                    if (ptrIcon) ptrIcon.style.transform = 'rotate(180deg)';
                    if (ptrText) ptrText.textContent = 'Release to sync cloud ☁️';
                } else {
                    if (ptrIcon) ptrIcon.style.transform = `rotate(${(diffY / PULL_THRESHOLD) * 180}deg)`;
                    if (ptrText) ptrText.textContent = 'Pull down to sync...';
                }
            }
        }
    }, { passive: true });

    document.addEventListener('touchend', async (e) => {
        if (!isPulling || isRefreshing) return;
        isPulling = false;

        const diffY = currentY - startY;

        if (diffY >= PULL_THRESHOLD) {
            isRefreshing = true;
            if (ptrIndicator) {
                ptrIndicator.style.height = '56px';
                ptrIndicator.classList.add('refreshing');
                if (ptrIcon) ptrIcon.style.transform = 'rotate(0deg)';
                if (ptrText) ptrText.textContent = 'Syncing cloud data... ☁️';
            }

            try {
                await triggerFullTwoWaySync();
            } catch (err) {
                console.warn('Pull-to-refresh sync error:', err);
            } finally {
                setTimeout(() => {
                    if (ptrIndicator) {
                        ptrIndicator.style.height = '0px';
                        ptrIndicator.classList.remove('active', 'refreshing');
                    }
                    isRefreshing = false;
                }, 400);
            }
        } else {
            if (ptrIndicator) {
                ptrIndicator.style.height = '0px';
                ptrIndicator.classList.remove('active');
            }
        }

        startY = 0;
        currentY = 0;
    });
}

// ============================================================
// ULTRA HD 4K/8K CANVAS WHITEBOARD EXPORT
// ============================================================
function exportWbUltraHD() {
    const curPage = getCurrentWbPage();
    const title = document.getElementById('wbTitle').value.trim() || 'whiteboard';
    const filename = `${title.toLowerCase().replace(/\s+/g, '_')}_page${wbActivePage + 1}_hd.png`;

    let minX = 0, minY = 0, maxX = 1200, maxY = 800;
    const allItems = [
        ...(curPage.paths || []).map(p => ({ obj: p, type: 'path' })),
        ...(curPage.shapes || []).map(s => ({ obj: s, type: 'shape' })),
        ...(curPage.stickies || []).map(st => ({ obj: st, type: 'sticky' })),
        ...(curPage.texts || []).map(t => ({ obj: t, type: 'text' })),
        ...(curPage.images || []).map(i => ({ obj: i, type: 'image' }))
    ];

    const bounds = getWbGroupBounds(allItems);
    if (bounds) {
        minX = Math.min(0, bounds.x - 60);
        minY = Math.min(0, bounds.y - 60);
        maxX = Math.max(1200, bounds.x + bounds.w + 60);
        maxY = Math.max(800, bounds.y + bounds.h + 60);
    }

    const contentW = Math.max(1200, maxX - minX);
    const contentH = Math.max(800, maxY - minY);

    const scale = 3;
    const off = document.createElement('canvas');
    off.width = Math.round(contentW * scale);
    off.height = Math.round(contentH * scale);
    const ctx = off.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, off.width, off.height);

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-minX, -minY);

    (curPage.images || []).forEach(img => {
        if (img.src) {
            try {
                const el = new Image();
                el.src = img.src;
                ctx.drawImage(el, img.x, img.y, img.w, img.h);
            } catch(e) {}
        }
    });

    (curPage.shapes || []).forEach(s => {
        ctx.save();
        ctx.strokeStyle = s.color || '#000000';
        ctx.lineWidth = s.size || 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (s.lineStyle === 'dashed') ctx.setLineDash([10, 8]);
        else if (s.lineStyle === 'dotted') ctx.setLineDash([3, 6]);

        if (s.fillStyle === 'solid') ctx.fillStyle = s.color;
        else if (s.fillStyle === 'semi') ctx.fillStyle = s.color + '44';
        else ctx.fillStyle = 'transparent';

        ctx.beginPath();
        if (s.type === 'rect') {
            ctx.fillRect(s.x, s.y, s.w, s.h);
            ctx.strokeRect(s.x, s.y, s.w, s.h);
        } else if (s.type === 'circle') {
            ctx.ellipse(s.x + s.w/2, s.y + s.h/2, Math.abs(s.w/2), Math.abs(s.h/2), 0, 0, Math.PI * 2);
            if (s.fillStyle !== 'none') ctx.fill();
            ctx.stroke();
        } else if (s.type === 'arrow') {
            ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
        }
        ctx.restore();
    });

    (curPage.stickies || []).forEach(st => {
        ctx.save();
        ctx.fillStyle = st.bgColor || '#fef08a';
        ctx.fillRect(st.x, st.y, st.w || 140, st.h || 140);
        ctx.fillStyle = st.color || '#1e293b';
        ctx.font = "14px 'Syne', sans-serif";
        wrapWbText(ctx, st.text, st.x + 12, st.y + 24, (st.w || 140) - 24, 18);
        ctx.restore();
    });

    (curPage.paths || []).forEach(path => {
        if (!path.points || path.points.length < 1) return;
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = path.color;
        ctx.lineWidth = path.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.moveTo(path.points[0].x, path.points[0].y);
        for (let i = 1; i < path.points.length; i++) {
            ctx.lineTo(path.points[i].x, path.points[i].y);
        }
        ctx.stroke();
        ctx.restore();
    });

    (curPage.texts || []).forEach(t => {
        ctx.save();
        ctx.font = `${t.size || 18}px 'Syne', sans-serif`;
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
    });

    ctx.restore();

    const dataUrl = off.toDataURL('image/png');

    if (window.AndroidInterface && typeof window.AndroidInterface.downloadBase64File === 'function') {
        window.AndroidInterface.downloadBase64File(dataUrl, filename, 'image/png');
        toast('Saved Ultra HD 4K Image to Downloads! 📥');
    } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('Exported Ultra HD 4K Image! 📷');
    }
}
function exportWbSVG() {
    const curPage = getCurrentWbPage();
    const title = document.getElementById('wbTitle').value.trim() || 'whiteboard';
    const filename = `${title.toLowerCase().replace(/\s+/g, '_')}_page${wbActivePage + 1}.svg`;

    let minX = 0, minY = 0, maxX = 1200, maxY = 800;
    const bounds = getWbGroupBounds(curPage.paths ? curPage.paths.map(p => ({ obj: p, type: 'path' })) : []);
    if (bounds) {
        minX = Math.min(0, bounds.x - 50);
        minY = Math.min(0, bounds.y - 50);
        maxX = Math.max(1200, bounds.x + bounds.w + 50);
        maxY = Math.max(800, bounds.y + bounds.h + 50);
    }
    const svgW = Math.max(800, maxX - minX);
    const svgH = Math.max(600, maxY - minY);

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="${minX} ${minY} ${svgW} ${svgH}" style="background:#ffffff;">\n`;

    (curPage.images || []).forEach(img => {
        if (img.src) svg += `<image href="${img.src}" x="${img.x}" y="${img.y}" width="${img.w}" height="${img.h}" />\n`;
    });

    (curPage.shapes || []).forEach(s => {
        const stroke = s.color || '#000000'; const sw = s.size || 4; let fill = 'none';
        if (s.fillStyle === 'solid') fill = s.color; else if (s.fillStyle === 'semi') fill = s.color + '44';
        if (s.type === 'rect') svg += `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />\n`;
        else if (s.type === 'circle') svg += `<ellipse cx="${s.x + s.w/2}" cy="${s.y + s.h/2}" rx="${Math.abs(s.w/2)}" ry="${Math.abs(s.h/2)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />\n`;
        else if (s.type === 'arrow') svg += `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${stroke}" stroke-width="${sw}" />\n`;
    });

    (curPage.stickies || []).forEach(st => {
        svg += `<rect x="${st.x}" y="${st.y}" width="${st.w || 140}" height="${st.h || 140}" fill="${st.bgColor || '#fef08a'}" rx="8" />\n`;
        svg += `<text x="${st.x + 12}" y="${st.y + 28}" font-family="sans-serif" font-size="14" fill="${st.color || '#1e293b'}">${escapeHtml(st.text || '')}</text>\n`;
    });

    (curPage.paths || []).forEach(p => {
        if (p.points && p.points.length > 0) {
            let d = `M ${p.points[0].x} ${p.points[0].y}`;
            for (let i = 1; i < p.points.length; i++) d += ` L ${p.points[i].x} ${p.points[i].y}`;
            svg += `<path d="${d}" fill="none" stroke="${p.color}" stroke-width="${p.size}" stroke-linecap="round" stroke-linejoin="round" />\n`;
        }
    });

    (curPage.texts || []).forEach(t => {
        svg += `<text x="${t.x}" y="${t.y}" font-family="sans-serif" font-size="${t.size || 18}" fill="${t.color}">${escapeHtml(t.text || '')}</text>\n`;
    });

    svg += `</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const reader = new FileReader();
    reader.onload = (e) => {
        const dataUrl = e.target.result;
        if (window.AndroidInterface && typeof window.AndroidInterface.downloadBase64File === 'function') {
            window.AndroidInterface.downloadBase64File(dataUrl, filename, 'image/svg+xml');
            toast('Exported Infinite Vector SVG! 🎨');
        } else {
            const a = document.createElement('a'); a.href = dataUrl; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            toast('Exported Infinite Vector SVG! 🎨');
        }
    };
    reader.readAsDataURL(blob);
}

// ============================================================
// AI & CLOUD API CREDENTIALS SETTINGS UI
// ============================================================
function renderApiConfigSettings() {
    const keyEl = document.getElementById('cfgGroqApiKey');
    const endpointEl = document.getElementById('cfgGroqEndpoint');
    const modelEl = document.getElementById('cfgGroqModel');
    const urlEl = document.getElementById('cfgSupabaseUrl');
    const anonKeyEl = document.getElementById('cfgSupabaseAnonKey');

    if (typeof updateAiModelStatusUi === 'function') updateAiModelStatusUi();

    if (!keyEl || !endpointEl || !modelEl || !urlEl || !anonKeyEl) return;

    const cfg = getApiConfig();
    keyEl.value = cfg.groqApiKey;
    endpointEl.value = cfg.groqEndpoint;
    modelEl.value = cfg.groqModel;
    urlEl.value = cfg.supabaseUrl;
    anonKeyEl.value = cfg.supabaseAnonKey;
}

function saveApiConfigFromUI() {
    const keyEl = document.getElementById('cfgGroqApiKey');
    const endpointEl = document.getElementById('cfgGroqEndpoint');
    const modelEl = document.getElementById('cfgGroqModel');
    const urlEl = document.getElementById('cfgSupabaseUrl');
    const anonKeyEl = document.getElementById('cfgSupabaseAnonKey');

    if (!keyEl || !endpointEl || !modelEl || !urlEl || !anonKeyEl) return;

    const newConfig = {
        groqApiKey: keyEl.value.trim() || DEFAULT_API_CONFIG.groqApiKey,
        groqEndpoint: endpointEl.value.trim() || DEFAULT_API_CONFIG.groqEndpoint,
        groqModel: modelEl.value.trim() || DEFAULT_API_CONFIG.groqModel,
        supabaseUrl: urlEl.value.trim() || DEFAULT_API_CONFIG.supabaseUrl,
        supabaseAnonKey: anonKeyEl.value.trim() || DEFAULT_API_CONFIG.supabaseAnonKey
    };

    saveApiConfig(newConfig);
    renderApiConfigSettings();
    if (typeof toast === 'function') toast('API & Cloud Credentials saved! ⚡');
}

function resetApiConfigToDefault() {
    try {
        localStorage.removeItem('app_api_credentials');
    } catch (e) {}
    reinitSupabaseClient();
    renderApiConfigSettings();
    if (typeof toast === 'function') toast('Credentials reset to defaults! 🔄');
}

function togglePasswordVisibility(inputId, btnOrIconId) {
    const input = document.getElementById(inputId);
    if (!input) return;
    let iconEl = null;
    if (typeof btnOrIconId === 'string') {
        iconEl = document.getElementById(btnOrIconId);
    } else if (btnOrIconId && typeof btnOrIconId === 'object') {
        iconEl = btnOrIconId;
    }

    const isPassword = input.type === 'password' || input.style.webkitTextSecurity === 'disc' || input.style.textSecurity === 'disc';
    if (isPassword) {
        input.type = 'text';
        input.style.webkitTextSecurity = 'none';
        input.style.textSecurity = 'none';
        if (iconEl) {
            if (iconEl.tagName && iconEl.tagName.toLowerCase() === 'svg') {
                iconEl.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>';
            } else {
                iconEl.textContent = '🙈';
            }
        }
    } else {
        input.type = 'password';
        if (iconEl) {
            if (iconEl.tagName && iconEl.tagName.toLowerCase() === 'svg') {
                iconEl.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
            } else {
                iconEl.textContent = '👁️';
            }
        }
    }
}

// ============================================================
// TASK 1 - PC BROWSER KEYBOARD ENGINE
// ============================================================
const MODAL_SAVE_MAP = {
    taskModal: 'saveTask',
    plannerModal: 'savePlan',
    counterModal: 'saveCounter',
    moneyModal: 'saveMoney',
    alarmModal: 'saveAlarm',
    roadmapModal: 'saveRoadmap',
    stepModal: 'saveStep',
    attRoutineModal: 'saveAttRoutine',
    academicModal: 'saveAcademic',
    accountModal: 'saveAccount',
    transactionModal: 'saveTransaction',
    addFundModal: 'saveAddFund',
    linkModal: 'saveLink',
    vaultFolderModal: 'saveVaultFolder',
    sleepModal: 'saveSleepLog',
    changePasswordModal: 'changeUserPassword',
    vaultMoveModal: 'confirmMoveVaultFile',
    noteModal: 'saveNote',
    whiteboardModal: 'saveWhiteboardNote',
    aiAssistantModal: 'processAiTextInput',
    guitarModal: 'saveGuitarSong'
};

function getTopmostOpenModal() {
    const openModals = Array.from(document.querySelectorAll('.modal-overlay.open, .modal.open'));
    return openModals.length > 0 ? openModals[openModals.length - 1] : null;
}

function saveTopmostModal(modalEl) {
    if (!modalEl || !modalEl.id) return;
    const fnName = MODAL_SAVE_MAP[modalEl.id];
    if (fnName && typeof window[fnName] === 'function') {
        window[fnName]();
    }
}

function initKeyboardEngine() {
    window.addEventListener('keydown', function (e) {
        if (e.isComposing || e.keyCode === 229) return;

        const topModal = getTopmostOpenModal();
        const target = e.target;
        const tag = target ? target.tagName.toUpperCase() : '';
        const isEditable = target && (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable);

        if (topModal) {
            if (e.key === 'Escape') {
                e.preventDefault();
                if (topModal.id) closeModal(topModal.id);
                else topModal.classList.remove('open');
                return;
            }

            if (e.key === 'Tab') {
                const focusables = Array.from(topModal.querySelectorAll('a[href], area[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex="0"]'))
                    .filter(el => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);
                if (focusables.length > 0) {
                    const first = focusables[0];
                    const last = focusables[focusables.length - 1];
                    if (e.shiftKey && document.activeElement === first) {
                        e.preventDefault();
                        last.focus();
                        return;
                    } else if (!e.shiftKey && document.activeElement === last) {
                        e.preventDefault();
                        first.focus();
                        return;
                    }
                }
            }

            if (e.key === 'Enter') {
                if (tag === 'SELECT' || tag === 'BUTTON' || target.id === 'noteChecklistInput' || target.classList.contains('note-checklist-item-input')) {
                    return;
                }

                if (tag === 'TEXTAREA') {
                    if (target.id === 'aiTextInput') {
                        if (!e.shiftKey) {
                            e.preventDefault();
                            if (typeof processAiTextInput === 'function') processAiTextInput();
                        }
                        return;
                    }
                    if (e.ctrlKey || e.metaKey) {
                        e.preventDefault();
                        saveTopmostModal(topModal);
                    }
                    return;
                }

                e.preventDefault();
                saveTopmostModal(topModal);
                return;
            }

            if (topModal.id === 'whiteboardModal' && !isEditable) {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                    e.preventDefault();
                    if (e.shiftKey && typeof redoWb === 'function') redoWb();
                    else if (typeof undoWb === 'function') undoWb();
                    return;
                }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                    e.preventDefault();
                    if (typeof redoWb === 'function') redoWb();
                    return;
                }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    if (typeof saveWhiteboardNote === 'function') saveWhiteboardNote();
                    return;
                }
                if (e.key === 'Delete' || e.key === 'Backspace') {
                    e.preventDefault();
                    if (typeof deleteWbSelected === 'function') deleteWbSelected();
                    return;
                }
                const toolsMap = { v: 'select', h: 'pan', p: 'pen', e: 'eraser', a: 'arrow', t: 'text', r: 'rect', c: 'circle' };
                if (toolsMap[e.key.toLowerCase()] && typeof setWbTool === 'function') {
                    e.preventDefault();
                    setWbTool(toolsMap[e.key.toLowerCase()]);
                    return;
                }
            }

            return;
        }

        if (e.key === 'Escape') {
            const sideDrawer = document.getElementById('sideNavDrawer');
            if (sideDrawer && sideDrawer.classList.contains('open')) {
                closeSideNav();
                return;
            }
            const standbyEl = document.getElementById('zenStandby');
            if (standbyEl && standbyEl.style.display === 'flex') {
                exitStandby();
                return;
            }
            if (document.getElementById('guitarViewerModal')?.classList.contains('open')) {
                closeGuitarViewer();
                return;
            }
        }

        if (isEditable) return;

        if (e.key === 'n' || e.key === 'N') {
            e.preventDefault();
            handleFabClick();
            return;
        }

        if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
            e.preventDefault();
            const searchBoxes = ['guitarSearch', 'noteSearch', 'linkSearch', 'expenseSearchInput', 'accountSearchInput'];
            for (const id of searchBoxes) {
                const box = document.getElementById(id);
                if (box && box.offsetWidth > 0 && box.offsetHeight > 0) {
                    box.focus();
                    box.select();
                    break;
                }
            }
            return;
        }

        if (e.altKey && e.key >= '1' && e.key <= '9') {
            e.preventDefault();
            const idx = parseInt(e.key) - 1;
            const prefs = STATE.navPreferences || [];
            if (idx < prefs.length) {
                navTo(prefs[idx]);
            }
            return;
        }

        if (currentScreen === 'planner') {
            if (e.key === 'ArrowLeft') { e.preventDefault(); if (typeof prevWeek === 'function') prevWeek(); return; }
            if (e.key === 'ArrowRight') { e.preventDefault(); if (typeof nextWeek === 'function') nextWeek(); return; }
            if (e.key === 't' || e.key === 'T') { e.preventDefault(); if (typeof goToTodayInPlanner === 'function') goToTodayInPlanner(); return; }
        }
    });

    const observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (m) {
            if (m.type === 'attributes' && m.attributeName === 'class') {
                const el = m.target;
                if (el.classList.contains('open')) {
                    setTimeout(function () {
                        const firstInput = el.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])');
                        if (firstInput && (firstInput.offsetWidth > 0 || firstInput.offsetHeight > 0)) {
                            firstInput.focus();
                        }
                    }, 50);
                }
            }
        });
    });

    document.querySelectorAll('.modal-overlay, .modal').forEach(function (modalEl) {
        observer.observe(modalEl, { attributes: true, attributeFilter: ['class'] });
    });
}

// ============================================================
// TASK 7 - SHARE FILES TO VAULT ENGINE
// ============================================================
if (!window.processedSharedFileIds) window.processedSharedFileIds = new Set();

async function handleSharedFiles(rawMetaJson) {
    if (!rawMetaJson) return;
    try {
        const fileMetas = typeof rawMetaJson === 'string' ? JSON.parse(rawMetaJson) : rawMetaJson;
        if (!Array.isArray(fileMetas) || !fileMetas.length) return;

        const newMetas = fileMetas.filter(m => {
            if (window.processedSharedFileIds.has(m.id)) return false;
            window.processedSharedFileIds.add(m.id);
            return true;
        });

        if (!newMetas.length) return;

        const { data: sessionData } = await supabaseClient.auth.getSession();
        if (!sessionData?.session?.user) {
            toast('Please log in to upload shared files to Vault.');
            document.getElementById('authModal').style.display = 'flex';
            return;
        }

        toast(`Processing ${newMetas.length} shared file(s)... 📂`);
        const filesArray = [];

        for (const meta of newMetas) {
            const chunkSize = 512 * 1024;
            const chunks = [];
            let offset = 0;

            while (offset < meta.size) {
                const length = Math.min(chunkSize, meta.size - offset);
                const b64 = window.AndroidInterface.readSharedFileChunk(meta.id, offset, length);
                if (!b64) break;

                const binaryStr = atob(b64);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                    bytes[i] = binaryStr.charCodeAt(i);
                }
                chunks.push(bytes);
                offset += length;
            }

            const blob = new Blob(chunks, { type: meta.mime || 'application/octet-stream' });
            const fileObj = new File([blob], meta.name || 'shared_file', { type: meta.mime || 'application/octet-stream' });
            filesArray.push(fileObj);
        }

        if (filesArray.length > 0) {
            currentVaultFolderId = null;
            navTo('vault');
            if (typeof uploadFile === 'function') {
                await uploadFile(filesArray);
                if (window.AndroidInterface && typeof window.AndroidInterface.clearSharedFiles === 'function') {
                    window.AndroidInterface.clearSharedFiles();
                }
            }
        }
    } catch (e) {
        console.warn('handleSharedFiles error', e);
        toast('Failed to process shared files.');
    }
}

// ============================================================
// TASK 2 - MINIMALISTIC GUITAR CHORDS MODULE
// ============================================================
let activeGuitarSongId = null;
let guitarTransposedSemitones = 0;

const CHORD_REGEX = /^[A-G][#b]?(m|maj|min|dim|aug|sus[24]?|add\d+|\d+)*(\/[A-G][#b]?)?$/;
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function renderGuitarList() {
    const listEl = document.getElementById('guitarSongsList');
    if (!listEl) return;

    if (!STATE.guitarSongs) STATE.guitarSongs = [];
    let list = [...STATE.guitarSongs];

    const q = (document.getElementById('guitarSearch')?.value || '').trim().toLowerCase();
    if (q) {
        list = list.filter(s =>
            (s.title || '').toLowerCase().includes(q) ||
            (s.content || '').toLowerCase().includes(q)
        );
    }

    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));

    if (!list.length) {
        listEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-icon">🎸</div><p>No guitar songs yet.<br>Tap <strong>+ New Song</strong> to add one!</p></div>`;
        return;
    }

    listEl.innerHTML = list.map(s => {
        const preview = (s.content || '').trim().split('\n').slice(0, 2).join('\n');
        return `<div class="card" style="cursor:pointer; display:flex; flex-direction:column; gap:8px;" onclick="openGuitarViewer(${s.id})">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div style="font-size:16px; font-weight:800; color:var(--text); line-height:1.2;">${escapeHtml(s.title)}</div>
                <span style="font-size:12px; color:var(--accent2); font-weight:700;">Chords</span>
            </div>
            ${preview ? `<div style="font-family:'JetBrains Mono', 'Fira Code', monospace; font-size:12px; color:var(--text3); white-space:pre; overflow:hidden; text-overflow:ellipsis; max-height:36px; line-height:1.4;">${escapeHtml(preview)}</div>` : ''}
        </div>`;
    }).join('');
}

function openGuitarModal(songId = null) {
    activeGuitarSongId = songId;
    const titleEl = document.getElementById('guitarModalTitle');
    const titleIn = document.getElementById('guitarTitle');
    const contentIn = document.getElementById('guitarContent');

    if (songId) {
        const s = (STATE.guitarSongs || []).find(x => x.id === songId);
        if (s) {
            if (titleEl) titleEl.textContent = 'Edit Song';
            if (titleIn) titleIn.value = s.title || '';
            if (contentIn) contentIn.value = s.content || '';
        }
    } else {
        if (titleEl) titleEl.textContent = 'New Song';
        if (titleIn) titleIn.value = '';
        if (contentIn) contentIn.value = '';
    }

    document.getElementById('guitarModal')?.classList.add('open');
}

function openGuitarModalById(id) {
    openGuitarModal(id);
}

function saveGuitarSong() {
    const title = document.getElementById('guitarTitle').value.trim();
    if (!title) return toast('Please enter a song name');

    const content = document.getElementById('guitarContent').value;
    const now = new Date().toISOString();
    if (!STATE.guitarSongs) STATE.guitarSongs = [];

    if (activeGuitarSongId) {
        const s = STATE.guitarSongs.find(x => x.id === activeGuitarSongId);
        if (s) {
            s.title = title; s.content = content; s.updatedAt = now;
            save(); renderGuitarList(); closeModal('guitarModal');
            if (document.getElementById('guitarViewerModal')?.classList.contains('open')) {
                openGuitarViewer(s.id);
            }
            ofetch('update_guitar.php', { id: s.id, title, content, updatedAt: now });
            toast('Song saved! 🎸');
        }
    } else {
        const tempId = Date.now();
        const songData = { id: tempId, title, content, updatedAt: now };
        STATE.guitarSongs.unshift(songData);
        save(); renderGuitarList(); closeModal('guitarModal');
        ofetch('add_guitar.php', songData, d => {
            const s = STATE.guitarSongs.find(x => x.id === tempId);
            if (s) s.id = d.id;
            save(); renderGuitarList();
        });
        toast('Song created! 🎸');
    }
}

function autoSaveGuitarSongOnClose() {
    const title = document.getElementById('guitarTitle')?.value.trim();
    const content = document.getElementById('guitarContent')?.value.trim();
    if (title || content) {
        saveGuitarSong();
    }
}

function deleteGuitarSong(e, id) {
    if (e) e.stopPropagation();
    if (!confirm('Delete this guitar song?')) return;
    STATE.guitarSongs = (STATE.guitarSongs || []).filter(s => s.id !== id);
    save(); renderGuitarList();
    if (document.getElementById('guitarViewerModal')?.classList.contains('open')) {
        closeGuitarViewer();
    }
    ofetch('delete_guitar.php', { id });
    toast('Song deleted! 🗑️');
}

function openGuitarViewer(id) {
    const s = (STATE.guitarSongs || []).find(x => x.id === id);
    if (!s) return;
    activeGuitarSongId = id;
    guitarTransposedSemitones = 0;

    document.getElementById('guitarViewTitle').textContent = s.title;
    document.getElementById('guitarViewKey').textContent = '0';

    renderGuitarSongContent(s.content, 0);

    const modal = document.getElementById('guitarViewerModal');
    if (modal) modal.classList.add('open');
}

function closeGuitarViewer() {
    document.getElementById('guitarViewerModal')?.classList.remove('open');
}

function transposeNote(note, semitones) {
    let list = SHARPS;
    let idx = list.indexOf(note);
    if (idx === -1) { list = FLATS; idx = list.indexOf(note); }
    if (idx === -1) return note;
    let newIdx = (idx + semitones) % 12;
    if (newIdx < 0) newIdx += 12;
    return SHARPS[newIdx];
}

function transposeChordToken(chordStr, semitones) {
    if (!chordStr || semitones === 0) return chordStr;
    return chordStr.replace(/^[A-G][#b]?/, match => transposeNote(match, semitones))
                   .replace(/\/([A-G][#b]?)/, (match, p1) => '/' + transposeNote(p1, semitones));
}

function isChordLine(line) {
    const tokens = line.trim().split(/\s+/);
    if (!tokens.length || (tokens.length === 1 && !tokens[0])) return false;
    return tokens.every(t => CHORD_REGEX.test(t));
}

function renderGuitarSongContent(rawContent, semitones) {
    const container = document.getElementById('guitarSongContainer');
    if (!container) return;

    if (!rawContent) {
        container.innerHTML = '<div style="color:var(--text3); font-style:italic;">No chords provided.</div>';
        return;
    }

    const lines = rawContent.split('\n');
    let html = '';

    lines.forEach(line => {
        if (isChordLine(line)) {
            let transposedLine = line;
            if (semitones !== 0) {
                transposedLine = line.replace(/\S+/g, token => {
                    const transposed = transposeChordToken(token, semitones);
                    return transposed.length < token.length ? transposed + ' '.repeat(token.length - transposed.length) : transposed;
                });
            }
            html += `<div style="color:var(--accent2); font-weight:700;">${escapeHtml(transposedLine)}</div>`;
        } else if (/^\s*\[.*\]\s*$/.test(line)) {
            html += `<div style="color:var(--accent); font-weight:800; margin-top:12px; font-size:1.05em;">${escapeHtml(line)}</div>`;
        } else {
            html += `<div>${escapeHtml(line)}</div>`;
        }
    });

    container.innerHTML = html;
}

function transposeGuitarSong(semitones) {
    const s = (STATE.guitarSongs || []).find(x => x.id === activeGuitarSongId);
    if (!s) return;

    guitarTransposedSemitones += semitones;
    document.getElementById('guitarViewKey').textContent = `${guitarTransposedSemitones > 0 ? '+' : ''}${guitarTransposedSemitones}`;
    renderGuitarSongContent(s.content, guitarTransposedSemitones);
}

function shareGuitarSong() {
    const s = (STATE.guitarSongs || []).find(x => x.id === activeGuitarSongId);
    if (!s) return;
    const text = `${s.title}\n\n${s.content}`;
    navigator.clipboard.writeText(text).then(() => toast('Song copied to clipboard! 📋')).catch(() => toast('Could not copy song.'));
}