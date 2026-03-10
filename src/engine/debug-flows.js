/**
 * Debug Flow Engine — Layer 3 Tool
 * 
 * Provides deterministic debug investigation flows based on user queries.
 * Each flow is a step-by-step investigation path through bugreport sections.
 * No AI/LLM — pure keyword matching and predefined flows.
 */

// ── Debug Flow Definitions ───────────────────────────────────────────────────

const DEBUG_FLOWS = [
  {
    id: 'app-crash',
    keywords: ['crash', 'fatal', 'exception', 'npe', 'nullpointer', 'force close', 'stopped'],
    title: 'App Crash Investigation',
    description: 'Trace a crash from logcat through crash dumps to process state',
    steps: [
      {
        icon: '📋',
        title: 'System Log → FATAL EXCEPTION',
        description: 'Search SYSTEM LOG for "FATAL EXCEPTION" or "AndroidRuntime". Find the crash trigger with stack trace.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['FATAL EXCEPTION', 'AndroidRuntime', 'Process:', 'PID:'],
        group: 'logs',
      },
      {
        icon: '💀',
        title: 'Check Crash / DropBox Entries',
        description: 'Look in dropbox for crash_app, data_app_crash, or tombstone entries around the crash time.',
        targetSection: 'dropbox',
        searchTerms: ['crash_app', 'data_app_crash', 'system_app_crash', 'tombstone'],
        group: 'crash_anr',
      },
      {
        icon: '⏱️',
        title: 'ANR / Traces / Tombstone',
        description: 'If the crash led to ANR, check VM TRACES AT LAST ANR and ANR FILES for thread dumps.',
        targetSection: 'VM TRACES AT LAST ANR',
        searchTerms: ['ANR in', 'am_anr', 'traces.txt', 'DALVIK THREADS'],
        group: 'crash_anr',
      },
      {
        icon: '🔄',
        title: 'dumpsys activity → Process State',
        description: 'Check the crashed app process record, task stack, and lifecycle state.',
        targetSection: 'activity',
        searchTerms: ['ProcessRecord', 'ACTIVITY STACK', 'Task ', 'Running activities', 'adj='],
        group: 'dumpsys_critical',
      },
      {
        icon: '🧠',
        title: 'meminfo → Memory Pressure',
        description: 'Check if the crash was related to low memory (OOM kill, lowmemorykiller).',
        targetSection: 'meminfo',
        searchTerms: ['MemFree', 'MemAvailable', 'lowmemorykiller', 'Cached', 'oom_adj'],
        group: 'process_memory',
      },
      {
        icon: '📊',
        title: 'Event Log → Cross-reference Timeline',
        description: 'Check EVENT LOG for am_crash, am_proc_died events to confirm timeline.',
        targetSection: 'EVENT LOG',
        searchTerms: ['am_crash', 'am_proc_died', 'am_proc_start', 'wm_on_destroy'],
        group: 'logs',
      },
    ],
  },
  {
    id: 'anr',
    keywords: ['anr', 'not responding', 'frozen', 'hang', 'unresponsive', 'timeout', 'block'],
    title: 'ANR Investigation',
    description: 'Trace an Application Not Responding from logs through thread dumps',
    steps: [
      {
        icon: '📋',
        title: 'System Log → ANR Detection',
        description: 'Search for "ANR in" or "Input dispatching timed out" in SYSTEM LOG.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['ANR in', 'Input dispatching timed out', 'Reason:', 'am_anr'],
        group: 'logs',
      },
      {
        icon: '📊',
        title: 'Event Log → ANR Events',
        description: 'Check event log for am_anr entries with process name and reason.',
        targetSection: 'EVENT LOG',
        searchTerms: ['am_anr', 'am_proc_died', 'dvm_lock_contention'],
        group: 'logs',
      },
      {
        icon: '💀',
        title: 'VM Traces → Thread Dump',
        description: 'Examine VM TRACES AT LAST ANR for the main thread state. Look for BLOCKED, WAITING, or TIMED_WAITING.',
        targetSection: 'VM TRACES AT LAST ANR',
        searchTerms: ['main', 'BLOCKED', 'WAITING', 'TIMED_WAITING', 'held by', 'waiting to lock'],
        group: 'crash_anr',
      },
      {
        icon: '🧠',
        title: 'CPU Info → System Load',
        description: 'Check if ANR was caused by CPU starvation (high system load, I/O wait).',
        targetSection: 'CPU INFO',
        searchTerms: ['%cpu', 'iowait', 'load average', 'kswapd'],
        group: 'process_memory',
      },
      {
        icon: '🔄',
        title: 'dumpsys activity → Activity Stack',
        description: 'Check the activity stack and process state at the time of ANR.',
        targetSection: 'activity',
        searchTerms: ['ProcessRecord', 'notResponding', 'ACTIVITY STACK', 'Running activities'],
        group: 'dumpsys_critical',
      },
      {
        icon: '💾',
        title: 'I/O → Disk Blocking',
        description: 'Check if I/O bottleneck caused the ANR (blocked process channels, disk stats).',
        targetSection: 'BLOCKED PROCESS',
        searchTerms: ['iowait', 'binder', '__lock_sock_fast', 'io_schedule'],
        group: 'process_memory',
      },
    ],
  },
  {
    id: 'memory',
    keywords: ['memory', 'oom', 'leak', 'out of memory', 'low memory', 'gc', 'heap', 'kswapd'],
    title: 'Memory Issue Investigation',
    description: 'Investigate memory pressure, OOM kills, and potential leaks',
    steps: [
      {
        icon: '🧠',
        title: 'meminfo → System Memory State',
        description: 'Check MemFree, MemAvailable, Cached, SwapFree in /proc/meminfo.',
        targetSection: 'MEMORY INFO',
        searchTerms: ['MemTotal', 'MemFree', 'MemAvailable', 'Cached', 'SwapFree'],
        group: 'process_memory',
      },
      {
        icon: '📋',
        title: 'System Log → OOM / LMK Events',
        description: 'Search for lowmemorykiller, ActivityManager Killing, or OOM messages.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['lowmemorykiller', 'Killing', 'Out of memory', 'oom_adj', 'am_kill'],
        group: 'logs',
      },
      {
        icon: '🔧',
        title: 'dumpsys meminfo → Per-Process Memory',
        description: 'Check per-process memory usage from dumpsys meminfo. Look for unusually large PSS/USS.',
        targetSection: 'meminfo',
        searchTerms: ['Total PSS', 'Total USS', 'Dalvik Heap', 'Native Heap', 'TOTAL'],
        group: 'process_memory',
      },
      {
        icon: '📊',
        title: 'Event Log → Process Death',
        description: 'Check am_proc_died, am_kill events to track process lifecycle.',
        targetSection: 'EVENT LOG',
        searchTerms: ['am_proc_died', 'am_kill', 'am_low_memory', 'am_proc_start'],
        group: 'logs',
      },
      {
        icon: '⚙️',
        title: 'VM Stats → Page Faults',
        description: 'Check /proc/vmstat for high pgfault, pswpin/pswpout indicating memory pressure.',
        targetSection: 'VIRTUAL MEMORY STATS',
        searchTerms: ['pgfault', 'pgmajfault', 'pswpin', 'pswpout', 'oom_kill'],
        group: 'process_memory',
      },
      {
        icon: '💾',
        title: 'PSI → Pressure Stall Information',
        description: 'Check PSI memory counters for stall time percentages.',
        targetSection: 'PSI memory',
        searchTerms: ['some avg10', 'full avg10', 'total='],
        group: 'process_memory',
      },
    ],
  },
  {
    id: 'audio',
    keywords: ['audio', 'sound', 'media', 'music', 'volume', 'focus', 'playback', 'speaker'],
    title: 'Audio / Media Investigation',
    description: 'Debug audio focus, media session, and playback issues',
    steps: [
      {
        icon: '📋',
        title: 'System Log → Audio Events',
        description: 'Search for AudioFocus, AUDIOFOCUS_LOSS, requestAudioFocus in system log.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['AudioFocus', 'AUDIOFOCUS_LOSS', 'requestAudioFocus', 'AudioService', 'MediaPlayer'],
        group: 'logs',
      },
      {
        icon: '🔧',
        title: 'dumpsys audio → Audio State',
        description: 'Check the full audio service state: focus stack, active streams, routing.',
        targetSection: 'audio',
        searchTerms: ['Audio Focus Stack', 'Stream volumes', 'Audio devices', 'MediaFocusControl'],
        group: 'dumpsys_services',
      },
      {
        icon: '🚗',
        title: 'AudioControl HAL → Automotive Audio',
        description: 'Check the automotive audio control HAL for zone routing and ducking.',
        targetSection: 'android.hardware.automotive.audiocontrol',
        searchTerms: ['AudioControl', 'zone', 'duck', 'routing', 'focus'],
        group: 'automotive',
      },
      {
        icon: '📊',
        title: 'Event Log → Media Events',
        description: 'Check event log for media_session and audio focus events.',
        targetSection: 'EVENT LOG',
        searchTerms: ['audio_focus', 'media_session', 'wm_on_pause', 'wm_on_resume'],
        group: 'logs',
      },
    ],
  },
  {
    id: 'ui-window',
    keywords: ['window', 'display', 'ui', 'screen', 'focus', 'surface', 'render', 'flicker', 'blank', 'black screen'],
    title: 'UI / Window / Display Investigation',
    description: 'Debug display, window focus, and rendering issues',
    steps: [
      {
        icon: '📋',
        title: 'System Log → Window/Surface Events',
        description: 'Search for window manager events, surface errors, or display issues.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['WindowManager', 'SurfaceFlinger', 'Display', 'ViewRootImpl', 'addWindow'],
        group: 'logs',
      },
      {
        icon: '⚡',
        title: 'dumpsys window → Window State',
        description: 'Check mFocusedWindow, mTopFocusedDisplayId, and window hierarchy.',
        targetSection: 'window',
        searchTerms: ['mFocusedWindow', 'mTopFocusedDisplayId', 'Window #', 'mSurface', 'isVisible'],
        group: 'dumpsys_critical',
      },
      {
        icon: '🖥️',
        title: 'dumpsys SurfaceFlinger → Layer State',
        description: 'Check visible layers, composition strategy, and frame miss counters.',
        targetSection: 'SurfaceFlinger',
        searchTerms: ['Visible layers', 'missed frame', 'composition type', 'Display ', 'powerMode'],
        group: 'dumpsys_critical',
      },
      {
        icon: '🔧',
        title: 'dumpsys display → Display Manager',
        description: 'Check display state, connected displays, and display modes.',
        targetSection: 'display',
        searchTerms: ['Display ', 'DisplayDevice', 'mGlobalDisplayState', 'override display info'],
        group: 'dumpsys_services',
      },
      {
        icon: '⚡',
        title: 'dumpsys input → Input Dispatching',
        description: 'Check input focus, touch events, and dispatching state.',
        targetSection: 'input',
        searchTerms: ['FocusedWindow', 'TouchedWindows', 'Input dispatching', 'MotionEvent'],
        group: 'dumpsys_critical',
      },
    ],
  },
  {
    id: 'permission',
    keywords: ['permission', 'security', 'denied', 'selinux', 'access', 'grant', 'revoke'],
    title: 'Permission / Security Investigation',
    description: 'Debug permission denials and security exceptions',
    steps: [
      {
        icon: '📋',
        title: 'System Log → Permission Denials',
        description: 'Search for Permission Denial, SecurityException, avc: denied.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['Permission Denial', 'SecurityException', 'avc: denied', 'requires.*permission'],
        group: 'logs',
      },
      {
        icon: '⚙️',
        title: 'Kernel Log (dmesg) → SELinux',
        description: 'Check dmesg for SELinux denials (avc: denied).',
        targetSection: 'KERNEL LOG',
        searchTerms: ['avc: denied', 'permissive', 'enforcing', 'selinux'],
        group: 'kernel',
      },
      {
        icon: '🔧',
        title: 'dumpsys package → App Permissions',
        description: 'Check the app package permissions, granted status, and flags.',
        targetSection: 'package',
        searchTerms: ['grantedPermissions', 'install permissions', 'runtime permissions', 'declared permissions'],
        group: 'dumpsys_services',
      },
      {
        icon: '🔧',
        title: 'dumpsys appops → App Ops',
        description: 'Check app ops state for permission usage tracking.',
        targetSection: 'appops',
        searchTerms: ['Op ', 'Mode:', 'ALLOW', 'DENY', 'IGNORE'],
        group: 'dumpsys_services',
      },
    ],
  },
  {
    id: 'automotive-service',
    keywords: ['car', 'vehicle', 'vhal', 'carservice', 'automotive', 'watchdog', 'power policy', 'hvac'],
    title: 'Automotive Service Investigation',
    description: 'Debug CarService, Vehicle HAL, power policy, and watchdog',
    steps: [
      {
        icon: '📋',
        title: 'System Log → CarService Errors',
        description: 'Search for CarService, VehicleHal, or CarWatchdog errors.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['CarService', 'VehicleHal', 'CarWatchdog', 'car_service', 'PowerHalService'],
        group: 'logs',
      },
      {
        icon: '🚗',
        title: 'dumpsys car_service → Service State',
        description: 'Full dump of the CarService including all sub-services.',
        targetSection: 'car_service',
        searchTerms: ['CarService', 'CarPropertyService', 'CarPowerManagement', 'CarInput'],
        group: 'automotive',
      },
      {
        icon: '🚗',
        title: 'Vehicle HAL → Property State',
        description: 'Check the Vehicle HAL for property values and error states.',
        targetSection: 'android.hardware.automotive.vehicle',
        searchTerms: ['VehicleHal', 'PropertyId', 'getValue', 'setValue', 'subscribe'],
        group: 'automotive',
      },
      {
        icon: '⚡',
        title: 'Car Watchdog → Health Check',
        description: 'Check CarWatchdog for timeout kills and process health.',
        targetSection: 'automotive.watchdog',
        searchTerms: ['CarWatchdog', 'health check', 'timeout', 'unresponsive'],
        group: 'automotive',
      },
      {
        icon: '🔋',
        title: 'Power Policy → Power State',
        description: 'Check car power policy state, transitions, and related errors.',
        targetSection: 'automotive.powerpolicy',
        searchTerms: ['power policy', 'PowerComponent', 'state transition', 'current policy'],
        group: 'automotive',
      },
      {
        icon: '📊',
        title: 'Event Log → Car Events',
        description: 'Check event log for car_service events.',
        targetSection: 'EVENT LOG',
        searchTerms: ['car_', 'vehicle_', 'power_'],
        group: 'logs',
      },
    ],
  },
  {
    id: 'connectivity',
    keywords: ['network', 'wifi', 'bluetooth', 'connectivity', 'internet', 'dns', 'ip', 'socket'],
    title: 'Connectivity Investigation',
    description: 'Debug network, Wi-Fi, Bluetooth, and connectivity issues',
    steps: [
      {
        icon: '📋',
        title: 'System Log → Network Events',
        description: 'Search for ConnectivityManager, WifiManager, or network errors.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['ConnectivityService', 'WifiService', 'NetworkAgent', 'netd', 'DNS_PROBER'],
        group: 'logs',
      },
      {
        icon: '🌐',
        title: 'dumpsys connectivity → Network State',
        description: 'Check active network, capabilities, and link properties.',
        targetSection: 'connectivity',
        searchTerms: ['NetworkAgent', 'defaultNetwork', 'LinkProperties', 'NetworkCapabilities'],
        group: 'network',
      },
      {
        icon: '🌐',
        title: 'Network Dev Info → Interface Stats',
        description: 'Check /proc/net/dev for packet counts, errors, and drops.',
        targetSection: 'NETWORK DEV INFO',
        searchTerms: ['wlan0', 'eth0', 'lo', 'rmnet', 'bytes packets'],
        group: 'network',
      },
      {
        icon: '📡',
        title: 'Radio Log → Telephony',
        description: 'Check radio log for telephony and modem events.',
        targetSection: 'RADIO LOG',
        searchTerms: ['RIL', 'Signal', 'DataConnection', 'ServiceState'],
        group: 'logs',
      },
      {
        icon: '🔧',
        title: 'dumpsys bluetooth → BT State',
        description: 'Check Bluetooth adapter state, bonded devices, and profiles.',
        targetSection: 'bluetooth_manager',
        searchTerms: ['AdapterState', 'BondedDevices', 'BluetoothProfile', 'isEnabled'],
        group: 'dumpsys_services',
      },
    ],
  },
  {
    id: 'binder',
    keywords: ['binder', 'ipc', 'transaction', 'dead object', 'remote', 'service bind'],
    title: 'Binder / IPC Investigation',
    description: 'Debug Binder transaction failures, dead objects, and service binding',
    steps: [
      {
        icon: '📋',
        title: 'System Log → Binder Errors',
        description: 'Search for DeadObjectException, TransactionTooLargeException, or binder failures.',
        targetSection: 'SYSTEM LOG',
        searchTerms: ['DeadObjectException', 'TransactionTooLargeException', 'Binder transaction failed', 'bindService'],
        group: 'logs',
      },
      {
        icon: '🔧',
        title: 'Binder Stats → Transaction Counts',
        description: 'Check binder_calls_stats for transaction counts and latencies.',
        targetSection: 'binder_calls_stats',
        searchTerms: ['total_count', 'exception_count', 'latency', 'binder_threads'],
        group: 'dumpsys_services',
      },
      {
        icon: '🔄',
        title: 'dumpsys activity → Service Connections',
        description: 'Check active service connections and bound processes.',
        targetSection: 'activity',
        searchTerms: ['ServiceRecord', 'ConnectionRecord', 'bindings', 'intent='],
        group: 'dumpsys_critical',
      },
      {
        icon: '🧠',
        title: 'Processes → Binder Thread State',
        description: 'Check process thread state for binder thread exhaustion.',
        targetSection: 'PROCESSES AND THREADS',
        searchTerms: ['binder:', 'Binder:'],
        group: 'process_memory',
      },
    ],
  },
];

