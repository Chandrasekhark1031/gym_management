import { ApiError, accountForEmail, digest, emailInput, hashPassword, throttle } from './auth.mjs';
import { today, addDays } from './store.mjs';

const SITE = 'https://fitbro-gym-management.chandra2001ks.chatgpt.site';
const FROM_NAME = 'FitBro';
const apiURL = 'https://api.brevo.com/v3/smtp/email';
const genericReset = 'If this email is registered, a reset link will be sent. Check your inbox and spam folder.';
const safeHTML = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emailConfigured = env => Boolean(env.BREVO_API_KEY && typeof env.BREVO_SENDER_EMAIL === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.BREVO_SENDER_EMAIL));
const html = (heading, body, button, link) => `<!doctype html><html><body style="background:#f5f8f5;margin:0;font-family:Arial,sans-serif;color:#18352d"><div style="max-width:560px;margin:24px auto;background:#fff;border:1px solid #dce6dd;border-radius:16px;overflow:hidden"><div style="background:#064e3b;padding:22px;text-align:center"><img src="${SITE}/fitbro-brand.png" alt="" width="64" height="64" style="border-radius:9px;background:white;vertical-align:middle"><strong style="font-size:25px;color:white;margin-left:10px">FitBro</strong></div><div style="padding:28px"><h1 style="font-size:23px">${safeHTML(heading)}</h1>${body}${button&&link?`<p style="margin-top:24px"><a href="${safeHTML(link)}" style="display:inline-block;background:#064e3b;color:#fff;border-radius:8px;padding:13px 22px;text-decoration:none">${safeHTML(button)}</a></p>`:''}</div><div style="padding:15px;text-align:center;font-size:13px;color:#607569;border-top:1px solid #e0e8df">Powered by FitBro · Gym Management</div></div></body></html>`;
const loginURL = role => SITE + (role==='customer'?'/customer/login':'/login');
const paragraph = value => '<p style="line-height:1.6">'+safeHTML(value)+'</p>';
const changes = r => Number(r?.meta?.changes || 0);
const fetchEmail = (env, ...args) => env.__LOCAL_PREVIEW && typeof env.__TEST_EMAIL_FETCH==='function' ? env.__TEST_EMAIL_FETCH(...args) : fetch(...args);

// Insert the event before sending. The unique event ID prevents duplicate sends,
// including concurrent reminder runs and repeated payment confirmation.
export async function sendLogged(env,{id,ownerId,recipient,type,subject,content,attachment,customerId=null}) {
  const DB=env.DB;
  let valid;
  try { valid=emailInput(recipient); } catch { return 'SKIPPED'; }
  const initial=emailConfigured(env)?'PROCESSING':'SKIPPED';
  const claim=await DB.prepare('INSERT OR IGNORE INTO gym_email_events (owner_id,id,customer_id,recipient,type,subject,status,created_at) VALUES (?,?,?,?,?,?,?,?)').bind(ownerId,id,customerId,valid,type,subject,initial,new Date().toISOString()).run();
  if(!changes(claim)) return 'DUPLICATE';
  if(initial==='SKIPPED')return initial;
  let status='FAILED',providerId=null,errorCode=null;
  try {
    const r=await fetchEmail(env,apiURL,{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({sender:{name:FROM_NAME,email:env.BREVO_SENDER_EMAIL},to:[{email:valid}],subject,htmlContent:content,...(attachment?{attachment:[attachment]}:{})}),signal:AbortSignal.timeout(6500)});
    if(r.ok){const data=await r.json();if(typeof data.messageId==='string'&&data.messageId.length<=300){providerId=data.messageId;status='ACCEPTED';}else errorCode='INVALID_RESPONSE';}
    else errorCode='HTTP_'+r.status;
  } catch { errorCode='NETWORK_OR_TIMEOUT'; }
  // Never store HTML, key, raw provider errors, or password-reset link.
  await DB.prepare('UPDATE gym_email_events SET status=?,provider_id=?,error_code=? WHERE owner_id=? AND id=?').bind(status,providerId,errorCode,ownerId,id).run();
  return status;
}
export async function welcomeEmail(env,ownerId,owner,c){
  return sendLogged(env,{id:'welcome:'+c.id,ownerId,customerId:c.id,recipient:c.email,type:'WELCOME',subject:'Welcome to your gym on FitBro',content:html('Welcome to '+owner.gymName,paragraph('Hi '+c.name+', your gym account is ready.')+paragraph('Log in with the email and password your gym owner provided. You can view memberships and payments from your account.'),'Open FitBro',loginURL('customer'))});
}

