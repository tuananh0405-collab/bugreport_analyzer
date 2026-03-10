/**
 * Issue List Module — Renders expandable issue cards.
 */

const CATEGORY_LABELS = {
  crash: 'Crash',
  anr: 'ANR',
  permission: 'Permission',
  binder: 'Binder',
  audio_focus: 'Audio Focus',
  service: 'Service',
  system: 'System',
  uncategorized: 'Other',
};

/**
 * Render all issue cards into the issue list container.
 * @param {object[]} issues - Array of detected issues
 * @param {object[]} entries - All parsed log entries (for resolving related lines)
 */
export function renderIssueList(issues, entries) {
  const container = document.getElementById('issue-list');
  const badge = document.getElementById('issue-count-badge');

  container.innerHTML = '';
  badge.textContent = issues.length;

  issues.forEach((issue) => {
    const card = createIssueCard(issue, entries);
    container.appendChild(card);
  });
}

/**
 * Create a single issue card element.
 */
function createIssueCard(issue, entries) {
  const card = document.createElement('div');
  card.className = 'issue-card';
  card.dataset.severity = issue.severity;

  // Build related lines code block
  const relatedCode = issue.relatedLines
    .map((ln) => {
      const entry = entries.find((e) => e.lineNumber === ln);
      const content = entry ? entry.raw : `(line ${ln})`;
      return `<span class="line-number">${String(ln).padStart(4)}</span>${escapeHtml(content)}`;
    })
    .join('\n');

  card.innerHTML = `
    <div class="issue-card__header">
      <div class="issue-card__severity-indicator"></div>
      <div class="issue-card__content">
        <div class="issue-card__title-row">
          <span class="issue-card__id">${issue.id}</span>
          <span class="issue-card__title">${escapeHtml(issue.title)}</span>
        </div>
        <div class="issue-card__meta">
          <span class="issue-card__tag issue-card__tag--severity" data-severity="${issue.severity}">
            ${issue.severity}
          </span>
          <span class="issue-card__tag issue-card__tag--category" data-category="${issue.category}">
            ${CATEGORY_LABELS[issue.category] || issue.category}
          </span>
          ${issue.firstTimestamp ? `<span class="issue-card__timestamp">${issue.firstTimestamp}</span>` : ''}
          ${issue.occurrences > 1 ? `<span class="issue-card__occurrences">×${issue.occurrences}</span>` : ''}
          <span class="issue-card__confidence" style="font-size:0.7rem;color:var(--text-muted);">
            ${getConfidenceIcon(issue.confidence)} ${issue.confidence}
          </span>
        </div>
      </div>
      <div class="issue-card__chevron">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path d="M5.293 7.293a1 1 0 0 1 1.414 0L10 10.586l3.293-3.293a1 1 0 1 1 1.414 1.414l-4 4a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 0-1.414z"/>
        </svg>
      </div>
    </div>
    <div class="issue-card__detail">
      <div class="issue-card__detail-inner">
        <div class="issue-card__cause">
          <span class="issue-card__cause-label">Possible Cause</span>
          <span class="issue-card__cause-text">${escapeHtml(issue.possibleCause)}</span>
        </div>
        <div class="issue-card__code">${relatedCode}</div>
      </div>
    </div>
  `;

  // Toggle expand on click
  card.addEventListener('click', () => {
    card.classList.toggle('expanded');
  });

  return card;
}

function getConfidenceIcon(confidence) {
  switch (confidence) {
    case 'high': return '🟢';
    case 'medium': return '🟡';
    case 'low': return '🔴';
    default: return '⚪';
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
