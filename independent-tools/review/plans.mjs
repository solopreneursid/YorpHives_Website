// Review policy only. No payment collection, client-side paid entitlement or production activation.
export const planPolicy=Object.freeze({
 mode:'review',checkoutEnabled:false,adsEnabled:false,indexingEnabled:false,
 free:{name:'Free',available:true,requiresAccount:false,ads:false},
 premium:{name:'Premium',available:false,price:null,plannedFeatures:['Batch workflows','Higher processing limits where device and engine limits allow','Ad-free experience','Hosted Office conversion subject to cost and security approval']},
 paidAccess:'server-verified-entitlement-required',
 measurement:Object.freeze({mode:'disabled',localPilot:'explicit-opt-in-no-transmission',collectFileContents:false,collectFileNames:false,collectFileHashes:false}),
 launchRequirements:Object.freeze(['founder release acceptance','verified payment provider and server-side entitlements','approved privacy and refund disclosures','validated premium demand and costs']),
 });
export function canPurchase(policy=planPolicy){return policy.mode==='production'&&policy.checkoutEnabled===true;}
