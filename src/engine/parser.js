/**
 * Log Parser — Layer 3 Tool
 * 
 * Parses raw logcat text into structured entries per log-parsing-sop.md.
 * Supports Android logcat threadtime format AND bugreport section content.
 * Supports both in-memory (legacy) and streaming (large file) modes.
 */

import { streamFileLines } from './stream-reader.js';

// Standard logcat threadtime format regex
// Format: MM-DD HH:MM:SS.mmm  PID  TID PRIORITY TAG: MESSAGE
const LOGCAT_REGEX = /^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEFS])\s+(.+?):\s+(.*)$/;

// Bugreport logcat format with UID
// Format: MM-DD HH:MM:SS.mmm  UID  PID  TID PRIORITY TAG: MESSAGE
const LOGCAT_UID_REGEX = /^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+(\d+)\s+([VDIWEFS])\s+(.+?):\s+(.*)$/;

const MAX_LINE_LENGTH = 10240; // 10KB

/**
 * Parse a single logcat line into a structured entry.
 * @param {string} line - Raw log line
 * @param {number} lineNumber - 1-indexed line number in the file
 * @returns {object|null} Parsed entry or null for blank lines
 */
export function parseLogLine(line, lineNumber) {
  // Skip blank lines
  if (!line || line.trim() === '') {
    return null;
  }

  // Truncate extremely long lines
  let processedLine = line;
  let truncated = false;
  if (line.length > MAX_LINE_LENGTH) {
    processedLine = line.substring(0, MAX_LINE_LENGTH) + ' [TRUNCATED]';
    truncated = true;
  }

  // Try UID format first (common in bugreport logcat sections)
  const uidMatch = processedLine.match(LOGCAT_UID_REGEX);
  if (uidMatch) {
    return {
      lineNumber,
      timestamp: uidMatch[1].trim(),
      uid: parseInt(uidMatch[2], 10),
      pid: parseInt(uidMatch[3], 10),
      tid: parseInt(uidMatch[4], 10),
      priority: uidMatch[5],
      tag: uidMatch[6].trim(),
      message: uidMatch[7],
      raw: truncated ? processedLine : line,
    };
  }

  // Standard format
  const match = processedLine.match(LOGCAT_REGEX);
  if (match) {
    return {
      lineNumber,
      timestamp: match[1].trim(),
      pid: parseInt(match[2], 10),
      tid: parseInt(match[3], 10),
      priority: match[4],
      tag: match[5].trim(),
      message: match[6],
      raw: truncated ? processedLine : line,
    };
  }

  // Fallback for lines that don't match the standard format
  // (e.g., stack traces, system messages, non-standard prefixes)
  return {
    lineNumber,
    timestamp: null,
    pid: null,
    tid: null,
    priority: '?',
    tag: 'unknown',
    message: processedLine.trim(),
    raw: truncated ? processedLine : line,
  };
}

/**
 * Parse an entire log file into an array of structured entries.
 * @param {string} rawText - Complete log file content
 * @returns {{ entries: object[], totalLines: number, parsedLines: number, unparsedLines: number }}
 */
export function parseLogFile(rawText) {
  // Normalize line endings
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  const entries = [];
  let parsedLines = 0;
  let blankLines = 0;

  for (let i = 0; i < lines.length; i++) {
    const entry = parseLogLine(lines[i], i + 1);
    if (entry === null) {
      blankLines++;
      continue;
    }
    if (entry.priority !== '?') {
      parsedLines++;
    }
    entries.push(entry);
  }

  const totalLines = lines.length;
  const unparsedLines = totalLines - parsedLines - blankLines;

  return {
    entries,
    totalLines,
    parsedLines,
    unparsedLines,
  };
}

// ── Bugreport Section Parsing ────────────────────────────────────────────────

/**
 * Parse bugreport section contents into structured entries.
 * Handles both logcat sections (parsed as log entries) and 
 * non-logcat sections (stored as raw text blocks with section metadata).
 * 
 * @param {Map<string, {section: object, content: string}>} sectionContents
 * @returns {{ entries: object[], totalLines: number, parsedLines: number, unparsedLines: number, sectionResults: object[] }}
 */
export function parseBugreportSections(sectionContents) {
  // Note: This function works on already-extracted section content (not the full file)
  // so it doesn't need a streaming variant - the sections are loaded selectively.
  const allEntries = [];
  const sectionResults = [];
  let totalLines = 0;
  let parsedLines = 0;
  let blankLines = 0;

  // Log-type sections that should be parsed as logcat entries
  const logSectionPatterns = [
    /SYSTEM LOG/i,
    /EVENT LOG/i,
    /RADIO LOG/i,
    /STATS LOG/i,
    /LAST LOGCAT/i,
  ];

  for (const [sectionId, { section, content }] of sectionContents) {
    const isLogSection = logSectionPatterns.some((p) => p.test(section.name));
    const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split('\n');

    const sectionEntries = [];
    let sectionParsed = 0;
    let sectionBlank = 0;

    for (let i = 0; i < lines.length; i++) {
      const globalLineNumber = section.startLine + i + 1; // 1-indexed

      if (isLogSection) {
        const entry = parseLogLine(lines[i], globalLineNumber);
        if (entry === null) {
          sectionBlank++;
          continue;
        }
        entry._sectionId = sectionId;
        entry._sectionName = section.name;
        if (entry.priority !== '?') {
          sectionParsed++;
        }
        sectionEntries.push(entry);
      } else {
        // Non-logcat section: store as raw entries with section context
        if (!lines[i] || lines[i].trim() === '') {
          sectionBlank++;
          continue;
        }
        const entry = {
          lineNumber: globalLineNumber,
          timestamp: null,
          pid: null,
          tid: null,
          priority: 'I', // Treat dumpsys output as info-level
          tag: section.rawName || section.name,
          message: lines[i].trim(),
          raw: lines[i],
          _sectionId: sectionId,
          _sectionName: section.name,
          _isDumpsys: true,
        };
        sectionEntries.push(entry);
        sectionParsed++;
      }
    }

    totalLines += lines.length;
    parsedLines += sectionParsed;
    blankLines += sectionBlank;

    allEntries.push(...sectionEntries);

    sectionResults.push({
      sectionId,
      sectionName: section.name,
      group: section.group,
      totalLines: lines.length,
      parsedLines: sectionParsed,
      entryCount: sectionEntries.length,
      isLogSection,
    });
  }

  const unparsedLines = totalLines - parsedLines - blankLines;

  return {
    entries: allEntries,
    totalLines,
    parsedLines,
    unparsedLines,
    sectionResults,
  };
}

// ── Streaming Variant (for large logcat files) ────────────────────────────

/**
 * Parse a logcat file by streaming it chunk-by-chunk.
 * Avoids loading the entire file into memory.
 * 
 * @param {File} file
 * @param {function} [onProgress] — (bytesRead, totalBytes)
 * @returns {Promise<{ entries: object[], totalLines: number, parsedLines: number, unparsedLines: number }>}
 */
export async function parseLogFileStreaming(file, onProgress) {
  const entries = [];
  let parsedLines = 0;
  let blankLines = 0;

  const { totalLines } = await streamFileLines(file, {
    onLine(line, lineNumber) {
      const entry = parseLogLine(line, lineNumber);
      if (entry === null) {
        blankLines++;
        return;
      }
      if (entry.priority !== '?') {
        parsedLines++;
      }
      entries.push(entry);
    },
    onProgress,
  });

  const unparsedLines = totalLines - parsedLines - blankLines;

  return {
    entries,
    totalLines,
    parsedLines,
    unparsedLines,
  };
}
