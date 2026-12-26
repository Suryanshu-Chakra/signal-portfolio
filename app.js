(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = $('#sceneCanvas');
  const ctx = canvas?.getContext('2d', { alpha: true });
  if (!canvas || !ctx) {
    console.error('SIGNAL could not initialise its main canvas.');
    document.documentElement.classList.add('signal-fallback');
    return;
  }
  let width = 0, height = 0, dpr = 1, raf = 0, lastFrame = 0;
  let currentScene = 'portrait', currentModel = [], targetModel = [], currentLines = [], targetLines = [];
  let portraitPoints = [], pointsReady = false, pointer = { x: -999, y: -999 }, scrollProgress = 0;
  const seeded = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // Deterministic ambient particles: drift and shimmer behind the identity without moving the portrait itself.
  const backgroundParticles = Array.from({ length: window.innerWidth < 760 ? 90 : 180 }, (_, i) => ({
    x: seeded(i * 13 + 3), y: seeded(i * 17 + 19), depth: .25 + seeded(i * 23 + 31) * .75,
    radius: .35 + seeded(i * 29 + 41) * .95, phase: seeded(i * 37 + 47) * Math.PI * 2,
    speed: .000018 + seeded(i * 43 + 53) * .00002
  }));
  // Keep the point count responsive so the visual stays smooth on ordinary laptops.
  const POINT_COUNT = window.innerWidth < 760 ? 5200 : 16000;
  const accent = '#f4f4f2';
  const img = new Image();
  img.src = 'assets/suryanshu-particle-map.png';

  const lerp = (a, b, t) => a + (b - a) * t;
  const fit = () => {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1.35 : 1.75);
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function makePortraitPoints() {
    // The identity is reconstructed from a monochrome particle map, not pasted as a photo.
    // The map contains the recognisable bust silhouette and facial detail as point-density data.
    const w = 550, h = 700, off = document.createElement('canvas');
    off.width = w; off.height = h;
    const c = off.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0, w, h);
    const pixels = c.getImageData(0, 0, w, h).data;
    const result = [];
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        const r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
        const lum = r * .299 + g * .587 + b * .114;
        // Near-black is the void around the bust; retain the grey/white particle field.
        if (lum < 76) continue;
        if (seeded(x + y * w) > .68) continue;
        const tone = Math.max(0, Math.min(1, (lum - 65) / 125));
        const nx = (x / w - .5) * 1.78;
        const ny = (.52 - y / h) * 2.16;
        const noise = seeded(x * 7 + y * 13) - .5;
        // Small depth variation gives the portrait volume without rotating the identity.
        const z = (tone - .36) * .42 + noise * .14 + Math.sin(x * .09 + y * .07) * .018;
        const shade = .13 + .87 * Math.pow(tone, .78);
        const size = .34 + .78 * Math.pow(tone, .82);
        result.push({ x: nx, y: ny, z, shade, size, phase: seeded(idx + 2) * Math.PI * 2 });
      }
    }
    return result;
  }

  function normalizePoints(points, n = POINT_COUNT) {
    if (!points.length) return Array.from({ length: n }, (_, i) => ({ x: (seeded(i) - .5) * 1.4, y: (seeded(i + 4) - .5) * 1.6, z: (seeded(i + 9) - .5) * .8, shade: .7, size: .7, phase: seeded(i + 12) * 6.28 }));
    return Array.from({ length: n }, (_, i) => {
      const p = points[Math.floor((i / n) * points.length) % points.length];
      return { ...p, phase: p.phase ?? seeded(i + 44) * 6.28 };
    });
  }

  function addRing(points, lines, radius, y, z, count = 72, tilt = 0) {
    const start = points.length;
    for (let i = 0; i < count; i++) {
      const a = i / count * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const yy = Math.sin(a) * radius * .33;
      points.push({ x, y: y + yy * Math.cos(tilt) - z * Math.sin(tilt), z: z + yy * Math.sin(tilt), size: .72, shade: .72, phase: a });
      lines.push([start + i, start + (i + 1) % count]);
    }
  }

  function makeModel(name) {
    const p = [], lines = [];
    const add = (x, y, z, size = .8, shade = .85) => { p.push({ x, y, z, size, shade, phase: seeded(p.length + 77) * 6.28 }); return p.length - 1; };
    const connect = (a, b) => lines.push([a, b]);
    const box = (cx, cy, cz, sx, sy, sz, detail = 7) => {
      const corners = [];
      for (let ix of [-1, 1]) for (let iy of [-1, 1]) for (let iz of [-1, 1]) corners.push(add(cx + ix * sx / 2, cy + iy * sy / 2, cz + iz * sz / 2, 1, .95));
      const pairs = [[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]];
      pairs.forEach(([a,b]) => connect(corners[a], corners[b]));
      for (let i = 0; i < detail; i++) {
        const t = (i + 1) / (detail + 1);
        add(cx - sx / 2 + sx * t, cy - sy / 2, cz - sz / 2, .55, .6);
        add(cx - sx / 2, cy - sy / 2 + sy * t, cz + sz / 2, .55, .6);
      }
    };
    const circle = (radius, y, z, count = 64, tilt = 0) => addRing(p, lines, radius, y, z, count, tilt);

    if (name === 'portrait') return { points: portraitPoints.length ? portraitPoints : [], lines: [] };
    if (name === 'bars') {
      const heights = [.44,.72,.59,1.05,.83,1.24,.93,1.38,.78];
      heights.forEach((h, i) => {
        const x = (i - 4) * .245;
        box(x, -.54 + h / 2, 0, .15, h, .22, 6);
        add(x, -.54 + h, .14, 1.25, 1);
      });
      for (let z = -2; z <= 2; z++) {
        const i = add(-1.15, -.56, z * .2, .45, .35), j = add(1.15, -.56, z * .2, .45, .35); connect(i,j);
      }
      circle(1.5, -.56, 0, 70, 0);
    } else if (name === 'funnel') {
      const radii = [1.12,.89,.66,.43], ys = [.68,.22,-.24,-.72];
      radii.forEach((r, k) => circle(r, ys[k], 0, 70, .1));
      for (let k=0;k<3;k++) for(let i=0;i<18;i++) {
        const a=i/18*Math.PI*2;
        const a1=add(Math.cos(a)*radii[k],ys[k],Math.sin(a)*radii[k],.8,.8);
        const a2=add(Math.cos(a)*radii[k+1],ys[k+1],Math.sin(a)*radii[k+1],.8,.8);connect(a1,a2);
      }
      for (let i=0;i<150;i++) { const t=seeded(i+2),a=seeded(i+5)*6.28,r=lerp(.2,1.15,t); add(Math.cos(a)*r,lerp(-.7,.8,t),(seeded(i+9)-.5)*.35,.45,.55); }
    } else if (name === 'inventory') {
      for(let row=0;row<4;row++) for(let col=0;col<5;col++) {
        const h=.22+seeded(row*19+col*5)*.72;
        box((col-2)*.39, -.54+h/2, (row-1.5)*.31, .23,h,.22,3);
      }
      circle(1.35,-.58,0,72,0);
    } else if (name === 'network' || name === 'people') {
      const n=name==='people'?72:110, ids=[];
      for(let i=0;i<n;i++) {
        const theta=seeded(i+31)*Math.PI*2, v=seeded(i+51)*2-1, rr=name==='people'?.45+seeded(i+77)*.85:.92;
        ids.push(add(Math.sqrt(1-v*v)*Math.cos(theta)*rr, v*1.12, Math.sqrt(1-v*v)*Math.sin(theta)*rr, 1+seeded(i+6), .55+seeded(i+2)*.4));
      }
      for(let i=0;i<ids.length;i++) {
        let near=[];for(let j=0;j<ids.length;j++){if(i===j)continue;const a=p[ids[i]],b=p[ids[j]],d=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;near.push([d,j]);}
        near.sort((a,b)=>a[0]-b[0]);near.slice(0,2).forEach((x)=>{if(x[0]<.22)connect(ids[i],ids[x[1]]);});
      }
      circle(1.4,0,0,80,.8);
      for(let i=0;i<10;i++) add((seeded(i+101)-.5)*2,(seeded(i+201)-.5)*2,(seeded(i+301)-.5)*2,.45,.35);
    } else if (name === 'dashboard' || name === 'grid') {
      box(-.56,.22,0,.95,.98,.12,8); box(.57,.22,0,.95,.98,.12,8);
      for(let i=0;i<5;i++) {const x=-.88+i*.16;const h=.12+seeded(i+77)*.42;const a=add(x,-.22, .08,.65,.8),b=add(x,-.22+h,.08,1,.95);connect(a,b);}
      let prev=-1;for(let i=0;i<12;i++){const x=.18+i*.07,y=-.22+seeded(i+21)*.7;const idx=add(x,y,.1,1.15,.95);if(prev>=0)connect(prev,idx);prev=idx;}
      circle(1.38,-.63,0,70,.12);
    } else if (name === 'signals') {
      let prev=-1;for(let i=0;i<130;i++){const x=(i/129-0.5)*2.5,y=Math.sin(i*.18)*.3+Math.sin(i*.052)*.23,z=(seeded(i+9)-.5)*.28;const idx=add(x,y,z,.7,.8);if(prev>=0)connect(prev,idx);prev=idx;}
      for(let i=0;i<65;i++){const x=(seeded(i+42)-.5)*2.2,y=(seeded(i+65)-.5)*1.9,z=(seeded(i+88)-.5)*.65;add(x,y,z,.6,.55);}
      circle(1.4,0,0,70,.5);
    } else if (name === 'flight') {
      let prev=-1;for(let i=0;i<120;i++){const t=i/119,x=(t-.5)*2.5,y=-.62+1.2*t+.16*Math.sin(t*7),z=.45*Math.sin(t*Math.PI*1.2);const idx=add(x,y,z,1,.95);if(prev>=0)connect(prev,idx);prev=idx;}
      // A simple wireframe aircraft silhouette near the trajectory's high point.
      const body=add(.55,.53,.35,1.4,1);const nose=add(.84,.56,.35,1,1);connect(body,nose);
      const wingL=add(.49,.53,-.28,1,1),wingR=add(.49,.53,.98,1,1);connect(body,wingL);connect(body,wingR);
      const tail=add(.28,.5,.35,1,1),tailL=add(.22,.5,.13,.8,1),tailR=add(.22,.5,.57,.8,1);connect(body,tail);connect(tail,tailL);connect(tail,tailR);
      circle(1.35,-.66,0,72,.2);
    } else if (name === 'orbit') {
      const core=add(0,0,0,2,1);
      for(let ring=0;ring<4;ring++){const r=.43+ring*.24;circle(r,0,0,72,ring*.55);for(let k=0;k<7;k++){const a=seeded(ring*19+k*7)*Math.PI*2;const n=add(Math.cos(a)*r,Math.sin(a)*r*.35,(seeded(k+ring*31)-.5)*.16,1,.95);connect(core,n);}}
    } else if (name === 'matrix') {
      for(let row=0;row<17;row++)for(let col=0;col<25;col++){const x=(col/24-.5)*2.3,y=(.5-row/16)*1.9,z=Math.sin(col*.31+row*.17)*.12;add(x,y,z,.7,.65+seeded(col+row*29)*.3);}
      circle(1.45,0,0,72,.4);
    } else {
      for(let i=0;i<120;i++){const a=i/120*Math.PI*2;add(Math.cos(a),Math.sin(a),Math.sin(a*3)*.2,.7,.8);}
    }
    return { points: p, lines };
  }

  let activeSceneSignature = '';
  let transitionTimer = 0;
  function triggerCircularTransition(index) {
    if (prefersReduced) return;
    const stage = $('#visualStage');
    if (stage) {
      stage.classList.remove('is-transitioning');
      void stage.offsetWidth;
      stage.classList.add('is-transitioning');
      window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(() => stage.classList.remove('is-transitioning'), 1100);
    }
    const contactVisual = $('.contact-portrait-mobile');
    if (contactVisual && String(index) === '08') {
      contactVisual.classList.remove('pulse');
      void contactVisual.offsetWidth;
      contactVisual.classList.add('pulse');
      window.setTimeout(() => contactVisual.classList.remove('pulse'), 1100);
    }
  }

  function setScene(name, title, sub, index) {
    const nextSignature = `${name || 'portrait'}|${index || ''}|${title || ''}`;
    if (activeSceneSignature && activeSceneSignature !== nextSignature) triggerCircularTransition(index);
    activeSceneSignature = nextSignature;
    currentScene = name || 'portrait';
    const scene = makeModel(currentScene);
    const sourceCount = Math.max(1, scene.points.length);
    targetModel = normalizePoints(scene.points, POINT_COUNT);
    targetLines = scene.lines.map(([a,b]) => [Math.min(POINT_COUNT-1, Math.round(a / sourceCount * POINT_COUNT)), Math.min(POINT_COUNT-1, Math.round(b / sourceCount * POINT_COUNT))]);
    if (!currentModel.length) currentModel = targetModel.map(p => ({ ...p }));
    $('#stageTitle').textContent = title || 'Suryanshu Chakra';
    $('#stageSub').textContent = sub || 'INTERACTIVE 3D FORM';
    $('#stageMode').textContent = currentScene === 'portrait' ? 'IDENTITY MODEL' : 'PROJECT / DATA MODEL';
    $('#stageIndex').textContent = `MODEL ${index || '01'} / ${currentScene.toUpperCase()}`;
  }

  function projectPoint(p, time, i) {
    const isPortrait = currentScene === 'portrait';
    let xx = p.x, yy = p.y, z2 = p.z;
    if (!isPortrait) {
      // Project sculptures keep their gentle, continuous 3D turn and cursor parallax.
      const pointerX = pointer.x >= 0 ? pointer.x / Math.max(1,width) - .5 : 0;
      const rotY = (prefersReduced ? 0 : time * .00011) + pointerX * .18;
      const rotX = (pointer.y < 0 ? 0 : (pointer.y / Math.max(1,height) - .5) * -.12);
      const x = p.x, y = p.y, z = p.z;
      xx = x * Math.cos(rotY) - z * Math.sin(rotY);
      const zz = x * Math.sin(rotY) + z * Math.cos(rotY);
      yy = y * Math.cos(rotX) - zz * Math.sin(rotX);
      z2 = y * Math.sin(rotX) + zz * Math.cos(rotX);
    }
    const perspective = 3.65 / (3.65 + z2);
    // The identity stays front-facing and does not revolve. Cursor interaction is a local
    // particle-field response only: particles softly part around the pointer, preserving the face.
    const scale = isPortrait ? Math.min(width * .46, height * .34) : Math.min(width * .37, height * .28);
    let sx = width * .5 + xx * scale * perspective;
    let sy = height * .49 - yy * scale * perspective;
    let interaction = 0;
    if (isPortrait && pointer.x >= 0 && pointer.x < width && pointer.y >= 0 && pointer.y < height) {
      // Depth parallax: points at different depths shift by different tiny amounts.
      // This gives the portrait a responsive 3D feel without turning the head.
      const px = pointer.x / Math.max(1, width) - .5;
      const py = pointer.y / Math.max(1, height) - .5;
      sx += px * (p.z || 0) * 24;
      sy -= py * (p.z || 0) * 18;
    }
    if (pointer.x >= 0 && pointer.x < width && pointer.y >= 0 && pointer.y < height) {
      const dx = sx - pointer.x, dy = sy - pointer.y, dist = Math.sqrt(dx * dx + dy * dy);
      const radius = isPortrait ? 148 : 110;
      if (dist < radius) {
        interaction = Math.pow(1 - dist / radius, 2);
        const push = (isPortrait ? 11 : 12) * interaction;
        sx += dx / (dist || 1) * push;
        sy += dy / (dist || 1) * push;
        if (isPortrait) z2 += interaction * .14;
      }
    }
    return { x: sx, y: sy, z: z2, perspective, interaction };
  }

  // Project a point on a tilted ellipse in 3D. The orbit path continuously moves,
  // while the identity model at its centre remains locked in its front-facing pose.
  function orbitPoint(angle, radius, flatten, tiltX, tiltY, cx, cy, base) {
    const x0 = Math.cos(angle) * radius;
    const y0 = Math.sin(angle) * radius * flatten;
    const z0 = 0;
    const y1 = y0 * Math.cos(tiltX) - z0 * Math.sin(tiltX);
    const z1 = y0 * Math.sin(tiltX) + z0 * Math.cos(tiltX);
    const x2 = x0 * Math.cos(tiltY) + z1 * Math.sin(tiltY);
    const z2 = -x0 * Math.sin(tiltY) + z1 * Math.cos(tiltY);
    const perspective = 3.65 / (3.65 + z2 * .22);
    return { x: cx + x2 * base * perspective, y: cy - y1 * base * perspective, z: z2 };
  }

  function drawOrbitalRings(time) {
    const cx = width * .5, cy = height * .49, base = Math.min(width * .47, height * .34);
    // [radius, flattening, X tilt, Y tilt, angular speed, phase]
    const ringSpecs = currentScene === 'portrait'
      ? [[1.38,.48,.38,-.24,.00023,.1],[1.25,.29,1.02,.32,-.00018,1.55],[1.52,.18,-.66,-.42,.00013,2.7]]
      : [[1.48,.4,.48,.17,.00019,.4],[1.2,.25,1.02,-.28,-.00015,1.8]];
    ringSpecs.forEach((spec, idx) => {
      const [r, flat, tiltX, tiltY, speed, phase] = spec;
      const angleOffset = (prefersReduced ? 0 : time * speed) + phase;
      // A restrained precession changes the ellipse plane in 3D; it never rotates the portrait.
      const liveTiltX = tiltX + (prefersReduced ? 0 : Math.sin(time * .00022 + phase) * .12);
      const liveTiltY = tiltY + (prefersReduced ? 0 : Math.cos(time * .00017 + phase) * .14);
      ctx.beginPath();
      for (let s = 0; s <= 220; s++) {
        const a = s / 220 * Math.PI * 2;
        const q = orbitPoint(a, r, flat, liveTiltX, liveTiltY, cx, cy, base);
        if (s === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = `rgba(255,255,255,${idx === 0 ? .19 : .105})`;
      ctx.lineWidth = idx === 0 ? .85 : .65;
      ctx.stroke();

      // A bright satellite and its short trail make the orbital movement easy to read.
      const direction = idx === 1 ? -1 : 1;
      const a = angleOffset * direction;
      for (let trail = 5; trail >= 0; trail--) {
        const tq = orbitPoint(a - trail * .035 * direction, r, flat, liveTiltX, liveTiltY, cx, cy, base);
        ctx.beginPath();
        ctx.arc(tq.x, tq.y, Math.max(.65, 2.05 - trail * .23), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${.58 - trail * .075})`;
        ctx.fill();
      }
      const satellite = orbitPoint(a, r, flat, liveTiltX, liveTiltY, cx, cy, base);
      ctx.beginPath();
      ctx.arc(satellite.x, satellite.y, idx === 0 ? 2.35 : 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(255,255,255,.8)';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  function drawBackground(time) {
    const pulse = prefersReduced ? 0 : Math.sin(time * .00032) * .008;
    const grad = ctx.createRadialGradient(width*.5,height*.48,10,width*.5,height*.48,Math.max(width,height)*.65);
    grad.addColorStop(0,`rgba(255,255,255,${.052 + pulse})`);
    grad.addColorStop(.42,'rgba(255,255,255,.016)');
    grad.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,width,height);

    const pointerX = pointer.x >= 0 ? pointer.x / Math.max(1,width) - .5 : 0;
    const pointerY = pointer.y >= 0 ? pointer.y / Math.max(1,height) - .5 : 0;
    backgroundParticles.forEach((particle, i) => {
      const drift = prefersReduced ? 0 : time * particle.speed;
      const x = ((particle.x + Math.sin(time * .00018 + particle.phase) * .009 * particle.depth - pointerX * .012 * particle.depth) % 1 + 1) % 1;
      const y = ((particle.y + drift - pointerY * .009 * particle.depth) % 1 + 1) % 1;
      const twinkle = prefersReduced ? .72 : .48 + .52 * (.5 + .5 * Math.sin(time * (.0008 + particle.depth * .00055) + particle.phase));
      const alpha = (.07 + particle.depth * .17) * twinkle;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x * width, y * height, particle.radius * (.72 + twinkle * .35), 0, Math.PI * 2);
      ctx.fill();
      // Occasional brighter, distant star gives the background a subtle depth field.
      if (i % 13 === 0) {
        ctx.globalAlpha = alpha * .55;
        ctx.fillRect(x * width - 2, y * height, 4, .45);
      }
    });
    ctx.globalAlpha = 1;
  }

  function draw(time) {
    if(!ctx || !width || !height)return;
    ctx.clearRect(0,0,width,height);drawBackground(time);drawOrbitalRings(time);
    if(!targetModel.length)return;
    const n=Math.min(currentModel.length,targetModel.length);const projected=new Array(n);
    for(let i=0;i<n;i++){
      const c=currentModel[i],t=targetModel[i];
      c.x=lerp(c.x,t.x,.055);c.y=lerp(c.y,t.y,.055);c.z=lerp(c.z,t.z,.055);c.shade=lerp(c.shade||.8,t.shade||.8,.06);c.size=lerp(c.size||.7,t.size||.7,.06);c.phase=t.phase||c.phase;
      projected[i]=projectPoint(c,time,i);
    }
    if(targetLines.length){
      ctx.lineWidth=.6;ctx.strokeStyle=currentScene==='portrait'?'rgba(255,255,255,.055)':'rgba(255,255,255,.19)';ctx.beginPath();
      targetLines.forEach(([a,b])=>{const pa=projected[a],pb=projected[b];if(!pa||!pb)return;ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);});ctx.stroke();
    }
    // Draw in stable point order. Sorting thousands of particles every frame is expensive
    // on lower-powered devices and is not necessary for this monochrome point-cloud effect.
    for(let i=0;i<n;i++){const p=currentModel[i],q=projected[i];const depth= Math.max(.28,Math.min(1.3,1-q.z*.35));const alpha=Math.max(.12,Math.min(.96,(p.shade||.7)*(.65+depth*.35)));const radius=Math.max(.35,(p.size||.7)*depth*(currentScene==='portrait'?1.02:.95) + (currentScene==='portrait' ? (q.interaction||0)*.32 : 0));
      ctx.globalAlpha=alpha;ctx.fillStyle=accent;ctx.beginPath();ctx.arc(q.x,q.y,radius,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
  }

  function loop(time=0){raf=requestAnimationFrame(loop);if(time-lastFrame<28)return;lastFrame=time;draw(time);drawThumbModels(time);drawContactPortrait();}
  function pointerMove(e){const r=canvas.getBoundingClientRect();pointer={x:e.clientX-r.left,y:e.clientY-r.top};$('#stageCoords').textContent=`X ${(pointer.x/r.width).toFixed(2)} / Y ${(pointer.y/r.height).toFixed(2)}`;}
  canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerleave',()=>{pointer={x:-999,y:-999};});
  window.addEventListener('resize',fit,{passive:true});
  img.onload=()=>{
    try { portraitPoints=normalizePoints(makePortraitPoints()); }
    catch (error) { console.error('SIGNAL portrait processing failed:', error); portraitPoints=normalizePoints([]); }
    pointsReady=true;
    setScene('portrait','Suryanshu Chakra','3D POINT-CLOUD IDENTITY / FIXED FRONT VIEW','01');
  };
  img.onerror=()=>{console.warn('SIGNAL portrait image could not be loaded. Using the geometric fallback.');portraitPoints=normalizePoints([]);pointsReady=true;setScene('portrait','Suryanshu Chakra','IDENTITY MODEL / PARTICLE FALLBACK','01');};

  const chapters=$$('.chapter'), navPoints=$$('.journey-point');
  const chapterObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      const chapter=entry.target, idx=chapters.indexOf(chapter);
      navPoints.forEach((p,i)=>p.classList.toggle('active',i===idx));
      $('#journeyCount').textContent=`${String(idx+1).padStart(2,'0')} / ${String(chapters.length).padStart(2,'0')}`;
      $('#journeyProgress').style.width=`${(idx/(chapters.length-1))*100}%`;
      if(chapter.id!=='projects') setScene(chapter.dataset.scene,chapter.dataset.title,chapter.dataset.sub,chapter.dataset.index);
      $('#topbar').classList.toggle('scrolled',window.scrollY>24);
    });
  },{rootMargin:'-42% 0px -42% 0px',threshold:0}) : null;
  if (chapterObserver) chapters.forEach(ch=>chapterObserver.observe(ch));
  else chapters.forEach((ch,idx)=>{ if(idx===0) setScene(ch.dataset.scene,ch.dataset.title,ch.dataset.sub,ch.dataset.index); });

  const projectObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      const row=entry.target;
      $$('.project-row').forEach(r=>r.classList.toggle('active',r===row));
      setScene(row.dataset.model,row.querySelector('h3')?.textContent,`PROJECT MODEL / ${row.dataset.project?.toUpperCase()}`,`04.${row.querySelector('.project-no')?.textContent||'01'}`);
    });
  },{rootMargin:'-43% 0px -43% 0px',threshold:0}) : null;
  if (projectObserver) $$('.project-row').forEach(row=>projectObserver.observe(row));
  else $$('.reveal').forEach(el=>el.classList.add('in'));

  const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('in');revealObserver.unobserve(entry.target);}}),{threshold:.12}) : null;
  if (revealObserver) $$('.reveal').forEach(el=>revealObserver.observe(el));
  navPoints.forEach(point=>point.addEventListener('click',e=>{e.preventDefault();$(point.getAttribute('href'))?.scrollIntoView({behavior:prefersReduced?'auto':'smooth'});}));

  const menuOverlay=$('#menuOverlay');
  const closeMenu=()=>{menuOverlay.classList.remove('open');menuOverlay.setAttribute('aria-hidden','true');document.body.classList.remove('menu-open');};
  $('#menuButton').addEventListener('click',()=>{menuOverlay.classList.add('open');menuOverlay.setAttribute('aria-hidden','false');document.body.classList.add('menu-open');});
  $('#menuClose').addEventListener('click',closeMenu);
  $$('.menu-items a').forEach(a=>a.addEventListener('click',closeMenu));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});

  const core=$('#cursorCore'), ring=$('#cursorRing');
  if(matchMedia('(pointer:fine)').matches){let x=0,y=0,rx=0,ry=0;window.addEventListener('mousemove',e=>{x=e.clientX;y=e.clientY;core.style.opacity='1';ring.style.opacity='1';});const cursorLoop=()=>{rx+=(x-rx)*.18;ry+=(y-ry)*.18;core.style.left=x+'px';core.style.top=y+'px';ring.style.left=rx+'px';ring.style.top=ry+'px';requestAnimationFrame(cursorLoop);};cursorLoop();$$('a,button').forEach(el=>{el.addEventListener('mouseenter',()=>ring.classList.add('hover'));el.addEventListener('mouseleave',()=>ring.classList.remove('hover'));});}


  // Small animated project sculptures: each row gets a lightweight perspective rendering of its own data model.
  const thumbModels = $$('.project-thumb').map(el => ({ el, ctx: el.getContext('2d'), model: makeModel(el.dataset.model), sized: false }));
  function drawThumbModels(time) {
    thumbModels.forEach(({el,ctx,model},idx) => {
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -80 || rect.top > window.innerHeight + 80) return;
      const d = Math.min(window.devicePixelRatio || 1, 1.3);
      const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
      if (el.width !== Math.round(w*d) || el.height !== Math.round(h*d)) { el.width=Math.round(w*d);el.height=Math.round(h*d); }
      ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
      const glow=ctx.createRadialGradient(w*.5,h*.48,2,w*.5,h*.48,Math.max(w,h)*.52);glow.addColorStop(0,'rgba(255,255,255,.07)');glow.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      const rot=(prefersReduced?0:time*.00022)+idx*.31,scale=Math.min(w*.32,h*.29),projected=model.points.map((p,i)=>{const x=p.x*Math.cos(rot)-p.z*Math.sin(rot),z=p.x*Math.sin(rot)+p.z*Math.cos(rot),pr=2.8/(2.8+z);return{x:w*.5+x*scale*pr,y:h*.48-p.y*scale*pr,z};});
      ctx.strokeStyle='rgba(255,255,255,.3)';ctx.lineWidth=.45;ctx.beginPath();model.lines.forEach(([a,b])=>{if(projected[a]&&projected[b]){ctx.moveTo(projected[a].x,projected[a].y);ctx.lineTo(projected[b].x,projected[b].y);}});ctx.stroke();
      projected.forEach((p,i)=>{ctx.globalAlpha=.35+Math.max(0,1-Math.abs(p.z))*.5;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(p.x,p.y,.65+(seeded(i+idx*71)*.55),0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
      ctx.beginPath();ctx.ellipse(w*.5,h*.56,w*.41,h*.18,Math.sin(rot)*.25,0,Math.PI*2);ctx.strokeStyle='rgba(255,255,255,.13)';ctx.stroke();
    });
  }

  // Mobile closing chapter: render the same portrait particle model again, not just a static photo.
  const contactCanvas=$('#contactCanvas');
  const contactCtx=contactCanvas?.getContext('2d');
  let contactPointer = { x: -999, y: -999 };
  contactCanvas?.addEventListener('pointermove', (e) => { const r = contactCanvas.getBoundingClientRect(); contactPointer = { x: e.clientX-r.left, y: e.clientY-r.top }; });
  contactCanvas?.addEventListener('pointerleave', () => { contactPointer = { x: -999, y: -999 }; });
  function fitContactCanvas(){if(!contactCanvas||!contactCtx)return;const r=contactCanvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.3);contactCanvas.width=Math.max(1,Math.round(r.width*d));contactCanvas.height=Math.max(1,Math.round(r.height*d));contactCtx.setTransform(d,0,0,d,0,0);}
  function drawContactPortrait(){
    if(!contactCanvas||!contactCtx||!pointsReady)return;
    const r=contactCanvas.getBoundingClientRect(),w=r.width,h=r.height;if(!w||!h)return;
    const stride=Math.max(1,Math.floor(portraitPoints.length/3000)),scale=Math.min(w*.39,h*.40);
    contactCtx.clearRect(0,0,w,h);
    const cx=w*.5,cy=h*.49;
    for(let i=0;i<portraitPoints.length;i+=stride){
      const p=portraitPoints[i],pr=3.2/(3.2+(p.z||0));
      let px=cx+p.x*scale*pr,py=cy-p.y*scale*pr;
      const dx=px-contactPointer.x,dy=py-contactPointer.y,dist=Math.sqrt(dx*dx+dy*dy);
      const influence=dist<105?Math.pow(1-dist/105,2):0;
      if(influence){px+=dx/(dist||1)*5*influence;py+=dy/(dist||1)*5*influence;}
      contactCtx.globalAlpha=.44+(p.shade||.7)*.48;
      contactCtx.fillStyle='#fff';contactCtx.beginPath();
      contactCtx.arc(px,py,Math.max(.45,(p.size||.7)*.72)+influence*.25,0,Math.PI*2);contactCtx.fill();
    }
    contactCtx.globalAlpha=1;
  }
  fitContactCanvas();window.addEventListener('resize',fitContactCanvas,{passive:true});

  // Loading screen completes after the portrait asset is ready, with a safe timeout fallback.
  let progress=0;const pct=$('#loaderPercent'),line=$('#loaderLine');const timer=setInterval(()=>{progress=Math.min(94,progress+Math.ceil(Math.random()*11));pct.textContent=String(progress).padStart(2,'0');line.style.width=progress+'%';if(progress>=94)clearInterval(timer);},75);
  let loaderFinished = false;
  function finishLoader(){
    if(loaderFinished)return; loaderFinished=true;
    if(pct)pct.textContent='100'; if(line)line.style.width='100%';
    setTimeout(()=>$('#loader')?.classList.add('done'),220);
  }
  window.addEventListener('load',()=>setTimeout(finishLoader,120));
  // Never leave the loading cover stuck when fonts or external network requests are slow.
  setTimeout(finishLoader,2400);
  if(img.complete&&img.naturalWidth)img.onload();
  fit();loop();
})();
