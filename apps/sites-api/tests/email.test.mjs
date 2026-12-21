import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { localEnvironment } from '../../../scripts/local-sites-storage.mjs';
import { handleAPI } from '../index.mjs';
import { today, addDays } from '../store.mjs';
const root=resolve(import.meta.dirname,'../../..'),password='Fixture123';
function setup(){
 const env=localEnvironment(root,{memory:true}),sent=[];
 env.BREVO_API_KEY='fixture-not-real';env.BREVO_SENDER_EMAIL='sender@example.invalid';env.FITBRO_EMAIL_JOB_SECRET='fixture-secret';
 env.__TEST_EMAIL_FETCH=async(url,options)=>{
   assert.equal(url,'https://api.brevo.com/v3/smtp/email');assert.equal(options.headers['api-key'],env.BREVO_API_KEY);
   sent.push(JSON.parse(options.body));return Response.json({messageId:'fixture-'+sent.length},{status:201});
 };
 return {env,sent};
}
async function call(env,path,{method='GET',body,cookie='',headers={}}={}){
 const r=await handleAPI(new Request('https://workspace.test/api'+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...headers,...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);
 return {status:r.status,data:await r.json(),cookie:r.headers.get('Set-Cookie')?.split(';')[0]||''};
}
async function owner(env,label){
 const email=label+'@owner.invalid';
 assert.equal((await call(env,'/auth/register',{method:'POST',body:{name:'Owner',gymName:'Gym <'+label+'>',email,phone:'9876543210',password,confirmPassword:password}})).status,201);
 const login=await call(env,'/auth/login',{method:'POST',body:{identifier:email,password}});assert.equal(login.status,200);return {...login,email};
}
async function member(env,owner,label,phone='9888888888'){
 const r=await call(env,'/customers',{method:'POST',cookie:owner.cookie,body:{name:'Member <'+label+'>',email:label+'@member.invalid',phone,password}});
 assert.equal(r.status,200);
 const login=await call(env,'/customer/auth/login',{method:'POST',body:{identifier:r.data.customer.email,password}});assert.equal(login.status,200);
 return {...login,customer:r.data.customer};
}
const post=(env,path,cookie,body)=>call(env,path,{method:'POST',cookie,body});
const getHistory=(env,o)=>call(env,'/emails/history',{cookie:o.cookie});
test('welcome, paid receipts, duplicate protection and tenant-private history',async()=>{
 const {env,sent}=setup();try{
  const o=await owner(env,'a'),b=await owner(env,'b'),m=await member(env,o,'one');
  assert.equal(sent.length,1);assert.equal(sent[0].to[0].email,m.customer.email);
  assert.ok(sent[0].htmlContent.includes('Member &lt;one&gt;'));assert.ok(!sent[0].htmlContent.includes(password));
  const p=await post(env,'/payments',o.cookie,{customerId:m.customer.id,amount:1500,paymentMethod:'CASH',status:'PENDING'});
  assert.equal(p.status,200);assert.equal(sent.length,1);
  const path='/payments/'+p.data.payment.id;
  for(let i=0;i<2;i++)assert.equal((await call(env,path,{method:'PUT',cookie:o.cookie,body:{status:'PAID'}})).status,200);
  assert.equal(sent.length,2);assert.match(sent[1].attachment[0].name,/\.pdf$/);
  const pdf=Buffer.from(sent[1].attachment[0].content,'base64').toString('ascii');
  assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('1500.00'));assert.ok(pdf.includes(p.data.payment.id));assert.ok(pdf.endsWith('%%EOF\n'));
  const h=await getHistory(env,o);assert.equal(h.status,200);assert.equal(h.data.emails.length,2);assert.ok(h.data.emails.every(e=>e.status==='ACCEPTED'));
  assert.deepEqual((await getHistory(env,b)).data.emails,[]);
  assert.equal((await call(env,'/emails/history',{cookie:m.cookie})).status,403);
  assert.equal((await call(env,'/emails/history')).status,401);
 }finally{env.close();}
});
test('provider failure or missing credentials do not break saved member or payment records',async()=>{
 const {env,sent}=setup();try{
  const o=await owner(env,'a');delete env.BREVO_API_KEY;
  const a=await member(env,o,'one');assert.equal(sent.length,0);
  assert.equal((await getHistory(env,o)).data.emails[0].status,'SKIPPED');
  env.BREVO_API_KEY='fixture-not-real';env.__TEST_EMAIL_FETCH=async()=>Response.json({message:'not for public logs'},{status:429});
  assert.equal((await post(env,'/payments',o.cookie,{customerId:a.customer.id,amount:100,paymentMethod:'CASH',status:'PAID'})).status,200);
  const h=await getHistory(env,o);assert.ok(h.data.emails.some(e=>e.status==='FAILED'&&e.errorCode==='HTTP_429'));
  assert.ok(!JSON.stringify(h).includes('not for public logs'));
 }finally{env.close();}
});
test('reminder job is secret-protected and selects active latest membership only once',async()=>{
 const {env,sent}=setup();try{
  const o=await owner(env,'a'),m=await member(env,o,'one'),b=await owner(env,'b'),n=await member(env,b,'two','9777777777');
  const create=async (o,m,d)=>{
   const p=await post(env,'/plans',o.cookie,{name:'Test',durationValue:d,durationUnit:'Days',price:100});
   return post(env,'/memberships',o.cookie,{customerId:m.customer.id,planId:p.data.plan.id,startDate:today()});
  };
  await create(o,m,7);await create(o,m,30);await create(b,n,3);
  assert.equal((await post(env,'/internal/email-reminders','',{})).status,401);
  assert.equal((await post(env,'/emails/reminders',o.cookie,{})).data.result.selected,0);
  const headers={Authorization:'Bearer '+env.FITBRO_EMAIL_JOB_SECRET};
  const first=await call(env,'/internal/email-reminders',{method:'POST',body:{},headers});
  assert.equal(first.status,200);assert.equal(first.data.result.accepted,1);assert.equal(sent.at(-1).to[0].email,n.customer.email);
  assert.equal((await call(env,'/internal/email-reminders',{method:'POST',body:{},headers})).data.result.selected,0);
 }finally{env.close();}
});
test('password reset response is generic, token is hashed, one-use and revokes only matching sessions',async()=>{
 const {env,sent}=setup();try{
  const o=await owner(env,'a'),m=await member(env,o,'one');
  const missing=await post(env,'/auth/forgot-password','',{email:'missing@member.invalid',role:'customer'});
  const found=await post(env,'/auth/forgot-password','',{email:m.customer.email,role:'customer'});
  assert.deepEqual(missing.data,found.data);assert.equal(sent.length,2);
  const token=sent.at(-1).htmlContent.match(/#token=([a-f0-9]{64})/)[1];
  const row=await env.DB.prepare('SELECT * FROM gym_password_reset_tokens').first();
  assert.notEqual(row.token_hash,token);assert.equal(row.token_hash.length,64);
  assert.ok(!JSON.stringify((await getHistory(env,o)).data).includes(token));
  const body={resetToken:token,password:'Newpass123',confirmPassword:'Newpass123'};
  assert.equal((await post(env,'/auth/reset-password','',body)).status,200);
  assert.equal((await post(env,'/auth/reset-password','',body)).status,400);
  assert.equal((await call(env,'/sites/session',{cookie:m.cookie})).status,401);
  assert.equal((await call(env,'/sites/session',{cookie:o.cookie})).status,200);
  assert.equal((await post(env,'/customer/auth/login','',{identifier:m.customer.email,password:'Newpass123'})).status,200);
 }finally{env.close();}
});
test('expired reset link and changed credentials cannot reset a password',async()=>{
 const {env,sent}=setup();try{
  const o=await owner(env,'a');
  const request=()=>post(env,'/auth/forgot-password','',{email:o.email,role:'owner'});
  await request();let token=sent.at(-1).htmlContent.match(/#token=([a-f0-9]{64})/)[1];
  await env.DB.prepare('UPDATE gym_password_reset_tokens SET expires_at=0').run();
  const reset=()=>post(env,'/auth/reset-password','',{resetToken:token,password:'Newpass123',confirmPassword:'Newpass123'});
  assert.equal((await reset()).status,400);await request();token=sent.at(-1).htmlContent.match(/#token=([a-f0-9]{64})/)[1];
  assert.equal((await call(env,'/auth/email',{method:'PATCH',cookie:o.cookie,body:{newEmail:'changed@owner.invalid'}})).status,200);
  assert.equal((await reset()).status,400);
 }finally{env.close();}
});
