// Benji the Banger, mini: a five-golem looping machine that lives in a corner of the
// blog. Everything is synthesised with Web Audio; nothing plays until the reader taps it
// (browsers block autoplay anyway). The arc travels on its own while it plays:
// Iberian, then Dutch techno, then German industrial, and back.
(function () {
'use strict';
if (window.__benjiMini) return; window.__benjiMini = true;
const AC = window.AudioContext || window.webkitAudioContext;
if (!AC) return;
const $=s=>document.querySelector(s);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mtof=m=>440*2**((m-69)/12);
// Five golems. Rename here.
const GOLEMS=[
 {name:'Rex',glyph:'♚︎',role:'Percussão',desc:['Palmas e cajón','Bumbo quatro no chão','Metal e martelo']},
 {name:'Tremendo',glyph:'♞︎',role:'Baixo',desc:['Baixo dedilhado','Baixo rolante','Serra distorcida']},
 {name:'Majestade',glyph:'♛︎',role:'Guitarra e lead',desc:['Rasgueado flamenco','Stabs ácidos','Lead metálico']},
 {name:'Torre',glyph:'♜︎',role:'Sinos de uma nova era',desc:['Sinos de vidro','Arpejo pop de sinos','Sino de fábrica']},
 {name:'Bispo',glyph:'♝︎',role:'Textura psicodélica',desc:['Drone que canta vogais','Varredura de ruído','Ruído de aço']}
];
const LEVEL=[0.9,0.72,0.55,0.42,0.36];
const DRIVE_MAX=2.2; // saturation ceiling: drive never goes past this, whatever the slider or the arc says
const SECTIONS=['Ibérico','Techno holandês','Industrial alemão'];
const CHORD_NAMES=['Lá menor','Sol','Fá','Mi'];
// Andalusian cadence Am G F E: bass root, triad, guitar voicing
const CH=[
 {root:33,tri:[57,60,64],gtr:[45,52,57,60,64]},
 {root:31,tri:[55,59,62],gtr:[43,47,50,55,59,67]},
 {root:29,tri:[53,57,60],gtr:[41,48,53,57,60,65]},
 {root:28,tri:[52,56,59],gtr:[40,47,52,56,59,64]}
];
const PICADO=[72,71,69,68,65,64,65,68]; // E phrygian dominant run into the E chord

const st={bpm:124,morph:0,sat:0.35,psy:0.5,auto:true,on:[1,1,1,1,1],target:0,dir:1,playing:false};
const VOLUME=0.5; // quieter than the full machine: it plays under reading
const weights=m=>[Math.max(0,1-2*m),1-Math.abs(2*m-1),Math.max(0,2*m-1)];
const hue=m=>(m<0.5?350+70*m:385+140*(m-0.5))%360;

/* ---------- audio graph ---------- */
let ac,noise,bus,pre,shp,post,wob,wobD,lfo,verb,verbG,vHp,vLp,dly,dlyF,dlyFb,dlyG,glue,lim,out,an,G=[];
const ksC=new Map();
function curve(k){const n=2048,c=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=Math.tanh(k*x)/Math.tanh(k)}return c}
function impulse(sec,dec){const sr=ac.sampleRate,len=Math.floor(sr*sec),b=ac.createBuffer(2,len,sr);
 for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,dec)}return b}
