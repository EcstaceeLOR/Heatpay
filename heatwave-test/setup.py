import json,urllib.request,h5py,hdf5plugin,struct
from rr import R
json.dump({"Tunis":(36.75,10.25),"Kano":(12.0,8.5),"Maiduguri":(11.75,13.25),"Niamey":(13.5,2.0),"Ouagadougou":(12.25,-1.5),"Sokoto":(13.0,5.25)},open("cities.json","w"))
o=[]
for run in("2026081600","2026102000"):
    x=json.load(urllib.request.urlopen("https://huggingface.co/api/datasets/orpheus-zeus/Zeus-API-forecasts/tree/main/2m_temperature/"+run,timeout=30))[0]
    f=R("https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts/resolve/main/"+x["path"],x["size"]);h=h5py.File(f,"r");v=h["2m_temperature"]
    o.append(v.id.get_offset());print(run,"offset",o[-1],"Kano 14UTC day1",v[14,round((12+90)*4),round((8.5+180)*4)],"dtype",v.dtype.str)
assert o[0]==o[1];open("off.txt","w").write(str(o[0]))
