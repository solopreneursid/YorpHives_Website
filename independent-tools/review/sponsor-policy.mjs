// Static, explicitly approved direct sponsorship inventory. No third-party scripts.
export const sponsorPolicy=Object.freeze({version:1,mode:'preview',enabled:false,placements:Object.freeze([]),measurement:'disabled'});
export function validateSponsorPolicy(p=sponsorPolicy){if(p.mode!=='preview'||p.enabled!==false||p.measurement!=='disabled'||!Array.isArray(p.placements)||p.placements.length)throw Error('Unapproved sponsorship configuration');return p;}
