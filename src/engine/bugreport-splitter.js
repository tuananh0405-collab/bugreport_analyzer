/**
 * Bugreport Section Splitter — Layer 3 Tool
 * 
 * Detects file type (plain logcat vs full bugreport) and splits bugreport
 * into an indexed table of contents (TOC) of sections without loading content.
 * Users choose which sections to parse, avoiding full-file processing.
 * 
 * Supports both in-memory (legacy) and streaming (large file) modes.
 */

import { streamFileLines, readFileSlice } from './stream-reader.js';

// ── Section Group Definitions ────────────────────────────────────────────────

const SECTION_GROUPS = {
  header:          { label: 'Header / Metadata',              icon: '🏷️',  order: 0 },
  logs:            { label: 'Log Sections',                   icon: '📋',  order: 1 },
  dumpsys_critical:{ label: 'DUMPSYS Critical',               icon: '⚡',  order: 2 },
  crash_anr:       { label: 'Crash / ANR / Tombstone',        icon: '💀',  order: 3 },
  process_memory:  { label: 'Process / Memory / CPU',         icon: '🧠',  order: 4 },
  dumpsys_services:{ label: 'DUMPSYS Services',               icon: '🔧',  order: 5 },
  network:         { label: 'Network / Connectivity',         icon: '🌐',  order: 6 },
  kernel:          { label: 'Kernel / Drivers',               icon: '⚙️',  order: 7 },
  storage:         { label: 'Storage / Block Devices',        icon: '💾',  order: 8 },
  automotive:      { label: 'Automotive / Car Service',       icon: '🚗',  order: 9 },
};

export { SECTION_GROUPS };

// ── Section Classification Rules ─────────────────────────────────────────────

/**
 * Maps section header patterns to groups.
 * Order matters: first match wins.
 */
