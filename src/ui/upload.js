/**
 * Upload Module — Handles drag-and-drop and click-to-browse file upload.
 */

/**
 * Initialize the upload zone with drag-and-drop and click handlers.
 * @param {function} onFileSelected - Callback that receives a File object
 */
export function initUploadZone(onFileSelected) {
  const uploadZone = document.getElementById('upload-zone');
  const fileInput = document.getElementById('file-input');

  // Click to browse
  uploadZone.addEventListener('click', () => {
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) onFileSelected(file);
  });

  // Drag and drop
  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.add('drag-over');
  });

  uploadZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');
  });

  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadZone.classList.remove('drag-over');

    const file = e.dataTransfer.files[0];
    if (file) {
      // Validate file type
      if (!isValidLogFile(file)) {
        alert('Unsupported file type. Please upload a .txt, .log, or plain text file.');
        return;
      }
      onFileSelected(file);
    }
  });
}

/**
 * Check if the uploaded file is a valid log file.
 */
function isValidLogFile(file) {
  const validExtensions = ['.txt', '.log', '.text'];
  const validTypes = ['text/plain', 'application/octet-stream', ''];
  
  const ext = '.' + file.name.split('.').pop().toLowerCase();
  return validExtensions.includes(ext) || validTypes.includes(file.type);
}
