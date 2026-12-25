"""Makes the map's data (countryData.ts) from public domain sources, and checks the result against them.

  python3 build_map.py <folder of the four unpacked downloads> <countryData.ts>

US Census Bureau cb_2023_us_state_5m; Natural Earth ne_50m_lakes, ne_50m_rivers_lake_centerlines and
ne_10m_geography_regions_polys. Standard library only. Chosen by hand: which rivers and lakes to show, and where the Appalachians stop in the west.
"""
import sys,math,json,collections
sys.path.insert(0,__file__.rsplit('/',1)[0] if '/' in __file__ else '.')
from shp import layer
S,OUT=sys.argv[1:3]; rad=math.pi/180
s1,s2=math.sin(29.5*rad),math.sin(45.5*rad); n=(s1+s2)/2; C=math.cos(29.5*rad)**2+2*n*s1; R0=math.sqrt(C-2*n*math.sin(37.5*rad))/n
def raw(p):
    r=math.sqrt(C-2*n*math.sin(p[1]*rad))/n; t=n*(p[0]+96)*rad; return r*math.sin(t),-(R0-r*math.cos(t))
skip={'02','15','60','66','69','72','78'}
st={a['STUSPS']:(a['NAME'],r) for a,r in layer(S+'/states','cb_2023_us_state_5m') if a['STATEFP'] not in skip}
allp=[raw(p) for _,r in st.values() for q in r for p in q]
x0=min(p[0] for p in allp);x1=max(p[0] for p in allp);y0=min(p[1] for p in allp);y1=max(p[1] for p in allp);K=1000/(x1-x0)
def xy(p): a=raw(p); return ((a[0]-x0)*K,(a[1]-y0)*K)
def area(q): return abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(q,q[1:]+q[:1])))/2
def thin(l,tol):  # Douglas and Peucker
    keep={0,len(l)-1}; todo=[(0,len(l)-1)]
    while todo:
        i,j=todo.pop(); (ax,ay),(bx,by)=l[i],l[j]; dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy; m,k=0,None
        for q in range(i+1,j):
            t=max(0,min(1,((l[q][0]-ax)*dx+(l[q][1]-ay)*dy)/L)) if L else 0; d=math.hypot(l[q][0]-ax-t*dx,l[q][1]-ay-t*dy)
            if d>m: m,k=d,q
        if m>tol: keep.add(k); todo+=[(i,k),(k,j)]
    return [l[i] for i in sorted(keep)]
def calm(l,least):  # Visvalingam and Whyatt: drops the point that matters least first, so inlets close and spikes go
    l=list(l)
    while len(l)>4:
        a,i=min((abs((l[i][0]-l[i-1][0])*(l[i+1][1]-l[i-1][1])-(l[i+1][0]-l[i-1][0])*(l[i][1]-l[i-1][1]))/2,i) for i in range(1,len(l)-1))
        if a>=least or len(l)<9 and a>1: break
        del l[i]
    return l
# Shared borders: cut every ring where three lines meet, so that neighbours keep one and the same line.
MIN=22; rings=[]
for code,(_,r) in st.items():
    for q in r:
        if area([xy(p) for p in q])>=MIN: rings.append((code,q[:-1]))
near=collections.defaultdict(set)
for _,q in rings:
    for i,p in enumerate(q): near[p]|={q[i-1],q[(i+1)%len(q)]}
use=collections.Counter()
for _,q in rings:
    for i,p in enumerate(q): use[frozenset((p,q[(i+1)%len(q)]))]+=1
def node(p,q,i): return len(near[p])!=2 or use[frozenset((q[i-1],p))]!=use[frozenset((p,q[(i+1)%len(q)]))]
arcs={}
for code,q in rings:
    at=[i for i,p in enumerate(q) if node(p,q,i)] or [0]
    for a,b in zip(at,at[1:]+[at[0]+len(q)]):
        l=[q[i%len(q)] for i in range(a,b+1)]; key=min(tuple(l),tuple(l[::-1])); arcs.setdefault(key,set()).add(code)
