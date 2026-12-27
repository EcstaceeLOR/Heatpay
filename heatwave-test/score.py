import json,glob,datetime as d
T=json.load(open("truth.json"));D=d.date.fromisoformat
def thr(c):
    H=[(D(t).timetuple().tm_yday,v) for t,v in T[c].items() if v is not None and t<"2026"]
    m={}
    for y in range(1,367):
        w=sorted(v for k,v in H if min(abs(k-y),365-abs(k-y))<=15);m[y]=max(35,w[int(.95*len(w))])
    return m
TH={c:thr(c) for c in T}
hot=lambda c,x,v:v is not None and v>TH[c][x.timetuple().tm_yday]
F={}
for f in glob.glob("fc/*.json"):
    r=D(f[-15:-7][:4]+"-"+f[-15:-7][4:6]+"-"+f[-15:-7][6:8]) if False else None
    s=f.replace("\\","/").split("_")[-1][:8];r=D(f"{s[:4]}-{s[4:6]}-{s[6:]}")
    for c,v in json.load(open(f)).items():F.setdefault(c,{})[r]=[round(x-273.15,2) for x in v]
obs=lambda c,x:T[c].get(x.isoformat())
one=d.timedelta(1)
def events(c):
    a=min(F[c]);b=max(F[c])+14*one;o=[];r=[];x=a
    while x<=b+one:
        if x<=b and hot(c,x,obs(c,x)):r.append(x)
        else:
            if len(r)>=3:o.append((r[0],r[-1],max(obs(c,y) for y in r)))
            r=[]
        x+=one
    return o
def trig(c,r,lo):
    v=F[c][r]
    for k in range(lo,13):
        if all(hot(c,r+one*(k+j),v[k+j]) for j in range(3)):return k
for lo,lab in((2,"LIVE access, 2+ days notice"),(9,"FREE archive, 7 days late + 2 days notice")):
    print("\n==",lab);tot=[0,0,0,0]
    for c in F:
        runs=sorted(F[c]);al=ok=0;pay=[];until=None
        for r in runs:
            k=trig(c,r,lo)
            if k is None:continue
            w=[r+one*(k+j) for j in range(3)];g=sum(hot(c,x,obs(c,x)) for x in w)>=2
            al+=1;ok+=g
            if until is None or r>until:pay.append((str(r),str(w[0]),k,"RIGHT" if g else "FALSE"));until=w[2]+7*one
        base=n=0
        for r in runs:
            for k in range(lo,13):
                n+=1;base+=sum(hot(c,r+one*(k+j),obs(c,r+one*(k+j))) for j in range(3))>=2
        print(f"{c}: runs {len(runs)} alerts {al} right {ok} | random-day hit rate {base/n:.0%}");
        for p in pay:print("   first alert/payout: forecast",*p)
        for a,b,p in events(c):
            L=[]
            for r in runs:
                k0=(a-r).days
                if lo<=k0<=12:
                    v=F[c][r];L.append((k0,sum(hot(c,a+one*j,v[k0+j]) for j in range(3))>=2))
            e=[k for k,g in L if g]
            print(f"   event {a}..{b} peak {p:.1f}C: flagged at lead days {sorted(e,reverse=True)} of {sorted((k for k,_ in L),reverse=True)}")
print("\n== accuracy of daily max by lead (all cities): bias, mean abs error, persistence-free climatology error")
for k in(1,3,5,7,9,12,14):
    e=[];q=[]
    for c in F:
        for r in F[c]:
            x=r+one*k;o=obs(c,x)
            if o is None:continue
            e.append(F[c][r][k]-o)
            h=[T[c].get(f"{y}-{x:%m-%d}") for y in range(2016,2026)];h=[z for z in h if z is not None];q.append(abs(sum(h)/len(h)-o))
    print(k,"days: bias %+.2f MAE %.2f climatology %.2f n=%d"%(sum(e)/len(e),sum(map(abs,e))/len(e),sum(q)/len(q),len(e)))
