'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const page = {workspace:'geometry', subpage:null}
const staged = []
const pending = {ok:true, status:'pending'}
const sandbox = {
  GFEMAgentProject: {read:() => null},
  GFEMAgentWorkspaces: {current:() => page},
  GFEMGeometryStudio: {
    version:7,
    stage(recipe, version) {
      staged.push({recipe, version})
      return pending
    }
  }
}
const file = require.resolve('../../web/ui/assistant-actions')
vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, {filename:file})
const actions = sandbox.GFEMAgentActions.create()
const recipe = {kind:'sphere', radius:25, segments:48}
const review = {source:'omp', mode:'review', context:actions.context()}
const stage = who => actions.call('stage_geometry', {recipe}, who)

function denied(overrides, code = 'READ_ONLY') {
  const result = stage({...review, ...overrides})
  assert.equal(result.ok, false)
  assert.equal(result.code, code)
  assert.equal(staged.length, 0)
}

denied({source:'local'})
denied({source:'mcp'})
denied({mode:'ask'})
denied({context:undefined})
denied({context:{...review.context, workspace:'project'}})
denied({context:{...review.context, project:{document:'closed'}}}, 'STALE_TARGET')

// A subpage opened after the turn started must still block staging.
page.subpage = 'Help'
denied({})
page.subpage = null

assert.equal(stage(review), pending)
assert.deepEqual(staged, [{recipe, version:7}])
// The studio checks freshness against the version captured at turn start.
sandbox.GFEMGeometryStudio.version++
stage(review)
assert.equal(staged[1].version, 7)
console.log('Geometry permissions passed')
