// BLACK TECH NET - admin dashboard enhancements.
// Upload form client-side validation + submit loading state.
(function () {
  'use strict';

  var form = document.getElementById('uploadForm');
  if (!form) return;

  var fileInput = form.querySelector('input[name="file"]');
  var submitBtn = form.querySelector('button[type="submit"]');

  var ALLOWED = ['.ovpn', '.conf', '.json', '.txt', '.yaml', '.yml', '.ini', '.xml', '.ehi'];

  if (fileInput) {
    fileInput.addEventListener('change', function () {
      var name = (fileInput.files[0] || {}).name || '';
      var ext = name.slice(name.lastIndexOf('.')).toLowerCase();
      var hint = document.getElementById('fileHint');
      if (name && !ALLOWED.includes(ext)) {
        fileInput.setCustomValidity('Format not allowed: ' + ext + '. Use ' + ALLOWED.join(', '));
      } else if (name && fileInput.files[0].size > 5 * 1024 * 1024) {
        fileInput.setCustomValidity('File too large (max 5 MB).');
      } else {
        fileInput.setCustomValidity('');
      }
    });
  }

  if (submitBtn) {
    form.addEventListener('submit', function () {
      if (form.checkValidity()) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading & scanning…';
      }
    });
  }
})();
