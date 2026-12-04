// Mini3D modeling core (from Charlie's Mini3D tool): scripted low-poly modeling with
// bevels, subdivision, auto-smooth normals, mirror/array/radial/scatter and CSG booleans.
// The renderer is left out — models are converted to three.js with toThree().
import * as THREE from 'three';

const D = Math.PI / 180;
const ident = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
function mul(a, b) { const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k]; o[c*4+r] = s; }
  return o; }
function trs(p = [0,0,0], r = [0,0,0], s = [1,1,1]) {
  if (typeof s === 'number') s = [s,s,s];
  const [x,y,z] = r.map(v => v*D);
  const cx=Math.cos(x), sx=Math.sin(x), cy=Math.cos(y), sy=Math.sin(y), cz=Math.cos(z), sz=Math.sin(z);
  const m00=cy*cz+sy*sx*sz, m01=-cy*sz+sy*sx*cz, m02=sy*cx, m10=cx*sz, m11=cx*cz, m12=-sx, m20=-sy*cz+cy*sx*sz, m21=sy*sz+cy*sx*cz, m22=cy*cx;
  return [m00*s[0],m10*s[0],m20*s[0],0, m01*s[1],m11*s[1],m21*s[1],0, m02*s[2],m12*s[2],m22*s[2],0, p[0],p[1],p[2],1];
}
const det3 = m => m[0]*(m[5]*m[10]-m[9]*m[6]) - m[4]*(m[1]*m[10]-m[9]*m[2]) + m[8]*(m[1]*m[6]-m[5]*m[2]);
const xf = (m, x, y, z) => [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]];
const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], sc=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];}, lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function hex(c) { if (Array.isArray(c)) return c; c = String(c).replace('#',''); if (c.length===3) c=c.split('').map(h=>h+h).join('');
  const n = parseInt(c,16); return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]; }
export function rng(seed=1){let s=seed>>>0||1;return()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0,((s^s>>>7)>>>0)%100000)/100000);}
function phash(x,y,z,seed){let h=Math.imul(Math.round(x*1000)|0,73856093)^Math.imul(Math.round(y*1000)|0,19349663)^Math.imul(Math.round(z*1000)|0,83492791)^Math.imul(seed|0,2654435761);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967295;}
const vkey = v => Math.round(v[0]*1e4)+','+Math.round(v[1]*1e4)+','+Math.round(v[2]*1e4);