function init(){
 ac=new (window.AudioContext||window.webkitAudioContext)();
 noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);{const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
 bus=ac.createGain();pre=ac.createGain();shp=ac.createWaveShaper();shp.curve=curve(2);shp.oversample='2x';post=ac.createGain();
 wob=ac.createDelay(0.1);wob.delayTime.value=0.015;lfo=ac.createOscillator();lfo.frequency.value=0.7;wobD=ac.createGain();wobD.gain.value=0.002;
 lfo.connect(wobD);wobD.connect(wob.delayTime);lfo.start();
 verb=ac.createConvolver();verb.buffer=impulse(3.2,2.8);verbG=ac.createGain();
 vHp=filt('highpass',320);vLp=filt('lowpass',8500); // reverb stays out of the bass and the fizz
 dly=ac.createDelay(2);dlyF=ac.createBiquadFilter();dlyF.type='bandpass';dlyF.frequency.value=1400;dlyF.Q.value=0.6;dlyFb=ac.createGain();dlyG=ac.createGain();dlyG.gain.value=0.45;
 // bus glue (gentle) before the saturator, brickwall-ish limiter at the end, output with headroom
 glue=ac.createDynamicsCompressor();glue.threshold.value=-20;glue.knee.value=8;glue.ratio.value=2.5;glue.attack.value=0.015;glue.release.value=0.22;
 lim=ac.createDynamicsCompressor();lim.threshold.value=-4;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=0.001;lim.release.value=0.12;
 out=ac.createGain();out.gain.value=0.72;an=ac.createAnalyser();an.fftSize=1024;an.smoothingTimeConstant=0.78;
 bus.connect(glue);glue.connect(pre);pre.connect(shp);shp.connect(post);post.connect(wob);wob.connect(lim);
 vHp.connect(verb);verb.connect(vLp);vLp.connect(verbG);verbG.connect(lim);
 dly.connect(dlyF);dlyF.connect(dlyFb);dlyFb.connect(dly);dlyF.connect(dlyG);dlyG.connect(lim);
 lim.connect(out);out.connect(an);an.connect(ac.destination);
 const hotCurve=curve(3.2);
 // EQ carving: each golem gets its own band so they sit together with room to breathe
 const EQ=[
  [['highpass',28],['peaking',350,1,-3]],   // Rex: tight low end, less box
  [['highpass',30],['lowpass',2200]],       // Tremendo: owns the bass, stays out of the mids
  [['highpass',170],['peaking',2600,1,2]],  // Majestade: the mids and presence
  [['highpass',420],['highshelf',9000,0.7,-3]], // Torre: the high register, soft top
  [['highpass',260],['lowpass',6500]]       // Bispo: a bed behind everyone
 ];
 G=GOLEMS.map((g,i)=>{
  const o=ac.createGain();o.gain.value=st.on[i]?LEVEL[i]:0;let last=o;
  for(const [ty,f,q,gn] of EQ[i]){const b=filt(ty,f,q);if(gn)b.gain.value=gn;last.connect(b);last=b}
  const duck=ac.createGain();last.connect(duck);duck.connect(bus);
  const vs=ac.createGain();vs.gain.value=[0.12,0.05,0.38,0.5,0.45][i];duck.connect(vs);vs.connect(vHp);
  const ds=ac.createGain();ds.gain.value=[0.04,0.02,0.3,0.32,0.25][i];duck.connect(ds);ds.connect(dly);
  const dry=ac.createGain();dry.connect(o);
  const hot=ac.createWaveShaper();hot.curve=hotCurve;hot.oversample='2x';const hg=ac.createGain();hg.gain.value=0.55;hot.connect(hg);hg.connect(o);
  return {o,dry,hot,duck};
 });
 for(const m of new Set(CH.flatMap(c=>c.gtr).concat(PICADO)))ks(m);
 applyFx();
}
function applyFx(){
 if(!ac)return;const t=ac.currentTime,drive=Math.min(DRIVE_MAX,0.7+st.sat*1.2+st.morph*0.5);
 pre.gain.setTargetAtTime(drive,t,0.05);post.gain.setTargetAtTime(0.8/(1+0.25*drive),t,0.05);
 wobD.gain.setTargetAtTime(0.0004+st.psy*0.0045,t,0.1);lfo.frequency.setTargetAtTime(0.35+st.psy*1.4,t,0.1);
 verbG.gain.setTargetAtTime(0.15+st.psy*0.5,t,0.1);dlyFb.gain.setTargetAtTime(0.2+st.psy*0.38,t,0.1);
 dly.delayTime.setTargetAtTime(3*stepDur(),t,0.05);
}

/* ---------- voices ---------- */
function end(src,...nodes){src.onended=()=>{for(const n of nodes)n.disconnect()}}
function env(t,a,d,p,dest){const g=ac.createGain();p=Math.max(p,0.0003);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(p,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+d);g.connect(dest);return g}
function osc(type,f,t,dur){const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.start(t);o.stop(t+dur);return o}
function nz(t,dur){const s=ac.createBufferSource();s.buffer=noise;s.loop=true;s.start(t,Math.random()*1.5);s.stop(t+dur);return s}
function filt(type,f,q){const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q==null?0.7:q;return b}

