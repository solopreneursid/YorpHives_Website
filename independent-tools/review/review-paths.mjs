// Runtime scope comes from the actual module URL, not browser storage or query input.
export const reviewScope=new URL('.',import.meta.url).pathname;
export function relativeReviewPath(pathname){
 return typeof pathname==='string'&&pathname.startsWith(reviewScope)?'/'+pathname.slice(reviewScope.length):null;
}
