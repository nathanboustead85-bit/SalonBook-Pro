'use strict';
// Allow labels with ordinary spaces. Invisible content and extra lines make
// reviewer names and supposedly distinct evidence references ambiguous.
function evidenceLabel(value){
 return typeof value==='string'&&value.trim().length>0&&
  !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value);
}
module.exports={evidenceLabel};