// kick ducks bass, texture and a little of the rest, so the low end never fights
function duck(t,v){for(const [k,dep] of [[1,0.45],[4,0.5],[2,0.22],[3,0.18]]){const p=G[k].duck.gain;p.cancelScheduledValues(t);p.setValueAtTime(1-dep*Math.min(1,v),t);p.setTargetAtTime(1,t+0.02,0.09)}}
function kick(t,v,d){const o=osc('sine',165,t,0.6);o.frequency.exponentialRampToValueAtTime(42,t+0.13);const g=env(t,0.002,0.45,v,d);o.connect(g);end(o,g)}
function clap(t,v,d){v=Math.max(v,0.001);const s=nz(t,0.25),f=filt('bandpass',1400,1.2),g=ac.createGain();g.gain.setValueAtTime(0.0001,t);
 for(const o of [0,0.011,0.022]){g.gain.setValueAtTime(v,t+o);g.gain.exponentialRampToValueAtTime(v*0.15,t+o+0.009)}
 g.gain.setValueAtTime(v*0.8,t+0.033);g.gain.exponentialRampToValueAtTime(0.0001,t+0.2);s.connect(f);f.connect(g);g.connect(d);end(s,f,g)}
function cajon(t,v,d,slap){
 if(!slap){const o=osc('sine',125,t,0.35);o.frequency.exponentialRampToValueAtTime(62,t+0.09);const g=env(t,0.002,0.25,v,d);o.connect(g);end(o,g);
  const s=nz(t,0.12),f=filt('lowpass',320),g2=env(t,0.001,0.08,v*0.5,d);s.connect(f);f.connect(g2);end(s,f,g2)}
 else{const s=nz(t,0.16),f=filt('highpass',1800),g=env(t,0.001,0.1,v,d);s.connect(f);f.connect(g);end(s,f,g);
  const o=osc('triangle',330,t,0.1),g2=env(t,0.001,0.05,v*0.4,d);o.connect(g2);end(o,g2)}}
function hat(t,v,d,open){const s=nz(t,open?0.35:0.08),f=filt('highpass',7500),g=env(t,0.001,open?0.28:0.045,v,d);s.connect(f);f.connect(g);end(s,f,g)}
function metal(t,v,d,f0){const bp=filt('bandpass',3500,0.8),hp=filt('highpass',2000),g=env(t,0.001,0.35,v,d);bp.connect(hp);hp.connect(g);
 const os=[1,1.342,1.2312,1.6532,1.9523,2.1523].map(r=>{const o=osc('square',f0*r,t,0.4);o.connect(bp);return o});end(os[0],bp,hp,g)}
function snareInd(t,v,d){const s=nz(t,0.4),f=filt('bandpass',1000,0.9),g=env(t,0.001,0.32,v,d);s.connect(f);f.connect(g);end(s,f,g);
 const o=osc('sine',190,t,0.2);o.frequency.exponentialRampToValueAtTime(130,t+0.12);const g2=env(t,0.001,0.15,v*0.7,d);o.connect(g2);end(o,g2)}
function bassv(t,m,v,dur,type,cut,q,d,det){const o=osc(type,mtof(m),t,dur+0.1),f=filt('lowpass',cut*4,q);
 f.frequency.setValueAtTime(cut*4,t);f.frequency.exponentialRampToValueAtTime(cut,t+Math.min(dur,0.25));const g=env(t,0.005,dur,v,d);o.connect(f);
 if(det){const o2=osc(type,mtof(m),t,dur+0.1);o2.detune.value=det;o2.connect(f)}f.connect(g);end(o,f,g)}
