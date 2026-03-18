/**
 * Stream Reader — Chunked File Reading Utility
 * 
 * Reads File objects in chunks to avoid loading entire 100MB+ files into memory.
 * Handles line boundaries across chunk borders correctly.
 */

// Default chunk size: 1MB — good balance between performance and memory
const DEFAULT_CHUNK_SIZE = 1024 * 1024;

// How many lines to process before yielding to the UI via setTimeout
const YIELD_BATCH_SIZE = 5000;

/**
 * Read only the first N bytes of a file (for type detection).
 * @param {File} file 
 * @param {number} [byteLimit=4096] — how many bytes to read
 * @returns {Promise<string>} The header text
 */
export function readFileHeader(file, byteLimit = 4096) {
  return new Promise((resolve, reject) => {
    const blob = file.slice(0, Math.min(byteLimit, file.size));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file header'));
    reader.readAsText(blob);
  });
}

/**
 * Read a specific byte range from a file as text.
 * @param {File} file
 * @param {number} start — byte offset (inclusive)
 * @param {number} end — byte offset (exclusive)
 * @returns {Promise<string>}
 */
export function readFileSlice(file, start, end) {
  return new Promise((resolve, reject) => {
    const blob = file.slice(start, end);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read file slice'));
    reader.readAsText(blob);
  });
}

/**
 * Stream through a file line-by-line using chunked reading.
 * Calls onLines() in batches and yields to the event loop periodically 
 * so the UI stays responsive.
 *
 * @param {File} file
 * @param {object} callbacks
 * @param {function(string, number): void} callbacks.onLine — called for each line (text, 1-indexed lineNumber)
 * @param {function(number, number): void} [callbacks.onProgress] — (bytesRead, totalBytes)
 * @param {number} [chunkSize] — bytes per chunk
 * @returns {Promise<{ totalLines: number }>}
 */
export async function streamFileLines(file, callbacks, chunkSize = DEFAULT_CHUNK_SIZE) {
  const { onLine, onProgress } = callbacks;
  const totalBytes = file.size;

  let offset = 0;
  let lineNumber = 0;
  let leftover = ''; // Partial line left from previous chunk

  while (offset < totalBytes) {
    const end = Math.min(offset + chunkSize, totalBytes);
    const chunkText = await readChunk(file, offset, end);
    offset = end;

    // Prepend leftover from previous chunk
    const text = leftover + chunkText;
    leftover = '';

    // Split into lines
    const lines = text.split('\n');

    // The last element might be a partial line (unless we're at EOF)
    if (offset < totalBytes) {
      leftover = lines.pop(); // Save incomplete last line for next chunk
    }

    // Process lines in batches, yielding to UI between batches
    for (let i = 0; i < lines.length; i++) {
      lineNumber++;
      onLine(lines[i].replace(/\r$/, ''), lineNumber);

      // Yield to event loop periodically
      if (lineNumber % YIELD_BATCH_SIZE === 0) {
        await yieldToUI();
      }
    }

    // Report progress
    if (onProgress) {
      onProgress(offset, totalBytes);
    }
  }

  // Process any remaining leftover (last line without trailing newline)
  if (leftover.length > 0) {
    lineNumber++;
    onLine(leftover.replace(/\r$/, ''), lineNumber);
  }

  return { totalLines: lineNumber };
}

/**
 * Read a chunk of a file as text.
 * @param {File} file
 * @param {number} start
 * @param {number} end
 * @returns {Promise<string>}
 */
function readChunk(file, start, end) {
  return new Promise((resolve, reject) => {
    const blob = file.slice(start, end);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Failed to read chunk at offset ${start}`));
    reader.readAsText(blob);
  });
}

/**
 * Yield control to the event loop so the UI can update.
 * @returns {Promise<void>}
 */
function yieldToUI() {
  return new Promise(resolve => setTimeout(resolve, 0));
}
