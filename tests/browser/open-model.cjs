'use strict'
module.exports=async function openModel(page,key,workspace='geometry'){
 await page.click('#examplesOpen')
 await page.selectOption('#sgWorkspace',workspace)
 await page.selectOption('#sgModel',key)
 await page.click('#sgOpen')
}
