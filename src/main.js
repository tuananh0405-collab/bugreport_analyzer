/**
 * Main Application — Orchestrator
 * 
 * Wires together: file upload → type detection → section picker (bugreport) → parser → detector → reporter → UI render → export
 */

import './style.css';
import { parseLogFile, parseBugreportSections } from './engine/parser.js';
import { detectIssues } from './engine/detector.js';
import { generateReport } from './engine/reporter.js';
import { exportToJSON, exportToMarkdown } from './engine/exporter.js';
import { detectFileType, buildSectionIndex, extractSectionContents } from './engine/bugreport-splitter.js';
import { initUploadZone } from './ui/upload.js';
import { renderDashboard } from './ui/dashboard.js';
import { renderIssueList } from './ui/issue-list.js';
import { renderSummary } from './ui/summary.js';
import { renderSectionPicker, showParsingProgress, updateParsingProgress } from './ui/section-picker.js';
import { renderDebugAssistant } from './ui/debug-assistant.js';

// Application state
let currentReport = null;
let currentRawText = null;
let currentSectionIndex = null;

/**
 * Process an uploaded file through the full pipeline.
 * @param {File} file 
 */
async function processFile(file) {
  const uploadSection = document.getElementById('upload-section');
  const sectionPicker = document.getElementById('section-picker');
  const dashboard = document.getElementById('dashboard');
  const emptyState = document.getElementById('empty-state');
  const headerActions = document.getElementById('header-actions');
  const fileInfo = document.getElementById('file-info');

  // Show processing state
  const uploadZone = document.getElementById('upload-zone');
  uploadZone.classList.add('upload-zone--processing');

  try {
    // Read file content
    const rawText = await readFileContent(file);
    currentRawText = rawText;

    // Step 1: Detect file type
    const { type, metadata } = detectFileType(rawText);

    if (type === 'bugreport') {
      // Bugreport flow: show section picker
      uploadSection.style.display = 'none';
      sectionPicker.style.display = 'block';
      dashboard.style.display = 'none';

      // Show header actions early
      headerActions.style.display = 'flex';
      fileInfo.style.display = 'flex';
      renderFileInfo(file, null, metadata);

      // Build section index (lightweight scan)
      const { sections, totalLines } = buildSectionIndex(rawText);
      currentSectionIndex = sections;

      // Render section picker
      renderSectionPicker(sections, metadata, (selectedSections) => {
        analyzeBugreportSections(file, rawText, selectedSections, metadata);
      });

    } else {
      // Plain logcat flow (original behavior)
      const parseResult = parseLogFile(rawText);
      const issues = detectIssues(parseResult.entries);
      const report = generateReport(file.name, parseResult, issues, { fileType: 'logcat' });
      currentReport = report;

      showDashboard(file, report, parseResult.entries);
    }

  } catch (err) {
    console.error('Processing error:', err);
    alert(`Error processing file: ${err.message}`);
    uploadZone.classList.remove('upload-zone--processing');
  }
}

/**
 * Analyze selected bugreport sections.
 */
async function analyzeBugreportSections(file, rawText, selectedSections, metadata) {
  const sectionPicker = document.getElementById('section-picker');

  // Show progress
  showParsingProgress(sectionPicker);

  // Use setTimeout to allow UI to update before heavy processing
  await new Promise(resolve => setTimeout(resolve, 50));

  try {
    // Extract content from selected sections
    const { sectionContents } = extractSectionContents(rawText, selectedSections, (current, total, name) => {
      updateParsingProgress(current, total, name);
    });

    // Small delay to show progress
    await new Promise(resolve => setTimeout(resolve, 100));

    // Parse extracted sections
    const parseResult = parseBugreportSections(sectionContents);

    // Detect issues
    const issues = detectIssues(parseResult.entries);

    // Generate report
    const sectionNames = selectedSections.map(s => s.name);
    const report = generateReport(file.name, parseResult, issues, {
      fileType: 'bugreport',
      metadata,
      sectionsParsed: sectionNames,
    });
    currentReport = report;

    // Hide section picker, show dashboard
    sectionPicker.style.display = 'none';
    showDashboard(file, report, parseResult.entries, true);

  } catch (err) {
    console.error('Analysis error:', err);
    alert(`Error analyzing sections: ${err.message}`);
    // Reset to section picker
    sectionPicker.style.display = 'block';
  }
}