const SECTION_CLASSIFIERS = [
  // Logs
  { pattern: /^SYSTEM LOG/,                group: 'logs',             description: 'Main system logcat (threadtime format)' },
  { pattern: /^EVENT LOG/,                 group: 'logs',             description: 'System event log buffer' },
  { pattern: /^STATS LOG/,                 group: 'logs',             description: 'Stats log buffer' },
  { pattern: /^RADIO LOG/,                 group: 'logs',             description: 'Radio/telephony log buffer' },
  { pattern: /^LOG STATISTICS/,            group: 'logs',             description: 'Log buffer statistics' },
  { pattern: /^LAST LOGCAT/,              group: 'logs',             description: 'Last logcat before reboot' },

  // Crash / ANR
  { pattern: /^VM TRACES AT LAST ANR/,     group: 'crash_anr',        description: 'VM traces captured at last ANR' },
  { pattern: /^VM TRACES JUST NOW/,        group: 'crash_anr',        description: 'VM traces captured at bugreport time' },
  { pattern: /^ANR FILES/,                group: 'crash_anr',        description: 'List of ANR trace files' },
  { pattern: /^DUMP TRACES/,              group: 'crash_anr',        description: 'Process trace dumps' },

  // Process / Memory / CPU
  { pattern: /^MEMORY INFO/,              group: 'process_memory',   description: '/proc/meminfo snapshot' },
  { pattern: /^CPU INFO/,                 group: 'process_memory',   description: 'Top processes by CPU usage' },
  { pattern: /^PROCESSES AND THREADS/,     group: 'process_memory',   description: 'All processes & threads (ps -A)' },
  { pattern: /^VIRTUAL MEMORY STATS/,      group: 'process_memory',   description: '/proc/vmstat counters' },
  { pattern: /^VMALLOC INFO/,             group: 'process_memory',   description: 'Kernel vmalloc allocations' },
  { pattern: /^SLAB INFO/,                group: 'process_memory',   description: 'Kernel slab allocator info' },
  { pattern: /^ZONEINFO/,                 group: 'process_memory',   description: 'Memory zone info' },
  { pattern: /^PAGETYPEINFO/,             group: 'process_memory',   description: 'Page type info' },
  { pattern: /^BUDDYINFO/,                group: 'process_memory',   description: 'Buddy allocator info' },
  { pattern: /^EXTERNAL FRAGMENTATION/,    group: 'process_memory',   description: 'Memory fragmentation data' },
  { pattern: /^UPTIME/,                   group: 'process_memory',   description: 'System uptime' },
  { pattern: /^PSI /,                     group: 'process_memory',   description: 'Pressure Stall Information' },
  { pattern: /^BLOCKED PROCESS/,           group: 'process_memory',   description: 'Blocked process wait channels' },
  { pattern: /^PROCESS TIMES/,            group: 'process_memory',   description: 'Per-process CPU times' },
  { pattern: /^VISIBLE WINDOW VIEWS/,      group: 'process_memory',   description: 'Currently visible window views' },
  { pattern: /^SMAPS OF ALL PROCESSES/,    group: 'process_memory',   description: 'Detailed memory maps of all processes' },

  // Kernel
  { pattern: /^KERNEL LOG/,               group: 'kernel',           description: 'Kernel dmesg output' },
  { pattern: /^KERNEL CPUFREQ/,            group: 'kernel',           description: 'CPU frequency scaling stats' },
  { pattern: /^LSMOD/,                    group: 'kernel',           description: 'Loaded kernel modules' },
  { pattern: /^HARDWARE HALS/,            group: 'kernel',           description: 'HAL services listing (lshal)' },
  { pattern: /^PRINTENV/,                 group: 'kernel',           description: 'Environment variables' },
  { pattern: /^MODULES INFO/,             group: 'kernel',           description: 'Kernel module details' },

  // Network
  { pattern: /^IP(6?)TABLES/,             group: 'network',          description: 'iptables/ip6tables rules' },
  { pattern: /^NETSTAT/,                  group: 'network',          description: 'Network connections (netstat)' },
  { pattern: /^NETWORK DEV INFO/,          group: 'network',          description: '/proc/net/dev interface stats' },
  { pattern: /^DETAILED SOCKET STATE/,     group: 'network',          description: 'Socket state details (ss)' },
  { pattern: /^IP XFRM/,                  group: 'network',          description: 'IPsec XFRM policy' },
  { pattern: /^XFRM STATS/,              group: 'network',          description: 'IPsec XFRM statistics' },

  // Storage
  { pattern: /^BLOCK STAT/,               group: 'storage',          description: 'Block device I/O statistics' },
  { pattern: /^DUMP BLOCK STAT/,           group: 'storage',          description: 'Block device dump' },
  { pattern: /^LPDUMP/,                   group: 'storage',          description: 'Logical partition dump' },
  { pattern: /^DEVICE-MAPPER/,            group: 'storage',          description: 'Device-mapper state' },
  { pattern: /^Dmabuf/,                   group: 'storage',          description: 'DMA buffer allocation stats' },
  { pattern: /^IOTOP/,                    group: 'storage',          description: 'I/O usage per process' },

  // DUMPSYS Critical
  { pattern: /^DUMPSYS CRITICAL/,          group: 'dumpsys_critical', description: 'Critical system service dumps' },
  { pattern: /^SERIALIZE PERFETTO/,        group: 'dumpsys_critical', description: 'Perfetto trace serialization' },
];

/**
 * Classify a DUMP OF SERVICE entry into the correct group.
 */
const AUTOMOTIVE_SERVICE_PATTERNS = [
  /car_service/i,
  /automotive/i,
  /vehicle/i,
  /car\.procfsinspector/i,
  /broadcastradio/i,
];