function ks(m){if(ksC.has(m))return ksC.get(m);const sr=ac.sampleRate,f=mtof(m),N=Math.max(2,Math.round(sr/f-0.5)),len=Math.floor(sr*1.6),
 b=ac.createBuffer(1,len,sr),d=b.getChannelData(0),r=new Float32Array(N);let p=0;
 for(let i=0;i<N;i++){p=p*0.5+(Math.random()*2-1)*0.5;r[i]=p}
 const loss=m<50?0.998:0.996;let j=0;for(let i=0;i<len;i++){const k=(j+1)%N,y=r[j];d[i]=y;r[j]=loss*0.5*(y+r[k]);j=k}
 const o={buf:b,rate:f*(N+0.5)/sr};ksC.set(m,o);return o}
function pluck(t,m,v,d){const {buf,rate}=ks(m),s=ac.createBufferSource();s.buffer=buf;s.playbackRate.value=rate;const f=filt('lowpass',3800,0.5),g=ac.createGain();g.gain.value=v;
 s.connect(f);f.connect(g);g.connect(d);s.start(t);s.stop(t+1.6);end(s,f,g)}
function strum(t,notes,v,d,up,gap){(up?[...notes].reverse():notes).forEach((m,i)=>pluck(t+i*gap,m,v*(1-i*0.05),d))}
function stab(t,notes,v,dur,cut,q,d){const f=filt('lowpass',cut,q);f.frequency.setValueAtTime(cut*6,t);f.frequency.exponentialRampToValueAtTime(cut,t+dur);const g=env(t,0.004,dur,v,d);f.connect(g);
 const os=notes.map(m=>{const o=osc('sawtooth',mtof(m),t,dur+0.1);o.detune.value=(Math.random()-0.5)*14;o.connect(f);return o});end(os[0],f,g)}
function fm(t,f,ratio,index,v,dur,d,type,pan){let dest=d,pn=null;if(pan!=null&&ac.createStereoPanner){pn=ac.createStereoPanner();pn.pan.value=pan;pn.connect(d);dest=pn}
 const c=osc(type||'sine',f,t,dur+0.1),m=osc('sine',f*ratio,t,dur+0.1),mg=ac.createGain();
 mg.gain.setValueAtTime(f*index,t);mg.gain.exponentialRampToValueAtTime(Math.max(1,f*index*0.04),t+dur);m.connect(mg);mg.connect(c.frequency);
 const g=env(t,0.003,dur,v,dest);c.connect(g);end(c,g,mg,...(pn?[pn]:[]))}

/* ---------- golem parts: (step in bar, bar, time, weights, golem) -> played? ---------- */
function rex(s,bar,t,[wi,wt,wn],g){let hit=false;
 if(wi>0.02){
  if([0,3,6,10,12].includes(s)){clap(t,0.7*wi,g.dry);hit=true}else if([2,8,14].includes(s))clap(t,0.22*wi,g.dry);
  if(s===0||s===7||s===10){cajon(t,0.9*wi,g.dry,false);if(s===0)duck(t,0.4*wi);hit=true}
  if(s===4||s===12){cajon(t,0.75*wi,g.dry,true);hit=true}else if(s===15||(s===14&&bar%2))cajon(t,0.3*wi,g.dry,true)}
 if(wt>0.02){
  if(s%4===0){kick(t,wt,g.dry);duck(t,wt);hit=true}
  if(s===6||s===14)hat(t,0.42*wt,g.dry,true);else if(s%4===2)hat(t,0.5*wt,g.dry,false);else if(s%2)hat(t,0.15*wt,g.dry,false);
  if(s===4||s===12)clap(t,0.45*wt,g.dry)}
 if(wn>0.02){
  if(s%4===0||(s===14&&bar%2)){kick(t,0.9*wn,g.hot);duck(t,wn);hit=true}
  if(s===4||s===12){snareInd(t,0.9*wn,g.hot);hit=true}
  if([2,7,10,13].includes(s))metal(t,0.45*wn,g.dry,[310,420,280,520][bar]);
  if(s%2)hat(t,0.18*wn,g.hot,false)}
 return hit}
