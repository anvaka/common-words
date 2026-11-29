/**
 * Languages that we extract words for. `id` is the name of the folder in
 * web/public/static/data, `extensions` are case sensitive file extensions.
 */
module.exports = [
  { id: 'js', extensions: ['js'] },
  { id: 'jsx', extensions: ['jsx'] },
  { id: 'css', extensions: ['css'] },
  { id: 'html', extensions: ['html'] },
  { id: 'java', extensions: ['java'] },
  { id: 'py', extensions: ['py'] },
  { id: 'lua', extensions: ['lua'] },
  { id: 'php', extensions: ['php'] },
  { id: 'rb', extensions: ['rb'] },
  { id: 'cpp', extensions: ['C', 'cc', 'cpp', 'CPP', 'c++', 'cp', 'cxx', 'h'] },
  // .pl is shared with Prolog, so Perl is represented by its modules only
  { id: 'pl', extensions: ['pm'] },
  { id: 'cs', extensions: ['cs'] },
  { id: 'scala', extensions: ['scala'] },
  { id: 'go', extensions: ['go'] },
  { id: 'sql', extensions: ['sql'] },
  { id: 'rs', extensions: ['rs'] },
  { id: 'lisp', extensions: ['lisp', 'lsp'] },
  { id: 'clj', extensions: ['clj', 'cljs'] },
  { id: 'kt', extensions: ['kt', 'ktm', 'kts'] },
  { id: 'cmake', extensions: ['cmake'] },
  { id: 'swift', extensions: ['swift'] },
  { id: 'hs', extensions: ['hs', 'hsc'] },
  { id: 'ex', extensions: ['ex', 'exs'] },
  { id: 'objc', extensions: ['m', 'mm'] },
  { id: 'fs', extensions: ['fs', 'fsi'] },
  { id: 'elm', extensions: ['elm'] },
  { id: 'purs', extensions: ['purs'] },
  { id: 'pas', extensions: ['pas'] },
  { id: 'r', extensions: ['R'] },
  { id: 'erl', extensions: ['erl'] },
  { id: 'vim', extensions: ['vim'] },
  { id: 'groovy', extensions: ['groovy'] },
];