// A small, dependency-free, single-page PDF. The authoritative amounts and
// references use printable ASCII; Unicode names remain intact in the HTML mail.
const pdfEscape=value=>String(value??'').normalize('NFKD').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,'\\$&').slice(0,240);
export function receiptPDF(p){
  const lines=['FITBRO - Payment receipt','Payment reference: '+p.id,'Date: '+p.paymentDate,'Amount paid: INR '+Number(p.amount).toFixed(2),'Method: '+p.paymentMethod,'Status: PAID','This receipt confirms the payment recorded by your gym.'];
  const stream='BT /F1 18 Tf 48 780 Td ('+pdfEscape(lines[0])+') Tj /F1 12 Tf '+lines.slice(1).map((x,i)=>'0 -30 Td ('+pdfEscape(x)+') Tj').join(' ')+' ET\n';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
  let pdf='%PDF-1.4\n',offsets=[0];
  for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
  const xref=pdf.length;
  pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return btoa(pdf);
}
export async function paymentEmail(env,ownerId,owner,c,p){
  if(p.status!=='PAID')return 'SKIPPED';
  return sendLogged(env,{id:'receipt:'+p.id,ownerId,customerId:c.id,recipient:c.email,type:'PAYMENT_RECEIPT',subject:'FitBro payment receipt',content:html('Payment received',paragraph('Hi '+c.name+', your payment to '+owner.gymName+' has been confirmed.')+paragraph('Amount: INR '+Number(p.amount).toFixed(2))+paragraph('Date: '+p.paymentDate+' · '+p.paymentMethod)+paragraph('Reference: '+p.id)+paragraph('Your receipt is attached as a PDF.'),'View payment history',SITE+'/customer/payments'),attachment:{name:'FitBro-receipt-'+p.id+'.pdf',content:receiptPDF(p)}});
}
export async function reminderEmail(env,ownerId,owner,c,m,days){
  const eventId='expiry:'+m.id+':'+m.endDate+':'+days;
  return sendLogged(env,{id:eventId,ownerId,customerId:c.id,recipient:c.email,type:'EXPIRY_REMINDER',subject:'Gym membership expires in '+days+' day'+(days===1?'':'s'),content:html('Membership renewal reminder',paragraph('Hi '+c.name+', your membership at '+owner.gymName+' expires on '+m.endDate+'.')+paragraph('Please contact your gym to renew your membership.'),'View membership',SITE+'/customer/membership')});
}

// Bounded scan of current memberships. A future unattended caller invokes this
// authenticated endpoint; no browser session or open app is needed.
export async function runDueReminders(env,ownerId=null){
  if(!emailConfigured(env))throw new ApiError('Email service is not configured.',503);
  const date=today(),dates=[7,3,1].map(n=>addDays(date,n));
  const rows=await env.DB.prepare(`WITH ranked AS (
    SELECT owner_id,id,payload,ROW_NUMBER() OVER (PARTITION BY owner_id,json_extract(payload,'$.customerId') ORDER BY json_extract(payload,'$.endDate') DESC,id DESC) AS rn
    FROM gym_workspace_records WHERE kind='membership' AND COALESCE(json_extract(payload,'$.cancelled'),0)=0 AND (? IS NULL OR owner_id=?)
  ) SELECT r.owner_id,r.payload AS membership,c.payload AS customer,o.payload AS owner
    FROM ranked r JOIN gym_workspace_records c ON c.owner_id=r.owner_id AND c.id=json_extract(r.payload,'$.customerId') AND c.kind='customer'
    JOIN gym_workspace_records o ON o.owner_id=r.owner_id AND o.id='owner' AND o.kind='owner'
    WHERE r.rn=1 AND json_extract(c.payload,'$.accountStatus')='ACTIVE' AND json_extract(r.payload,'$.startDate')<=?
    AND json_extract(r.payload,'$.endDate') IN (?,?,?)
    AND NOT EXISTS (SELECT 1 FROM gym_email_events e WHERE e.owner_id=r.owner_id AND e.id='expiry:'||r.id||':'||json_extract(r.payload,'$.endDate')||':'||CAST(julianday(json_extract(r.payload,'$.endDate'))-julianday(?) AS INTEGER))
    ORDER BY r.owner_id,r.id LIMIT 40`).bind(ownerId,ownerId,date,...dates,date).all();
  const counts={selected:rows.results.length,accepted:0,failed:0,skipped:0};
  // Avoid a large burst of parallel requests. D1 claim provides concurrency safety.
  for(let i=0;i<rows.results.length;i+=4){
    const results=await Promise.allSettled(rows.results.slice(i,i+4).map(r=>{
      const m=JSON.parse(r.membership),c=JSON.parse(r.customer),o=JSON.parse(r.owner),days=Math.round((Date.parse(m.endDate)-Date.parse(date))/86400000);
      return reminderEmail(env,r.owner_id,o,c,m,days);
    }));
    for(const r of results){if(r.status==='fulfilled'&&r.value==='ACCEPTED')counts.accepted++;else if(r.status==='rejected'||r.value==='FAILED')counts.failed++;else counts.skipped++;}
  }
  return counts;
}
export async function verifyScheduler(request,env){
  if(!env.FITBRO_EMAIL_JOB_SECRET)throw new ApiError('Email job unavailable.',503);
  const supplied=request.headers.get('Authorization')||'';
  const a=await digest(supplied),b=await digest('Bearer '+env.FITBRO_EMAIL_JOB_SECRET);
  let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);
  if(mismatch)throw new ApiError('Unauthorized.',401);
}
export async function emailHistory(env,ownerId,before){
  const cursor=typeof before==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(before)?before:'9999';
  const r=await env.DB.prepare('SELECT id,customer_id AS customerId,recipient,type,subject,status,created_at AS createdAt,error_code AS errorCode FROM gym_email_events WHERE owner_id=? AND created_at<? ORDER BY created_at DESC,id DESC LIMIT 100').bind(ownerId,cursor).all();
  return r.results;
}