// ── Query Matching ───────────────────────────────────────────────────────────

/**
 * Match a user query to debug flows using keyword matching.
 * Returns all matching flows, sorted by relevance (number of keyword matches).
 * 
 * @param {string} query - User input query (e.g., "app crash", "memory leak")
 * @returns {object[]} Matching debug flows, sorted by relevance
 */
export function matchDebugFlows(query) {
  if (!query || query.trim().length === 0) {
    return DEBUG_FLOWS; // Return all flows as suggestions
  }

  const queryLower = query.toLowerCase().trim();
  const queryWords = queryLower.split(/\s+/);

  const scored = DEBUG_FLOWS.map((flow) => {
    let score = 0;

    for (const keyword of flow.keywords) {
      // Exact keyword match
      if (queryLower.includes(keyword)) {
        score += 10;
      }
      // Word-level match
      for (const word of queryWords) {
        if (keyword.includes(word) || word.includes(keyword)) {
          score += 5;
        }
      }
    }

    // Title match
    if (flow.title.toLowerCase().includes(queryLower)) {
      score += 8;
    }

    return { ...flow, score };
  });

  return scored
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * Get all available debug flow categories for display.
 * @returns {object[]} All debug flows with id, title, description, icon
 */
export function getAllDebugFlows() {
  return DEBUG_FLOWS.map((f) => ({
    id: f.id,
    title: f.title,
    description: f.description,
    keywords: f.keywords,
    stepCount: f.steps.length,
  }));
}

/**
 * Get a specific debug flow by ID.
 * @param {string} id - Flow ID
 * @returns {object|null}
 */
export function getDebugFlow(id) {
  return DEBUG_FLOWS.find((f) => f.id === id) || null;
}
