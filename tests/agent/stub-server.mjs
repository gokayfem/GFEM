// Child process for the shutdown test.
import {startCompanion,closeOnSignals} from '../../tools/agent/companion.mjs'
import {stubFactory} from './stub-session.mjs'
const companion=startCompanion({port:0,html:'',createAssistant:stubFactory().createAssistant})
closeOnSignals(companion)
console.log(companion.url)
