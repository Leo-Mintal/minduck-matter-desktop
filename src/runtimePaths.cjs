const path = require('node:path')

function developmentUserDataPath(appDataDirectory, override) {
  return override || path.join(appDataDirectory, 'minduck-pilot-desktop-dev')
}

module.exports = {
  developmentUserDataPath,
}