function quad(t,a,b,c,d){t.push([a,b,c],[a,c,d]);}
function weld(tris){const V=[],F=[],m=new Map();for(const t of tris)F.push(t.map(v=>{const k=vkey(v);let i=m.get(k);if(i===undefined){i=V.length;V.push(v.slice());m.set(k,i);}return i;}));return{V,F};}
function subdivide(tris, n) {
  for (let it = 0; it < n; it++) {
    const {V,F} = weld(tris), E = new Map(), ek = (a,b) => a<b ? a+'_'+b : b+'_'+a;
    F.forEach(f => { for (let k = 0; k < 3; k++) { const a=f[k], b=f[(k+1)%3], c=f[(k+2)%3], K=ek(a,b); const e=E.get(K)||{a,b,o:[]}; e.o.push(c); E.set(K,e); } });
    const nb = V.map(() => new Set()), bnb = V.map(() => []);
    for (const e of E.values()) { nb[e.a].add(e.b); nb[e.b].add(e.a); if (e.o.length === 1) { bnb[e.a].push(e.b); bnb[e.b].push(e.a); } }
    const NV = V.map((v,i) => { if (bnb[i].length >= 2) { const [p,q] = bnb[i]; return v.map((x,k) => .75*x + .125*(V[p][k]+V[q][k])); }
      const n = nb[i].size, b = n === 3 ? 3/16 : 3/(8*n), s = [0,0,0]; for (const j of nb[i]) for (let k=0;k<3;k++) s[k]+=V[j][k];
      return v.map((x,k) => (1-n*b)*x + b*s[k]); });
    const mid = new Map();
    for (const [K,e] of E) { const A=V[e.a], B=V[e.b];
      mid.set(K, e.o.length === 2 ? A.map((x,k) => .375*(x+B[k]) + .125*(V[e.o[0]][k]+V[e.o[1]][k])) : A.map((x,k) => (x+B[k])/2)); }
    tris = [];
    for (const [a,b,c] of F) { const ab=mid.get(ek(a,b)), bc=mid.get(ek(b,c)), ca=mid.get(ek(c,a));
      tris.push([NV[a],ab,ca],[ab,NV[b],bc],[ca,bc,NV[c]],[ab,bc,ca]); }
  }
  return tris;
}
function normals(tris, ang) {
  const fn = tris.map(t => cross(sub(t[1],t[0]), sub(t[2],t[0]))), fu = fn.map(norm);
  if (!ang) return fu.map(n => [n,n,n]);
  const c = Math.cos(Math.min(ang,180)*D), map = new Map();
  tris.forEach((t,i) => t.forEach(v => { const k = vkey(v); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }));
  return tris.map((t,i) => t.map(v => { const s = [0,0,0];
    for (const j of map.get(vkey(v))) if (ang >= 180 || dot(fu[i], fu[j]) >= c) { s[0]+=fn[j][0]; s[1]+=fn[j][1]; s[2]+=fn[j][2]; }
    return norm(s); }));
}
function earclip(p){const idx=p.map((_,i)=>i),out=[];let guard=0;
  const cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const inside=(q,a,b,c)=>cr(a,b,q)>=0&&cr(b,c,q)>=0&&cr(c,a,q)>=0;
  while(idx.length>3&&guard++<10000){let cut=false;
    for(let i=0;i<idx.length;i++){const ia=idx[(i+idx.length-1)%idx.length],ib=idx[i],ic=idx[(i+1)%idx.length],a=p[ia],b=p[ib],c=p[ic];
      if(cr(a,b,c)<=1e-9)continue; if(idx.some(j=>j!==ia&&j!==ib&&j!==ic&&inside(p[j],a,b,c)))continue;
      out.push([ia,ib,ic]);idx.splice(i,1);cut=true;break;}
    if(!cut)break;}
  if(idx.length===3)out.push(idx.slice());return out;}
const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i+1)%p.length]; a += u[0]*v[1]-v[0]*u[1]; } return a; };
function inset(p, d) {
  const n = p.length; return p.map((v,i) => { const a = p[(i+n-1)%n], b = p[(i+1)%n];
    const e1 = norm([v[0]-a[0], v[1]-a[1], 0]), e2 = norm([b[0]-v[0], b[1]-v[1], 0]);
    const n1 = [-e1[1], e1[0]], n2 = [-e2[1], e2[0]]; let m = [n1[0]+n2[0], n1[1]+n2[1]]; const l = Math.hypot(...m) || 1; m = [m[0]/l, m[1]/l];
    const k = d / Math.max(0.3, m[0]*n1[0] + m[1]*n1[1]); return [v[0]+m[0]*k, v[1]+m[1]*k]; }); }