const SERVICE_GROUP_MAP = [
  { pattern: /^(CRITICAL\s+)?activity$/i,                      group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?window$/i,                        group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?SurfaceFlinger/i,                 group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?input$/i,                         group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?input_method$/i,                  group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?power$/i,                         group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?notification$/i,                  group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?sensorservice$/i,                 group: 'dumpsys_critical' },
  { pattern: /^(CRITICAL\s+)?cpuinfo$/i,                       group: 'process_memory' },
  { pattern: /^(HIGH\s+)?meminfo$/i,                           group: 'process_memory' },
  { pattern: /^(HIGH\s+)?network_stack$/i,                     group: 'network' },
  { pattern: /^(HIGH\s+)?tethering$/i,                         group: 'network' },
  { pattern: /^connectivity/i,                                  group: 'network' },
  { pattern: /^dnsresolver/i,                                   group: 'network' },
  { pattern: /^dropbox$/i,                                      group: 'crash_anr' },
  { pattern: /^battery/i,                                       group: 'storage' },
  { pattern: /^diskstats$/i,                                    group: 'storage' },
  { pattern: /^devicestoragemonitor$/i,                          group: 'storage' },
  { pattern: /^display$/i,                                       group: 'dumpsys_critical' },
  { pattern: /^audio$/i,                                         group: 'dumpsys_services' },
  { pattern: /^media/i,                                          group: 'dumpsys_services' },
  { pattern: /^package$/i,                                       group: 'dumpsys_services' },
  { pattern: /^permission$/i,                                    group: 'dumpsys_services' },
  { pattern: /^alarm$/i,                                         group: 'dumpsys_services' },
  { pattern: /^statusbar$/i,                                     group: 'dumpsys_services' },
  { pattern: /^activity_task$/i,                                 group: 'dumpsys_services' },
  { pattern: /^account$/i,                                       group: 'dumpsys_services' },
  { pattern: /^accessibility$/i,                                 group: 'dumpsys_services' },
  { pattern: /^appops$/i,                                        group: 'dumpsys_services' },
  { pattern: /^content$/i,                                       group: 'dumpsys_services' },
  { pattern: /^device_policy$/i,                                 group: 'dumpsys_services' },
  { pattern: /^bluetooth_manager$/i,                             group: 'dumpsys_services' },
];

// ── File Type Detection ──────────────────────────────────────────────────────

/**
 * Detect whether the file is a plain logcat or a full bugreport.
 * Scans only the first ~20 lines for the dumpstate header.
 * 
 * @param {string} rawText - Full file content
 * @returns {{ type: 'logcat'|'bugreport', metadata: object }}
 */
export function detectFileType(rawText) {
  const headerChunk = rawText.substring(0, 2000);
  const lines = headerChunk.split('\n');

  // Bugreport detection: look for the dumpstate header
  const dumpstateMatch = headerChunk.match(/==\s*dumpstate:\s*([\d\-\s:]+)/);

  if (dumpstateMatch) {
    const metadata = extractHeaderMetadata(lines);
    return { type: 'bugreport', metadata };
  }

  return { type: 'logcat', metadata: {} };
}

/**
 * Extract header metadata from the first ~20 lines of a bugreport.
 */
function extractHeaderMetadata(lines) {
  const meta = {};
  for (const line of lines.slice(0, 30)) {
    const kv = line.match(/^(\w[\w\s]*?):\s*(.+)$/);
    if (kv) {
      const key = kv[1].trim().toLowerCase().replace(/\s+/g, '_');
      meta[key] = kv[2].trim();
    }
    // Dumpstate timestamp
    const dsMatch = line.match(/==\s*dumpstate:\s*([\d\-\s:]+)/);
    if (dsMatch) {
      meta.dumpstate_time = dsMatch[1].trim();
    }
  }
  return meta;
}

// ── Section Indexing ─────────────────────────────────────────────────────────

/**
 * Build a section index (TOC) from a bugreport file.
 * This is a lightweight scan: it reads line-by-line looking for section markers
 * but does NOT store the content — only start/end line numbers.
 * 
 * @param {string} rawText - Full bugreport content
 * @returns {{ sections: object[], metadata: object }}
 */
