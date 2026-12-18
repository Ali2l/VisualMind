/** Download the exact embedded document. @param {string} [subject] */
export function downloadDocument(subject = 'document') {
  const text = document.getElementById('vx-doc').textContent;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.download = subject + '.vx.json';
  link.href = url;
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}
