'use strict';
const directoryText=value=>typeof value==='string'&&!/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(value);
const directoryId=value=>directoryText(value)&&value.trim().length>0&&value.length<=128&&!value.includes('/');

function directoryCustomer({uid,displayName,email}){
  if(!directoryId(uid))throw Error('Invalid directory identity');
  // Preserve existing email fallback for missing names. A malformed name
  // must not expose an email address that was previously hidden.
  const preferred=displayName==null||displayName===''?email:displayName;
  const label=directoryText(preferred)&&preferred.trim().length?preferred:
    'Test customer '+Array.from(uid).slice(0,8).join('');
  return {id:uid,label};
}
module.exports={directoryText,directoryId,directoryCustomer};