function catmull(P, steps, closed) {
  const out = [], n = P.length, g = i => closed ? P[(i+n)%n] : P[Math.max(0, Math.min(n-1, i))], segs = closed ? n : n-1;
  for (let i = 0; i < segs; i++) { const p0=g(i-1), p1=g(i), p2=g(i+1), p3=g(i+2);
    for (let s = 0; s < steps; s++) { const t = s/steps, t2 = t*t, t3 = t2*t;
      out.push([0,1,2].map(k => .5*((2*p1[k]) + (-p0[k]+p2[k])*t + (2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2 + (-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3))); } }
  if (!closed) out.push(P[n-1].slice()); return out;
}
const circle = (r, n) => Array.from({length:n}, (_,i) => [Math.cos(i/n*2*Math.PI)*r, Math.sin(i/n*2*Math.PI)*r]);

const P = {
  box(o) { const [X,Y,Z] = (typeof o.size === 'number' ? [o.size,o.size,o.size] : o.size||[1,1,1]).map(v=>v/2), b = Math.min(o.bevel||0, X*.99, Y*.99, Z*.99), t = [];
    if (!b) { const v=(x,y,z)=>[x*X,y*Y,z*Z];
      quad(t,v(-1,-1,1),v(1,-1,1),v(1,1,1),v(-1,1,1));quad(t,v(1,-1,-1),v(-1,-1,-1),v(-1,1,-1),v(1,1,-1));
      quad(t,v(1,-1,1),v(1,-1,-1),v(1,1,-1),v(1,1,1));quad(t,v(-1,-1,-1),v(-1,-1,1),v(-1,1,1),v(-1,1,-1));
      quad(t,v(-1,1,1),v(1,1,1),v(1,1,-1),v(-1,1,-1));quad(t,v(-1,-1,-1),v(1,-1,-1),v(1,-1,1),v(-1,-1,1));return t; }
    const s = o.bevelSeg || 3, H = [X,Y,Z], I = H.map(h => h-b);
    const vals = k => { const a = []; for (let i = 0; i <= s; i++) a.push(-H[k] + b*i/s); for (let i = 0; i <= s; i++) a.push(I[k] + b*i/s); return a; };
    const proj = p => { const q = p.map((x,k) => Math.max(-I[k], Math.min(I[k], x))), d = sub(p,q), l = Math.hypot(...d); return l < 1e-9 ? p : add3(q, sc(d, b/l)); };
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1,1]) { const u = (ax+1)%3, w = (ax+2)%3, U = vals(u), W = vals(w);
      for (let i = 0; i < U.length-1; i++) for (let j = 0; j < W.length-1; j++) {
        const pt = (a,c) => { const p = [0,0,0]; p[ax] = sg*H[ax]; p[u] = U[a]; p[w] = W[c]; return proj(p); };
        let A = pt(i,j), B = pt(i+1,j), C = pt(i+1,j+1), Dd = pt(i,j+1);
        if (sg < 0) quad(t, A, Dd, C, B); else quad(t, A, B, C, Dd); } }
    return t.filter(tr => Math.hypot(...cross(sub(tr[1],tr[0]), sub(tr[2],tr[0]))) > 1e-10); },
  wedge(o){const[sx,sy,sz]=(o.size||[1,1,1]).map(v=>v/2),t=[];const v=(x,y,z)=>[x*sx,y*sy,z*sz];
    quad(t,v(1,-1,-1),v(-1,-1,-1),v(-1,1,-1),v(1,1,-1));quad(t,v(-1,-1,-1),v(1,-1,-1),v(1,-1,1),v(-1,-1,1));
    quad(t,v(-1,-1,1),v(1,-1,1),v(1,1,-1),v(-1,1,-1));t.push([v(1,-1,1),v(1,-1,-1),v(1,1,-1)],[v(-1,-1,-1),v(-1,-1,1),v(-1,1,-1)]);return t;},
  lathe(o){ const pts=o.points,n=o.seg||8,t=[],a0=(o.twist||0)*D;
    const at=(p,i)=>{const a=i/n*2*Math.PI+a0;return[p[0]*Math.cos(a),p[1],-p[0]*Math.sin(a)];};
    for(let j=0;j<pts.length-1;j++)for(let i=0;i<n;i++){const a=at(pts[j],i),b=at(pts[j],i+1),c=at(pts[j+1],i+1),d=at(pts[j+1],i);
      if(pts[j][0]<1e-6&&pts[j+1][0]<1e-6)continue; if(pts[j][0]<1e-6)t.push([a,c,d]);else if(pts[j+1][0]<1e-6)t.push([a,b,c]);else quad(t,a,b,c,d);}
    if(o.caps!==false){const f=pts[0],l=pts[pts.length-1];
      if(f[0]>1e-6)for(let i=0;i<n;i++)t.push([[0,f[1],0],at(f,i+1),at(f,i)]);
      if(l[0]>1e-6)for(let i=0;i<n;i++)t.push([[0,l[1],0],at(l,i),at(l,i+1)]);}
    return t;},
  cyl(o){ const h=o.h??1, rt=o.rTop??o.r??0.5, rb=o.rBot??o.r??0.5, b=Math.min(o.bevel||0, h/2*.99, Math.min(rt,rb)*.99);
    if (!b) return P.lathe({points:[[rb,-h/2],[rt,h/2]],seg:o.seg||8,twist:o.twist});
    const s = o.bevelSeg||3, pts = [[0,-h/2]];
    for (let k=0;k<=s;k++){const a=k/s*Math.PI/2; pts.push([rb-b+b*Math.sin(a), -h/2+b-b*Math.cos(a)]);}
    for (let k=0;k<=s;k++){const a=k/s*Math.PI/2; pts.push([rt-b+b*Math.cos(a), h/2-b+b*Math.sin(a)]);}
    pts.push([0,h/2]); return P.lathe({points:pts,seg:o.seg||8,twist:o.twist}); },
  cone(o){return P.cyl({...o,rTop:0,rBot:o.r??0.5,bevel:0});},
  sphere(o){const r=o.r??0.5,n=o.seg||8,k=o.rings||Math.max(3,n>>1),pts=[];
    for(let j=0;j<=k;j++){const a=-Math.PI/2+j/k*Math.PI;pts.push([Math.cos(a)*r,Math.sin(a)*r]);}
    pts[0][0]=0;pts[k][0]=0;return P.lathe({points:pts,seg:n,twist:o.twist});},
  torus(o){const R=o.R??0.5,r=o.r??0.15,n=o.seg||12,m=o.tube||6,t=[];
    const v=(i,j)=>{const a=i/n*2*Math.PI,b=j/m*2*Math.PI,q=R+r*Math.cos(b);return[q*Math.cos(a),r*Math.sin(b),-q*Math.sin(a)];};
    for(let i=0;i<n;i++)for(let j=0;j<m;j++)quad(t,v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1));return t;},
  plane(o){const[sx,sz]=(o.size||[1,1]).map(v=>v/2),t=[];quad(t,[-sx,0,sz],[sx,0,sz],[sx,0,-sz],[-sx,0,-sz]);return t;},
  extrude(o){ let p=o.points.map(q=>q.slice()); const d=(o.depth??1)/2, t=[];
    if (area2(p) < 0) p.reverse();
    const b = Math.min(o.bevel||0, d*.99), s = b ? (o.bevelSeg||2) : 1, rings = [];
    if (!b) rings.push([0,-d],[0,d]);
    else { for (let k=s;k>=0;k--){const a=k/s*Math.PI/2; rings.push([b*(1-Math.sin(a)), -(d-b+b*Math.cos(a))]);}
           for (let k=0;k<=s;k++){const a=k/s*Math.PI/2; rings.push([b*(1-Math.sin(a)), d-b+b*Math.cos(a)]);} }
    const R = rings.map(([ins,z]) => (ins ? inset(p,ins) : p).map(q => [q[0],q[1],z]));
    const tri = earclip(p), f = R[R.length-1], k = R[0];
    for (const [a,bb,c] of tri) { t.push([f[a],f[bb],f[c]]); t.push([k[a],k[c],k[bb]]); }
    for (let r = 0; r < R.length-1; r++) for (let i = 0; i < p.length; i++) { const j=(i+1)%p.length; quad(t, R[r][i], R[r][j], R[r+1][j], R[r+1][i]); }
    return t; },
  mesh(o){ return o.tris; },
  tube(o){
    let path = o.path.map(q=>q.slice()); const closed = !!o.closed;
    if (o.curve !== false && path.length > 2) path = catmull(path, o.steps||8, closed);
    const prof = o.profile || circle(o.r ?? 0.1, o.seg || 8), n = path.length, t = [], rings = [];
    let N = null;
    for (let i = 0; i < n; i++) {
      const a = path[closed ? (i-1+n)%n : Math.max(0,i-1)], b = path[closed ? (i+1)%n : Math.min(n-1,i+1)], T = norm(sub(b,a));
      if (!N) { const up = Math.abs(T[1]) < .9 ? [0,1,0] : [1,0,0]; N = norm(cross(cross(T,up),T)); }
      else N = norm(sub(N, sc(T, dot(N,T))));
      const B = cross(T, N), k = typeof o.scale === 'function' ? o.scale(i/(n-1)) : 1;
      rings.push(prof.map(([x,y]) => add3(path[i], add3(sc(N, x*k), sc(B, y*k)))));
    }
    const m = prof.length, last = closed ? n : n-1;
    for (let i = 0; i < last; i++) { const A = rings[i], Bq = rings[(i+1)%n]; for (let j = 0; j < m; j++) { const jj=(j+1)%m; quad(t, A[j], A[jj], Bq[jj], Bq[j]); } }
    if (!closed && o.caps !== false) { const tri = earclip(area2(prof) < 0 ? prof.slice().reverse() : prof), rev = area2(prof) < 0;
      const map = i => rev ? m-1-i : i, R0 = rings[0], R1 = rings[n-1];
      for (const [a,b,c] of tri) { t.push([R0[map(a)],R0[map(c)],R0[map(b)]]); t.push([R1[map(a)],R1[map(b)],R1[map(c)]]); } }
    return t; },
};