function tremendo(s,bar,t,[wi,wt,wn],g){const c=CH[bar];let hit=false;
 if(wi>0.02){if(s===0||s===6||s===10){bassv(t,c.root+12,0.8*wi,0.35,'triangle',700,1,g.dry);hit=true}
  if(s===14)bassv(t,c.root+19,0.5*wi,0.25,'triangle',700,1,g.dry)}
 if(wt>0.02&&s%4){const acc=s%4===2;bassv(t,c.root+(s%8===3?12:0),(acc?0.9:0.6)*wt,0.1,'sawtooth',acc?420:200,6,g.dry);hit=hit||acc}
 if(wn>0.02){if(s%2===0){bassv(t,c.root+12,0.6*wn,0.16,'sawtooth',300,3,g.hot,14);hit=true}
  if(s%4===0)bassv(t,c.root,0.6*wn,0.3,'sine',200,0.5,g.dry)}
 return hit}
function majestade(s,bar,t,[wi,wt,wn],g,n){const c=CH[bar];let hit=false;
 if(wi>0.02){
  if(s===0){strum(t,c.gtr,0.34*wi,g.dry,false,0.014);hit=true}
  if(s===8&&bar!==2){strum(t,c.gtr,0.2*wi,g.dry,true,0.01);hit=true}
  if(bar===2&&s>=8){pluck(t,PICADO[s-8],0.42*wi,g.dry);hit=true}
  else if([3,6,11,14].includes(s))pluck(t,c.gtr[2+(s%3)],0.24*wi,g.dry);
  if(bar===3&&s===12)for(let k=0;k<3;k++)strum(t+k*0.045,c.gtr,0.18*wi,g.dry,k%2===1,0.006)}
 if(wt>0.02&&(s===2||s===10||(s===7&&bar%2))){stab(t,c.tri,0.32*wt,0.18,420+300*Math.sin(n*0.21),9,g.dry);hit=true}
 if(wn>0.02&&(bar%2===0?[0,3,6,9,12]:[0,8]).includes(s)){fm(t,mtof(c.root+36),2,3.5,0.2*wn,0.14,g.hot,'triangle');hit=true}
 return hit}
function torre(s,bar,t,[wi,wt,wn],g){const c=CH[bar];let hit=false;
 if(wi>0.02){if(s===0){fm(t,mtof(c.tri[0]+12),3.5,2,0.28*wi,2.2,g.dry,'sine',-0.4);hit=true}
  if(s===6||s===12){fm(t,mtof(c.tri[s/6]+12),3.5,1.5,0.18*wi,1.6,g.dry,'sine',0.4);hit=true}}
 if(wt>0.02&&s%2===0){const k=[0,1,2,1,0,2,1,2][s/2],oct=s>=8?24:12;
  fm(t,mtof(c.tri[k]+oct),3.5,1.2,(s===0?0.28:0.2)*wt,0.5,g.dry,'sine',s%4?0.7:-0.7);hit=true}
 if(wn>0.02){if(s===0){fm(t,mtof(c.root+24),1.5,4,0.38*wn,3.2,g.hot,'sine',0);hit=true}
  if(s===10&&bar%2){fm(t,mtof(c.root+31),1.5,3,0.24*wn,2.4,g.dry,'sine',0.3);hit=true}}
 return hit}
