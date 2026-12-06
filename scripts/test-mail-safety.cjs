const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let records=[],sent=[],properties=new Map(),quota=100,lockAvailable=true,lockHeld=false,failTo='',failStamp=false;
const c=vm.createContext({Date,console,Set,Logger:{log(){}},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),getProperties:()=>Object.fromEntries(properties)})},
 Session:{getEffectiveUser:()=>({getEmail:()=> 'yusuke.aika.wedding@gmail.com'})},
 MailApp:{getRemainingDailyQuota:()=>quota},SpreadsheetApp:{flush(){}},
 LockService:{getScriptLock:()=>({tryLock(){if(!lockAvailable)return false;lockHeld=true;return true},releaseLock(){lockHeld=false}})}
});
for(const f of ['Code.gs','LastPuzzle.gs'])vm.runInContext(fs.readFileSync('gas/'+f,'utf8'),c);
c.output_=x=>x;let forced=0;c.sendAfterReceptionThanksEmails_=()=>{forced++;return 1};
assert.equal(c.doGet({parameter:{action:'sendThanksNow'}}).ok,false);assert.equal(forced,0);
c.getMainSheet_=()=>({getRange:(r,col)=>({setValue(v){if(failStamp)throw Error('stamp');if(col===13)records[r-2].values.thanksSentAt=v;if(col===9)records[r-2].values.reminder7SentAt=v;if(col===10)records[r-2].values.reminder1SentAt=v}})});
c.readRecords_=()=>records;c.waitBatchEmailInterval_=()=>{};
const send=data=>{assert.ok(lockHeld);sent.push(data);quota-=c.mailRecipientCost_(data.to);if(data.to===failTo)throw Error('mail');};
c.sendAfterReceptionThanksEmail_=send;c.sendReminderEmail_=send;
function reset(count=44){records=Array.from({length:count},(_,i)=>({rowNumber:i+2,values:{id:'g'+i,name:'Guest',email:'guest'+i+'@example.com',ceremony:'出席',reception:'出席',allergy:'なし'}}));sent=[];properties=new Map();quota=100;failTo='';failStamp=false;lockAvailable=true;}
for(const kind of ['thanks','reminder7','reminder1']){reset();assert.equal(c.runScheduledMailBatch_(kind,false),44);assert.equal(quota,12);assert.equal(c.runScheduledMailBatch_(kind,false),0);assert.equal(sent.length,44);assert.equal(lockHeld,false);}
reset(7);records[0].values.ceremony='欠席';records[0].values.reception='欠席';records[1].values.reception='';records[2].values.email='bad';records[3].values.thanksSentAt=new Date();records[4].values.id=records[5].values.id;assert.equal(c.runScheduledMailBatch_('thanks',false),1);
reset(4);quota=3;assert.equal(c.runScheduledMailBatch_('thanks',false),1);quota=20;assert.equal(c.runScheduledMailBatch_('thanks',false),3);assert.equal(sent.length,4);
reset(3);failTo=records[1].values.email;assert.equal(c.runScheduledMailBatch_('thanks',false),2);assert.equal(sent.length,3);failTo='';assert.equal(c.runScheduledMailBatch_('thanks',false),0);assert.equal(sent.length,3);assert.ok([...properties.values()].includes('unknown'));
reset(2);failStamp=true;assert.equal(c.runScheduledMailBatch_('thanks',false),2);failStamp=false;assert.equal(c.runScheduledMailBatch_('thanks',false),0);assert.equal(sent.length,2);
reset();lockAvailable=false;assert.equal(c.runScheduledMailBatch_('thanks',false),0);assert.equal(sent.length,0);
reset(3);assert.equal(c.runScheduledMailBatch_('thanks',true),3);assert.ok(sent.every(m=>m.to==='yusuke.aika.wedding@gmail.com'));assert.ok(records.every(r=>!r.values.thanksSentAt));assert.equal(c.runScheduledMailBatch_('thanks',true),0);
console.log('PASS public-route rejection; 44 guests x 3 batches; BCC quota; eligible/sent/duplicate filtering; overlap lock; partial failure; uncertain-send guard; safe preview');
