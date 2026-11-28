// Independent, bounded visual simulation clock. Time discarded under overload is reported.
export function createFixedClock(step=1/30,maxSteps=4,maxDebt=.5){
 let last=null,debt=0,simSeconds=0,droppedSeconds=0,stepsTotal=0;
 return {advance(now,playing,speed,visible=true){
  if(!Number.isFinite(now))throw Error('Invalid clock timestamp');
  const elapsed=last===null?0:Math.max(0,(now-last)/1000);last=now;
  if(!playing||!visible){debt=0;return 0}
  debt+=elapsed*speed;if(debt>maxDebt){droppedSeconds+=debt-maxDebt;debt=maxDebt}
  const n=Math.min(maxSteps,Math.floor((debt+1e-9)/step));debt=Math.max(0,debt-n*step);simSeconds+=n*step;stepsTotal+=n;return n;
 },reset(){last=null;debt=simSeconds=droppedSeconds=stepsTotal=0},diagnostics(){return {step,maxSteps,debt,simSeconds,droppedSeconds,stepsTotal}}};
}