export function buildSectionIndex(rawText) {
  const lines = rawText.split('\n');
  const totalLines = lines.length;

  const sections = [];
  let sectionCounter = 0;

  // Regex for section markers: ------ SECTION_NAME (command) ------
  const sectionStartRegex = /^------\s+(.+?)\s+------\s*$/;
  const durationRegex = /^------\s+([\d.]+)s was the duration of '(.+?)'\s+------\s*$/;
  const dumpOfServiceRegex = /^DUMP OF SERVICE\s+(?:(CRITICAL|HIGH)\s+)?(.+?):\s*$/;
  const separatorRegex = /^-{50,}$/;

  // First pass: find all section markers
  const markers = [];

  for (let i = 0; i < totalLines; i++) {
    const line = lines[i];

    // Duration markers (end of a section)
    const durMatch = line.match(durationRegex);
    if (durMatch) {
      markers.push({ lineNumber: i, type: 'duration', name: durMatch[2], duration: parseFloat(durMatch[1]) });
      continue;
    }

    // Section start markers
    const secMatch = line.match(sectionStartRegex);
    if (secMatch) {
      markers.push({ lineNumber: i, type: 'section-start', name: secMatch[1] });
      continue;
    }

    // DUMP OF SERVICE markers
    const svcMatch = line.match(dumpOfServiceRegex);
    if (svcMatch) {
      const priority = svcMatch[1] || '';
      const serviceName = svcMatch[2];
      markers.push({
        lineNumber: i,
        type: 'service-dump',
        name: serviceName,
        priority,
        fullName: priority ? `${priority} ${serviceName}` : serviceName,
      });
      continue;
    }
  }

  // Second pass: pair section-start markers with their end
  // A section ends at the next section-start, duration, or service-dump marker
  for (let i = 0; i < markers.length; i++) {
    const m = markers[i];

    if (m.type === 'duration') continue; // Skip duration-only markers

    // Find the end line
    let endLine;
    if (i + 1 < markers.length) {
      endLine = markers[i + 1].lineNumber - 1;
    } else {
      endLine = totalLines - 1;
    }

    const lineCount = endLine - m.lineNumber + 1;

    // Skip tiny sections (< 2 lines, just markers)
    if (lineCount < 2) continue;

    // Classify
    let group, description, displayName;

    if (m.type === 'section-start') {
      const classified = classifySection(m.name);
      group = classified.group;
      description = classified.description;
      displayName = m.name;
    } else if (m.type === 'service-dump') {
      const classified = classifyService(m.name, m.fullName);
      group = classified.group;
      description = `dumpsys ${m.name}`;
      displayName = `Service: ${m.fullName}`;
    }

    sectionCounter++;
    const id = `section-${String(sectionCounter).padStart(3, '0')}`;

    sections.push({
      id,
      name: displayName,
      rawName: m.name,
      group,
      startLine: m.lineNumber,
      endLine: endLine,
      lineCount,
      icon: SECTION_GROUPS[group]?.icon || '📄',
      description: description || displayName,
      type: m.type,
    });
  }

  // Add the header section (lines 1 to first marker - 1)
  if (markers.length > 0 && markers[0].lineNumber > 1) {
    sections.unshift({
      id: 'section-000',
      name: 'Dumpstate Header',
      rawName: 'header',
      group: 'header',
      startLine: 0,
      endLine: markers[0].lineNumber - 1,
      lineCount: markers[0].lineNumber,
      icon: '🏷️',
      description: 'Build info, device fingerprint, kernel version, uptime',
      type: 'header',
    });
  }

  return { sections, totalLines };
}

/**
 * Classify a section header into a group.
 */
function classifySection(name) {
  for (const rule of SECTION_CLASSIFIERS) {
    if (rule.pattern.test(name)) {
      return { group: rule.group, description: rule.description };
    }
  }
  // Fallback: check for block stat patterns (collapsed into storage)
  if (/^BLOCK STAT/.test(name) || /^DUMP BLOCK/.test(name)) {
    return { group: 'storage', description: 'Block device I/O statistics' };
  }
  if (/^SHOW MAP/.test(name)) {
    return { group: 'process_memory', description: 'Process memory map' };
  }
  return { group: 'dumpsys_services', description: name };
}