export async function requestPasswordReset(request,env,body,background){
  if(!emailConfigured(env))throw new ApiError('Password reset email is temporarily unavailable. Contact your gym or FitBro support.',503);
  const role=body.role==='customer'?'customer':'owner',email=emailInput(body.email);
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  await throttle(env.DB,'reset-ip:'+ip,30,900000);
  await throttle(env.DB,'reset:'+role+':'+email,3,900000);
  // The HTTP response does not reveal account existence; email sending happens
  // after the response when the Worker execution context is available.
  const work=async()=>{
    const a=await accountForEmail(env.DB,role,email);if(!a)return;
    if(role==='customer'){
      const c=await env.DB.prepare("SELECT payload FROM gym_workspace_records WHERE owner_id=? AND id=? AND kind='customer'").bind(a.owner_id,a.customer_id).first();
      if(!c||JSON.parse(c.payload).accountStatus!=='ACTIVE')return;
    }
    const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
    const tokenHash=await digest(token),expires=Date.now()+30*60*1000;
    const inserted=await env.DB.prepare('INSERT INTO gym_password_reset_tokens (account_id,token_hash,expires_at,account_email,password_hash) SELECT id,?,?,email,password_hash FROM gym_login_accounts WHERE id=? AND email=? AND password_hash=? ON CONFLICT(account_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at,account_email=excluded.account_email,password_hash=excluded.password_hash').bind(tokenHash,expires,a.id,a.email,a.password_hash).run();if(!changes(inserted))return;
    // Fragment keeps the reset token out of server URL logs and Referer headers.
    const resetURL=SITE+'/reset-password#token='+token+'&role='+role;
    const result=await sendLogged(env,{id:'reset:'+crypto.randomUUID(),ownerId:a.owner_id,customerId:a.customer_id,recipient:a.email,type:'PASSWORD_RESET',subject:'Reset your FitBro password',content:html('Reset your password',paragraph('Use this secure link to choose a new password. It expires in 30 minutes and can be used once.')+paragraph('If you did not request this, ignore this email.'),'Reset password',resetURL)});
    if(result!=='ACCEPTED')await env.DB.prepare('DELETE FROM gym_password_reset_tokens WHERE account_id=? AND token_hash=?').bind(a.id,tokenHash).run();
  };
  const safe=work().catch(()=>console.error('Password reset delivery could not be completed.'));
  if(background?.waitUntil)background.waitUntil(safe);else await safe;
  return genericReset;
}
export async function applyPasswordReset(request,env,body){
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  await throttle(env.DB,'reset-confirm:'+ip,20,900000);
  if(typeof body.resetToken!=='string'||! /^[a-f0-9]{64}$/.test(body.resetToken))throw new ApiError('Invalid or expired reset link.');
  if(body.password!==body.confirmPassword)throw new ApiError('Passwords do not match.');
  const tokenHash=await digest(body.resetToken),now=Date.now();
  const token=await env.DB.prepare('SELECT account_id,account_email,password_hash FROM gym_password_reset_tokens WHERE token_hash=? AND expires_at>?').bind(tokenHash,now).first();
  if(!token)throw new ApiError('Invalid or expired reset link.');
  const hash=await hashPassword(body.password);
  // Atomic guarded update and revocation. Concurrent or superseded links cannot
  // change the account. A changed password/email invalidates the previous link.
  const DB=env.DB;
  const results=await DB.batch([
    DB.prepare(`UPDATE gym_login_accounts SET password_hash=? WHERE id=? AND email=? AND password_hash=? AND EXISTS (SELECT 1 FROM gym_password_reset_tokens WHERE account_id=? AND token_hash=? AND expires_at>?) AND (role='owner' OR EXISTS (SELECT 1 FROM gym_workspace_records c WHERE c.owner_id=gym_login_accounts.owner_id AND c.id=gym_login_accounts.customer_id AND c.kind='customer' AND json_extract(c.payload,'$.accountStatus')='ACTIVE'))`).bind(hash,token.account_id,token.account_email,token.password_hash,token.account_id,tokenHash,Date.now()),
    DB.prepare('DELETE FROM gym_login_sessions WHERE account_id=? AND EXISTS (SELECT 1 FROM gym_login_accounts WHERE id=? AND password_hash=?)').bind(token.account_id,token.account_id,hash),
    DB.prepare('DELETE FROM gym_password_reset_tokens WHERE account_id=? AND token_hash=?').bind(token.account_id,tokenHash)
  ]);
  if(!changes(results[0]))throw new ApiError('Invalid or expired reset link.');
  return 'Password updated. Please log in with your new password.';
}
