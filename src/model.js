// Математика 4x4 (вручную), генератор детали по Seed, проверка топологии
export function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

export const V3={
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  len:a=>Math.hypot(a[0],a[1],a[2]),
  norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];}
};

// Матрицы построчно: m[r*4+c], вектор-столбец: v' = M * v
export const M4={
  ident:()=>[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
  mul(a,b){const r=new Array(16).fill(0);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[i*4+k]*b[k*4+j];r[i*4+j]=s;}return r;},
  apply(m,v){return [
    m[0]*v[0]+m[1]*v[1]+m[2]*v[2]+m[3]*v[3],
    m[4]*v[0]+m[5]*v[1]+m[6]*v[2]+m[7]*v[3],
    m[8]*v[0]+m[9]*v[1]+m[10]*v[2]+m[11]*v[3],
    m[12]*v[0]+m[13]*v[1]+m[14]*v[2]+m[15]*v[3]];},
  translate:(x,y,z)=>[1,0,0,x, 0,1,0,y, 0,0,1,z, 0,0,0,1],
  scale:(x,y,z)=>[x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1],
  rotX(a){const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0, 0,c,-s,0, 0,s,c,0, 0,0,0,1];},
  rotY(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1];},
  rotZ(a){const c=Math.cos(a),s=Math.sin(a);return [c,-s,0,0, s,c,0,0, 0,0,1,0, 0,0,0,1];},
  // вращение вокруг оси P1P2: T(P1) * Rodrigues(u, theta) * T(-P1)
  rotAxis(p1,p2,th){
    const u=V3.norm(V3.sub(p2,p1)),x=u[0],y=u[1],z=u[2],c=Math.cos(th),s=Math.sin(th),t=1-c;
    const R=[t*x*x+c,   t*x*y-s*z, t*x*z+s*y, 0,
             t*x*y+s*z, t*y*y+c,   t*y*z-s*x, 0,
             t*x*z-s*y, t*y*z+s*x, t*z*z+c,   0,
             0,0,0,1];
    return M4.mul(M4.translate(p1[0],p1[1],p1[2]),M4.mul(R,M4.translate(-p1[0],-p1[1],-p1[2])));
  },
  lookAt(eye,target,up){
    const f=V3.norm(V3.sub(target,eye)),r=V3.norm(V3.cross(f,up)),u=V3.cross(r,f);
    return [r[0],r[1],r[2],-V3.dot(r,eye),
            u[0],u[1],u[2],-V3.dot(u,eye),
            -f[0],-f[1],-f[2],V3.dot(f,eye),
            0,0,0,1];
  },
  perspective(fov,aspect,n,f){
    const k=1/Math.tan(fov/2);
    return [k/aspect,0,0,0, 0,k,0,0, 0,0,(f+n)/(n-f),2*f*n/(n-f), 0,0,-1,0];
  },
  det3(m){return m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8]);}
};

// ----- триангуляция многоугольника с дыркой (мост + Ear Clipping) -----
function cross2(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
function segCross(p1,p2,p3,p4){
  const d1=cross2(p3,p4,p1),d2=cross2(p3,p4,p2),d3=cross2(p1,p2,p3),d4=cross2(p1,p2,p4);
  return ((d1>1e-9&&d2<-1e-9)||(d1<-1e-9&&d2>1e-9))&&((d3>1e-9&&d4<-1e-9)||(d3<-1e-9&&d4>1e-9));
}
function pointInPoly(p,poly){let ins=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])ins=!ins;}
  return ins;}
function inTri(p,a,b,c){const e=1e-9;return cross2(a,b,p)>=-e&&cross2(b,c,p)>=-e&&cross2(c,a,p)>=-e;}

// pos: id -> [x,y]; outer/hole: id'ы CCW. Возвращает тройки id (CCW)
function triangulateWithHole(pos,outer,hole){
  const n=outer.length,m=hole.length,O=outer.map(i=>pos[i]),H=hole.map(i=>pos[i]);
  const cand=[];
  for(let i=0;i<n;i++)for(let j=0;j<m;j++)cand.push([Math.hypot(O[i][0]-H[j][0],O[i][1]-H[j][1]),i,j]);
  cand.sort((a,b)=>a[0]-b[0]);
  let bi=-1,bj=-1;
  for(const [,i,j] of cand){
    let ok=true;
    for(let k=0;k<n&&ok;k++){const k2=(k+1)%n;if(k===i||k2===i)continue;if(segCross(O[i],H[j],O[k],O[k2]))ok=false;}
    for(let k=0;k<m&&ok;k++){const k2=(k+1)%m;if(k===j||k2===j)continue;if(segCross(O[i],H[j],H[k],H[k2]))ok=false;}
    if(!ok)continue;
    const mid=[(O[i][0]+H[j][0])/2,(O[i][1]+H[j][1])/2];
    if(!pointInPoly(mid,O)||pointInPoly(mid,H))continue;
    bi=i;bj=j;break;
  }
  if(bi<0)throw new Error('bridge not found');
  const hcw=hole.slice().reverse(),jj=hcw.indexOf(hole[bj]);
  const list=[];
  for(let k=0;k<=bi;k++)list.push(outer[k]);
  for(let k=0;k<m;k++)list.push(hcw[(jj+k)%m]);
  list.push(hcw[jj]);
  for(let k=bi;k<n;k++)list.push(outer[k]);
  const tris=[];let guard=0;
  while(list.length>3&&guard++<10000){
    const L=list.length;let done=false;
    for(let q=0;q<L&&!done;q++){
      const ia=list[(q+L-1)%L],ib=list[q],ic=list[(q+1)%L];
      if(ia===ib||ib===ic||ia===ic){list.splice(q,1);done=true;}
    }
    if(done)continue;
    for(let q=0;q<L&&!done;q++){
      const ia=list[(q+L-1)%L],ib=list[q],ic=list[(q+1)%L];
      const a=pos[ia],b=pos[ib],c=pos[ic];
      if(cross2(a,b,c)<=1e-9)continue;
      let ear=true;
      for(const id of list){if(id===ia||id===ib||id===ic)continue;if(inTri(pos[id],a,b,c)){ear=false;break;}}
      if(ear){tris.push([ia,ib,ic]);list.splice(q,1);done=true;}
    }
    if(!done)throw new Error('ear not found');
  }
  if(list.length===3&&cross2(pos[list[0]],pos[list[1]],pos[list[2]])>1e-9)tris.push([list[0],list[1],list[2]]);
  return tris;
}

