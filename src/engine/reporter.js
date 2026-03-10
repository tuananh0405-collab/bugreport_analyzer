/**
 * Report Generator — Layer 3 Tool
 * 
 * Takes parsed entries and detected issues, produces the full Output Schema
 * per gemini.md specification. Supports both logcat and bugreport file types.
 */

/**
 * Generate a complete triage report.
 * @param {string} fileName - Original uploaded file name
 * @param {{ entries: object[], totalLines: number, parsedLines: number, unparsedLines: number, sectionResults?: object[] }} parseResult
 * @param {object[]} issues - Detected issues from detector.js
 * @param {object} [options] - Additional options
 * @param {string} [options.fileType] - 'logcat' or 'bugreport'
 * @param {object} [options.metadata] - Bugreport header metadata
 * @param {string[]} [options.sectionsParsed] - List of section names parsed
 * @returns {object} Full report matching Output Schema
 */
export function generateReport(fileName, parseResult, issues, options = {}) {
  const { totalLines, parsedLines, unparsedLines, sectionResults } = parseResult;
  const parseRate = totalLines > 0 ? parsedLines / totalLines : 0;

  // Aggregate by severity
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  issues.forEach((issue) => {
    if (bySeverity[issue.severity] !== undefined) {
      bySeverity[issue.severity]++;
    }
  });

  // Aggregate by category
  const byCategory = {};
  issues.forEach((issue) => {
    byCategory[issue.category] = (byCategory[issue.category] || 0) + 1;
  });

  // Generate narrative summary
  const narrative = generateNarrative(issues, bySeverity, byCategory);

  return {
    report: {
      fileName,
      uploadedAt: new Date().toISOString(),
      fileType: options.fileType || 'logcat',
      metadata: options.metadata || {},
      totalLines,
      parsedLines,
      unparsedLines,
      parseRate: Math.round(parseRate * 1000) / 1000,
      sectionsParsed: options.sectionsParsed || [],
      sectionResults: sectionResults || [],
      issues,
      summary: {
        totalIssues: issues.length,
        bySeverity,
        byCategory,
        narrative,
      },
    },
  };
}

/**
 * Generate a deterministic narrative summary from the issues.
 */
function generateNarrative(issues, bySeverity, byCategory) {
  if (issues.length === 0) {
    return 'No high-confidence issues found. The log appears clean or contains only informational messages.';
  }

  const parts = [];

  // Lead with critical/high-severity findings
  if (bySeverity.critical > 0) {
    const criticalIssues = issues.filter((i) => i.severity === 'critical');
    const criticalSummary = criticalIssues
      .map((i) => `${i.title} (${i.category})`)
      .join(', ');
    parts.push(
      `${bySeverity.critical} critical issue${bySeverity.critical > 1 ? 's' : ''} detected: ${criticalSummary}.`
    );
  }

  if (bySeverity.high > 0) {
    parts.push(
      `${bySeverity.high} high-severity issue${bySeverity.high > 1 ? 's' : ''} found.`
    );
  }

  // Summarize lower severity
  const lowerCount = bySeverity.medium + bySeverity.low;
  if (lowerCount > 0) {
    const categories = Object.entries(byCategory)
      .filter(([cat]) => {
        const catIssues = issues.filter(
          (i) => i.category === cat && (i.severity === 'medium' || i.severity === 'low')
        );
        return catIssues.length > 0;
      })
      .map(([cat]) => formatCategoryName(cat));

    if (categories.length > 0) {
      parts.push(
        `${lowerCount} lower-severity issue${lowerCount > 1 ? 's' : ''} including ${categories.join(', ')}.`
      );
    }
  }

  return parts.join(' ');
}

/**
 * Format a category slug into a readable name.
 */
function formatCategoryName(category) {
  const names = {
    crash: 'crash',
    anr: 'ANR',
    permission: 'permission denial',
    binder: 'binder failure',
    audio_focus: 'audio focus conflict',
    service: 'service issue',
    system: 'system event',
    uncategorized: 'uncategorized warning',
  };
  return names[category] || category;
}
