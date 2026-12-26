import json,time,urllib.request
C={"Tunis":(36.75,10.25),"Kano":(12.0,8.5),"Maiduguri":(11.75,13.25),"Niamey":(13.5,2.0),"Ouagadougou":(12.25,-1.5),"Sokoto":(13.0,5.25)}
o={}
for n,(la,lo) in C.items():
    for k in range(5):
        try:
            r=json.load(urllib.request.urlopen(f"https://archive-api.open-meteo.com/v1/archive?latitude={la}&longitude={lo}&start_date=2016-01-01&end_date=2026-12-18&daily=temperature_2m_max&models=era5&timezone=UTC&elevation=nan&cell_selection=nearest",timeout=40))
            o[n]=dict(zip(r["daily"]["time"],r["daily"]["temperature_2m_max"]));print(n,r["latitude"],r["longitude"],len(o[n]));break
        except Exception as e: print(n,e);time.sleep(15)
    time.sleep(4)
json.dump(o,open("truth.json","w"))