// ---------- CSG (BSP, after csg.js by Evan Wallace) ----------
const EPS = 1e-5;
class Plane { constructor(n,w){this.n=n;this.w=w;} static from(a,b,c){const n=norm(cross(sub(b,a),sub(c,a)));return new Plane(n,dot(n,a));}
  clone(){return new Plane(this.n.slice(),this.w);} flip(){this.n=sc(this.n,-1);this.w=-this.w;}
  split(poly,cf,cb,front,back){ let type=0; const types=[];
    for (const v of poly.v){const t=dot(this.n,v)-this.w, ty=t<-EPS?2:t>EPS?1:0; type|=ty; types.push(ty);}
    if (type===0) (dot(this.n,poly.plane.n)>0?cf:cb).push(poly); else if (type===1) front.push(poly); else if (type===2) back.push(poly);
    else { const f=[],b=[]; for(let i=0;i<poly.v.length;i++){const j=(i+1)%poly.v.length,ti=types[i],tj=types[j],vi=poly.v[i],vj=poly.v[j];
        if(ti!==2)f.push(vi); if(ti!==1)b.push(vi);
        if((ti|tj)===3){const t=(this.w-dot(this.n,vi))/dot(this.n,sub(vj,vi)),v=lerp(vi,vj,t);f.push(v);b.push(v);}}
      if(f.length>=3)front.push(new Poly(f,poly.s,poly.plane)); if(b.length>=3)back.push(new Poly(b,poly.s,poly.plane)); } } }