// ----- генерация детали по Seed -----
export function generate(seed,layers){
  const rnd=mulberry32(seed|0), L=Math.max(1,layers|0);
  const N=5+Math.floor(rnd()*4), M=3+Math.floor(rnd()*4);
  const Rout=100, Rin=55+rnd()*20;
  const ring=[];for(let i=0;i<2*N;i++){const a=Math.PI*i/N,r=i%2?Rin:Rout;ring.push([r*Math.cos(a),r*Math.sin(a)]);}
  let dmin=1e9;
  for(let i=0;i<2*N;i++){const a=ring[i],b=ring[(i+1)%(2*N)];
    const ex=b[0]-a[0],ey=b[1]-a[1];dmin=Math.min(dmin,Math.abs(a[0]*ey-a[1]*ex)/Math.hypot(ex,ey));}
  let rhole=Rin*(0.3+0.28*rnd()); rhole=Math.min(rhole,0.6*dmin,0.6*Rin-1e-6);
  const shiftMax=0.9*dmin-rhole, shiftR=rnd()*shiftMax, shiftA=rnd()*2*Math.PI;
  const dx=shiftR*Math.cos(shiftA), dy=shiftR*Math.sin(shiftA);
  const phase=rnd()*2*Math.PI;
  const H=40+rnd()*40, twist=(15+rnd()*30)*Math.PI/180, taper=0.75+rnd()*0.2;
  const params={seed,N,M,Rout,Rin,rhole,dx,dy,H,twistDeg:twist*180/Math.PI,taper,layers:L};

  const hole=[];for(let j=0;j<M;j++){const a=phase+2*Math.PI*j/M;hole.push([rhole*Math.cos(a)+dx,rhole*Math.sin(a)+dy]);}
  const nO=2*N,vertices=[];
  const oi=(k,i)=>k*nO+i, hi=(k,j)=>(L+1)*nO+k*M+j;
  for(let k=0;k<=L;k++){const t=k/L,s=1+(taper-1)*t,a=twist*t,c=Math.cos(a),sn=Math.sin(a);
    for(const p of ring){const x=p[0]*s,y=p[1]*s;vertices.push([x*c-y*sn,x*sn+y*c,H*t,1]);}}
  for(let k=0;k<=L;k++){const t=k/L,s=1+(taper-1)*t,a=twist*t,c=Math.cos(a),sn=Math.sin(a);
    for(const p of hole){const x=p[0]*s,y=p[1]*s;vertices.push([x*c-y*sn,x*sn+y*c,H*t,1]);}}
  const tris=[];
  for(let k=0;k<L;k++){
    for(let i=0;i<nO;i++){const i2=(i+1)%nO,a=oi(k,i),b=oi(k,i2),c=oi(k+1,i2),d=oi(k+1,i);tris.push([a,b,d],[b,c,d]);}
    for(let j=0;j<M;j++){const j2=(j+1)%M,a=hi(k,j),b=hi(k,j2),c=hi(k+1,j2),d=hi(k+1,j);tris.push([a,d,b],[b,d,c]);}
  }
  const pos=[];for(let i=0;i<nO;i++)pos.push([ring[i][0],ring[i][1]]);for(let j=0;j<M;j++)pos.push(hole[j]);
  const capT=triangulateWithHole(pos,[...Array(nO).keys()],Array.from({length:M},(_,j)=>nO+j));
  const mapK=(id,k)=>id<nO?oi(k,id):hi(k,id-nO);
  for(const [a,b,c] of capT){tris.push([mapK(a,L),mapK(b,L),mapK(c,L)]);tris.push([mapK(a,0),mapK(c,0),mapK(b,0)]);}
  const es=new Set();
  for(const [a,b,c] of tris)for(const [p,q] of [[a,b],[b,c],[c,a]])es.add(p<q?p+'_'+q:q+'_'+p);
  const edges=[...es].map(s=>s.split('_').map(Number));
  return {vertices,triangles:tris,edges,params};
}

export function eulerCheck(mesh){
  const V=mesh.vertices.length,E=mesh.edges.length,F=mesh.triangles.length;
  return {V,E,F,chi:V-E+F};
}