function bispo(s,bar,t,[wi,wt,wn],g){if(s!==0)return false;const c=CH[bar],L=16*stepDur(),T=t+L;
 if(wi>0.02){const a=ac.createGain(),v=0.32*wi;a.gain.setValueAtTime(0.0001,t);a.gain.linearRampToValueAtTime(v,t+0.35);a.gain.setValueAtTime(v,T-0.05);a.gain.linearRampToValueAtTime(0.0001,T+0.4);a.connect(g.dry);
  const o1=osc('sawtooth',mtof(c.root+24),t,L+0.5),o2=osc('sawtooth',mtof(c.root+31),t,L+0.5);o2.detune.value=9;
  const up=bar%2===0,b1=filt('bandpass',up?800:450,8),b2=filt('bandpass',up?1150:800,8);
  b1.frequency.linearRampToValueAtTime(up?450:800,T);b2.frequency.linearRampToValueAtTime(up?800:1150,T);
  for(const o of [o1,o2]){o.connect(b1);o.connect(b2)}b1.connect(a);b2.connect(a);end(o1,b1,b2,a)}
 if(wt>0.02){const s1=nz(t,L+0.4),f=filt('bandpass',bar%2?6000:300,5),v=(bar===3?0.5:0.32)*wt,a=ac.createGain();
  f.frequency.exponentialRampToValueAtTime(bar%2?300:6000,T);a.gain.setValueAtTime(0.0001,t);a.gain.linearRampToValueAtTime(v,t+L*0.8);a.gain.linearRampToValueAtTime(0.0001,T+0.3);
  s1.connect(f);f.connect(a);a.connect(g.dry);end(s1,f,a)}
 if(wn>0.02){const o=osc('sawtooth',mtof(c.root+12),t,L+0.4),s1=nz(t,L+0.4),lp=filt('lowpass',900,2),tr=ac.createGain(),lf=osc('square',0.5/stepDur(),t,L+0.4),lg=ac.createGain(),a=ac.createGain(),v=0.3*wn;
  tr.gain.value=0.5;lg.gain.value=0.5;lf.connect(lg);lg.connect(tr.gain);o.connect(lp);s1.connect(lp);lp.connect(tr);tr.connect(a);
  a.gain.setValueAtTime(0.0001,t);a.gain.linearRampToValueAtTime(v,t+0.05);a.gain.setValueAtTime(v,T-0.05);a.gain.linearRampToValueAtTime(0.0001,T+0.3);a.connect(g.hot);end(o,lp,tr,lg,a)}
 return true}
const PARTS=[rex,tremendo,majestade,torre,bispo];

/* ---------- scheduler ---------- */
let step=0,next=0,timer=null,queue=[];
function stepDur(){return 60/st.bpm/4}
function schedule(n,t0){const s=n%16,bar=(n/16)|0;
 if(s===0){if(st.auto){st.target=clamp(st.target+st.dir/24,0,1);if(st.target>=1||st.target<=0)st.dir*=-1}applyFx()}
 const w=weights(st.morph),t=t0+(s%2?0.14*w[0]*stepDur():0);
 PARTS.forEach((f,i)=>{if(st.on[i]&&f(s,bar,t,w,G[i],n))queue.push({t,i})});
 queue.push({t:t0,n})}
function tick(){while(next<ac.currentTime+0.12){schedule(step,next);next+=stepDur();step=(step+1)%64}}

/* ---------- corner widget ----------
   Tap: play / stop. Easter eggs: a double tap grows the disc; the grown disc shows an
   enlarge button that opens the full machine (benji-completo.html) in a modal. */
const reduce=(()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}})();
const css=`.benji{position:fixed;right:max(16px,env(safe-area-inset-right,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));z-index:20}
.benji-btn{position:relative;display:block;width:64px;height:64px;padding:0;border-radius:50%;border:1px solid var(--rule,rgba(255,255,255,.2));background:#0b0710;cursor:pointer;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent;touch-action:manipulation;opacity:.92;transition:opacity .2s,transform .2s,width .28s,height .28s}
.benji.grande .benji-btn{width:220px;height:220px;opacity:1;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.benji-btn:hover,.benji-btn[aria-pressed="true"]{opacity:1}
.benji-btn:active{transform:scale(.96)}
.benji-btn canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:50%}
.benji-btn svg{position:absolute;left:50%;top:50%;width:22px;height:22px;transform:translate(-50%,-50%);fill:#fff;opacity:.9;pointer-events:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.8))}
.benji-btn[aria-pressed="true"] svg{width:14px;height:14px;opacity:.55}
.benji-max{position:absolute;left:-8px;top:-8px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:#0b0710;color:#fff;cursor:pointer;display:none;place-items:center;padding:0;box-shadow:0 4px 14px rgba(0,0,0,.5);touch-action:manipulation}
.benji.grande .benji-max{display:grid}
.benji-max svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.benji button:focus-visible,.benji-modal button:focus-visible{outline:2px solid var(--acento,#c0392b);outline-offset:3px}
.benji-modal{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:rgba(5,3,8,.74);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
.benji-modal[hidden]{display:none}
.benji-caixa{display:flex;flex-direction:column;width:min(1240px,100%);height:min(920px,100%);border-radius:20px;overflow:hidden;background:#0b0710;box-shadow:0 20px 80px rgba(0,0,0,.7);border:1px solid rgba(255,255,255,.14)}
.benji-barra{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 6px 4px 18px;color:#cdbfd6;font:600 15px/1.2 system-ui,sans-serif;border-bottom:1px solid rgba(255,255,255,.1)}
.benji-x{width:44px;height:44px;border-radius:50%;border:0;background:transparent;color:#fbf3ff;cursor:pointer;display:grid;place-items:center;padding:0}
.benji-x:hover{background:rgba(255,255,255,.1)}
.benji-x svg{width:20px;height:20px;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
.benji-caixa iframe{flex:1;width:100%;border:0;display:block;background:#0b0710}
@media (max-width:540px){.benji{right:max(12px,env(safe-area-inset-right,0px));bottom:max(12px,env(safe-area-inset-bottom,0px))}.benji-btn{width:52px;height:52px}.benji.grande .benji-btn{width:min(62vw,220px);height:min(62vw,220px)}
 .benji-modal{padding:0}.benji-caixa{width:100%;height:100%;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px)}}
@media (prefers-reduced-motion:reduce){.benji-btn{transition:none}}
@media print{.benji,.benji-modal{display:none}}`;
const styleEl=document.createElement('style');styleEl.textContent=css;document.head.appendChild(styleEl);
const PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const STOP='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>';
const L={pt:{play:'Tocar Benji the Banger, música',stop:'Parar Benji the Banger',max:'Abrir o Benji completo',close:'Fechar'},
 en:{play:'Play Benji the Banger, music',stop:'Stop Benji the Banger',max:'Open the full Benji',close:'Close'},
 fr:{play:'Jouer Benji the Banger, musique',stop:'Arrêter Benji the Banger',max:'Ouvrir le Benji complet',close:'Fermer'}};
