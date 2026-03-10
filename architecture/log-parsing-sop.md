# SOP: Log Parsing

## Purpose
Parse raw logcat text into structured entries that downstream modules can analyze.

## Supported Format
Android `logcat -v threadtime` (the default and most common format):
```
MM-DD HH:MM:SS.mmm  PID  TID PRIORITY TAG: MESSAGE
```

### Regex Pattern
```
^(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d{3})\s+(\d+)\s+(\d+)\s+([VDIWEFS])\s+(.+?):\s+(.*)$
```

### Fields Extracted
| Field | Type | Source |
|---|---|---|
| `lineNumber` | integer | Position in file (1-indexed) |
| `timestamp` | string | Group 1 |
| `pid` | integer | Group 2 |
| `tid` | integer | Group 3 |
| `priority` | string | Group 4 (V/D/I/W/E/F/S) |
| `tag` | string | Group 5 |
| `message` | string | Group 6 |
| `raw` | string | Original line text |

## Edge Cases

| Case | Behavior |
|---|---|
| Blank line | Skip, do not count as parsed |
| Line doesn't match regex | Return entry with `tag: "unknown"`, `priority: "?"`, full line as `message` |
| Very long line (>10KB) | Truncate to 10KB, flag with `[TRUNCATED]` |
| Non-ASCII characters | Preserved as-is |
| Windows line endings (`\r\n`) | Normalized to `\n` during split |

## Continuation Lines
Lines that start with whitespace (e.g. stack traces) are **not** standalone entries.
They are parsed as regular entries. The **detector** is responsible for grouping them with their parent issue.

## Output
Array of parsed entries, one per non-blank line. Order preserved.
