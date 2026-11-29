module.exports = function readContextFile(fileName) {
  return require(__dirname + '/../../web/public/static/data/2016/' + fileName + '/context.json');
}
