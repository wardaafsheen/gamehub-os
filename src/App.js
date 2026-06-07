import { useState, useEffect, useRef, useCallback } from "react";

// ─── Color palette ───────────────────────────────────────────────────────────
const C = {
  bg: "#0d1117", panel: "#161b22", card: "#21262d",
  border: "#30363d", accent: "#58a6ff", green: "#3fb950",
  red: "#f85149", amber: "#d29922", purple: "#bc8cff",
  teal: "#39d353", muted: "#8b949e", text: "#e6edf3",
  heading: "#f0f6fc",
};

// ─── Scheduling Algorithms ────────────────────────────────────────────────────
function fcfs(processes) {
  let time = 0; const result = [];
  [...processes].sort((a,b)=>a.arrival-b.arrival).forEach(p=>{
    if(time<p.arrival) time=p.arrival;
    result.push({...p,start:time,end:time+p.burst,wait:time-p.arrival});
    time+=p.burst;
  });
  return result;
}
function sjf(processes) {
  let time=0,done=[],queue=[...processes].map(p=>({...p}));
  while(queue.length){
    const avail=queue.filter(p=>p.arrival<=time);
    if(!avail.length){time=Math.min(...queue.map(p=>p.arrival));continue;}
    const p=avail.reduce((a,b)=>a.burst<b.burst?a:b);
    queue.splice(queue.indexOf(p),1);
    done.push({...p,start:time,end:time+p.burst,wait:time-p.arrival});
    time+=p.burst;
  }
  return done;
}
function roundRobin(processes,quantum=2){
  let time=0,done=[],q=[...processes].map(p=>({...p,rem:p.burst})).sort((a,b)=>a.arrival-b.arrival);
  const ready=[],gantt=[];
  while(q.length||ready.length){
    while(q.length&&q[0].arrival<=time) ready.push(q.shift());
    if(!ready.length){time=q[0].arrival;continue;}
    const p=ready.shift();
    const run=Math.min(quantum,p.rem);
    gantt.push({id:p.id,start:time,end:time+run,name:p.name});
    time+=run; p.rem-=run;
    while(q.length&&q[0].arrival<=time) ready.push(q.shift());
    if(p.rem>0) ready.push(p);
    else done.push({...p,end:time,wait:time-p.burst-p.arrival});
  }
  return done;
}
function priority(processes){
  let time=0,done=[],q=[...processes].map(p=>({...p}));
  while(q.length){
    const avail=q.filter(p=>p.arrival<=time);
    if(!avail.length){time=Math.min(...q.map(p=>p.arrival));continue;}
    const p=avail.reduce((a,b)=>a.priority<b.priority?a:b);
    q.splice(q.indexOf(p),1);
    done.push({...p,start:time,end:time+p.burst,wait:time-p.arrival});
    time+=p.burst;
  }
  return done;
}

// ─── Deadlock detection (Resource Allocation Graph / Banker's) ───────────────
function detectDeadlock(alloc, maxDemand, available){
  const n=alloc.length,m=available.length;
  const need=alloc.map((row,i)=>row.map((v,j)=>maxDemand[i][j]-v));
  const finish=Array(n).fill(false);
  const work=[...available];
  let changed=true;
  while(changed){
    changed=false;
    for(let i=0;i<n;i++){
      if(!finish[i]&&need[i].every((v,j)=>v<=work[j])){
        work.forEach((_,j)=>{work[j]+=alloc[i][j];});
        finish[i]=true; changed=true;
      }
    }
  }
  return finish.map((f,i)=>f?null:i).filter(v=>v!==null);
}

// ─── Semaphore Simulation ─────────────────────────────────────────────────────
class Semaphore {
  constructor(v){this.value=v;this.queue=[];}
  wait(pid){if(this.value>0){this.value--;return true;}this.queue.push(pid);return false;}
  signal(){if(this.queue.length){return this.queue.shift();}this.value++;return null;}
}

// ─── Initial data ─────────────────────────────────────────────────────────────
const initProcesses = [
  {id:1,name:"GameEngine",arrival:0,burst:6,priority:1,color:"#58a6ff"},
  {id:2,name:"AudioSys",  arrival:1,burst:4,priority:3,color:"#3fb950"},
  {id:3,name:"PhysicsCalc",arrival:2,burst:8,priority:2,color:"#bc8cff"},
  {id:4,name:"NetSync",   arrival:3,burst:3,priority:4,color:"#d29922"},
  {id:5,name:"Renderer",  arrival:4,burst:5,priority:1,color:"#f85149"},
];