/**
 * Classify a DUMP OF SERVICE into a group.
 */
function classifyService(serviceName, fullName) {
  // Check automotive patterns first
  for (const pattern of AUTOMOTIVE_SERVICE_PATTERNS) {
    if (pattern.test(serviceName) || pattern.test(fullName)) {
      return { group: 'automotive', description: `Automotive service: ${serviceName}` };
    }
  }

  // Check specific service group map
  for (const rule of SERVICE_GROUP_MAP) {
    if (rule.pattern.test(fullName) || rule.pattern.test(serviceName)) {
      return { group: rule.group, description: `dumpsys ${serviceName}` };
    }
  }

  // Default for unmatched services
  return { group: 'dumpsys_services', description: `dumpsys ${serviceName}` };
}

// ── Section Content Extraction ───────────────────────────────────────────────

/**
 * Extract raw content for selected sections from the bugreport.
 * Returns only the text for the chosen sections, NOT the entire file.
 * 
 * @param {string} rawText - Full bugreport content
 * @param {object[]} selectedSections - Section objects from buildSectionIndex
 * @param {function} [onProgress] - Progress callback (sectionIndex, totalSections, sectionName)
 * @returns {{ sectionContents: Map<string, { section: object, content: string }> }}
 */
export function extractSectionContents(rawText, selectedSections, onProgress) {
  const lines = rawText.split('\n');
  const sectionContents = new Map();

  for (let i = 0; i < selectedSections.length; i++) {
    const section = selectedSections[i];

    if (onProgress) {
      onProgress(i, selectedSections.length, section.name);
    }

    const start = section.startLine;
    const end = Math.min(section.endLine, lines.length - 1);
    const content = lines.slice(start, end + 1).join('\n');

    sectionContents.set(section.id, {
      section,
      content,
    });
  }

  if (onProgress) {
    onProgress(selectedSections.length, selectedSections.length, 'Done');
  }

  return { sectionContents };
}

// ── Streaming Variants (for large files) ─────────────────────────────────────

/**
 * Build section index by streaming the file line-by-line.
 * Never loads the full file into memory — only scans for section markers.
 * 
 * @param {File} file
 * @param {function} [onProgress] — (bytesRead, totalBytes)
 * @returns {Promise<{ sections: object[], totalLines: number }>}
 */
