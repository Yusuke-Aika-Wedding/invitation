const fs = require('fs');
const vm = require('vm');
const assert = require('assert/strict');
const path = require('path');
let rows, sent, failSend, failStamp, quota, locked;
const c = vm.createContext({Date, console,
 PropertiesService:{getScriptProperties:()=>({getProperty:()=>null})},
 Session: {getEffectiveUser: () => ({getEmail: () => 'yusuke.aika.wedding@gmail.com'})},
 MailApp: {getRemainingDailyQuota: () => quota, sendEmail: mail => {sent.push(mail); if (failSend) throw Error('mail failure');}},
 SpreadsheetApp: {flush() {}},
 LockService: {getScriptLock: () => ({waitLock() {locked = true;}, releaseLock() {locked = false;}})}
});
for (const file of ['Code.gs', 'ManualConfirmation.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../gas', file), 'utf8'), c);
const sheet = {
 getName: () => 'ゲスト一覧', getLastRow: () => rows.length,
 getRange(r, col, nr = 1, nc = 1) {return {
 getValues: () => rows.slice(r-1, r-1+nr).map(row => row.slice(col-1, col-1+nc)),
 getValue: () => rows[r-1][col-1],
 setValue(value) {if (failStamp && col === 8) throw Error('stamp failure'); rows[r-1][col-1] = value;},
 clearContent() {rows[r-1][col-1] = '';},
 getSheet: () => sheet, getRow: () => r, getColumn: () => col, getNumRows: () => nr, getNumColumns: () => nc
 };}
};
function reset() {
 rows = [Array(17).fill(''), ['fixture','テスト','guest@example.com','出席','欠席','なし',new Date(),'','','','','メッセージ','','','振込完了','確認メールを送る','']];
 rows[0][15] = '確認メール操作'; rows[0][16] = '確認メール操作結果';
 sent = []; failSend = false; failStamp = false; quota = 10;
}
function fire(extra = {}) {c.handleManualConfirmationEdit({source: {getId: () => '1micDJFsf6ktwZrq_tlIz9TiC4PjbBbv-7dlWgbhMjbs'}, range: sheet.getRange(2,16), value:'確認メールを送る', ...extra}); assert.equal(locked, false);}
reset(); const before = rows[1].slice(); fire();
assert.equal(sent.length,1); assert.ok(rows[1][7] instanceof Date); assert.ok(rows[1][10] instanceof Date);
for (const index of [0,1,2,3,4,5,6,8,9,11,12,13,14]) assert.equal(rows[1][index],before[index]);
assert.equal(rows[1][15],''); assert.match(rows[1][16],/^送信済み/);
const normal = sent[0]; sent = [];
c.sendConfirmationEmail_({to:before[2],name:before[1],ceremonyAttendance:before[3],receptionAttendance:before[4],allergy:before[5],message:before[11],invitationUrl:c.getInvitationUrl_()});
assert.deepEqual(sent[0],normal);
rows[1][15]='確認メールを送る'; fire(); assert.equal(sent.length,1);
for (const [index, value] of [[0,''],[1,''],[2,'bad'],[3,''],[4,'未定'],[5,''],[6,'yesterday']]) {
 reset(); rows[1][index] = value; fire(); assert.equal(sent.length,0); assert.match(rows[1][16],/^未送信/); assert.equal(rows[1][7],'');
}
reset(); quota = 0; fire(); assert.equal(sent.length,0); assert.match(rows[1][16],/^未送信/);
reset(); rows.push(rows[1].slice()); fire(); assert.equal(sent.length,0); assert.match(rows[1][16],/重複/);
for (const mode of ['send','stamp']) {
 reset(); failSend = mode === 'send'; failStamp = mode === 'stamp'; fire(); assert.equal(sent.length,1); assert.match(rows[1][16],/^要確認/);
 rows[1][15]='確認メールを送る'; failSend = false; failStamp = false; fire(); assert.equal(sent.length,1);
}
reset(); fire({range:sheet.getRange(2,2),value:'氏名'}); assert.equal(sent.length,0);
reset(); fire({range:sheet.getRange(2,16,2,1)}); assert.equal(sent.length,0);
reset(); fire({source:{getId:()=>'other'}}); assert.equal(sent.length,0);
reset(); rows[1][16]='送信処理中'; fire(); assert.equal(sent.length,0);
reset(); fire({value:undefined}); assert.equal(sent.length,0);
console.log('PASS normal email parity, preserved guest data, duplicate guard, validation, quota, ambiguous failures, single-cell explicit edit only');