class Poly { constructor(v,s,pl){this.v=v;this.s=s;this.plane=pl?pl.clone():Plane.from(v[0],v[1],v[2]);} flip(){this.v=this.v.slice().reverse();this.plane.flip();} }
class Node { constructor(p){this.plane=null;this.front=null;this.back=null;this.polys=[];if(p)this.build(p);}
  invert(){for(const p of this.polys)p.flip();if(this.plane)this.plane.flip();if(this.front)this.front.invert();if(this.back)this.back.invert();const t=this.front;this.front=this.back;this.back=t;}
  clipPolygons(ps){if(!this.plane)return ps.slice();let f=[],b=[];for(const p of ps)this.plane.split(p,f,b,f,b);if(this.front)f=this.front.clipPolygons(f);b=this.back?this.back.clipPolygons(b):[];return f.concat(b);}
  clipTo(bsp){this.polys=bsp.clipPolygons(this.polys);if(this.front)this.front.clipTo(bsp);if(this.back)this.back.clipTo(bsp);}
  all(){let p=this.polys.slice();if(this.front)p=p.concat(this.front.all());if(this.back)p=p.concat(this.back.all());return p;}
  build(ps){if(!ps.length)return;if(!this.plane)this.plane=ps[0].plane.clone();const f=[],b=[];for(const p of ps)this.plane.split(p,this.polys,this.polys,f,b);
    if(f.length){if(!this.front)this.front=new Node();this.front.build(f);}if(b.length){if(!this.back)this.back=new Node();this.back.build(b);}} }
function csg(op, A, B) { const a = new Node(A), b = new Node(B);
  if (op === 'subtract') { a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.all()); a.invert(); }
  else if (op === 'union') { a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.all()); }
  else { a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a); a.build(b.all()); a.invert(); }
  return a.all(); }

