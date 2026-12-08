// Bounded settings snapshots only: never retain extra copies of source file bytes.
export function createHistory(initial,limit=30){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Invalid history limit');
 const copy=x=>structuredClone(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let current=copy(initial),past=[],future=[];
 return {record(next){if(same(current,next))return false;past.push(current);if(past.length>limit)past.shift();current=copy(next);future=[];return true;},undo(){if(past.length){future.push(current);current=past.pop();}return copy(current);},redo(){if(future.length){past.push(current);current=future.pop();}return copy(current);},reset(next){current=copy(next);past=[];future=[];},get canUndo(){return past.length>0;},get canRedo(){return future.length>0;}};
}
