"""Packs countryData.ts (build_map.py) into the app's web/src/features/map/country.ts, as ready SVG paths.

  python3 to_app.py countryData.ts web/src/features/map/country.ts
"""
import re,sys,json,math
t=open(sys.argv[1]).read()
g=lambda n:[[tuple(map(float,p.split(','))) for p in l.split()] for l in re.search(r'const '+n+r' = `(.*?)`',t,re.S)[1].split('\n')]
num=lambda v:re.sub(r'^(-?)0\.',r'\1.',f'{v:.1f}'.rstrip('0').rstrip('.')) if round(v,1) else '0'
def path(ls,z=''):
    out=''
    for l in ls:
        x,y=[round(v,1) for v in l[0]]; out+=f'M{num(x)} {num(y)}l'; first=True
        for p in l[1:]:
            a,b=round(p[0]-x,1),round(p[1]-y,1); x+=a;y+=b
            s=num(a); out+=('' if first or s[0]=='-' else ' ')+s; s=num(b); out+=('' if s[0]=='-' else ' ')+s; first=False
        out+=z
    return out
def thin(l,tol):
    keep={0,len(l)-1}; todo=[(0,len(l)-1)]
    while todo:
        i,j=todo.pop(); (ax,ay),(bx,by)=l[i],l[j]; dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy; m,k=0,None
        for q in range(i+1,j):
            u=max(0,min(1,((l[q][0]-ax)*dx+(l[q][1]-ay)*dy)/L)) if L else 0; d=math.hypot(l[q][0]-ax-u*dx,l[q][1]-ay-u*dy)
            if d>m: m,k=d,q
        if m>tol: keep.add(k); todo+=[(i,k),(k,j)]
    return [l[i] for i in sorted(keep)]
C=g('COAST'); K=g('LAKES'); inland=lambda l:(sum(p[0] for p in l)/len(l)<400 or sum(p[1] for p in l)/len(l)>500)
h=max(range(len(C[0])),key=lambda i:math.dist(C[0][i],C[0][0])); shore=thin(C[0][:h+1],5)[:-1]+thin(C[0][h:],5)
pk=json.loads(re.search(r'PEAKS[^=]*= (.*);',t)[1]); st=json.loads(re.search(r'STATES[^=]*= (.*);',t)[1]); P=re.search(r'PROJECTION = (\{.*\});',t)[1]; high=re.search(r'HIGH = ([\d.]+)',t)[1]
P=re.sub(r'(\d\.\d{9})\d+',r'\1',P)
q=lambda n,v,doc:f"\n/** {doc} */\nexport const {n} =\n  '{v}';\n"
open(sys.argv[2],'w').write(f"""// The country both maps are drawn on. Made by docs/design/drawings/434-maps-without-pins/source/
// (build_map.py, then to_app.py) from public domain data: the US Census Bureau's state borders
// (cb_2023_us_state_5m) and Natural Earth's lakes, rivers and mountain ranges. Do not edit by hand:
// the script checks what it draws against the source, to the mile.
//
// Everything is in a box COUNTRY_WIDE by COUNTRY_HIGH, on an Albers equal-area projection.

export const COUNTRY_WIDE = 1000;
export const COUNTRY_HIGH = {high};

/** The projection's numbers, for `project` in geo.ts. */
export const ALBERS = {P};
"""+q('COAST',path(C,'Z'),'The coast and the outer borders, as closed SVG paths.')+q('STATE_LINES',path(g('LINES')),'Where two states meet.')+q('RIVERS',path(g('RIVERS')),'The great rivers. Some run on outside the country: clip them to COAST.')+q('LAKES',path([l for l in K if not inland(l)],'Z'),'Lakes on the border: they go under the land.')+q('INLAND_LAKES',path([l for l in K if inland(l)],'Z'),'Lakes inside a state: they go over the land.')+q('PEAKS',' '.join(f'{x},{y}' for x,y in pk),'Mountains, as "x,y" pairs, only inside real ranges.')+q('STATES',' '.join(f'{a},{x},{y},{r}' for a,_,x,y,r in st),'Each state: letters, where it is widest, and the room there, as "WA,x,y,room".')+q('SHORE',' '.join(f'{num(x)},{num(y)}' for x,y in shore),'The mainland in few points, to ask whether a place is on land.'))
print(len(shore),'shore points')
