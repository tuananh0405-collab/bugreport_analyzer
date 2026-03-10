/**
 * Section Picker UI — Renders section selection screen for bugreport files.
 * 
 * Groups sections by category with checkboxes, quick-select presets,
 * and estimated parse time. Called between upload and analysis steps.
 */

import { SECTION_GROUPS, SECTION_PRESETS, collapseSections } from '../engine/bugreport-splitter.js';

/**
 * Render the section picker screen.
 * @param {object[]} sections - Section index from buildSectionIndex
 * @param {object} metadata - Bugreport header metadata
 * @param {function} onAnalyze - Callback with selected sections array
 */
export function renderSectionPicker(sections, metadata, onAnalyze) {
  const container = document.getElementById('section-picker');
  if (!container) return;

  // Collapse small sections (Block Stats, Show Maps)
  const displaySections = collapseSections(sections);

  // Group sections
  const grouped = {};
  for (const s of displaySections) {
    if (!grouped[s.group]) grouped[s.group] = [];
    grouped[s.group].push(s);
  }

  // Sort groups by order
  const sortedGroups = Object.entries(grouped).sort((a, b) => {
    const aOrder = SECTION_GROUPS[a[0]]?.order ?? 99;
    const bOrder = SECTION_GROUPS[b[0]]?.order ?? 99;
    return aOrder - bOrder;
  });

  // Total line count
  const totalLines = sections.reduce((sum, s) => sum + s.lineCount, 0);

  container.innerHTML = `
    <div class="section-picker__header">
      <div class="section-picker__title-row">
        <h2 class="section-picker__title">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
            <polyline points="14,2 14,8 20,8"/>
            <line x1="16" y1="13" x2="8" y2="13"/>
            <line x1="16" y1="17" x2="8" y2="17"/>
          </svg>
          Bugreport Detected
        </h2>
        <span class="section-picker__badge">${sections.length} sections · ${formatLineCount(totalLines)} lines</span>
      </div>
      ${renderMetadata(metadata)}
      <p class="section-picker__subtitle">Select which sections to analyze. Use presets for common investigation flows.</p>
    </div>

    <div class="section-picker__presets" id="section-presets">
      ${renderPresets()}
    </div>

    <div class="section-picker__groups" id="section-groups">
      ${sortedGroups.map(([groupId, secs]) => renderGroup(groupId, secs)).join('')}
    </div>

    <div class="section-picker__footer">
      <div class="section-picker__selection-info">
        <span id="selected-count">0</span> sections selected · 
        <span id="selected-lines">0</span> lines
      </div>
      <button class="btn btn--primary btn--lg" id="btn-analyze-selected" disabled>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8"/>
          <path d="M21 21l-4.35-4.35"/>
        </svg>
        Analyze Selected Sections
      </button>
    </div>
  `;

  // Attach event handlers
  setupEventHandlers(container, sections, displaySections, onAnalyze);
}

