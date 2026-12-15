function parseVersion(value) {
  if (typeof value !== 'string') throw new Error('版本号无效')
  const match = value.match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
  if (!match) throw new Error('版本号无效')
  const parts = match.slice(1).map(Number)
  if (parts.some(part => !Number.isSafeInteger(part))) throw new Error('版本号无效')
  return parts
}

function compareVersions(left, right) {
  const leftParts = parseVersion(left)
  const rightParts = parseVersion(right)
  for (let index = 0; index < leftParts.length; index++) {
    if (leftParts[index] !== rightParts[index]) return leftParts[index] > rightParts[index] ? 1 : -1
  }
  return 0
}

module.exports = { parseVersion, compareVersions }
