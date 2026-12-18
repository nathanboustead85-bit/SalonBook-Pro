"use strict";
// Dry-run integrity prototype. Digest must be retained separately in trusted storage.
const {createHash}=require("node:crypto");
const digest=raw=>createHash("sha256").update(raw,"utf8").digest("hex");
// Compare the original decimal with the shortest decimal that survives a
// Number round trip. Equivalent spellings such as 24.990 and 2499e-2 agree.
function decimalKey(token){
 const [mantissa,exponent='0']=token.toLowerCase().split('e');
 const sign=mantissa.startsWith('-')?'-':'';
 const [whole,fraction='']=mantissa.slice(sign.length).split('.');
 const digits=(whole+fraction).replace(/^0+/,'');
 if(!digits)return '0';
 let end=digits.length;
 while(digits[end-1]==='0')end--;
 return sign+digits.slice(0,end)+'e'+(Number(exponent)-fraction.length+digits.length-end);
}
function checkNumber(token){
 const value=Number(token);
 if(!Number.isFinite(value)||(Number.isInteger(value)&&!Number.isSafeInteger(value))||
    decimalKey(token)!==decimalKey(String(value)))throw Error("Unsafe backup number");
}
// UTF-8 encoding replaces unpaired surrogates with U+FFFD. Check both
// raw input and decoded escapes so distinct strings cannot silently merge.
function checkUnicode(text){
 if(/[\uD800-\uDFFF]/u.test(text))throw Error("Invalid backup Unicode");
}
// JSON.parse validates syntax but collapses duplicate names. Walk the valid
// input iteratively so each object has its own set of decoded property names.
function checkBackupTokens(raw){
 const objects=[];
 for(let i=0;i<raw.length;i++){
  if(raw[i]==='{')objects.push(null);
  else if(raw[i]==='}')objects.pop();
  else if(raw[i]==='-'||(raw[i]>='0'&&raw[i]<='9')){
   const start=i;
   while(i+1<raw.length&&/[0-9eE+.-]/.test(raw[i+1]))i++;
   checkNumber(raw.slice(start,i+1));
  }
  else if(raw[i]==='"'){
   const start=i;
   let escaped=false;
   while(raw[++i]!=='"'){
    if(raw[i]==='\\'){escaped=true;i++;}
   }
   const end=i+1;
   while(i+1<raw.length&&/\s/.test(raw[i+1]))i++;
   const isKey=raw[i+1]===':';
   if(!isKey&&!escaped)continue;
   const decoded=JSON.parse(raw.slice(start,end));
   if(escaped)checkUnicode(decoded);
   if(!isKey)continue;
   const key=decoded;
   const names=objects[objects.length-1]??=new Set();
   if(names.has(key))throw Error("Ambiguous backup fields");
   names.add(key);
  }
 }
}
function validateBackup(raw,expectedDigest,businessId){
 if(typeof raw!=="string"||Buffer.byteLength(raw)>5000000||typeof expectedDigest!=="string"||digest(raw)!==expectedDigest)throw Error("Backup integrity failure");
 checkUnicode(raw);
 let data;
 try{data=JSON.parse(raw);}catch{throw Error("Invalid backup JSON");}
 checkBackupTokens(raw);
 if(!data||data.schemaVersion!==1||typeof businessId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(businessId)||data.businessId!==businessId||!Array.isArray(data.appointments)||!Array.isArray(data.customers))throw Error("Invalid backup scope or schema");
 return {appointmentCount:data.appointments.length,customerCount:data.customers.length,digest:expectedDigest};
}
module.exports={validateBackup};