export async function buildSectionIndexStreaming(file, onProgress) {
  const sections = [];
  let sectionCounter = 0;

  const sectionStartRegex = /^------\s+(.+?)\s+------\s*$/;
  const durationRegex = /^------\s+([\d.]+)s was the duration of '(.+?)'\s+------\s*$/;
  const dumpOfServiceRegex = /^DUMP OF SERVICE\s+(?:(CRITICAL|HIGH)\s+)?(.+?):\s*$/;

  // First pass: collect all markers
  const markers = [];

  const { totalLines } = await streamFileLines(file, {
    onLine(line, lineNumber) {
      const zeroIdx = lineNumber - 1; // Convert to 0-indexed for consistency with legacy

      const durMatch = line.match(durationRegex);
      if (durMatch) {
        markers.push({ lineNumber: zeroIdx, type: 'duration', name: durMatch[2], duration: parseFloat(durMatch[1]) });
        return;
      }

      const secMatch = line.match(sectionStartRegex);
      if (secMatch) {
        markers.push({ lineNumber: zeroIdx, type: 'section-start', name: secMatch[1] });
        return;
      }

      const svcMatch = line.match(dumpOfServiceRegex);
      if (svcMatch) {
        const priority = svcMatch[1] || '';
        const serviceName = svcMatch[2];
        markers.push({
          lineNumber: zeroIdx,
          type: 'service-dump',
          name: serviceName,
          priority,
          fullName: priority ? `${priority} ${serviceName}` : serviceName,
        });
      }
    },
    onProgress,
  });

  // Second pass: pair markers with their end (same logic as legacy)
  for (let i = 0; i < markers.length; i++) {
    const m = markers[i];
    if (m.type === 'duration') continue;

    let endLine;
    if (i + 1 < markers.length) {
      endLine = markers[i + 1].lineNumber - 1;
    } else {
      endLine = totalLines - 1;
    }

    const lineCount = endLine - m.lineNumber + 1;
    if (lineCount < 2) continue;

    let group, description, displayName;

    if (m.type === 'section-start') {
      const classified = classifySection(m.name);
      group = classified.group;
      description = classified.description;
      displayName = m.name;
    } else if (m.type === 'service-dump') {
      const classified = classifyService(m.name, m.fullName);
      group = classified.group;
      description = `dumpsys ${m.name}`;
      displayName = `Service: ${m.fullName}`;
    }

    sectionCounter++;
    const id = `section-${String(sectionCounter).padStart(3, '0')}`;

    sections.push({
      id,
      name: displayName,
      rawName: m.name,
      group,
      startLine: m.lineNumber,
      endLine: endLine,
      lineCount,
      icon: SECTION_GROUPS[group]?.icon || '📄',
      description: description || displayName,
      type: m.type,
    });
  }

  // Add header section
  if (markers.length > 0 && markers[0].lineNumber > 1) {
    sections.unshift({
      id: 'section-000',
      name: 'Dumpstate Header',
      rawName: 'header',
      group: 'header',
      startLine: 0,
      endLine: markers[0].lineNumber - 1,
      lineCount: markers[0].lineNumber,
      icon: '🏷️',
      description: 'Build info, device fingerprint, kernel version, uptime',
      type: 'header',
    });
  }

  return { sections, totalLines };
}

/**
 * Extract section contents by streaming — only reads lines within selected sections.
 * Skips all lines outside the selected ranges, keeping memory usage low.
 * 
 * @param {File} file
 * @param {object[]} selectedSections
 * @param {function} [onProgress] — (sectionIndex, totalSections, sectionName)
 * @returns {Promise<{ sectionContents: Map<string, { section: object, content: string }> }>}
 */
export async function extractSectionContentsStreaming(file, selectedSections, onProgress) {
  const sectionContents = new Map();

  // Build a set of line ranges we need to capture
  const ranges = selectedSections.map(s => ({
    section: s,
    startLine: s.startLine,
    endLine: s.endLine,
    lines: [],
  }));

  // Sort ranges by startLine for efficient scanning
  ranges.sort((a, b) => a.startLine - b.startLine);

  let rangeIndex = 0;
  let lastProgressReport = -1;

  await streamFileLines(file, {
    onLine(line, lineNumber) {
      const zeroIdx = lineNumber - 1;

      // Skip if we've passed all ranges
      if (rangeIndex >= ranges.length) return;

      // Advance past ranges we've already passed
      while (rangeIndex < ranges.length && zeroIdx > ranges[rangeIndex].endLine) {
        rangeIndex++;
      }
      if (rangeIndex >= ranges.length) return;

      // Check all overlapping ranges at current position
      for (let r = rangeIndex; r < ranges.length; r++) {
        if (zeroIdx < ranges[r].startLine) break; // No more ranges can match
        if (zeroIdx >= ranges[r].startLine && zeroIdx <= ranges[r].endLine) {
          ranges[r].lines.push(line);
        }
      }

      // Report progress based on which section we're in
      if (onProgress && rangeIndex !== lastProgressReport) {
        lastProgressReport = rangeIndex;
        const currentSection = ranges[Math.min(rangeIndex, ranges.length - 1)];
        onProgress(rangeIndex, ranges.length, currentSection.section.name);
      }
    },
  });

  // Assemble results
  for (const range of ranges) {
    sectionContents.set(range.section.id, {
      section: range.section,
      content: range.lines.join('\n'),
    });
  }

  if (onProgress) {
    onProgress(selectedSections.length, selectedSections.length, 'Done');
  }

  return { sectionContents };
}

