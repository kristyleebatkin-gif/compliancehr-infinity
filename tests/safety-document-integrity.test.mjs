import test from 'node:test';
import assert from 'node:assert/strict';
import {secureDocumentUrl,validSafetyPdf} from '../src/lib/safetyDocumentIntegrity.js';
test('document links accept explicit HTTPS only, not arbitrary schemes or credentials',()=>{
  assert.equal(secureDocumentUrl('https://example.com/current.pdf'),'https://example.com/current.pdf');
  for(const bad of ['http://example.com/manual.pdf','javascript:alert(1)','data:text/html,example','https://name:pass@example.com','example.com','https://'])assert.equal(secureDocumentUrl(bad),null);
});
test('safety document uploads are bounded PDF selections, not a content-authenticity check',()=>{
  assert.equal(validSafetyPdf({name:'manual.pdf',size:3000,type:'application/pdf'}),true);
  assert.equal(validSafetyPdf({name:'manual.exe',size:3000,type:'application/pdf'}),false);
  assert.equal(validSafetyPdf({name:'manual.pdf',size:0,type:'application/pdf'}),false);
  assert.equal(validSafetyPdf({name:'manual.pdf',size:21*1024*1024,type:'application/pdf'}),false);
  assert.equal(validSafetyPdf({name:'manual.pdf',size:3000,type:'text/html'}),false);
});
