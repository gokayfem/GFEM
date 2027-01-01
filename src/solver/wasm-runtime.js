'use strict'

// Node only. Browser workers receive the same bytes from the standalone page.
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const createSolver = require('./bridge')

module.exports = () => createSolver(readFileSync(join(__dirname, '../../native/gfem.wasm')))
