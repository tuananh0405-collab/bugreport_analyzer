/**
 * Issue Detector — Layer 3 Tool
 * 
 * Scans parsed log entries for known error patterns per issue-detection-sop.md.
 * Produces structured issue objects with category, severity, confidence.
 * Supports both logcat entries and bugreport section entries.
 */

/**
 * Pattern Registry
 * Each rule: { category, severity, confidence, title, patterns (regex), grouping, possibleCause }
 */
const PATTERN_REGISTRY = [
  // --- CRASH ---
  {
    category: 'crash',
    severity: 'critical',
    confidence: 'high',
    title: 'FATAL EXCEPTION',
    patterns: [/FATAL EXCEPTION/],
    grouping: 'stack-trace',
    possibleCause: 'Uncaught exception on {tag} thread — check the stack trace for the originating call.',
  },
  {
    category: 'crash',
    severity: 'high',
    confidence: 'high',
    title: 'Java Exception',
    patterns: [/java\.lang\.\w+Exception/, /Process:.*PID:/],
    grouping: 'stack-trace',
    possibleCause: 'Exception thrown: {exceptionType}. Review the stack trace for the root method.',
  },

  // --- ANR ---
  {
    category: 'anr',
    severity: 'critical',
    confidence: 'high',
    title: 'Application Not Responding (ANR)',
    patterns: [/am_anr/, /ANR in/],
    grouping: 'timestamp-window',
    possibleCause: 'Main thread blocked for too long. Check for long I/O, synchronous binder calls, or deadlocks.',
  },
  {
    category: 'anr',
    severity: 'high',
    confidence: 'high',
    title: 'Input Dispatching Timeout',
    patterns: [/Input dispatching timed out/],
    grouping: 'single',
    possibleCause: 'Input event not handled within the ANR timeout window. Check main thread for blocking operations.',
  },

  // --- PERMISSION ---
  {
    category: 'permission',
    severity: 'high',
    confidence: 'high',
    title: 'Permission Denial',
    patterns: [/Permission Denial/, /SecurityException/],
    grouping: 'single',
    possibleCause: 'Missing permission declaration or caller lacks required permission. Check AndroidManifest.xml.',
  },
  {
    category: 'permission',
    severity: 'medium',
    confidence: 'medium',
    title: 'Permission Required',
    patterns: [/requires.*permission/i],
    grouping: 'single',
    possibleCause: 'A component requires a permission that was not granted. Verify runtime permission flow.',
  },

  // --- BINDER ---
  {
    category: 'binder',
    severity: 'high',
    confidence: 'high',
    title: 'Dead Binder Object',
    patterns: [/DeadObjectException/, /TransactionTooLargeException/],
    grouping: 'single',
    possibleCause: 'Remote process is dead or transaction payload exceeds the binder buffer limit (1MB).',
  },
  {
    category: 'binder',
    severity: 'medium',
    confidence: 'medium',
    title: 'Binder Transaction Failed',
    patterns: [/Binder transaction failed/],
    grouping: 'single',
    possibleCause: 'Binder IPC failure. May indicate process death, buffer overflow, or service unavailability.',
  },

  // --- AUDIO FOCUS ---
  {
    category: 'audio_focus',
    severity: 'medium',
    confidence: 'medium',
    title: 'Audio Focus Lost',
    patterns: [/AUDIOFOCUS_LOSS/, /requestAudioFocus failed/],
    grouping: 'single',
    possibleCause: 'Audio focus was lost or could not be acquired. Check competing audio sessions.',
  },
  {
    category: 'audio_focus',
    severity: 'medium',
    confidence: 'low',
    title: 'Audio Focus Denied',
    patterns: [/AudioFocus.*denied/i],
    grouping: 'single',
    possibleCause: 'Audio focus request was denied by the system. Verify audio focus policy and ducking behavior.',
  },

  // --- SERVICE ---
  {
    category: 'service',
    severity: 'medium',
    confidence: 'high',
    title: 'Service Start Failure',
    patterns: [/Unable to start service/, /Service not registered/],
    grouping: 'single',
    possibleCause: 'Service could not be started or was not registered. Check manifest declarations and component state.',
  },
  {
    category: 'service',
    severity: 'medium',
    confidence: 'medium',
    title: 'Bind Service Failed',
    patterns: [/bindService failed/],
    grouping: 'single',
    possibleCause: 'Failed to bind to the target service. Verify the service is exported and the intent is correct.',
  },

  // --- SYSTEM ---
  {
    category: 'system',
    severity: 'critical',
    confidence: 'high',
    title: 'Watchdog Kill',
    patterns: [/Watchdog.*killing/, /lowmemorykiller/],
    grouping: 'single',
    possibleCause: 'System watchdog killed a process due to hang or low memory. Check system health and memory pressure.',
  },
  {
    category: 'system',
    severity: 'critical',
    confidence: 'high',
    title: 'System Server Crash',
    patterns: [/System server crash/],
    grouping: 'stack-trace',
    possibleCause: 'Critical system_server crash. Device may reboot. Check system server logs for the root cause.',
  },

  // ── BUGREPORT-SPECIFIC PATTERNS ────────────────────────────────────────

  // --- TOMBSTONE / NATIVE CRASH ---
  {
    category: 'crash',
    severity: 'critical',
    confidence: 'high',
    title: 'Native Crash (Tombstone)',
    patterns: [/\*\*\* \*\*\* \*\*\* \*\*\* \*\*\* \*\*\*/, /Build fingerprint:.*'.*'/],
    grouping: 'stack-trace',
    possibleCause: 'Native process crash (tombstone). Check signal, fault address, and native backtrace.',
  },
  {
    category: 'crash',
    severity: 'high',
    confidence: 'high',
    title: 'DropBox Crash Entry',
    patterns: [/crash_app/, /data_app_crash/, /system_app_crash/],
    grouping: 'single',
    possibleCause: 'Crash entry found in DropBox. Check the dropbox dump for the full crash report.',
  },

  // --- MEMORY PRESSURE ---
  {
    category: 'system',
    severity: 'high',
    confidence: 'medium',
    title: 'OOM / Low Memory Kill',
    patterns: [/ActivityManager.*Killing.*adj/, /am_kill/, /Out of memory/],
    grouping: 'single',
    possibleCause: 'Process killed due to low memory. Check memory stats and per-process memory usage.',
  },
  {
    category: 'system',
    severity: 'medium',
    confidence: 'medium',
    title: 'Memory Pressure Event',
    patterns: [/am_low_memory/, /kswapd.*wake/, /oom_adj/],
    grouping: 'single',
    possibleCause: 'System under memory pressure. Check /proc/meminfo and per-process allocations.',
  },

  // --- DUMPSYS ACTIVITY ---
  {
    category: 'system',
    severity: 'medium',
    confidence: 'medium',
    title: 'Process Not Responding',
    patterns: [/ProcessRecord.*notResponding/, /notResponding=true/],
    grouping: 'single',
    possibleCause: 'Process marked as not responding in the activity manager. May be related to an ANR.',
  },

  // --- WINDOW / DISPLAY ---
  {
    category: 'system',
    severity: 'medium',
    confidence: 'medium',
    title: 'Window / Surface Error',
    patterns: [/Window\{.*DEAD\}/, /Surface.*destroyed/, /removeWindowToken.*already removed/],
    grouping: 'single',
    possibleCause: 'Window or surface lifecycle error. Check activity/window transitions.',
  },

  // --- AUTOMOTIVE ---
  {
    category: 'system',
    severity: 'high',
    confidence: 'medium',
    title: 'Car Watchdog Timeout',
    patterns: [/CarWatchdog.*timeout/, /CarWatchdog.*unresponsive/],
    grouping: 'single',
    possibleCause: 'CarWatchdog detected unresponsive process. Check the process health and main thread state.',
  },
  {
    category: 'system',
    severity: 'high',
    confidence: 'medium',
    title: 'Vehicle HAL Error',
    patterns: [/VehicleHal.*exception/, /VehicleHal.*error/, /vhal.*failed/i],
    grouping: 'single',
    possibleCause: 'Vehicle HAL error detected. Check the VHAL service and property configuration.',
  },
  {
    category: 'service',
    severity: 'high',
    confidence: 'medium',
    title: 'CarService Error',
    patterns: [/CarService.*error/i, /CarService.*exception/i, /CarService.*failed/i],
    grouping: 'single',
    possibleCause: 'CarService error detected. Check car_service dump for detailed state.',
  },

  // --- SELINUX ---
  {
    category: 'permission',
    severity: 'medium',
    confidence: 'high',
    title: 'SELinux Denial',
    patterns: [/avc:\s*denied/],
    grouping: 'single',
    possibleCause: 'SELinux policy denial. Check the source context, target, and permission in the audit log.',
  },

  // --- BROADCAST ---
  {
    category: 'system',
    severity: 'low',
    confidence: 'medium',
    title: 'Broadcast Queue Stall',
    patterns: [/Timeout of broadcast/, /Broadcast.*timeout/],
    grouping: 'single',
    possibleCause: 'Broadcast delivery timeout. A receiver is taking too long to process a broadcast.',
  },
];

