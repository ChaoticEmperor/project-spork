# reads m1.json and m2.json written by moves.cjs from the folder given, prints lifts and slides, draws moves.png there (needs cairocffi)
import json,numpy as np,cairocffi as C,sys
S=sys.argv[1];D={}
for f in('m1','m2'):D.update(json.load(open(f'{S}/{f}.json')))
W,H=1500,1500;s=C.ImageSurface(C.FORMAT_ARGB32,W,H);c=C.Context(s);c.set_source_rgb(1,.975,.93);c.paint();col=[(.93,.62,.05),(.05,.42,.45)]
def txt(x,y,t,z=18,b=False):
    c.select_font_face('DejaVu Sans',C.FONT_SLANT_NORMAL,C.FONT_WEIGHT_BOLD if b else C.FONT_WEIGHT_NORMAL);c.set_font_size(z);c.set_source_rgb(.15,.14,.17);c.move_to(x,y);c.show_text(t)
GO=.8
for q,m in enumerate(('start','stop','turn','jump','crouch')):
    R=D[m];t=np.array([r['t'] for r in R])-GO
    for k_,k in enumerate('ob'):
        A=np.array([r[k] for r in R]);out=[];downs=[]
        for f in(0,1):
            F=A[:,1+f];T=A[:,3+f];on=(F[:,1]<np.percentile(F[:,1],5)+.02)|(T[:,1]<np.percentile(T[:,1],5)+.02)
            i=0;on=on.copy()
            while i<len(on):
                e=i
                while e<len(on) and on[e]==on[i]:e+=1
                if e-i<5 and i>0 and e<len(on):on[i:e]=on[i-1]
                i=e
            downs.append(on);B=T
            slide=sum(np.hypot(*(B[i+1,[0,2]]-B[i,[0,2]])) for i in range(len(on)-1) if on[i] and on[i+1] and t[i]>0)
            lifts=[(round(float(t[i]),2)) for i in range(1,len(on)) if on[i-1] and not on[i] and t[i]>-.02]
            out.append(f'{"LR"[f]}: lifts {lifts} slides {slide*100:.0f} cm highest {100*(F[t>0,1].max()-F[:,1].min()):.0f} cm')
        P=A[:,0];print(m,'ours ' if k=='o' else 'baked',' | '.join(out),f'| hips low {P[t>0,1].min():.2f} high {P[t>0,1].max():.2f} moves {np.hypot(*(P[-1,[0,2]]-P[t>=0][0,[0,2]])):.2f} m')
        x0=30+k_*740;y0=60+q*290;txt(x0,y0-22,f'{m}: {"ours" if k=="o" else "baked"}',19,True)
        g=(t>-.2)&(t<{'start':2.4,'stop':2.4,'turn':2.4,'jump':2.2,'crouch':2.6}[m])
        # height of each ankle over time
        sx=700/2.8;sy=200
        c.set_source_rgb(.7,.65,.6);c.set_line_width(1.5);c.move_to(x0,y0+215);c.line_to(x0+700,y0+215);c.stroke()
        for f in(0,1):
            F=A[:,1+f];lo=F[:,1].min();I=np.where(g)[0]
            for i in I[:-1]:
                c.set_line_width(7 if downs[f][i] else 3);c.set_source_rgba(*col[f],.9);yy=y0+(205 if f else 215)
                c.move_to(x0+(t[i]+.2)*sx,yy-(F[i,1]-lo)*sy*1.6);c.line_to(x0+(t[i+1]+.2)*sx,yy-(F[i+1,1]-lo)*sy*1.6);c.stroke()
txt(30,1490,'height of each ankle over 2.4 s. yellow = left, green = right, thick = on the ground',18);s.write_to_png(f'{S}/moves.png')
