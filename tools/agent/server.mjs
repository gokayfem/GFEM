// Production entry. The OMP session factory and turn limits are fixed here.
import { build } from '../../scripts/build-web.js'
import { startCompanion, closeOnSignals } from './companion.mjs'

const port = Number(process.env.GFEM_AGENT_PORT || 43127)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid GFEM_AGENT_PORT')
const externalKey = process.env.GFEM_MCP_TOKEN || ''
if (externalKey && !/^[a-zA-Z0-9_-]{32,128}$/.test(externalKey))
  throw Error('Use a random GFEM_MCP_TOKEN of 32–128 URL-safe characters.')
const companion = startCompanion({port, externalKey, html:build()})
closeOnSignals(companion)
console.log('Open this private URL in one window. Keep the fragment secret.\n'+companion.url)
console.log(externalKey ? 'MCP requires Allow MCP in the paired workbench title bar.' : 'MCP is off. Set GFEM_MCP_TOKEN before launch to enable pairing.')