// ---------- builder (the Mini3D scripting API) ----------
export const LOWPOLY = { on: true, maxSeg: 7, maxRings: 4 };
export function build(fn) {
  let parts = []; const stack = [ident()];
  let cur = '#cccccc', curMat = 'plastic';
  const top = () => stack[stack.length-1];
  const push = (m, f) => { stack.push(mul(top(), m)); try { f(); } finally { stack.pop(); } };
  function add(kind, o = {}) {
    if (LOWPOLY.on) { o = { ...o, bevel: 0, subdiv: 0, smooth: false };
      if (o.seg) o.seg = Math.min(o.seg, kind === 'torus' ? 8 : LOWPOLY.maxSeg); else if (kind !== 'box') o.seg = Math.min(6, LOWPOLY.maxSeg);
      if (o.rings) o.rings = Math.min(o.rings, LOWPOLY.maxRings); if (o.tube) o.tube = Math.min(o.tube, 3); }
    let tris = P[kind](o);
    if (o.subdiv) tris = subdivide(tris, Math.min(o.subdiv, 4));
    if (o.jitter) { const s = o.seed||7, j = o.jitter;
      tris = tris.map(t => t.map(([x,y,z]) => [x+(phash(x,y,z,s)-.5)*2*j, y+(phash(y,z,x,s+1)-.5)*2*j, z+(phash(z,x,y,s+2)-.5)*2*j])); }
    const m = mul(top(), trs(o.pos, o.rot, o.scale)), flip = det3(m) < 0;
    let w = tris.map(t => t.map(v => xf(m, ...v))); if (flip) w = w.map(t => [t[0], t[2], t[1]]);
    const def = { box: o.bevel ? 40 : 0, cyl: 40, cone: 40, sphere: 70, torus: 70, lathe: 40, tube: 70, extrude: o.bevel ? 40 : 0 }[kind] || 0;
    const smooth = o.smooth === true ? 180 : o.smooth === false ? 0 : (o.smooth ?? (o.subdiv ? 180 : def));
    parts.push({ kind, color: hex(o.color || cur), mat: o.mat || curMat, tris: w, smooth, name: o.name || kind });
    return api;
  }
  function boolOp(op, fa, fb, o = {}) {
    const saved = parts; parts = []; fa(api); const A = parts; parts = []; fb(api); const B = parts; parts = saved;
    const toPolys = (ps, owner) => ps.flatMap(p => p.tris.filter(t => Math.hypot(...cross(sub(t[1],t[0]),sub(t[2],t[0]))) > 1e-9).map(t => new Poly(t.map(v => v.slice()), owner || p)));
    const own = op === 'subtract' && !o.cutColor && A[0] ? A[0] : null;
    const merge = (ps, ow) => ps.map(p => toPolys([p], ow)).reduce((acc, q) => acc ? csg('union', acc, q) : q, null) || [];
    const res = csg(op, op === 'union' ? merge(A) : toPolys(A), merge(B, own));
    const groups = new Map();
    for (const p of res) { let g = groups.get(p.s); if (!g) groups.set(p.s, g = []); for (let i = 1; i < p.v.length-1; i++) g.push([p.v[0], p.v[i], p.v[i+1]]); }
    for (const [s, tris] of groups) parts.push({ kind: op, color: o.color ? hex(o.color) : s.color, mat: o.mat || s.mat, tris, smooth: o.smooth ?? Math.min(s.smooth, 40), name: o.name || s.name });
    return api;
  }
  const api = {
    color(c) { cur = c; return api; }, mat(m) { curMat = m; return api; },
    group(o, f) { if (typeof o === 'function') { f = o; o = {}; } push(trs(o.pos, o.rot, o.scale), () => f(api)); return api; },
    mirror(axis, f) { if (typeof axis === 'function') { f = axis; axis = 'x'; }
      f(api); push(trs([0,0,0],[0,0,0], [axis==='x'?-1:1, axis==='y'?-1:1, axis==='z'?-1:1]), () => f(api)); return api; },
    array(n, o, f) { let m = ident(); const step = trs(o.pos, o.rot, o.scale); for (let i = 0; i < n; i++) { push(m, () => f(api, i)); m = mul(m, step); } return api; },
    radial(n, f, o = {}) { for (let i = 0; i < n; i++) push(trs([0,0,0], [0, i*360/n + (o.offset||0), 0]), () => f(api, i)); return api; },
    scatter(n, o, f) { const r = rng(o.seed || 1), [w, d] = o.area || [10,10], pts = [], md = o.minDist || 0;
      for (let i = 0, tries = 0; i < n && tries < n*40; tries++) { const x = (r()-.5)*w, z = (r()-.5)*d;
        if (o.ring && Math.hypot(x,z) < o.ring) continue; if (pts.some(q => Math.hypot(q[0]-x, q[1]-z) < md)) continue;
        pts.push([x,z]); push(trs([x,0,z], [0, r()*360, 0]), () => f(api, i, r)); i++; } return api; },
    subtract: (a, b, o) => boolOp('subtract', a, b, o), union: (a, b, o) => boolOp('union', a, b, o), intersect: (a, b, o) => boolOp('intersect', a, b, o),
    rand: rng,
  };
  for (const k of Object.keys(P)) api[k] = o => add(k, o);
  fn(api);
  for (const p of parts) p.norms = normals(p.tris, p.smooth);
  return parts;
}

