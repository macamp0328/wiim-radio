"""Reads shapefiles with the standard library alone."""
import struct
def dbf(path):
    b=open(path,'rb').read(); n,h,r=struct.unpack('<IHH',b[4:12]); f=[];o=32
    while b[o]!=0x0D:
        f.append((b[o:o+11].split(b'\0')[0].decode(),b[o+16])); o+=32
    out=[]
    for i in range(n):
        p=h+i*r+1; d={}
        for k,l in f: d[k]=b[p:p+l].decode('utf8','replace').strip().strip('\0'); p+=l
        out.append(d)
    return out
def shp(path):
    b=open(path,'rb').read(); o=100; out=[]
    while o<len(b):
        ln=struct.unpack('>I',b[o+4:o+8])[0]*2; c=b[o+8:o+8+ln]; o+=8+ln
        if struct.unpack('<I',c[:4])[0]==0: out.append([]); continue
        np,nt=struct.unpack('<II',c[36:44]); ps=list(struct.unpack('<%dI'%np,c[44:44+4*np]))+[nt]; q=44+4*np
        v=struct.unpack('<%dd'%(2*nt),c[q:q+16*nt]); pts=list(zip(v[::2],v[1::2]))
        out.append([pts[ps[i]:ps[i+1]] for i in range(np)])
    return out
def layer(d,name): return list(zip(dbf(f'{d}/{name}.dbf'),shp(f'{d}/{name}.shp')))
