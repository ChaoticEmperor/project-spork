import json,sys,numpy as np
D={}
for f in sys.argv[1:]: D.update(json.load(open(f)))
for m,R in D.items():
    for k,name in (('o','ours'),('b','baked')):
        A=np.array([r[k] for r in R]);t=np.array([r['t'] for r in R]);hip=A[:,0]
        v=np.polyfit(t,hip[:,0],1)[0]
        leg=np.linalg.norm(A[:,1]-A[:,2],axis=1).mean()+np.linalg.norm(A[:,2]-A[:,3],axis=1).mean()
        rows=[]
        for s in (0,1):
            H=A[:,1+4*s];F=A[:,3+4*s];T=A[:,4+4*s];K=A[:,2+4*s]
            if k=='o':
                i=[r['side'].index(1 if s==0 else -1) for r in R];on=np.array([r['touch'][j] for r,j in zip(R,i)])>0
            else:
                lo=np.minimum(F[:,1]-np.percentile(F[:,1],2),T[:,1]-np.percentile(T[:,1],2)); on=lo<0.02
            # close holes shorter than 4 frames
            on=on.copy();j=0
            while j<len(on):
                e=j
                while e<len(on) and on[e]==on[j]: e+=1
                if e-j<5 and j>0 and e<len(on): on[j:e]=on[j-1]
                j=e
            land=[i for i in range(1,len(on)) if on[i] and not on[i-1]];off=[i for i in range(1,len(on)) if not on[i] and on[i-1]]
            for a in land:
                o=[x for x in off if x>a];n=[x for x in land if x>a]
                if not o or not n: continue
                o,n=o[0],n[0];rel=F[:,0]-H[:,0]
                sw=slice(o,n)
                d=lambda P,Q,i:np.degrees(np.arctan2(Q[i,0]-P[i,0],-(Q[i,1]-P[i,1])))
                kn=lambda i:d(H,K,i)-d(K,F,i)
                rows.append([rel[a],rel[o],T[o,0]-H[o,0],(n-a)/120,(o-a)/120,F[sw,1].max()-F[a:o,1].min(),rel[sw].max(),rel[sw].min(),F[a,0],kn(a),max(kn(i) for i in range(a,o)),max(kn(i) for i in range(o,n)),d(H,K,a),max(d(H,K,i) for i in range(o,n)),min(d(H,K,i) for i in range(a,n)),F[n,0]-F[a,0],F[o,0]-F[a,0]])
        r=np.array(rows);M=np.median(r,0);S=r.std(0)
        L=['ankle ahead of hip at landing','ankle vs hip at lift-off','toe joint vs hip at lift-off','stride time','ground time','highest ankle lift','furthest ahead in the air','furthest back in the air',None,'knee at landing','knee most on ground','knee most in the air','thigh fwd at landing','thigh most fwd','thigh most back','stride length','ankle slides while on ground']
        print(f'\n== {m} {name}: {v:.2f} m/s, leg {leg:.2f} m, strides {len(r)}, hip bob {hip[:,1].max()-hip[:,1].min():.3f}')
        for i,l in enumerate(L):
            if l: print(f'   {l:32s}{M[i]:8.2f}  ±{S[i]:.2f}')
        print(f'   in the air per step {M[3]/2-M[4]:.3f} s, travel on the ground {v*M[4]:.2f} m, travel in the air per step {v*(M[3]/2-M[4]):.2f} m, step {M[3]/2*v:.2f} m, {120/M[3]:.0f}/min')
