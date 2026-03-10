/**
 * Exporter — Layer 3 Tool
 * 
 * Exports triage reports as JSON or Markdown file downloads.
 * Uses browser-native Blob + URL.createObjectURL.
 */

/**
 * Trigger a file download in the browser.
 * @param {string} content - File content
 * @param {string} fileName - Download file name
 * @param {string} mimeType - MIME type
 */
function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export report as a JSON file.
 * @param {object} report - Full report object from reporter.js
 */
export function exportToJSON(report) {
  const json = JSON.stringify(report, null, 2);
  const baseName = report.report.fileName.replace(/\.[^.]+$/, '');
  downloadFile(json, `${baseName}_triage_report.json`, 'application/json');
}

/**
 * Export report as a Markdown file.
 * @param {object} report - Full report object from reporter.js
 */
export function exportToMarkdown(report) {
  const r = report.report;
  const lines = [];

  // Header
  lines.push(`# Log Triage Report`);
  lines.push('');
  lines.push(`**File:** ${r.fileName}`);
  lines.push(`**Analyzed:** ${r.uploadedAt}`);
  lines.push(`**Total Lines:** ${r.totalLines.toLocaleString()} | **Parsed:** ${r.parsedLines.toLocaleString()} | **Parse Rate:** ${(r.parseRate * 100).toFixed(1)}%`);
  lines.push('');

  // Summary
  lines.push(`## Summary`);
  lines.push('');
  lines.push(`> ${r.summary.narrative}`);
  lines.push('');

  // Severity breakdown
  lines.push(`| Severity | Count |`);
  lines.push(`|---|---|`);
  Object.entries(r.summary.bySeverity).forEach(([sev, count]) => {
    lines.push(`| ${capitalize(sev)} | ${count} |`);
  });
  lines.push('');

  // Issues
  if (r.issues.length > 0) {
    lines.push(`## Issues`);
    lines.push('');

    r.issues.forEach((issue) => {
      const severityEmoji = {
        critical: '🔴',
        high: '🟠',
        medium: '🟡',
        low: '🔵',
      };
      lines.push(`### ${severityEmoji[issue.severity] || '⚪'} ${issue.id}: ${issue.title}`);
      lines.push('');
      lines.push(`- **Category:** ${issue.category}`);
      lines.push(`- **Severity:** ${capitalize(issue.severity)}`);
      lines.push(`- **Confidence:** ${capitalize(issue.confidence)}`);
      lines.push(`- **Occurrences:** ${issue.occurrences}`);
      if (issue.firstTimestamp) {
        lines.push(`- **First seen:** ${issue.firstTimestamp}`);
      }
      if (issue.lastTimestamp && issue.lastTimestamp !== issue.firstTimestamp) {
        lines.push(`- **Last seen:** ${issue.lastTimestamp}`);
      }
      lines.push('');
      lines.push(`**Description:**`);
      lines.push('```');
      lines.push(issue.description);
      lines.push('```');
      lines.push('');
      lines.push(`**Possible Cause:** ${issue.possibleCause}`);
      lines.push('');
      lines.push(`**Related Lines:** ${issue.relatedLines.join(', ')}`);
      lines.push('');
      lines.push('---');
      lines.push('');
    });
  }

  const markdown = lines.join('\n');
  const baseName = r.fileName.replace(/\.[^.]+$/, '');
  downloadFile(markdown, `${baseName}_triage_report.md`, 'text/markdown');
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
