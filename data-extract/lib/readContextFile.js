var path = require('path');

module.exports = function readContextFile(fileName) {
  var baseDir = path.join(__dirname, '/../../web/public/static/data/2016');
  var safeName = path.basename(fileName);
  var fullPath = path.join(baseDir, safeName, 'context.json');
  if (fullPath.indexOf(baseDir + path.sep) !== 0) {
    throw new Error('Invalid fileName');
  }
  return require(fullPath);
}
