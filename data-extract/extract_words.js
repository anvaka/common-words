#!/usr/bin/env node
/**
 * Extracts the most common words (with their contexts) for a language from the
 * table of aggregated lines (see sql/get_all_top_lines.sql), and saves them as
 *
 * [{
 *   word: 'this',
 *   context: [['line of text', <NUMBER_OF_TIMES_SEEN_THIS_LINE>], ...],
 *   useCount: <NUMBER_OF_TIMES_SEEN_THIS_WORD>
 * }, ...]
 *
 * Usage:
 *
 *   ./extract_words.js js          # one language from languages.js
 *   ./extract_words.js js go rs    # several languages
 *   ./extract_words.js all         # every language from languages.js
 *   ./extract_words.js zig=zig,zon # a language that is not in languages.js
 *
 * Environment variables:
 *
 *   LINES_TABLE - table with aggregated lines (project.dataset.table)
 *   YEAR        - the year of the data. With it the words go where the website reads
 *                 them: web/public/static/data/<YEAR>/<language>/context.json
 *   OUT_DIR     - without YEAR: a folder for <language>_words.json (default: ./out)
 *
 * The website lays the words out itself, in the browser: this file is all it needs.
 */
var fs = require('fs');
var path = require('path');
var execFile = require('child_process').execFile;
var ignore = require('./ignore/index.js');
var languages = require('./languages.js');

var linesTable = process.env.LINES_TABLE || 'yasivcom.github_watch.all_lines_aggregated';
var year = process.env.YEAR;
var outDir = year ?
  path.join(__dirname, '..', 'web', 'public', 'static', 'data', year) :
  process.env.OUT_DIR || path.join(__dirname, 'out');
var topWords = 1000;
var topLines = 10;
// Lines are clustered by extension, so one language reads a small part of the
// table. This limit protects from an accidental scan of something large.
var maximumBytesBilled = 30 * 1000 * 1000 * 1000;
// How many languages are queried at the same time
var concurrency = 4;

var query = fs.readFileSync(path.join(__dirname, 'sql', 'extract_words.sql'), 'utf8')
  .replace(/\$\{LINES_TABLE\}/g, linesTable);

var requested = getRequestedLanguages(process.argv.slice(2));
if (requested.length === 0) {
  console.error('Which language? Pass its id from languages.js, `all`, or id=ext1,ext2');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
runAll(requested).then(function(failed) {
  if (failed.length > 0) {
    console.error('Failed: ' + failed.join(', '));
    process.exit(1);
  }
});

function getRequestedLanguages(args) {
  if (args.indexOf('all') >= 0) return languages;

  return args.map(function(arg) {
    var parts = arg.split('=');
    if (parts.length === 2) {
      return { id: parts[0], extensions: parts[1].split(',') };
    }
    var language = languages.find(function(l) { return l.id === arg; });
    if (!language) throw new Error('Unknown language: ' + arg);
    return language;
  });
}

function runAll(queue) {
  var pending = queue.slice();
  var failed = [];
  var workers = [];
  for (var i = 0; i < concurrency; ++i) workers.push(next());

  return Promise.all(workers).then(function() { return failed; });

  function next() {
    var language = pending.shift();
    if (!language) return Promise.resolve();

    return extractLanguage(language).catch(function(err) {
      console.error(language.id + ': ' + err.message);
      failed.push(language.id);
    }).then(next);
  }
}

function extractLanguage(language) {
  console.log(language.id + ': collecting words for extensions ' + language.extensions.join(', '));

  var args = [
    'query',
    '--use_legacy_sql=false',
    '--format=json',
    '--max_rows=' + topWords,
    '--maximum_bytes_billed=' + maximumBytesBilled,
    '--parameter=extensions:ARRAY<STRING>:' + JSON.stringify(language.extensions),
    '--parameter=ignore_symbols:STRING:' + ignore.symbols,
    '--parameter=ignore_words:STRING:' + ignore.words,
    '--parameter=top_words:INT64:' + topWords,
    '--parameter=top_lines:INT64:' + topLines,
  ];

  // The query goes through stdin: it starts with `--`, which `bq` would
  // otherwise read as a command line flag.
  return run('bq', args, query).then(function(stdout) {
    var words = JSON.parse(stdout).map(toWord);
    if (words.length === 0) throw new Error('no words found');

    var fileName = year ?
      path.join(outDir, language.id, 'context.json') :
      path.join(outDir, language.id + '_words.json');
    fs.mkdirSync(path.dirname(fileName), { recursive: true });
    fs.writeFileSync(fileName, JSON.stringify(words), 'utf8');
    console.log(language.id + ': saved ' + words.length + ' words to ' + fileName);
  });
}

function toWord(row) {
  return {
    word: row.word,
    context: row.context.map(function(c) {
      return [c.line, Number.parseInt(c.num_lines, 10)];
    }),
    useCount: Number.parseInt(row.num_words, 10)
  };
}

function run(command, args, input) {
  return new Promise(function(resolve, reject) {
    var child = execFile(command, args, { maxBuffer: 256 * 1024 * 1024 }, function(err, stdout, stderr) {
      if (err) {
        reject(new Error((stdout + '\n' + stderr).trim() || err.message));
      } else {
        resolve(stdout);
      }
    });
    child.stdin.end(input);
  });
}
