import sys,json,os,struct,time,http.client,urllib.request,urllib.parse,threading,datetime as d,concurrent.futures as cf
name,lat0,lat1,a,b,thr=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),sys.argv[4],sys.argv[5],int(sys.argv[6])
T0=time.time();BUD=500
RE="orpheus-zeus/Zeus-API-forecasts";os.makedirs("fc",exist_ok=True)
runs={x["path"].split("/")[1] for x in json.load(open("runs.json"))}
i0=round((lat0+90)*4);i1=round((lat1+90)*4);ROW=1440*4;STEP=721*ROW
OFF=int(open("off.txt").read())
loc=threading.local()
def rng(u,s,n):
    for k in range(5):
        try:
            p=urllib.parse.urlsplit(u)
            if getattr(loc,"h",None)!=p.netloc: loc.c=http.client.HTTPSConnection(p.netloc,timeout=20);loc.h=p.netloc
            loc.c.request("GET",p.path+"?"+p.query,headers={"Range":f"bytes={s}-{s+n-1}"});r=loc.c.getresponse();x=r.read()
            if r.status==206 and len(x)==n:return x
            raise IOError(r.status)
        except Exception:
            loc.h=None
            if k==4: raise
            time.sleep(.5*2**k)
def one(run,ex):
    fn=f"fc/{name}_{run}.json"
    if os.path.exists(fn):return "have"
    L=json.load(urllib.request.urlopen(f"https://huggingface.co/api/datasets/{RE}/tree/main/2m_temperature/{run}",timeout=30))
    L=[x for x in L if x["path"].endswith(".nc")];x=sorted(L,key=lambda x:x["path"])[0]
    if x["size"]!=1499246731:return "size?"
    r=urllib.request.urlopen(urllib.request.Request(f"https://huggingface.co/datasets/{RE}/resolve/main/{x['path']}",headers={"Range":"bytes=0-0"}),timeout=30);u=r.geturl()
    hs=[dd*24+h for dd in range(15) for h in(12,13,14,15)]
    f=lambda t:rng(u,OFF+t*STEP+i0*ROW,(i1-i0+1)*ROW)
    out=dict(zip(hs,ex.map(f,hs)))
    keep={}
    for cn,(la,lo) in json.load(open("cities.json")).items():
        i=round((la+90)*4)
        if not i0<=i<=i1:continue
        j=round((lo+180)*4);o=(i-i0)*ROW+j*4
        keep[cn]=[max(struct.unpack_from("<f",out[dd*24+h],o)[0] for h in(12,13,14,15)) for dd in range(15)]
    json.dump(keep,open(fn,"w"));return "ok"
day=d.date.fromisoformat(a);E=d.date.fromisoformat(b);st={}
with cf.ThreadPoolExecutor(thr) as ex:
    while day<=E and time.time()-T0<BUD:
        r=day.strftime("%Y%m%d")+"00"
        try:s=one(r,ex) if r in runs else "norun"
        except Exception as e:s="err "+repr(e)[:60]
        st[s]=st.get(s,0)+1;day+=d.timedelta(1)
print(name,a,b,"reached",day,st,round(time.time()-T0),"s")