// ── Quick-Select Presets ─────────────────────────────────────────────────────

/**
 * Predefined section selection presets for common use cases.
 */
export const SECTION_PRESETS = {
  all: {
    label: 'All Sections',
    icon: '📦',
    description: 'Parse everything (may be slow for large files)',
    filter: () => true,
  },
  logs_only: {
    label: 'Logs Only',
    icon: '📋',
    description: 'System, event, radio logs — fast for logcat analysis',
    filter: (section) => section.group === 'logs' || section.group === 'header',
  },
  crash_investigation: {
    label: 'Crash Investigation',
    icon: '💀',
    description: 'Logs + crash/ANR + activity + memory dumps',
    filter: (section) =>
      section.group === 'logs' ||
      section.group === 'crash_anr' ||
      section.group === 'header' ||
      /^(CRITICAL\s+)?activity$/i.test(section.rawName) ||
      /dropbox/i.test(section.rawName) ||
      /meminfo/i.test(section.rawName),
  },
  performance: {
    label: 'Performance',
    icon: '🧠',
    description: 'CPU, memory, processes, kernel — for perf analysis',
    filter: (section) =>
      section.group === 'process_memory' ||
      section.group === 'kernel' ||
      section.group === 'header' ||
      section.group === 'logs',
  },
  automotive: {
    label: 'Automotive',
    icon: '🚗',
    description: 'Car service, vehicle HAL, power policy, watchdog',
    filter: (section) =>
      section.group === 'automotive' ||
      section.group === 'header' ||
      section.group === 'logs',
  },
  ui_window: {
    label: 'UI / Window',
    icon: '🖥️',
    description: 'Window, SurfaceFlinger, display, input debugging',
    filter: (section) =>
      section.group === 'header' ||
      section.group === 'logs' ||
      /window/i.test(section.rawName) ||
      /SurfaceFlinger/i.test(section.rawName) ||
      /display/i.test(section.rawName) ||
      /input$/i.test(section.rawName),
  },
};

// ── Utility: Collapse Block Stat Sections ────────────────────────────────────

/**
 * Collapse many small Block Stat sections into a single entry for UI display.
 * @param {object[]} sections - Raw section list from buildSectionIndex
 * @returns {object[]} Sections with Block Stat entries collapsed
 */
export function collapseSections(sections) {
  const result = [];
  let blockStatGroup = null;

  for (const s of sections) {
    // Collapse BLOCK STAT and SHOW MAP entries
    if (/^BLOCK STAT \(/.test(s.name) || /^SHOW MAP /.test(s.name)) {
      if (!blockStatGroup || blockStatGroup.type !== s.name.split(' ')[0] + ' ' + s.name.split(' ')[1]) {
        // Start a new collapsed group
        if (blockStatGroup) result.push(blockStatGroup);
        const groupType = s.name.startsWith('BLOCK STAT') ? 'Block Stats' : 'Memory Maps';
        blockStatGroup = {
          ...s,
          name: `${groupType} (grouped)`,
          description: `Collapsed ${groupType.toLowerCase()} entries`,
          _collapsed: true,
          _children: [s],
          type: s.name.split(' ')[0] + ' ' + s.name.split(' ')[1],
        };
      } else {
        blockStatGroup._children.push(s);
        blockStatGroup.endLine = Math.max(blockStatGroup.endLine, s.endLine);
        blockStatGroup.lineCount += s.lineCount;
      }
    } else {
      if (blockStatGroup) {
        blockStatGroup.name = `${blockStatGroup.name.replace(' (grouped)', '')} (${blockStatGroup._children.length} entries)`;
        result.push(blockStatGroup);
        blockStatGroup = null;
      }
      result.push(s);
    }
  }
  if (blockStatGroup) {
    blockStatGroup.name = `${blockStatGroup.name.replace(' (grouped)', '')} (${blockStatGroup._children.length} entries)`;
    result.push(blockStatGroup);
  }

  return result;
}