// ─── Tiny reusable components ─────────────────────────────────────────────────
const Badge = ({children,color=C.accent})=>(
  <span style={{background:`${color}22`,color,border:`1px solid ${color}44`,
    borderRadius:4,padding:"2px 8px",fontSize:11,fontWeight:500}}>{children}</span>
);

const Card = ({title,icon,children,style={}})=>(
  <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:8,
    padding:"1rem 1.25rem",marginBottom:12,...style}}>
    {title&&<div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12,
      borderBottom:`1px solid ${C.border}`,paddingBottom:8}}>
      <span style={{fontSize:16}}>{icon}</span>
      <span style={{color:C.heading,fontWeight:500,fontSize:14}}>{title}</span>
    </div>}
    {children}
  </div>
);

const Btn = ({children,onClick,active,small,color=C.accent})=>(
  <button onClick={onClick} style={{
    background:active?`${color}22`:"transparent",
    color:active?color:C.muted, border:`1px solid ${active?color:C.border}`,
    borderRadius:6, padding:small?"4px 10px":"6px 14px",
    fontSize:small?11:13,cursor:"pointer",transition:"all .15s",fontFamily:"inherit"
  }}>{children}</button>
);

// ─── PANEL 1: CPU Scheduler ───────────────────────────────────────────────────
function CPUScheduler(){
  const [algo,setAlgo]=useState("FCFS");
  const [quantum,setQuantum]=useState(2);
  const [processes,setProcesses]=useState(initProcesses);
  const [result,setResult]=useState([]);
  const [running,setRunning]=useState(false);
  const [tick,setTick]=useState(0);

  const algos=["FCFS","SJF","Round Robin","Priority"];

  const run=()=>{
    let res;
    if(algo==="FCFS") res=fcfs(processes);
    else if(algo==="SJF") res=sjf(processes);
    else if(algo==="Round Robin") res=roundRobin(processes,quantum);
    else res=priority(processes);
    setResult(res); setRunning(true); setTick(0);
  };

  useEffect(()=>{
    if(!running) return;
    const maxEnd=result.reduce((m,p)=>Math.max(m,p.end),0);
    if(tick>=maxEnd){setRunning(false);return;}
    const t=setTimeout(()=>setTick(t=>t+1),200);
    return()=>clearTimeout(t);
  },[running,tick,result]);

  const maxEnd=result.reduce((m,p)=>Math.max(m,p.end),0)||20;
  const avgWait=result.length?(result.reduce((s,p)=>s+p.wait,0)/result.length).toFixed(2):"-";
  const avgTat=result.length?(result.reduce((s,p)=>s+(p.end-p.arrival),0)/result.length).toFixed(2):"-";

  return(
    <div>
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>
        {algos.map(a=><Btn key={a} active={algo===a} onClick={()=>{setAlgo(a);setResult([]);setRunning(false);}}>
          {a}</Btn>)}
      </div>
      {algo==="Round Robin"&&(
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
          <span style={{color:C.muted,fontSize:12}}>Quantum:</span>
          <input type="range" min={1} max={5} value={quantum}
            onChange={e=>setQuantum(+e.target.value)} style={{width:80}}/>
          <Badge color={C.accent}>{quantum}</Badge>
        </div>
      )}

      <Card title="Process Queue" icon="📋">
        <div style={{overflowX:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr style={{color:C.muted}}>
                {["PID","Name","Arrival","Burst","Priority","State"].map(h=>
                  <th key={h} style={{textAlign:"left",padding:"4px 8px",borderBottom:`1px solid ${C.border}`}}>{h}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {processes.map(p=>{
                const res=result.find(r=>r.id===p.id);
                const state=!running?"-":tick<(res?.start??999)?"Waiting":tick<(res?.end??999)?"Running":"Done";
                return(
                  <tr key={p.id} style={{background:state==="Running"?`${p.color}11`:"transparent"}}>
                    <td style={{padding:"4px 8px",color:C.muted}}>{p.id}</td>
                    <td style={{padding:"4px 8px"}}>
                      <span style={{color:p.color,fontWeight:500}}>{p.name}</span>
                    </td>
                    <td style={{padding:"4px 8px",color:C.text}}>{p.arrival}</td>
                    <td style={{padding:"4px 8px",color:C.text}}>{p.burst}</td>
                    <td style={{padding:"4px 8px",color:C.text}}>{p.priority}</td>
                    <td style={{padding:"4px 8px"}}>
                      <Badge color={state==="Running"?C.green:state==="Done"?C.muted:state==="Waiting"?C.amber:C.border}>
                        {state==="Running"?"⚡ Running":state==="Done"?"✓ Done":state==="Waiting"?"⏳ Wait":"-"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div style={{display:"flex",gap:8,marginBottom:12}}>
        <Btn active onClick={run} color={C.green}>▶ Run Simulation</Btn>
        <Btn onClick={()=>{setResult([]);setRunning(false);setTick(0);}}>Reset</Btn>
      </div>

      {result.length>0&&(
        <Card title="Gantt Chart" icon="📊">
          <div style={{position:"relative",height:44,marginBottom:4}}>
            {result.map((p,i)=>{
              const proc=processes.find(pr=>pr.id===p.id);
              const left=(p.start/maxEnd)*100;
              const width=((p.end-p.start)/maxEnd)*100;
              const isActive=running&&tick>=p.start&&tick<p.end;
              return(
                <div key={i} style={{
                  position:"absolute",left:`${left}%`,width:`${width}%`,
                  height:36,background:`${proc.color}${isActive?"ff":"55"}`,
                  border:`1px solid ${proc.color}`,borderRadius:4,
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontSize:10,color:"#fff",fontWeight:500,overflow:"hidden",
                  transition:"background .2s",
                  boxShadow:isActive?`0 0 8px ${proc.color}88`:"none"
                }}>{proc.name}</div>
              );
            })}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:C.muted,marginTop:2}}>
            <span>0</span><span>{Math.ceil(maxEnd/2)}</span><span>{maxEnd}</span>
          </div>
          {running&&(
            <div style={{marginTop:8,display:"flex",alignItems:"center",gap:6}}>
              <div style={{flex:1,height:4,background:C.border,borderRadius:2}}>
                <div style={{width:`${(tick/maxEnd)*100}%`,height:"100%",
                  background:C.accent,borderRadius:2,transition:"width .2s"}}/>
              </div>
              <span style={{color:C.accent,fontSize:11,minWidth:40}}>t={tick}</span>
            </div>
          )}
        </Card>
      )}

      {result.length>0&&!running&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
          {[
            {label:"Avg Wait Time",val:avgWait+"u",color:C.amber},
            {label:"Avg Turnaround",val:avgTat+"u",color:C.accent},
            {label:"Throughput",val:(result.length/maxEnd).toFixed(2)+"/u",color:C.green},
          ].map(m=>(
            <div key={m.label} style={{background:C.panel,border:`1px solid ${C.border}`,
              borderRadius:8,padding:"10px 12px",textAlign:"center"}}>
              <div style={{color:C.muted,fontSize:11,marginBottom:4}}>{m.label}</div>
              <div style={{color:m.color,fontSize:20,fontWeight:500}}>{m.val}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── PANEL 2: Semaphore / Producer-Consumer ────────────────────────────────────
function SemaphorePanel(){
  const [bufSize]=useState(5);
  const [buffer,setBuffer]=useState([]);
  const [log,setLog]=useState([]);
  const [sem]=useState({mutex:new Semaphore(1),empty:new Semaphore(5),full:new Semaphore(0)});
  const [mutexVal,setMutexVal]=useState(1);
  const [emptyVal,setEmptyVal]=useState(5);
  const [fullVal,setFullVal]=useState(0);
  const [blocked,setBlocked]=useState([]);
  const logRef=useRef(null);

  const addLog=(msg,color=C.text)=>{
    const ts=new Date().toLocaleTimeString("en",{hour12:false});
    setLog(l=>[...l.slice(-40),{msg,color,ts}]);
  };

  useEffect(()=>{if(logRef.current)logRef.current.scrollTop=9999;},[log]);

  const produce=()=>{
    if(!sem.empty.wait("Producer")){
      addLog("Producer blocked – buffer full",C.amber);
      setBlocked(b=>[...b,"Producer"]);
      return;
    }
    if(!sem.mutex.wait("Producer")){
      addLog("Producer waiting for mutex",C.muted);
      return;
    }
    const item=Math.floor(Math.random()*100);
    setBuffer(b=>[...b.slice(-(bufSize-1)),item]);
    sem.mutex.signal(); sem.full.signal();
    setMutexVal(sem.mutex.value);
    setEmptyVal(sem.empty.value);
    setFullVal(sem.full.value);
    addLog(`Producer → added item [${item}]`,C.green);
  };

  const consume=()=>{
    if(!sem.full.wait("Consumer")){
      addLog("Consumer blocked – buffer empty",C.amber);
      setBlocked(b=>[...b,"Consumer"]);
      return;
    }
    if(!sem.mutex.wait("Consumer")){
      addLog("Consumer waiting for mutex",C.muted);
      return;
    }
    const item=buffer[0];
    setBuffer(b=>b.slice(1));
    sem.mutex.signal(); sem.empty.signal();
    setMutexVal(sem.mutex.value);
    setEmptyVal(sem.empty.value);
    setFullVal(sem.full.value);
    addLog(`Consumer ← removed item [${item}]`,C.accent);
    setBlocked(b=>b.filter(x=>x!=="Consumer"));
  };

  const SemBar=({label,val,max,color})=>(
    <div style={{marginBottom:10}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
        <span style={{color:C.muted,fontSize:12}}>{label}</span>
        <Badge color={val>0?color:C.red}>{val}/{max}</Badge>
      </div>
      <div style={{height:8,background:C.border,borderRadius:4}}>
        <div style={{width:`${(val/max)*100}%`,height:"100%",
          background:val>0?color:C.red,borderRadius:4,transition:"width .3s"}}/>
      </div>
    </div>
  );

  return(
    <div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
        <Card title="Semaphores" icon="🔒">
          <SemBar label="mutex (binary)" val={mutexVal} max={1} color={C.green}/>
          <SemBar label="empty (slots free)" val={emptyVal} max={bufSize} color={C.accent}/>
          <SemBar label="full (items)" val={fullVal} max={bufSize} color={C.purple}/>
        </Card>
        <Card title="Shared Buffer" icon="📦">
          <div style={{display:"flex",gap:4,flexWrap:"wrap",marginBottom:8}}>
            {Array(bufSize).fill(null).map((_,i)=>(
              <div key={i} style={{
                width:44,height:44,borderRadius:6,
                background:buffer[i]!==undefined?`${C.teal}22`:C.panel,
                border:`1px solid ${buffer[i]!==undefined?C.teal:C.border}`,
                display:"flex",alignItems:"center",justifyContent:"center",
                color:buffer[i]!==undefined?C.teal:C.muted,
                fontSize:12,fontWeight:500,transition:"all .3s"
              }}>{buffer[i]??""}</div>
            ))}
          </div>
          <div style={{fontSize:11,color:C.muted}}>{buffer.length}/{bufSize} slots used</div>
        </Card>
      </div>

      <div style={{display:"flex",gap:8,marginBottom:12}}>
        <Btn active onClick={produce} color={C.green}>⬆ Produce</Btn>
        <Btn active onClick={consume} color={C.accent}>⬇ Consume</Btn>
        <Btn onClick={()=>{setLog([]);setBuffer([]);setBlocked([]);
          sem.mutex.value=1;sem.empty.value=5;sem.full.value=0;
          setMutexVal(1);setEmptyVal(5);setFullVal(0);}}>Reset</Btn>
      </div>

      {blocked.length>0&&(
        <div style={{background:`${C.amber}11`,border:`1px solid ${C.amber}44`,
          borderRadius:6,padding:"6px 10px",marginBottom:8,fontSize:12,color:C.amber}}>
          ⚠ Blocked processes: {blocked.join(", ")}
        </div>
      )}

      <Card title="Event Log" icon="📜">
        <div ref={logRef} style={{height:140,overflowY:"auto",fontFamily:"monospace",fontSize:11}}>
          {log.length===0&&<span style={{color:C.muted}}>No events yet…</span>}
          {log.map((l,i)=>(
            <div key={i} style={{color:l.color,marginBottom:1}}>
              <span style={{color:C.muted}}>[{l.ts}] </span>{l.msg}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ─── PANEL 3: Process Sync (Dining Philosophers) ──────────────────────────────
function ProcessSync(){
  const N=5;
  const names=["GameDev","ScriptEng","RenderPro","AudioMix","NetCode"];
  const [states,setStates]=useState(Array(N).fill("thinking"));
  const [forks,setForks]=useState(Array(N).fill(false)); // false=available
  const [log,setLog]=useState([]);
  const logRef=useRef(null);

  useEffect(()=>{if(logRef.current)logRef.current.scrollTop=9999;},[log]);

  const addLog=(msg,color=C.text)=>{
    setLog(l=>[...l.slice(-40),{msg,color,ts:new Date().toLocaleTimeString("en",{hour12:false})}]);
  };

  const attempt=(i)=>{
    const left=i, right=(i+1)%N;
    setStates(s=>{const ns=[...s];
      if(ns[i]==="eating"){
        // put down forks
        setForks(f=>{const nf=[...f];nf[left]=false;nf[right]=false;return nf;});
        ns[i]="thinking"; addLog(`${names[i]} finished eating — forks released`,C.muted);
      } else {
        // try to eat
        setForks(f=>{
          if(!f[left]&&!f[right]){
            const nf=[...f];nf[left]=true;nf[right]=true;
            ns[i]="eating"; addLog(`${names[i]} picked up forks ${left}&${right} — eating!`,C.green);
            return nf;
          } else {
            ns[i]="hungry"; addLog(`${names[i]} hungry but forks busy — waiting`,C.amber);
            return f;
          }
        });
      }
      return ns;
    });
  };

  const stateColor={thinking:C.muted,hungry:C.amber,eating:C.green};
  const stateIcon={thinking:"💭",hungry:"😤",eating:"🍴"};

  return(
    <div>
      <div style={{background:`${C.accent}11`,border:`1px solid ${C.accent}33`,
        borderRadius:6,padding:"8px 12px",marginBottom:12,fontSize:12,color:C.muted}}>
        Dining Philosophers problem: {N} game developers share {N} forks around a circular table.
        Click a developer to toggle thinking/hungry/eating states. Two neighbors cannot eat simultaneously.
      </div>

      <div style={{position:"relative",width:280,height:280,margin:"0 auto 16px"}}>
        {Array(N).fill(null).map((_,i)=>{
          const angle=(i/N)*2*Math.PI-Math.PI/2;
          const r=110, cx=140, cy=140;
          const x=cx+r*Math.cos(angle), y=cy+r*Math.sin(angle);
          const fa=(((i+0.5)/N)*2*Math.PI-Math.PI/2);
          const fr=68;
          const fx=cx+fr*Math.cos(fa), fy=cy+fr*Math.sin(fa);
          return(
            <g key={i}>
              <div onClick={()=>attempt(i)} style={{
                position:"absolute",left:x-32,top:y-32,width:64,height:64,
                background:`${stateColor[states[i]]}22`,
                border:`2px solid ${stateColor[states[i]]}`,
                borderRadius:"50%",cursor:"pointer",
                display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                transition:"all .2s",
                boxShadow:states[i]==="eating"?`0 0 12px ${C.green}66`:"none"
              }}>
                <span style={{fontSize:18}}>{stateIcon[states[i]]}</span>
                <span style={{fontSize:9,color:stateColor[states[i]],fontWeight:500,
                  marginTop:2,lineHeight:1,textAlign:"center"}}>{names[i].slice(0,6)}</span>
              </div>
              <div style={{
                position:"absolute",left:fx-10,top:fy-10,width:20,height:20,
                background:forks[i]?`${C.red}22`:C.panel,
                border:`1px solid ${forks[i]?C.red:C.border}`,
                borderRadius:4,display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:10,transition:"all .2s"
              }}>{forks[i]?"🔴":"🍽"}</div>
            </g>
          );
        })}
        <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",
          textAlign:"center",fontSize:11,color:C.muted}}>
          <div>Round</div><div>Table</div>
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:6,marginBottom:12}}>
        {names.map((n,i)=>(
          <div key={i} style={{textAlign:"center",background:C.panel,
            border:`1px solid ${stateColor[states[i]]}44`,borderRadius:6,padding:"6px 4px"}}>
            <div style={{fontSize:16}}>{stateIcon[states[i]]}</div>
            <div style={{fontSize:10,color:stateColor[states[i]],fontWeight:500}}>{states[i]}</div>
          </div>
        ))}
      </div>

      <Card title="Event Log" icon="📜">
        <div ref={logRef} style={{height:120,overflowY:"auto",fontFamily:"monospace",fontSize:11}}>
          {log.length===0&&<span style={{color:C.muted}}>Click developers to interact…</span>}
          {log.map((l,i)=>(
            <div key={i} style={{color:l.color,marginBottom:1}}>
              <span style={{color:C.muted}}>[{l.ts}] </span>{l.msg}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ─── PANEL 4: Deadlock Manager ────────────────────────────────────────────────
function DeadlockPanel(){
  const pNames=["GameLoop","AudioSrv","Physics","Network"];
  const rNames=["CPU","Memory","GPU","DiskIO"];
  const n=4,m=4;

  const [alloc,setAlloc]=useState([
    [0,1,0,0],[2,0,0,1],[3,0,2,0],[2,1,1,0]
  ]);
  const [maxD,setMaxD]=useState([
    [7,5,3,2],[3,2,2,2],[9,0,2,2],[2,2,2,2]
  ]);
  const [avail,setAvail]=useState([3,3,2,1]);
  const [deadlocked,setDeadlocked]=useState([]);
  const [checked,setChecked]=useState(false);

  const check=()=>{
    const dl=detectDeadlock(alloc,maxD,avail);
    setDeadlocked(dl); setChecked(true);
  };

  const recover=(pidx)=>{
    // Release all resources held by the process
    const newAlloc=alloc.map((row,i)=>i===pidx?Array(m).fill(0):row);
    const newAvail=avail.map((v,j)=>v+alloc[pidx][j]);
    setAlloc(newAlloc); setAvail(newAvail);
    setDeadlocked([]); setChecked(false);
  };

  const CellInput=({val,onChange,highlight})=>(
    <input type="number" min={0} max={9} value={val} onChange={e=>onChange(+e.target.value)}
      style={{width:32,textAlign:"center",background:highlight?`${C.red}22`:C.panel,
        border:`1px solid ${highlight?C.red:C.border}`,borderRadius:4,padding:"2px",
        color:highlight?C.red:C.text,fontSize:12,fontFamily:"monospace"}}/>
  );

  return(
    <div>
      <div style={{background:`${C.red}11`,border:`1px solid ${C.red}33`,
        borderRadius:6,padding:"8px 12px",marginBottom:12,fontSize:12,color:C.muted}}>
        Banker's Algorithm detects unsafe states. Edit allocation/max matrices and check for deadlock.
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:12}}>
        <Card title="Allocation Matrix" icon="📌">
          <table style={{fontSize:11,borderCollapse:"collapse"}}>
            <thead><tr>
              <th style={{color:C.muted,padding:"2px 6px",textAlign:"left"}}>Process</th>
              {rNames.map(r=><th key={r} style={{color:C.muted,padding:"2px 6px"}}>{r}</th>)}
            </tr></thead>
            <tbody>{pNames.map((p,i)=>(
              <tr key={i} style={{background:deadlocked.includes(i)?`${C.red}11`:"transparent"}}>
                <td style={{color:deadlocked.includes(i)?C.red:C.accent,padding:"3px 6px",fontWeight:500}}>
                  {deadlocked.includes(i)?"⚠ ":""}{p}
                </td>
                {rNames.map((_,j)=>(
                  <td key={j} style={{padding:"2px 4px"}}>
                    <CellInput val={alloc[i][j]} highlight={deadlocked.includes(i)}
                      onChange={v=>{const a=alloc.map(r=>[...r]);a[i][j]=v;setAlloc(a);setChecked(false);}}/>
                  </td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </Card>

        <Card title="Max Demand Matrix" icon="📊">
          <table style={{fontSize:11,borderCollapse:"collapse"}}>
            <thead><tr>
              <th style={{color:C.muted,padding:"2px 6px",textAlign:"left"}}>Process</th>
              {rNames.map(r=><th key={r} style={{color:C.muted,padding:"2px 6px"}}>{r}</th>)}
            </tr></thead>
            <tbody>{pNames.map((p,i)=>(
              <tr key={i}>
                <td style={{color:C.accent,padding:"3px 6px",fontWeight:500}}>{p}</td>
                {rNames.map((_,j)=>(
                  <td key={j} style={{padding:"2px 4px"}}>
                    <CellInput val={maxD[i][j]}
                      onChange={v=>{const a=maxD.map(r=>[...r]);a[i][j]=v;setMaxD(a);setChecked(false);}}/>
                  </td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </Card>
      </div>

      <Card title="Available Resources" icon="🏦">
        <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
          {rNames.map((r,j)=>(
            <div key={j} style={{textAlign:"center"}}>
              <div style={{color:C.muted,fontSize:11,marginBottom:4}}>{r}</div>
              <CellInput val={avail[j]}
                onChange={v=>{const a=[...avail];a[j]=v;setAvail(a);setChecked(false);}}/>
            </div>
          ))}
        </div>
      </Card>

      <div style={{display:"flex",gap:8,marginBottom:12}}>
        <Btn active onClick={check} color={C.red}>🔍 Check Deadlock (Banker's)</Btn>
        <Btn onClick={()=>{setDeadlocked([]);setChecked(false);}}>Clear</Btn>
      </div>

      {checked&&(
        <div style={{background:deadlocked.length?`${C.red}11`:`${C.green}11`,
          border:`1px solid ${deadlocked.length?C.red:C.green}44`,
          borderRadius:6,padding:"10px 14px"}}>
          {deadlocked.length===0?(
            <div style={{color:C.green,fontWeight:500}}>✓ System is in a SAFE state — no deadlock detected</div>
          ):(
            <div>
              <div style={{color:C.red,fontWeight:500,marginBottom:8}}>
                ⚠ DEADLOCK DETECTED — {deadlocked.length} process(es) deadlocked
              </div>
              {deadlocked.map(i=>(
                <div key={i} style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                  marginBottom:6,padding:"6px 10px",background:`${C.red}11`,
                  borderRadius:4,border:`1px solid ${C.red}33`}}>
                  <span style={{color:C.red,fontSize:12}}>⚠ {pNames[i]} is deadlocked</span>
                  <Btn small onClick={()=>recover(i)} color={C.amber}>⚡ Preempt & Recover</Btn>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Card title="Resource Allocation Graph" icon="🔗" style={{marginTop:12}}>
        <svg width="100%" height="120" style={{overflow:"visible"}}>
          {pNames.map((p,i)=>{
            const x=40+i*140, y=30;
            return(
              <g key={i}>
                <circle cx={x} cy={y} r={20} fill={deadlocked.includes(i)?`${C.red}44`:`${C.accent}22`}
                  stroke={deadlocked.includes(i)?C.red:C.accent} strokeWidth={1.5}/>
                <text x={x} y={y+4} textAnchor="middle" fontSize={8} fill={deadlocked.includes(i)?C.red:C.accent}
                  fontWeight={500}>{p.slice(0,7)}</text>
                {alloc[i].map((v,j)=>{
                  if(v===0) return null;
                  const rx=80+j*140, ry=90;
                  return(
                    <line key={j} x1={x} y1={y+20} x2={rx} y2={ry-8}
                      stroke={deadlocked.includes(i)?C.red:C.muted}
                      strokeWidth={1} strokeDasharray={deadlocked.includes(i)?"4,2":"none"}
                      markerEnd="url(#arr)"/>
                  );
                })}
              </g>
            );
          })}
          {rNames.map((r,j)=>{
            const x=80+j*140, y=90;
            return(
              <g key={j}>
                <rect x={x-22} y={y-12} width={44} height={24} rx={4}
                  fill={`${C.purple}22`} stroke={C.purple} strokeWidth={1}/>
                <text x={x} y={y+4} textAnchor="middle" fontSize={8} fill={C.purple}>{r}</text>
              </g>
            );
          })}
          <defs>
            <marker id="arr" markerWidth={6} markerHeight={6} refX={5} refY={3} orient="auto">
              <path d="M0,0 L0,6 L6,3 z" fill={C.muted}/>
            </marker>
          </defs>
        </svg>
      </Card>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function GameHubOS() {
  const [tab,setTab]=useState("cpu");
  const tabs=[
    {id:"cpu",   label:"CPU Scheduler",   icon:"⚡"},
    {id:"sem",   label:"Semaphores",      icon:"🔒"},
    {id:"sync",  label:"Process Sync",    icon:"🍽"},
    {id:"dl",    label:"Deadlock",        icon:"☠"},
  ];
  const [time,setTime]=useState(new Date());
  useEffect(()=>{const t=setInterval(()=>setTime(new Date()),1000);return()=>clearInterval(t);},[]);

  return(
    <div style={{fontFamily:"'SF Mono','Fira Code','Consolas',monospace",
      background:C.bg,minHeight:"100vh",color:C.text}}>

      {/* Title bar */}
      <div style={{background:C.panel,borderBottom:`1px solid ${C.border}`,
        padding:"8px 20px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <div style={{display:"flex",gap:6}}>
            {["#f85149","#d29922","#3fb950"].map(c=>(
              <div key={c} style={{width:12,height:12,borderRadius:"50%",background:c}}/>
            ))}
          </div>
          <span style={{color:C.heading,fontWeight:500,fontSize:13}}>
            GameHub OS Simulator <Badge color={C.purple}>v2.0</Badge>
          </span>
        </div>
        <div style={{color:C.muted,fontSize:11}}>{time.toLocaleTimeString()}</div>
      </div>

      {/* Sidebar + content */}
      <div style={{display:"flex",minHeight:"calc(100vh - 44px)"}}>
        {/* Sidebar */}
        <div style={{width:180,background:C.panel,borderRight:`1px solid ${C.border}`,padding:"12px 8px"}}>
          <div style={{color:C.muted,fontSize:10,fontWeight:500,padding:"4px 8px",marginBottom:6,letterSpacing:1}}>
            OS MODULES
          </div>
          {tabs.map(t=>(
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              display:"flex",alignItems:"center",gap:8,width:"100%",
              padding:"8px 10px",marginBottom:2,
              background:tab===t.id?`${C.accent}22`:"transparent",
              color:tab===t.id?C.accent:C.muted,
              border:`1px solid ${tab===t.id?C.accent+"44":"transparent"}`,
              borderRadius:6,cursor:"pointer",fontSize:12,textAlign:"left",fontFamily:"inherit"
            }}>
              <span>{t.icon}</span><span>{t.label}</span>
            </button>
          ))}

          <div style={{marginTop:"auto",padding:"8px",borderTop:`1px solid ${C.border}`,marginTop:20}}>
            <div style={{color:C.muted,fontSize:10,marginBottom:6}}>SYSTEM STATUS</div>
            {[["CPU","87%",C.green],["MEM","62%",C.amber],["GPU","44%",C.accent]].map(([l,v,c])=>(
              <div key={l} style={{marginBottom:6}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:10,marginBottom:2}}>
                  <span style={{color:C.muted}}>{l}</span>
                  <span style={{color:c}}>{v}</span>
                </div>
                <div style={{height:3,background:C.border,borderRadius:2}}>
                  <div style={{width:v,height:"100%",background:c,borderRadius:2}}/>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Main */}
        <div style={{flex:1,padding:"16px 20px",overflowY:"auto"}}>
          <div style={{marginBottom:16}}>
            <h1 style={{color:C.heading,fontSize:18,fontWeight:500,margin:0}}>
              {tabs.find(t=>t.id===tab)?.icon} {tabs.find(t=>t.id===tab)?.label}
            </h1>
            <p style={{color:C.muted,fontSize:12,margin:"4px 0 0"}}>
              {tab==="cpu"&&"Simulate FCFS, SJF, Round Robin, and Priority scheduling algorithms"}
              {tab==="sem"&&"Producer-Consumer problem with mutex, empty, and full semaphores"}
              {tab==="sync"&&"Dining Philosophers problem — process synchronization and deadlock avoidance"}
              {tab==="dl"&&"Banker's Algorithm for deadlock detection and recovery via preemption"}
            </p>
          </div>
          {tab==="cpu"&&<CPUScheduler/>}
          {tab==="sem"&&<SemaphorePanel/>}
          {tab==="sync"&&<ProcessSync/>}
          {tab==="dl"&&<DeadlockPanel/>}
        </div>
      </div>
    </div>
  );
}
