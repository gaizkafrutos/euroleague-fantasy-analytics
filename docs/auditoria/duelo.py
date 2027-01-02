"""Cuántas veces acaba por delante el que más proyecta, según la ventaja.

Parejas del mismo puesto con lo que publicó la web antes de cada jornada. De
aquí salen los porcentajes de `web/src/lib/duel.ts`. Desde la raíz:

    python docs/auditoria/duelo.py
"""
import json,glob,itertools,collections,random,statistics as st,sys
sys.path.insert(0,"pipeline")
from efa.build import season_gamelog
g=season_gamelog("E2026"); g=g[g["played"]==True]
fp={(str(a),int(b)):c for a,b,c in zip(g["person_code"],g["round"],g["fantasy_points"])}
rows=[]
for f in sorted(glob.glob("data/processed/predictions/R*.json")):
    j=json.load(open(f,encoding="utf-8")); r=j["round"]
    if r>20: continue
    for p in j["players"]:
        if p["isCoach"] or p.get("availability")=="out" or p["projectedFp"] is None or p["projectedFp"]<6: continue
        v=fp.get((str(p["personCode"]),r)); rows.append((r,p["id"],p["position"],p["projectedFp"],v or 0,v is not None))
print(len(rows),sum(x[5] for x in rows)/len(rows))
names=["<1","1-2","2-4","4-7",">7"]
for both in (True,False):
  by=collections.defaultdict(lambda:[0,0,0,0.0]); byr=collections.defaultdict(list)
  for r in range(2,21):
    R=[x for x in rows if x[0]==r]
    for a,b in itertools.combinations(R,2):
        if a[2]!=b[2] or (both and not(a[5] and b[5])): continue
        if a[3]<b[3]: a,b=b,a
        q=a[3]-b[3]; k=0 if q<1 else 1 if q<2 else 2 if q<4 else 3 if q<7 else 4
        c=by[k]; c[0]+=1; c[1]+=a[4]>b[4]; c[2]+=a[4]==b[4]; c[3]+=a[4]-b[4]; byr[(k,r)].append(a[4]>b[4])
  print("juegan los dos" if both else "todos")
  for k in sorted(by):
    c=by[k]; rs=[sum(byr[(k,r)])/len(byr[(k,r)]) for r in range(2,21) if len(byr[(k,r)])>5]
    bs=sorted(st.mean(random.choices(rs,k=len(rs))) for _ in range(2000))
    print(names[k],c[0],round(c[1]/c[0],3),"emp",round(c[2]/c[0],3),"dif",round(c[3]/c[0],2),"ic",round(bs[50],3),round(bs[1950],3))
