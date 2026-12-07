// Public build has no advanced assets or routes. Local build replaces this module explicitly.
export const advancedFormats=Object.freeze({});
export const advancedRoutes=Object.freeze({});
export async function detectAdvanced(){return null;}
export async function advancedConvert(){throw Error('Advanced conversion is not distributed in this preview.');}
