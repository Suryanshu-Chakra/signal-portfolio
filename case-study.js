(() => {
  const params = new URLSearchParams(location.search);
  const id = params.get('id') || 'ai-bi';
  const p = window.SIGNAL_PROJECTS?.[id];
  if (!p) { location.href = 'index.html#projects'; return; }
  const $ = s => document.querySelector(s);
  $('#caseCode').textContent = `CASE / ${p.number}`;
  $('#caseKicker').textContent = `${p.year} / ${p.category}`;
  $('#caseTitle').textContent = p.title;
  $('#caseSubtitle').textContent = p.subtitle;
  $('#caseChallenge').textContent = p.challenge;
  $('#caseApproach').innerHTML = p.approach.map(x => `<li>${x}</li>`).join('');
  $('#caseOutcome').textContent = p.outcome;
  if (p.caution) { $('#caseCaution').hidden = false; $('#caseCaution').textContent = p.caution; }
  document.title = `${p.title} — SIGNAL / Suryanshu Chakra`;
  const sourceLink = $('#caseSourceLink');
  if (sourceLink && p.repositoryUrl) { sourceLink.href = p.repositoryUrl; sourceLink.textContent = 'VIEW SOURCE REPOSITORY ↗'; }
  else if (sourceLink) { sourceLink.href = 'https://github.com/Suryanshu-Chakra'; sourceLink.textContent = 'GITHUB PROFILE ↗'; }
  p.stack.forEach(t => { const s=document.createElement('span');s.textContent=t;$('#caseStack').appendChild(s); });
  const canvas=$('#caseCanvas'),ctx=canvas.getContext('2d');let w=0,h=0,angle=0,drag=false,lastX=0;
  const pts=[],edges=[];const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
  const add=(x,y,z)=>{pts.push({x,y,z});return pts.length-1};const edge=(a,b)=>edges.push([a,b]);
  const ring=(r,y,z=0,n=80)=>{let start=pts.length;for(let i=0;i<n;i++){let a=i/n*Math.PI*2;add(Math.cos(a)*r,y+Math.sin(a)*r*.3,z);if(i)edge(start+i-1,start+i)}edge(start+n-1,start)};
  if(p.model==='bars'||p.model==='dashboard'){for(let i=0;i<9;i++){let x=(i-4)*.25,hh=.3+rnd(i+12)*1.1;let a=add(x,-.65,0),b=add(x,-.65+hh,0);edge(a,b);for(let k=0;k<10;k++)add(x+(rnd(i*99+k)-.5)*.15,-.65+rnd(i*61+k)*hh,(rnd(k+22)-.5)*.12)}ring(1.35,-.66,0,80)}
  else if(p.model==='funnel'){[1.1,.85,.6,.38].forEach((r,i)=>ring(r,.7-i*.42,0,72));for(let i=0;i<80;i++){let t=rnd(i+8),a=rnd(i+22)*6.28,r=.2+t*.9;add(Math.cos(a)*r,-.65+t*1.3,Math.sin(a)*r)}}
  else if(p.model==='inventory'){for(let r=0;r<4;r++)for(let c=0;c<5;c++){let x=(c-2)*.4,z=(r-1.5)*.32,y=-.4+ rnd(r*17+c)*.55;let ids=[add(x-.11,y-.1,z-.1),add(x+.11,y-.1,z-.1),add(x+.11,y+.1,z-.1),add(x-.11,y+.1,z-.1),add(x-.11,y-.1,z+.1),add(x+.11,y-.1,z+.1),add(x+.11,y+.1,z+.1),add(x-.11,y+.1,z+.1)];[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]].forEach(([a,b])=>edge(ids[a],ids[b]))}}
  else if(p.model==='flight'){let prev;for(let i=0;i<120;i++){let t=i/119,idx=add((t-.5)*2.6,-.6+t*1.25+.12*Math.sin(t*7),.4*Math.sin(t*3.8));if(prev!==undefined)edge(prev,idx);prev=idx}ring(1.3,-.67)}
  else {for(let i=0;i<140;i++){let theta=rnd(i+21)*6.28,v=rnd(i+49)*2-1,r=.55+rnd(i+9)*.55;add(Math.sqrt(1-v*v)*Math.cos(theta)*r,v*1.2,Math.sqrt(1-v*v)*Math.sin(theta)*r)}for(let i=0;i<pts.length;i++){let closest=[];for(let j=0;j<pts.length;j++){if(i===j)continue;let a=pts[i],b=pts[j],d=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;closest.push([d,j])}closest.sort((a,b)=>a[0]-b[0]);closest.slice(0,2).forEach(x=>{if(x[0]<.25)edge(i,x[1])})}ring(1.3,0,0,72)}
  function fit(){let r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);w=r.width;h=r.height;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)}
  function draw(){ctx.clearRect(0,0,w,h);let cx=w/2,cy=h/2,scale=Math.min(w*.35,h*.34),rot=angle+performance.now()*.00012;let q=pts.map(p=>{let x=p.x*Math.cos(rot)-p.z*Math.sin(rot),z=p.x*Math.sin(rot)+p.z*Math.cos(rot),pr=3.3/(3.3+z);return{x:cx+x*scale*pr,y:cy-p.y*scale*pr,z}});ctx.strokeStyle='rgba(255,255,255,.24)';ctx.lineWidth=.7;ctx.beginPath();edges.forEach(([a,b])=>{if(!q[a]||!q[b])return;ctx.moveTo(q[a].x,q[a].y);ctx.lineTo(q[b].x,q[b].y)});ctx.stroke();q.forEach((p,i)=>{ctx.globalAlpha=.46+Math.max(0,1-Math.abs(p.z))*.45;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(p.x,p.y,1+(rnd(i+8)*.5),0,6.28);ctx.fill()});ctx.globalAlpha=1;requestAnimationFrame(draw)}
  canvas.addEventListener('pointerdown',e=>{drag=true;lastX=e.clientX;canvas.setPointerCapture(e.pointerId)});canvas.addEventListener('pointermove',e=>{if(drag){angle+=(e.clientX-lastX)*.008;lastX=e.clientX}});canvas.addEventListener('pointerup',()=>drag=false);canvas.addEventListener('pointercancel',()=>drag=false);window.addEventListener('resize',fit);fit();draw();
})();
