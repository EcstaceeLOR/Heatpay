import io,json,urllib.request,time
class R(io.RawIOBase):
    """seekable HTTP range reader with block cache"""
    def __init__(s,url,size,bs=1<<16):
        s.size=size;s.p=0;s.bs=bs;s.c={};s.n=0;s.b=0
        q=urllib.request.Request(url,headers={"Range":"bytes=0-0"})
        r=urllib.request.urlopen(q,timeout=30); s.url=r.geturl()
    def readable(s):return True
    def seekable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0): s.p={0:o,1:s.p+o,2:s.size+o}[w];return s.p
    def fetch(s,a,b):
        for k in range(4):
            try:
                d=urllib.request.urlopen(urllib.request.Request(s.url,headers={"Range":f"bytes={a}-{b-1}"}),timeout=30).read(); s.n+=1;s.b+=len(d);return d
            except Exception:
                if k==3: raise
                time.sleep(1+k)
    def readinto(s,buf):
        n=min(len(buf),s.size-s.p)
        if n<=0:return 0
        i0=s.p//s.bs;i1=(s.p+n-1)//s.bs
        miss=[i for i in range(i0,i1+1) if i not in s.c]
        if miss:
            a,b=miss[0],miss[-1]; d=s.fetch(a*s.bs,min(s.size,(b+1)*s.bs))
            for i in range(a,b+1): s.c[i]=d[(i-a)*s.bs:(i-a+1)*s.bs]
        d=b"".join(s.c[i] for i in range(i0,i1+1)); o=s.p-i0*s.bs
        buf[:n]=d[o:o+n]; s.p+=n; return n
