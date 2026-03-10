/**
 * Summary Module — Renders the summary narrative panel.
 */

/**
 * Render the summary panel with the narrative text.
 * @param {object} summary - The summary object from the report
 */
export function renderSummary(summary) {
  const textEl = document.getElementById('summary-text');
  textEl.textContent = summary.narrative;
}
