import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchdog } from '../cloudflare/watchdog.mjs';
import { chicagoClock, matchingReceipt } from '../tools/publication-receipt.mjs';

const now = new Date('2026-12-17T16:45:00Z');
const date = '2026-12-17';
const entry = {date,post:3,status:'published',mediaId:'123',permalink:'https://www.instagram.com/p/example/',manifestSha256:'a'.repeat(64)};
function fixture(day, options = {}) {
  const state = {schemaVersion:1,username:'asinterpreted',accountId:'17841474574518634',days:day ? {[date]:day} : {},...options.state};
  const objects = new Map([['asinterpreted/state.json',state]]);
  if (options.receipt) objects.set('asinterpreted/archive/post-003/publication.json',options.receipt);
  const calls=[];
  const env={WATCHDOG_ENABLED:'true',GITHUB_TOKEN:'test',ARCHIVE:{
    async get(key){return objects.has(key)?{json:async()=>objects.get(key)}:null},
    async put(key,value){if(objects.has(key))return null;objects.set(key,value);return {}}
  }};
  const fetcher=async(url,req)=>{
    calls.push({url,req});
    if(url.includes('/variables/'))return Response.json({value:options.disabled?'false':'true'});
    if(url.includes('/contents/'))return Response.json({encoding:'base64',content:Buffer.from(JSON.stringify({schemaVersion:1,whenEmpty:'pause',entries:options.empty?[]:[{key:'next',instruction:'next'}]})).toString('base64')});
    if(url.includes('/issues?'))return Response.json([]);
    if(url.endsWith('/issues'))return Response.json({number:1},{status:201});
    if(url.includes('/runs?'))return Response.json({workflow_runs:options.runs||[]});
    return new Response(null,{status:204});
  };
  return {env,fetcher,calls};
}
test('Chicago window works in winter and summer',()=>{
  assert.equal(chicagoClock(now).minute,645);
  assert.equal(chicagoClock(new Date('2026-07-01T15:45:00Z')).minute,645);
});
test('verified receipt prevents all dispatches',async()=>{
  const {env,fetcher,calls}=fixture(entry,{receipt:{...entry,schemaVersion:1}});
  assert.equal((await watchdog(env,now,fetcher)).status,'verified');
  assert.equal(calls.length,0);
  assert.equal(matchingReceipt(entry,{...entry,schemaVersion:1,mediaId:'456'},date),false);
});
test('missing receipt stops rather than republishing',async()=>{
  const {env,fetcher,calls}=fixture(entry);
  await assert.rejects(watchdog(env,now,fetcher),/matching receipt/);
  assert.equal(calls.length,0);
});
test('retry is bounded per slot and uses main publish mode',async()=>{
  const {env,fetcher,calls}=fixture();
  assert.equal((await watchdog(env,now,fetcher)).status,'recovery-requested');
  assert.equal((await watchdog(env,now,fetcher)).status,'already-requested');
  const dispatch=calls.filter(c=>c.req.method==='POST');
  assert.equal(dispatch.length,1);
  assert.deepEqual(JSON.parse(dispatch[0].req.body),{ref:'main',inputs:{mode:'publish'}});
});
test('uncertain publication requests reconciliation only',async()=>{
  const {env,fetcher,calls}=fixture({...entry,status:'uncertain'});
  assert.equal((await watchdog(env,now,fetcher)).mode,'reconcile');
  assert.equal(JSON.parse(calls.at(-1).req.body).inputs.mode,'reconcile');
});
test('disabled switch, active lease and workflow, and early time prevent retry',async()=>{
  for(const [opts,status] of [[{disabled:true},'publishing-disabled'],[{runs:[{status:'queued'}]},'workflow-active'],[{state:{lease:{expiresAt:'2026-12-17T17:00:00Z'}}},'lease-active']]){
    const {env,fetcher,calls}=fixture(null,opts);
    assert.equal((await watchdog(env,now,fetcher)).status,status);
    assert.ok(!calls.some(c=>c.req.method==='POST'));
  }
  const {env,fetcher,calls}=fixture();
  assert.equal((await watchdog(env,new Date('2026-12-17T16:00:00Z'),fetcher)).status,'outside-window');
  assert.equal(calls.length,0);
});

test('empty queue does not dispatch a publishing run',async()=>{
  const {env,fetcher,calls}=fixture(null,{empty:true});
  assert.equal((await watchdog(env,now,fetcher)).status,'queue-empty');
  assert.ok(!calls.some(c=>c.req.method==='POST'));
});
test('after 11 Central missing publication alerts once even with an active run',async()=>{
  const {env,fetcher,calls}=fixture(null,{runs:[{status:'in_progress'}]});
  const overdue=new Date('2026-12-17T17:00:00Z');
  assert.equal((await watchdog(env,overdue,fetcher)).status,'workflow-active');
  assert.equal((await watchdog(env,overdue,fetcher)).status,'workflow-active');
  assert.equal(calls.filter(c=>c.url.endsWith('/issues')&&c.req.method==='POST').length,1);
  assert.ok(!calls.some(c=>c.url.endsWith('/dispatches')));
});
