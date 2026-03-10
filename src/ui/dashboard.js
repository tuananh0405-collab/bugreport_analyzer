/**
 * Dashboard Module — Renders stats bar and severity breakdown.
 */

/**
 * Render the dashboard stats and severity bars.
 * @param {object} report - The report object (report.report level)
 */
export function renderDashboard(report) {
  // Stats
  document.getElementById('stat-total-lines').textContent = report.totalLines.toLocaleString();
  document.getElementById('stat-parsed-lines').textContent = report.parsedLines.toLocaleString();
  document.getElementById('stat-parse-rate').textContent = (report.parseRate * 100).toFixed(1) + '%';
  document.getElementById('stat-total-issues').textContent = report.summary.totalIssues;

  // Severity pills
  document.getElementById('sev-critical').textContent = report.summary.bySeverity.critical;
  document.getElementById('sev-high').textContent = report.summary.bySeverity.high;
  document.getElementById('sev-medium').textContent = report.summary.bySeverity.medium;
  document.getElementById('sev-low').textContent = report.summary.bySeverity.low;
}
