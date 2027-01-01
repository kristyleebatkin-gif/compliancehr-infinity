import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {officialRegulatorUrl} from '../src/lib/officialRegulatorUrl.js';
test('regulator links allow HTTPS verified-host syntax and withhold untrusted destinations',()=>{
 for(const value of ['https://www.ndis.gov.au/news','https://ndiscommission.gov.au/news','https://www.agedcarequality.gov.au/a','https://health.gov.au/a'])assert.ok(officialRegulatorUrl(value));
 for(const value of [null,'','http://ndis.gov.au','https://ndis.gov.au.evil.invalid','https://evil-ndis.gov.au.invalid','https://ndis.gov.au@evil.invalid','https://user@ndis.gov.au','https://ndis.gov.au:444/a','javascript:alert(1)','//ndis.gov.au','https://ndis.gov.au.','https://ndis.gov.au/a\n','https://ndis.gov.au\\@evil.invalid'])assert.equal(officialRegulatorUrl(value),null,String(value));
});
test('manual browser updates reload stored library only, never invoke model or write shared records',()=>{
 const source=f=>readFileSync(new URL(f,import.meta.url),'utf8');
 const page=source('../src/pages/NdisUpdates.jsx');
 assert.doesNotMatch(page,/ndisNewsFetch|ndisNewsSync|NdisUpdate\.upsert/);
 assert.match(page,/Stored update library reloaded/);
 assert.equal((page.match(/!loadError&&<NdisUpdateList/g)||[]).length,2);
 assert.match(page,/key=\{scope\.key\}/);
 assert.match(page,/sameClientScope\(scope,getClientTenantContext\(\)\)/);
 const list=source('../src/components/ndis/NdisUpdateList.jsx'),today=source('../src/components/today/NdisUpdatesPanel.jsx'),screen=source('../src/components/safe/SilverScreenSplit.jsx');
 for(const s of [list,today]){assert.match(s,/officialRegulatorUrl/);assert.match(s,/not independently verified/);}
 assert.doesNotMatch(today,/href=\{update\.url\}|>Live</);
 assert.doesNotMatch(screen,/FALLBACK_NDIS_UPDATES|27°C · Sunny/);
});