TOL=0.9
def slim(l):
    f=[xy(p) for p in l]
    if l[0]==l[-1]:
        h=max(range(len(f)),key=lambda i:math.dist(f[i],f[0])); return thin(f[:h+1],TOL)[:-1]+thin(f[h:],TOL)
    return thin(f,TOL)
lines=[slim(l) for l,c in arcs.items() if len(c)>1 and c!={'DC','MD'} and c!={'DC','VA'}]
shore=lambda l: calm(thin([xy(p) for p in l],.25),4) if l[0]!=l[-1] else calm(thin([xy(p) for p in l[:len(l)//2+1]],.25),4)[:-1]+calm(thin([xy(p) for p in l[len(l)//2:]],.25),4)
outer=[shore(l) for l,c in arcs.items() if len(c)==1]
coast=[]
while outer:
    l=outer.pop()
    while l[0]!=l[-1]:
        k=next((i for i,o in enumerate(outer) if l[-1] in (o[0],o[-1])),None)
        if k is None: break
        o=outer.pop(k); l+= (o if o[0]==l[-1] else o[::-1])[1:]
    assert l[0]==l[-1],'open coast'
    coast.append(l[:-1])
coast.sort(key=area,reverse=True)
def ins(p,rs):
    c=False
    for r in rs:
        for (ax,ay),(bx,by) in zip(r,r[1:]+r[:1]):
            if (ay>p[1])!=(by>p[1]) and p[0]<(bx-ax)*(p[1]-ay)/(by-ay)+ax: c=not c
    return c
def off(p,rs): 
    b=1e9
    for r in rs:
        for (ax,ay),(bx,by) in zip(r,r[1:]+r[:1]):
            dx,dy=bx-ax,by-ay;L=dx*dx+dy*dy; t=max(0,min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/L)) if L else 0; b=min(b,math.hypot(p[0]-ax-t*dx,p[1]-ay-t*dy))
    return b
# A state's letters stand where it is widest: the point inside furthest from its borders.
names=[]
for code,(name,r) in st.items():
    if code=='DC': continue
    q=max(([xy(p) for p in x] for x in r),key=area); t=thin(q,.6); xs=[p[0] for p in t];ys=[p[1] for p in t]; best=(0,None)
    a,b,c,d=min(xs),max(xs),min(ys),max(ys)
    for i in range(1,26):
        for j in range(1,26):
            p=(a+(b-a)*i/26,c+(d-c)*j/26)
            if ins(p,[t]): e=off(p,[t]); best=max(best,(e,p))
    names.append([code,name,round(best[1][0],1),round(best[1][1],1),round(best[0],1)])
W,H=1000,(y1-y0)*K; land=coast
inbox=lambda p:-60<p[0]<W+60 and -60<p[1]<H+60
rivers=[]; WANT={'Mississippi':1,'Missouri':1,'Ohio':1,'Columbia':1,'Colorado':1,'Grande':1,'Arkansas':1,'Snake':1,'Tennessee':1,'Hudson':1,'Allegheny':1}
got=collections.Counter()
for a,r in layer(S+'/rivers','ne_50m_rivers_lake_centerlines'):
    nm=(a.get('name_en') or a.get('name') or '').replace(' River','').replace('Rio ','')
    if nm not in WANT: continue
    for l in r:
        f=[xy(p) for p in l if -126<p[0]<-65 and 24<p[1]<51]
        if len(f)>1: rivers.append(thin(f,TOL)); got[nm]+=1
print('rivers',dict(got))
lakes=[]
for a,r in layer(S+'/lakes','ne_50m_lakes'):
    q=r[0]
    if not all(-126<p[0]<-65 and 24<p[1]<51 for p in q): continue
    f=[xy(p) for p in q]
    if area(f)>25 and (off(f[0],coast)<90 or 'Salt' in a['name']) and (any(ins(p,land) for p in f) or 'ake' in a['name']):
        nm=a['name']
        if any(g in nm for g in ('Superior','Michigan','Huron','Erie','Ontario','Great Salt','Okeechobee','Champlain','St. Clair')): lakes.append((nm,thin(f,.5)))
print('lakes',[x for x,_ in lakes])
MTN=[(a['NAME'],[[xy(p) for p in q[:-1]] for q in r if all(-140<p[0]<-50 and 15<p[1]<75 for p in q)]) for a,r in layer(S+'/regions','ne_10m_geography_regions_polys') if a['FEATURECLA']=='Range/mtn']
MTN=[(m,r) for m,r in MTN if r and any(inbox(p) for q in r for p in q)]
print('ranges',[m for m,_ in MTN])
rs=[thin(q+q[:1],.8)[:-1] for _,r in MTN for q in r if len(q)>3]
# Natural Earth's Appalachians take in the low plateaus out to Nashville and Mississippi: only the real highland counts.
LOW=[[xy(p) for p in q] for q in ([(-92,36.6),(-84,36.6),(-84,39.5),(-92,39.5)],[(-91,31),(-85.5,31),(-85.5,36.7),(-91,36.7)])]
APP=[q for m,r in MTN if m.startswith('APPALACHIAN') for q in r]
highland=lambda x,y: not (ins((x,y),APP) and any(ins((x,y),[l]) for l in LOW))
peaks=[]; dx,dy=25,22; row=0; y=dy/2
while y<H:
    x=dx/2+(row%2)*dx/2
    while x<W:
        if ins((x,y),coast) and off((x,y),coast)>6 and any(ins((x,y),[q]) for q in rs) and highland(x,y): peaks.append([round(x),round(y)])
        x+=dx
    y+=dy; row+=1
print(len(peaks),'mountains')
# ---- the check: every real point against what is drawn, in miles
MI=3959/K
grid=collections.defaultdict(list)
for l in [c+c[:1] for c in coast]+lines:
    for a,b in zip(l,l[1:]):
        k=int(math.dist(a,b)//4)+1
        for g in {(int((a[0]+(b[0]-a[0])*i/k)//8),int((a[1]+(b[1]-a[1])*i/k)//8)) for i in range(k+1)}: grid[g].append((a,b))
worst=[]; sea=[]
for key in arcs:
    if arcs[key] in ({'DC','MD'},{'DC','VA'}): continue
    for p in key[::3]:
        q=xy(p); g=(int(q[0]//8),int(q[1]//8)); segs=[s for i in range(-2,3) for j in range(-2,3) for s in grid.get((g[0]+i,g[1]+j),())]
        (sea if len(arcs[key])==1 else worst).append(min((off(q,[list(s)]) for s in segs),default=99)*MI)
for w,v in ('state line',worst),('coast',sea): v.sort(); print(f'{len(v)} real {w} points: median {v[len(v)//2]:.1f} mi, 95% within {v[int(len(v)*.95)]:.1f}, worst {v[-1]:.1f} mi from the drawn line')
assert worst[-1]<4 and sea[-1]<30, 'the drawn line has strayed'
assert len(names)==48
F=lambda l:' '.join(f'{x:.1f},{y:.1f}' for x,y in l)
z=lambda ls:'\n'.join(F(l) for l in ls)
open(OUT,'w').write(f'''// Made by build_map.py from public domain data: US Census Bureau (cb_2023_us_state_5m) and Natural Earth
// (lakes, rivers and mountain ranges). Do not edit by hand. Points are in a box 1000 wide, on an Albers projection.
export const HIGH = {H:.1f};
export const PROJECTION = {{ n: {n!r}, c: {C!r}, r0: {R0!r}, x0: {x0!r}, y0: {y0!r}, k: {K!r} }};
export const COAST = `{z(coast)}`;
export const LINES = `{z(lines)}`;
export const RIVERS = `{z(rivers)}`;
export const LAKES = `{z([l for _,l in lakes])}`;
export const PEAKS: [number, number][] = {json.dumps(peaks)};
/** Letters, name, where the state is widest, and how much room is there. */
export const STATES: [string, string, number, number, number][] = {json.dumps(names)};
''')
import os; print(os.path.getsize(OUT)//1024,'KB;',len(coast),'pieces of land;',len(lines),'state lines; height',round(H))