// ---------- Mini3D parts -> three.js ----------
// One merged BufferGeometry per material type, vertex-coloured, Mini3D normals kept.
const MAT_PROPS = {
  plastic: { roughness: 0.55, metalness: 0 }, metal: { roughness: 0.3, metalness: 0.85 }, wood: { roughness: 0.8, metalness: 0 },
  stone: { roughness: 0.95, metalness: 0 }, glass: { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55 },
  neon: { roughness: 0.4, metalness: 0, emissive: true }, brick: { roughness: 0.9 }, concrete: { roughness: 0.92 }, rubber: { roughness: 0.9 },
  ground: { roughness: 1 }, shingles: { roughness: 0.85 }, planks: { roughness: 0.8 }, bark: { roughness: 0.95 }, forest: { roughness: 1 },
  fabric: { roughness: 0.9 }, skin: { roughness: 0.6 }, hair: { roughness: 0.7 },
};
const matCache = {};
function threeMat(name) {
  if (matCache[name]) return matCache[name];
  if (LOWPOLY.on) {
    const p = MAT_PROPS[name] || {};
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: !!p.transparent, opacity: p.opacity ?? 1 });
    if (p.emissive) { m.emissive = new THREE.Color('#ffffff'); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb * 0.9;'); }; }
    return (matCache[name] = m);
  }
  const p = MAT_PROPS[name] || MAT_PROPS.plastic;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0, transparent: !!p.transparent, opacity: p.opacity ?? 1 });
  if (p.emissive) { m.emissive = new THREE.Color('#ffffff'); m.emissiveIntensity = 0.9; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;'); }; }
  return (matCache[name] = m);
}
const toLinear = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
export function toThree(parts, { shadows = true } = {}) {
  const byMat = new Map();
  for (const p of parts) { let l = byMat.get(p.mat); if (!l) byMat.set(p.mat, l = []); l.push(p); }
  const g = new THREE.Group();
  for (const [mat, list] of byMat) {
    let n = 0; for (const p of list) n += p.tris.length * 3;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let i = 0;
    for (const p of list) { const base = toLinear(p.color);
      p.tris.forEach((t, ti) => { const w = LOWPOLY.on ? 0.9 + ((ti * 2654435761 >>> 0) % 1000) / 1000 * 0.18 : 1, c = base.map((x) => x * w);
        t.forEach((v, k) => { pos.set(v, i * 3); nor.set(p.norms[ti][k], i * 3); col.set(c, i * 3); i++; }); }); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, threeMat(mat)); mesh.userData.mat = mat;
    mesh.castShadow = shadows && mat !== 'glass'; mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

// cache: build a Mini3D model once, clone it for every use
const modelCache = new Map();
export function model(key, fn) {
  if (!modelCache.has(key)) modelCache.set(key, toThree(build(fn)));
  return modelCache.get(key).clone();
}