function renderMetadata(metadata) {
  if (!metadata || Object.keys(metadata).length === 0) return '';

  const items = [];
  if (metadata.build) items.push(`<span class="meta-chip">🏗️ ${metadata.build}</span>`);
  if (metadata.build_fingerprint) {
    const fp = metadata.build_fingerprint.replace(/'/g, '');
    const device = fp.split('/')[1] || fp;
    items.push(`<span class="meta-chip">📱 ${device}</span>`);
  }
  if (metadata.dumpstate_time) items.push(`<span class="meta-chip">🕐 ${metadata.dumpstate_time}</span>`);
  if (metadata.uptime) items.push(`<span class="meta-chip">⏱️ ${metadata.uptime}</span>`);

  if (items.length === 0) return '';
  return `<div class="section-picker__metadata">${items.join('')}</div>`;
}

function renderPresets() {
  return Object.entries(SECTION_PRESETS)
    .map(([key, preset]) => `
      <button class="preset-btn" data-preset="${key}">
        <span class="preset-btn__icon">${preset.icon}</span>
        <span class="preset-btn__label">${preset.label}</span>
      </button>
    `)
    .join('');
}

function renderGroup(groupId, sections) {
  const group = SECTION_GROUPS[groupId] || { label: groupId, icon: '📄' };
  const groupLines = sections.reduce((sum, s) => sum + s.lineCount, 0);

  return `
    <div class="section-group" data-group="${groupId}">
      <div class="section-group__header">
        <label class="section-group__toggle">
          <input type="checkbox" class="group-checkbox" data-group="${groupId}" />
          <span class="section-group__icon">${group.icon}</span>
          <span class="section-group__label">${group.label}</span>
          <span class="section-group__count">${sections.length} sections · ${formatLineCount(groupLines)} lines</span>
        </label>
        <button class="section-group__expand" data-group-toggle="${groupId}">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4.293 5.293a1 1 0 011.414 0L8 7.586l2.293-2.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z"/>
          </svg>
        </button>
      </div>
      <div class="section-group__items" data-group-items="${groupId}">
        ${sections.map((s) => renderSectionItem(s)).join('')}
      </div>
    </div>
  `;
}

function renderSectionItem(section) {
  const truncatedName = section.name.length > 60 
    ? section.name.substring(0, 57) + '...' 
    : section.name;

  return `
    <label class="section-item" data-section-id="${section.id}">
      <input type="checkbox" class="section-checkbox" data-section-id="${section.id}" data-group="${section.group}" data-lines="${section.lineCount}" />
      <div class="section-item__info">
        <span class="section-item__name" title="${escapeAttr(section.name)}">${escapeHtml(truncatedName)}</span>
        <span class="section-item__desc">${escapeHtml(section.description)}</span>
      </div>
      <span class="section-item__lines">${formatLineCount(section.lineCount)}</span>
    </label>
  `;
}

function setupEventHandlers(container, allSections, displaySections, onAnalyze) {
  // Preset buttons
  container.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const presetKey = btn.dataset.preset;
      const preset = SECTION_PRESETS[presetKey];
      if (!preset) return;

      // Highlight active preset
      container.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('preset-btn--active'));
      btn.classList.add('preset-btn--active');

      // Apply preset filter to display sections
      container.querySelectorAll('.section-checkbox').forEach((cb) => {
        const sectionId = cb.dataset.sectionId;
        const section = displaySections.find((s) => s.id === sectionId);
        if (section) {
          cb.checked = preset.filter(section);
        }
      });

      // Update group checkboxes
      updateGroupCheckboxes(container);
      updateSelectionInfo(container);
    });
  });

  // Group checkboxes (select/deselect all in group)
  container.querySelectorAll('.group-checkbox').forEach((cb) => {
    cb.addEventListener('change', () => {
      const groupId = cb.dataset.group;
      container.querySelectorAll(`.section-checkbox[data-group="${groupId}"]`).forEach((scb) => {
        scb.checked = cb.checked;
      });
      updateSelectionInfo(container);
    });
  });

  // Individual section checkboxes
  container.querySelectorAll('.section-checkbox').forEach((cb) => {
    cb.addEventListener('change', () => {
      updateGroupCheckboxes(container);
      updateSelectionInfo(container);
    });
  });

  // Group expand/collapse
  container.querySelectorAll('[data-group-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.groupToggle;
      const items = container.querySelector(`[data-group-items="${groupId}"]`);
      if (items) {
        items.classList.toggle('collapsed');
        btn.classList.toggle('rotated');
      }
    });
  });

  // Analyze button
  const analyzeBtn = container.querySelector('#btn-analyze-selected');
  analyzeBtn.addEventListener('click', () => {
    const selectedIds = new Set();
    container.querySelectorAll('.section-checkbox:checked').forEach((cb) => {
      selectedIds.add(cb.dataset.sectionId);
    });

    // Map display section IDs to actual sections (expand collapsed groups)
    const selected = [];
    for (const ds of displaySections) {
      if (selectedIds.has(ds.id)) {
        if (ds._collapsed && ds._children) {
          selected.push(...ds._children);
        } else {
          const original = allSections.find((s) => s.id === ds.id);
          if (original) selected.push(original);
        }
      }
    }

    if (selected.length > 0) {
      onAnalyze(selected);
    }
  });
}

function updateGroupCheckboxes(container) {
  const groups = new Set();
  container.querySelectorAll('.section-checkbox').forEach((cb) => groups.add(cb.dataset.group));

  for (const groupId of groups) {
    const all = container.querySelectorAll(`.section-checkbox[data-group="${groupId}"]`);
    const checked = container.querySelectorAll(`.section-checkbox[data-group="${groupId}"]:checked`);
    const groupCb = container.querySelector(`.group-checkbox[data-group="${groupId}"]`);
    if (groupCb) {
      groupCb.checked = checked.length === all.length && all.length > 0;
      groupCb.indeterminate = checked.length > 0 && checked.length < all.length;
    }
  }
}

function updateSelectionInfo(container) {
  const checked = container.querySelectorAll('.section-checkbox:checked');
  let totalLines = 0;
  checked.forEach((cb) => {
    totalLines += parseInt(cb.dataset.lines || '0', 10);
  });

  const countEl = container.querySelector('#selected-count');
  const linesEl = container.querySelector('#selected-lines');
  const analyzeBtn = container.querySelector('#btn-analyze-selected');

  if (countEl) countEl.textContent = checked.length;
  if (linesEl) linesEl.textContent = formatLineCount(totalLines);
  if (analyzeBtn) analyzeBtn.disabled = checked.length === 0;
}

/**
 * Show the progress indicator during parsing.
 * @param {HTMLElement} container - Section picker container
 */
export function showParsingProgress(container) {
  if (!container) container = document.getElementById('section-picker');
  if (!container) return;

  container.innerHTML = `
    <div class="parsing-progress">
      <div class="parsing-progress__spinner"></div>
      <h3 class="parsing-progress__title">Analyzing Sections...</h3>
      <p class="parsing-progress__status" id="parsing-status">Preparing...</p>
      <div class="parsing-progress__bar-container">
        <div class="parsing-progress__bar" id="parsing-bar" style="width: 0%"></div>
      </div>
    </div>
  `;
}

/**
 * Update the parsing progress indicator.
 */
export function updateParsingProgress(current, total, sectionName) {
  const statusEl = document.getElementById('parsing-status');
  const barEl = document.getElementById('parsing-bar');

  if (statusEl) {
    statusEl.textContent = current < total 
      ? `Parsing: ${sectionName} (${current + 1}/${total})`
      : 'Analysis complete!';
  }
  if (barEl) {
    barEl.style.width = `${Math.round((current / total) * 100)}%`;
  }
}

// ── Utilities ────────────────────────────────────────────────────────────────

function formatLineCount(count) {
  if (count >= 1000000) return (count / 1000000).toFixed(1) + 'M';
  if (count >= 1000) return (count / 1000).toFixed(1) + 'K';
  return String(count);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