// Maximum lines to group in a stack trace
const MAX_STACK_TRACE_LINES = 50;
// Timestamp window for grouping (milliseconds)
const TIMESTAMP_WINDOW_MS = 2000;

/**
 * Parse a logcat timestamp string into a comparable value.
 * Format: "MM-DD HH:MM:SS.mmm"
 * Returns milliseconds for comparison (not absolute time).
 */
function parseTimestamp(ts) {
  if (!ts) return 0;
  const match = ts.match(/(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})\.(\d{3})/);
  if (!match) return 0;
  const [, month, day, hour, min, sec, ms] = match;
  return (
    parseInt(month) * 31 * 24 * 3600000 +
    parseInt(day) * 24 * 3600000 +
    parseInt(hour) * 3600000 +
    parseInt(min) * 60000 +
    parseInt(sec) * 1000 +
    parseInt(ms)
  );
}

/**
 * Interpolate template variables from a matched entry.
 */
function interpolateCause(template, entry, extraVars = {}) {
  let result = template;
  result = result.replace('{tag}', entry.tag || 'unknown');
  result = result.replace('{message}', entry.message || '');
  result = result.replace('{exceptionType}', extraVars.exceptionType || 'Unknown exception');
  return result;
}

/**
 * Extract exception type from a message like "java.lang.NullPointerException: ..."
 */
