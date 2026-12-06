const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const path = require('path');
let quota=2, identity='yusuke.aika.wedding@gmail.com', writes=0, sends=0, failMail=false, failStamp=false;
let row=Array(17).fill(''); row[0]='fixture'; const props=new Map();
const c=vm.createContext({Date,console,
 Session:{getEffectiveUser:()=>({getEmail:()=>identity})},
 MailApp:{getRemainingDailyQuota:()=>quota,sendEmail:()=>{sends++;if(failMail)throw Error('transport failure')}},
 SpreadsheetApp:{flush(){}},
 PropertiesService:{getScriptProperties:()=>({setProperty:(k,v)=>props.set(k,v),getProperty:k=>props.get(k)||null})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../gas/Code.gs'),'utf8'),c);
const sheet={getRange:(r,col,n,width)=>({
 setValues(values){writes++;values[0].forEach((v,i)=>row[col-1+i]=typeof v==='string'&&/^'[=+@-]/.test(v)?v.slice(1):v)},
 setValue(v){if(failStamp&&col===8)throw Error('stamp failure');writes++;row[col-1]=v}
})};
c.getMainSheet_=()=>sheet;c.ensureHeaders_=()=>{};
c.findGuestRecord_=()=>({rowNumber:2,values:c.rowToObject_(row)});
c.buildHtmlMail_=()=>'<p>Test</p>';
const params={guestId:'fixture',name:'Test',email:'guest@example.com',ceremonyAttendance:'出席',receptionAttendance:'欠席',allergyChoice:'なし'};
identity='wrong@example.com';assert.throws(()=>c.submitResponse_(params),/実行アカウント/);assert.equal(writes,0);
identity='yusuke.aika.wedding@gmail.com';quota=1;
let result=c.submitResponse_(params);assert.equal(result.ok,true);assert.equal(result.emailSent,false);assert.equal(sends,0);assert.ok(row[6]);
quota=2;result=c.submitResponse_(params);assert.equal(result.duplicate,true);assert.equal(result.emailSent,false);assert.equal(sends,0);
params.message='updated';result=c.submitResponse_(params);assert.equal(result.emailSent,true);assert.equal(sends,1);
const firstTimestamp=row[6];result=c.submitResponse_(params);assert.equal(result.duplicate,true);assert.equal(sends,1);assert.equal(row[6],firstTimestamp);
failMail=true;params.message='mail failure';result=c.submitResponse_(params);assert.equal(result.ok,true);assert.equal(result.emailSent,false);assert.equal(row[11],params.message);assert.equal(row[7],'');assert.ok(c.confirmationDeliveryNeedsReview_(c.rowToObject_(row)));
failMail=false;result=c.submitResponse_(params);assert.equal(result.duplicate,true);assert.equal(sends,2);
failStamp=true;params.message='stamp failure';result=c.submitResponse_(params);assert.equal(result.ok,true);assert.equal(sends,3);failStamp=false;c.submitResponse_(params);assert.equal(sends,3);
params.name='=1+1';params.message='=1+1';params.allergyChoice='あり';params.allergyDetails='=1+1';result=c.submitResponse_(params);assert.equal(row[1],'=1+1');assert.equal(row[5],'=1+1');assert.equal(row[11],'=1+1');assert.equal(c.sheetLiteral_('=1+1'),"'=1+1");const before=sends;c.submitResponse_(params);assert.equal(sends,before);
assert.equal(c.sheetLiteral_('通常文'),'通常文');
console.log('PASS saved responses survive quota/mail/stamp failures; same-answer retries never resend; formula text stays literal');
const mail = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../gas/Code.gs'), 'utf8'), mail);
const base = mail.getInvitationUrl_();
assert.equal(base, 'https://yusuke-aika-wedding.com/');
const data = {name:'Fixture',invitationUrl:base,ceremonyAttendance:'出席',receptionAttendance:'出席'};
for (const body of [mail.buildConfirmationText_(data), mail.buildReminderText_({...data,daysBefore:7}), mail.buildReminderText_({...data,daysBefore:1}), mail.buildAfterReceptionThanksText_(data)]) {
  assert.ok(body.includes('招待状URL：\nhttps://yusuke-aika-wedding.com/'));
  assert.ok(!body.includes('github.io'));
  assert.ok(mail.buildHtmlMail_('Fixture',body,base).includes('href="https://yusuke-aika-wedding.com/"'));
}
console.log('PASS all four email bodies and buttons use the custom domain');
