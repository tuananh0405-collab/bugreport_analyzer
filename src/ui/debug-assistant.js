/**
 * Debug Assistant UI — Interactive debug flow panel.
 * 
 * Users type a query (e.g., "app crash") and get a step-by-step
 * investigation path through bugreport sections. Pure deterministic
 * keyword matching — no AI/LLM.
 */

import { matchDebugFlows, getAllDebugFlows } from '../engine/debug-flows.js';

/**
 * Render the debug assistant panel.
 * @param {object[]} issues - Detected issues from the current analysis
 */
export function renderDebugAssistant(issues) {
  const container = document.getElementById('debug-assistant');
  if (!container) return;

  // Auto-suggest flows based on detected issues
  const suggestedFlows = suggestFlowsFromIssues(issues);

  container.innerHTML = `
    <div class="debug-assistant__panel">
      <h2 class="panel-title">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
        Debug Assistant
        <span class="debug-assistant__hint">Type a problem to get investigation steps</span>
      </h2>

      <div class="debug-assistant__search">
        <svg class="debug-assistant__search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8"/>
          <path d="M21 21l-4.35-4.35"/>
        </svg>
        <input 
          type="text" 
          id="debug-query-input" 
          class="debug-assistant__input" 
          placeholder="e.g. app crash, ANR, memory leak, audio issue, car service..."
          autocomplete="off"
        />
      </div>

      ${suggestedFlows.length > 0 ? `
        <div class="debug-assistant__suggestions">
          <span class="debug-assistant__suggestions-label">Auto-detected from issues:</span>
          <div class="debug-assistant__suggestion-chips">
            ${suggestedFlows.map(f => `
              <button class="suggestion-chip" data-query="${f.keywords[0]}">
                ${f.title}
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="debug-assistant__quick-flows">
        <span class="debug-assistant__flows-label">Quick flows:</span>
        <div class="debug-assistant__flow-grid" id="debug-flow-grid">
          ${renderFlowCards()}
        </div>
      </div>

      <div class="debug-assistant__results" id="debug-results"></div>
    </div>
  `;

  setupDebugHandlers(container);
}

function suggestFlowsFromIssues(issues) {
  if (!issues || issues.length === 0) return [];

  const suggestions = new Set();

  for (const issue of issues) {
    if (issue.category === 'crash') suggestions.add('app-crash');
    if (issue.category === 'anr') suggestions.add('anr');
    if (issue.title.includes('Memory') || issue.title.includes('OOM')) suggestions.add('memory');
    if (issue.category === 'audio_focus') suggestions.add('audio');
    if (issue.category === 'permission') suggestions.add('permission');
    if (issue.category === 'binder') suggestions.add('binder');
    if (issue.title.includes('CarService') || issue.title.includes('Vehicle')) suggestions.add('automotive-service');
    if (issue.title.includes('Window') || issue.title.includes('Surface')) suggestions.add('ui-window');
  }

  const flows = getAllDebugFlows();
  return flows.filter(f => suggestions.has(f.id));
}

function renderFlowCards() {
  const flows = getAllDebugFlows();
  return flows.map(f => `
    <button class="flow-card" data-flow-id="${f.id}">
      <span class="flow-card__title">${f.title}</span>
      <span class="flow-card__desc">${f.description}</span>
      <span class="flow-card__steps">${f.stepCount} steps</span>
    </button>
  `).join('');
}

function renderFlowSteps(flow) {
  if (!flow || !flow.steps) return '<p class="debug-no-results">No matching debug flow found.</p>';

  return `
    <div class="debug-flow">
      <div class="debug-flow__header">
        <h3 class="debug-flow__title">${flow.title}</h3>
        <p class="debug-flow__desc">${flow.description}</p>
      </div>
      <div class="debug-flow__steps">
        ${flow.steps.map((step, i) => `
          <div class="debug-step" data-step="${i}">
            <div class="debug-step__connector">
              <div class="debug-step__number">${i + 1}</div>
              ${i < flow.steps.length - 1 ? '<div class="debug-step__line"></div>' : ''}
            </div>
            <div class="debug-step__content">
              <div class="debug-step__header">
                <span class="debug-step__icon">${step.icon}</span>
                <span class="debug-step__title">${step.title}</span>
                <span class="debug-step__group-tag" data-group="${step.group}">${step.group}</span>
              </div>
              <p class="debug-step__description">${step.description}</p>
              <div class="debug-step__search-terms">
                ${step.searchTerms.map(t => `<code class="debug-step__term">${escapeHtml(t)}</code>`).join('')}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function setupDebugHandlers(container) {
  const input = container.querySelector('#debug-query-input');
  const results = container.querySelector('#debug-results');

  // Search input with debounce
  let debounceTimer;
  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const query = input.value.trim();
      if (query.length === 0) {
        results.innerHTML = '';
        return;
      }
      const flows = matchDebugFlows(query);
      if (flows.length > 0) {
        results.innerHTML = renderFlowSteps(flows[0]);
        // Show secondary matches as chips
        if (flows.length > 1) {
          const alsoChips = flows.slice(1, 4).map(f => 
            `<button class="suggestion-chip suggestion-chip--small" data-query="${f.keywords[0]}">${f.title}</button>`
          ).join('');
          results.innerHTML += `
            <div class="debug-also-try">
              <span>Also try:</span> ${alsoChips}
            </div>
          `;
          // Bind those chips
          results.querySelectorAll('.suggestion-chip--small').forEach(chip => {
            chip.addEventListener('click', () => {
              input.value = chip.dataset.query;
              input.dispatchEvent(new Event('input'));
            });
          });
        }
      } else {
        results.innerHTML = '<p class="debug-no-results">No matching investigation flow found. Try: crash, ANR, memory, audio, permission, car service.</p>';
      }
    }, 250);
  });

  // Suggestion chips (auto-detected)
  container.querySelectorAll('.suggestion-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.query;
      input.dispatchEvent(new Event('input'));
    });
  });

  // Flow cards
  container.querySelectorAll('.flow-card').forEach(card => {
    card.addEventListener('click', () => {
      const flowId = card.dataset.flowId;
      const flows = getAllDebugFlows();
      const flow = flows.find(f => f.id === flowId);
      if (flow) {
        input.value = flow.keywords[0];
        input.dispatchEvent(new Event('input'));
      }
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