function extractExceptionType(message) {
  const match = message.match(/([\w.]+Exception)/);
  return match ? match[1] : null;
}

/**
 * Detect all issues in an array of parsed log entries.
 * @param {object[]} entries - Array of parsed log entries from parser.js
 * @returns {object[]} Array of Detected Issue objects
 */
export function detectIssues(entries) {
  const issues = [];
  const processedLines = new Set(); // Track lines already claimed by an issue
  let issueCounter = 0;

  // Build a lineNumber -> entry index for O(1) lookups (critical for large files)
  const entryByLine = new Map();
  for (const entry of entries) {
    entryByLine.set(entry.lineNumber, entry);
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (processedLines.has(entry.lineNumber)) continue;

    for (const rule of PATTERN_REGISTRY) {
      const matched = rule.patterns.some((pattern) => pattern.test(entry.message || entry.raw));
      if (!matched) continue;

      // Check if we already have a duplicate issue for deduplication
      const existingIssue = findExistingIssue(issues, rule, entry);
      if (existingIssue) {
        existingIssue.occurrences++;
        existingIssue.lastTimestamp = entry.timestamp || existingIssue.lastTimestamp;
        if (!existingIssue.relatedLines.includes(entry.lineNumber)) {
          existingIssue.relatedLines.push(entry.lineNumber);
        }
        // Track section source
        if (entry._sectionName && !existingIssue.sourceSections?.includes(entry._sectionName)) {
          existingIssue.sourceSections = existingIssue.sourceSections || [];
          existingIssue.sourceSections.push(entry._sectionName);
        }
        processedLines.add(entry.lineNumber);
        break;
      }

      // Create new issue
      issueCounter++;
      const issueId = `issue-${String(issueCounter).padStart(3, '0')}`;

      const relatedLines = [entry.lineNumber];
      processedLines.add(entry.lineNumber);

      // Grouping: collect related lines
      if (rule.grouping === 'stack-trace') {
        collectStackTrace(entries, i, relatedLines, processedLines);
      } else if (rule.grouping === 'timestamp-window') {
        collectTimestampWindow(entries, i, rule, relatedLines, processedLines);
      }

      // Extract exception type if present
      const exceptionType = extractExceptionType(entry.message || entry.raw);

      // Build description from related lines (using indexed lookup)
      const description = buildDescription(entryByLine, relatedLines);

      const issue = {
        id: issueId,
        category: rule.category,
        severity: rule.severity,
        title: rule.title,
        description,
        confidence: rule.confidence,
        possibleCause: interpolateCause(rule.possibleCause, entry, { exceptionType }),
        relatedLines,
        firstTimestamp: entry.timestamp || null,
        lastTimestamp: entry.timestamp || null,
        occurrences: 1,
        sourceSections: entry._sectionName ? [entry._sectionName] : [],
      };

      issues.push(issue);
      break; // Only match first rule per entry
    }
  }

  return issues;
}