/**
 * Show the dashboard with results.
 */
function showDashboard(file, report, entries, isBugreport = false) {
  const uploadSection = document.getElementById('upload-section');
  const dashboard = document.getElementById('dashboard');
  const emptyState = document.getElementById('empty-state');
  const headerActions = document.getElementById('header-actions');
  const fileInfo = document.getElementById('file-info');
  const debugAssistant = document.getElementById('debug-assistant');

  uploadSection.style.display = 'none';

  if (report.report.issues.length > 0) {
    dashboard.style.display = 'block';
    emptyState.style.display = 'none';
    renderDashboard(report.report);
    renderIssueList(report.report.issues, entries);
    renderSummary(report.report.summary);
  } else {
    dashboard.style.display = 'block';
    emptyState.style.display = 'flex';
    renderDashboard(report.report);
    renderSummary(report.report.summary);
    document.getElementById('issue-list').innerHTML = '';
    document.getElementById('issue-count-badge').textContent = '0';
    document.querySelector('.issue-list-section').style.display = 'none';
  }

  // Show debug assistant for bugreport files
  if (isBugreport && debugAssistant) {
    debugAssistant.style.display = 'block';
    renderDebugAssistant(report.report.issues);
  }

  // Show header actions and file info
  headerActions.style.display = 'flex';
  fileInfo.style.display = 'flex';
  renderFileInfo(file, report.report);
}

/**
 * Read file content as text.
 * @param {File} file 
 * @returns {Promise<string>}
 */
function readFileContent(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

/**
 * Render file info footer.
 */
function renderFileInfo(file, report, metadata) {
  document.getElementById('file-info-name').textContent = `📄 ${file.name}`;
  document.getElementById('file-info-size').textContent = `📦 ${formatFileSize(file.size)}`;
  
  if (report) {
    document.getElementById('file-info-time').textContent = `🕐 Analyzed at ${new Date().toLocaleTimeString()}`;
  } else if (metadata) {
    document.getElementById('file-info-time').textContent = metadata.dumpstate_time 
      ? `🕐 Bugreport: ${metadata.dumpstate_time}` 
      : `🕐 ${new Date().toLocaleTimeString()}`;
  }
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

/**
 * Reset to upload state.
 */
function resetToUpload() {
  currentReport = null;
  currentRawText = null;
  currentSectionIndex = null;

  document.getElementById('upload-section').style.display = 'flex';
  document.getElementById('section-picker').style.display = 'none';
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('empty-state').style.display = 'none';
  document.getElementById('header-actions').style.display = 'none';
  document.getElementById('file-info').style.display = 'none';
  document.getElementById('debug-assistant').style.display = 'none';
  document.getElementById('upload-zone').classList.remove('upload-zone--processing');
  document.querySelector('.issue-list-section').style.display = '';

  // Reset file input
  const fileInput = document.getElementById('file-input');
  fileInput.value = '';
}

// --- Initialize ---
document.addEventListener('DOMContentLoaded', () => {
  // Set up file upload
  initUploadZone(processFile);

  // Export buttons
  document.getElementById('btn-export-json').addEventListener('click', () => {
    if (currentReport) exportToJSON(currentReport);
  });

  document.getElementById('btn-export-md').addEventListener('click', () => {
    if (currentReport) exportToMarkdown(currentReport);
  });

  // New upload button
  document.getElementById('btn-new-upload').addEventListener('click', resetToUpload);
});
