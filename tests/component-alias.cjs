// Only loaded in the component test worker, matching TypeScript's existing @/* alias.
const Module = require('node:module')
const { resolve } = require('node:path')
const original = Module._resolveFilename
Module._resolveFilename = function (request, ...args) {
  return original.call(this, request.startsWith('@/') ? resolve(__dirname, '../.test-build', request.slice(2)) : request, ...args)
}