/**
 * Try to find an existing issue that this entry should be merged into (deduplication).
 */
function findExistingIssue(issues, rule, entry) {
  if (rule.grouping === 'single') {
    // Merge if same rule title and same message
    return issues.find(
      (iss) =>
        iss.title === rule.title &&
        iss.category === rule.category &&
        iss.description.includes(entry.message?.substring(0, 50))
    );
  }
  if (rule.grouping === 'timestamp-window') {
    // Merge if same title within timestamp window
    const entryTs = parseTimestamp(entry.timestamp);
    return issues.find(
      (iss) =>
        iss.title === rule.title &&
        iss.category === rule.category &&
        Math.abs(parseTimestamp(iss.lastTimestamp) - entryTs) < TIMESTAMP_WINDOW_MS
    );
  }
  return null;
}

/**
 * Collect consecutive stack trace lines after a trigger line.
 */
function collectStackTrace(entries, triggerIndex, relatedLines, processedLines) {
  let collected = 0;
  const triggerEntry = entries[triggerIndex];

  for (let j = triggerIndex + 1; j < entries.length && collected < MAX_STACK_TRACE_LINES; j++) {
    const next = entries[j];

    // Stop at blank/null entries
    if (!next) break;

    // Stack trace continuation: lines starting with whitespace, "at ", "Caused by:", or "..."
    const isStackLine =
      next.priority === '?' ||
      /^\s/.test(next.raw) ||
      /^\s*(at |Caused by:|\.\.\.)/.test(next.message || '') ||
      // Same PID/TID continuation
      (next.pid === triggerEntry.pid &&
        next.tid === triggerEntry.tid &&
        next.tag === triggerEntry.tag);

    if (!isStackLine) break;

    relatedLines.push(next.lineNumber);
    processedLines.add(next.lineNumber);
    collected++;
  }
}

/**
 * Collect entries within a timestamp window of the trigger.
 */
function collectTimestampWindow(entries, triggerIndex, rule, relatedLines, processedLines) {
  const triggerTs = parseTimestamp(entries[triggerIndex].timestamp);

  for (let j = triggerIndex + 1; j < entries.length; j++) {
    const next = entries[j];
    const nextTs = parseTimestamp(next.timestamp);

    if (nextTs - triggerTs > TIMESTAMP_WINDOW_MS) break;

    const matched = rule.patterns.some((p) => p.test(next.message || next.raw));
    if (matched) {
      relatedLines.push(next.lineNumber);
      processedLines.add(next.lineNumber);
    }
  }
}

/**
 * Build a concise description from the first few related lines.
 * Uses a Map for O(1) lookups instead of Array.find() linear scans.
 * @param {Map<number, object>} entryByLine - lineNumber -> entry map
 * @param {number[]} relatedLines - line numbers
 */
function buildDescription(entryByLine, relatedLines) {
  const relevantEntries = relatedLines
    .slice(0, 5) // First 5 lines
    .map((ln) => entryByLine.get(ln))
    .filter(Boolean);

  return relevantEntries.map((e) => e.message || e.raw).join('\n');
}