const tr=k=>(L[(document.documentElement.lang||'pt').slice(0,2)]||L.pt)[k];
const wrap=document.createElement('div');wrap.className='benji';
const btn=document.createElement('button');btn.type='button';btn.className='benji-btn';btn.title='Benji the Banger';
const cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');
const icon=document.createElement('span');
const maxB=document.createElement('button');maxB.type='button';maxB.className='benji-max';
maxB.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
btn.appendChild(cv);btn.appendChild(icon);wrap.appendChild(btn);wrap.appendChild(maxB);document.body.appendChild(wrap);
const modal=document.createElement('div');modal.className='benji-modal';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Benji the Banger');
modal.innerHTML='<div class="benji-caixa"><div class="benji-barra"><span>Benji the Banger</span><button type="button" class="benji-x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>';
const xB=modal.querySelector('.benji-x'),caixa=modal.querySelector('.benji-caixa');
document.body.appendChild(modal);
function label(){btn.setAttribute('aria-label',tr(st.playing?'stop':'play'));btn.setAttribute('aria-pressed',String(st.playing));icon.innerHTML=st.playing?STOP:PLAY;
 maxB.setAttribute('aria-label',tr('max'));maxB.title=tr('max');xB.setAttribute('aria-label',tr('close'))}
function unlock(){if(!ac){init();out.gain.value=0}if(ac.state==='suspended'){const r=ac.resume();if(r&&r.catch)r.catch(()=>{})}}
let glideT=null;
function toggle(){
 unlock();st.playing=!st.playing;const t=ac.currentTime;
 out.gain.cancelScheduledValues(t);out.gain.setValueAtTime(out.gain.value,t);
 if(st.playing){out.gain.linearRampToValueAtTime(VOLUME,t+0.25);step=0;next=t+0.06;applyFx();tick();timer=setInterval(tick,25);
  glideT=setInterval(()=>{const d=st.target-st.morph;if(Math.abs(d)>1e-4)st.morph+=clamp(d,-0.012,0.012);
   if(queue.length>64)queue=queue.filter(q=>q.t>ac.currentTime-0.2)},30)}
 else{out.gain.linearRampToValueAtTime(0,t+0.3);clearInterval(timer);clearInterval(glideT);timer=glideT=null;queue=[]}
 label();if(!raf)raf=requestAnimationFrame(frame)}
