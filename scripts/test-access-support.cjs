const fs=require('fs'), vm=require('vm'), assert=require('node:assert/strict'), crypto=require('node:crypto');
let pendingWrites=false;
class Sheet {
 constructor(width){this.rows=[Array(width).fill('header')];}
 getLastRow(){return this.rows.length;}
 getRange(r,c,n=1,w=1){const self=this; return {
 getValues(){return Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>self.rows[r-1+i]?.[c-1+j]??''));},
 setValues(values){pendingWrites=true;values.forEach((row,i)=>{self.rows[r-1+i]??=[];row.forEach((v,j)=>self.rows[r-1+i][c-1+j]=v)});return this;},
 setValue(v){return this.setValues([[v]])},setNumberFormat(){return this;},
 createTextFinder(value){return {matchEntireCell(){return this},useRegularExpression(){return this},findNext(){const index=self.rows.findIndex((row,i)=>i>=r-1&&row[c-1]===value);return index<0?null:{getRow:()=>index+1}}};}
 };}
}
const sheets={'ログイン履歴':new Sheet(9),'未認証の出欠回答':new Sheet(18)};
let mails=0,failMail=false,unlocked=0;
const c=vm.createContext({console,Date,APP_CONFIG:{spreadsheetId:'test'},SpreadsheetApp:{openById:()=>({getSheetByName:name=>{assert.ok(sheets[name], 'Must never access guest list');return sheets[name]}}),flush(){pendingWrites=false}},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){assert.equal(pendingWrites,false,"Flush sheet writes before releasing lock");unlocked++}})},Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,s)=>crypto.createHash('sha256').update(s).digest(),base64EncodeWebSafe:b=>b.toString('base64url')},normalizeAttendance_:v=>['出席','欠席'].includes(v)?v:'',isValidEmail_:v=>/^[^@]+@[^@]+\.[^@]+$/.test(v),assertDedicatedExecutionAccount_(){},assertConfirmationEmailReady_(){},sendWeddingEmail_(mail){if(failMail)throw Error('mail unavailable');assert.match(mail.body,/新郎新婦が内容を確認いたします/);mails++},getInvitationUrl_:()=> 'https://example.com/',buildHtmlMail_:(_,body)=>body});
vm.runInContext(fs.readFileSync('gas/AccessSupport.gs','utf8'),c);
const payload={submissionId:'test-submission-00001',name:'=Formula',email:'test@example.com',ceremonyAttendance:'出席',receptionAttendance:'欠席',allergyChoice:'なし',message:'=IMPORTXML("bad")',guestId:'MUST_NOT_USE'};
const first=c.submitUnverifiedResponse_(payload);assert.equal(first.ok,true);assert.equal(first.emailSent,true);assert.equal(mails,1);
const row=sheets['未認証の出欠回答'].rows[1];assert.equal(row[0],'');assert.equal(row[1],"'=Formula");assert.equal(row[11],"'=IMPORTXML(\"bad\")");assert.equal(row[15],'未確認');
assert.equal(c.submitUnverifiedResponse_(payload).duplicate,true);assert.equal(mails,1);assert.equal(sheets['未認証の出欠回答'].rows.length,2);
assert.throws(()=>c.submitUnverifiedResponse_({...payload,name:'changed'}),/別の回答/);
assert.throws(()=>c.submitUnverifiedResponse_({...payload,submissionId:'short'}),/受付番号/);
assert.throws(()=>c.submitUnverifiedResponse_({...payload,email:'bad'}),/メール/);
failMail=true;const saved=c.submitUnverifiedResponse_({...payload,submissionId:'test-submission-00002'});assert.equal(saved.ok,true);assert.equal(saved.emailSent,false);assert.equal(c.submitUnverifiedResponse_({...payload,submissionId:'test-submission-00002'}).duplicate,true);assert.equal(mails,1);
const attempt={attemptId:'test-attempt-00001',occurredAt:new Date().toISOString(),inputId:'=bad',mode:'automatic'};
c.recordLoginServer_({...attempt},'success','');c.recordLoginClient_({...attempt,result:'failure',detail:'通信がタイムアウトしました'});c.recordLoginClient_({...attempt,result:'started'});
const log=sheets['ログイン履歴'].rows[1];assert.equal(sheets['ログイン履歴'].rows.length,2);assert.equal(log[2],"'=bad");assert.equal(log[3],'自動');assert.equal(log[4],'成功');assert.equal(log[5],'失敗');assert.match(log[7],/タイムアウト/);
const storage=new Map();let online=false,requests=0;
const w={addEventListener(){},setInterval(){},WeddingAccess:{async request(){requests++;return {ok:true}}}};
const client=vm.createContext({window:w,crypto,Date,navigator:{get onLine(){return online}},document:{addEventListener(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
vm.runInContext(fs.readFileSync('js/access-support.js','utf8'),client);
const login=w.WeddingLogin;const e=login.begin('guest1',true);login.update(e,'failure','GASと通信できませんでした');assert.equal(requests,0);assert.equal(JSON.parse(storage.values().next().value)[0].result,'failure');
assert.equal(login.errorText(Error('ゲスト情報が見つかりません')),'IDを確認できませんでした\nゲスト情報が見つかりません');assert.match(login.errorText(Error('通信がタイムアウトしました')),/新郎新婦にご連絡ください/);assert.doesNotMatch(login.errorText(Error('unexpected')),/新郎新婦/);
(async()=>{online=true;await login.flush();assert.equal(requests,1);assert.equal(JSON.parse(storage.values().next().value).length,0);console.log('PASS isolated unverified storage, formula escaping, duplicate retries, email failures, server/client history, deferred delivery and error copy');})().catch(e=>{console.error(e);process.exitCode=1});