function grow(on){wrap.classList.toggle('grande',on);if(!raf)raf=requestAnimationFrame(frame)}
// one tap waits a beat to see whether a second one follows; the audio is unlocked inside the tap itself (iOS)
let tapT=null;
btn.addEventListener('click',()=>{unlock();
 if(tapT){clearTimeout(tapT);tapT=null;grow(!wrap.classList.contains('grande'));return}
 tapT=setTimeout(()=>{tapT=null;toggle()},260)});
let lastFocus=null;
function openFull(){
 if(st.playing)toggle();grow(false);lastFocus=document.activeElement;
 const f=document.createElement('iframe');f.title='Benji the Banger';f.src='benji-completo.html';f.allow='autoplay';caixa.appendChild(f);
 modal.hidden=false;document.documentElement.style.overflow='hidden';xB.focus()}
function closeFull(){if(modal.hidden)return;const f=caixa.querySelector('iframe');if(f)f.remove();modal.hidden=true;document.documentElement.style.overflow='';
 (lastFocus&&lastFocus.focus?lastFocus:btn).focus()}
maxB.addEventListener('click',openFull);xB.addEventListener('click',closeFull);
modal.addEventListener('click',e=>{if(e.target===modal)closeFull()});
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!modal.hidden)closeFull();else if(wrap.classList.contains('grande'))grow(false)});
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.data==='benji-fechar')closeFull()});
label();

/* ---------- disc ---------- */
const cx=cv.getContext('2d');let S=0,raf=0,rot=0,clock=0,pulse=0;
function size(){const dpr=Math.min(2,window.devicePixelRatio||1),w=btn.clientWidth||64;if(w!==S){S=w;cv.width=Math.round(w*dpr);cv.height=Math.round(w*dpr);cx.setTransform(dpr,0,0,dpr,0,0)}}
const fq=new Uint8Array(512);
function frame(){
 raf=0;size();const h=hue(st.morph),live=!!(ac&&st.playing),R=S/2,big=S>100;
 if(live){an.getByteFrequencyData(fq);const now=ac.currentTime,keep=[];for(const q of queue){if(q.t<=now){if(q.i===0)pulse=1}else keep.push(q)}queue=keep}
 clock+=1/60;if(!reduce||live)rot+=live?0.012+st.psy*0.02:0.004;
 cx.fillStyle=`hsl(${h},60%,${live?6:5}%)`;cx.fillRect(0,0,S,S);
 const r0=R*(0.3+pulse*0.08),N=big?60:24;cx.lineCap='round';cx.lineWidth=Math.max(1.4,R*(big?0.035:0.07));
 for(let k=0;k<N;k++){const v=live?fq[2+Math.floor((k/N)**2*220)]/255:0.25+0.12*Math.sin(k*0.7*(24/N)+clock*(reduce?0:1.2));
  cx.strokeStyle=`hsl(${(h+k*6*(24/N)+clock*25)%360},95%,${48+v*22}%)`;
  for(const sg of [1,-1]){const a=rot*sg+sg*k/N*Math.PI;cx.beginPath();cx.moveTo(R+Math.cos(a)*r0,R+Math.sin(a)*r0);cx.lineTo(R+Math.cos(a)*(r0+v*R*0.62),R+Math.sin(a)*(r0+v*R*0.62));cx.stroke()}}
 const g=cx.createRadialGradient(R,R,0,R,R,r0);g.addColorStop(0,`hsla(${h},95%,62%,${0.55+pulse*0.4})`);g.addColorStop(1,`hsla(${h},95%,40%,0)`);cx.fillStyle=g;cx.beginPath();cx.arc(R,R,r0,0,Math.PI*2);cx.fill();
 if(big){cx.textAlign='center';cx.textBaseline='middle';cx.font=`700 ${Math.round(R*0.11)}px system-ui,sans-serif`;cx.fillStyle='rgba(255,255,255,.75)';
  cx.fillText(['Ibérico','Techno holandês','Industrial alemão'][(()=>{const w=weights(st.morph);return w.indexOf(Math.max(...w))})()],R,R*1.78)}
 pulse*=0.85;
 if(live||!reduce||S!==(btn.clientWidth||64))raf=requestAnimationFrame(frame)}
raf=requestAnimationFrame(frame);
})();
