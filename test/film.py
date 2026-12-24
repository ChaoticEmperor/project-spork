# film strip: python3 film.py frames.json out.png [cols] [view: side|front|both] [spacing]
import json,sys
import cairocffi as cairo
import numpy as np
d=json.load(open(sys.argv[1])); out=sys.argv[2]; cols=int(sys.argv[3]) if len(sys.argv)>3 else 12
view=sys.argv[4] if len(sys.argv)>4 else 'side'
halves=d['half']; names=d['names']; frames=d['frames']; boxes=d.get('boxes',[])
S=95; W=int(1.55*S); H=int(2.25*S)
views=['side','front'] if view=='both' else [view]
rows=(len(frames)+cols-1)//cols
surf=cairo.ImageSurface(cairo.FORMAT_RGB24,cols*W,rows*H*len(views)); c=cairo.Context(surf); c.set_source_rgb(1,1,1); c.paint()
def R(q):
    x,y,z,w=q
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
corners=np.array([[a,b,e] for a in(-1,1) for b in(-1,1) for e in(-1,1)],float)
def hull(P):
    P=sorted(map(tuple,P)); 
    def half(L):
        h=[]
        for p in L:
            while len(h)>=2 and (h[-1][0]-h[-2][0])*(p[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(p[0]-h[-2][0])<=0: h.pop()
            h.append(p)
        return h[:-1]
    return half(P)+half(P[::-1])
col={'L':(0.16,0.45,0.85),'R':(0.90,0.42,0.15)}
def color(n):
    if n[-1]in'LR' and n not in('pelvis',): return col[n[-1]]
    return {'pelvis':(.35,.35,.4),'abdomen':(.55,.55,.6),'chest':(.42,.42,.48),'head':(.75,.62,.5)}[n]
for fi,f in enumerate(frames):
    pel=np.array(f['parts'][0][:3])
    head=f.get('heading',0.0)
    fw=np.array([np.sin(head),0,np.cos(head)]); lf=np.array([np.cos(head),0,-np.sin(head)])
    for vi,v in enumerate(views):
        ox=(fi%cols)*W+W/2; oy=((fi//cols)*len(views)+vi+1)*H-14
        ax=fw if v=='side' else -lf   # side view: looking from the character's left... x→ forward ; front view: seen from behind
        dep=lf if v=='side' else -fw
        c.save(); c.rectangle((fi%cols)*W,oy+14-H,W,H); c.clip()
        c.set_source_rgb(.85,.85,.85); c.set_line_width(1)
        for b in boxes:
            P=[]
            for k in corners:
                rel=np.array(b['p'])+R(b.get('q',[0,0,0,1]))@(k*np.array(b['s'])/2)-np.array([pel[0],0,pel[2]])
                P.append((ox+rel@ax*S,oy-rel[1]*S))
            h=hull(P); c.move_to(*h[0]); [c.line_to(*p) for p in h[1:]]; c.close_path(); c.set_source_rgb(.88,.86,.8); c.fill_preserve(); c.set_source_rgb(.6,.55,.5); c.stroke()
        c.set_source_rgb(.5,.5,.5); c.move_to((fi%cols)*W,oy); c.line_to((fi%cols+1)*W,oy); c.stroke()
        # tick marks fixed to the world so motion is visible
        for k in range(-3,4):
            x=(np.floor(pel@ax*2)/2+k*0.5-pel@ax)*S; c.move_to(ox+x,oy); c.line_to(ox+x,oy+5); c.stroke()
        order=sorted(range(len(names)),key=lambda i:np.array(f['parts'][i][:3])@dep)
        for i in order:
            p=f['parts'][i]; r=R(p[3:]); P=[]
            for k in corners:
                w=np.array(p[:3])+r@(k*np.array(halves[i]))-np.array([pel[0],0,pel[2]])
                P.append((ox+w@ax*S,oy-w[1]*S))
            h=hull(P); c.move_to(*h[0]); [c.line_to(*q) for q in h[1:]]; c.close_path()
            c.set_source_rgba(*color(names[i]),0.9); c.fill_preserve(); c.set_source_rgb(.1,.1,.1); c.set_line_width(.8); c.stroke()
        c.set_source_rgb(0,0,0); c.set_font_size(10); c.move_to((fi%cols)*W+4,oy+14-H+12); c.show_text(f"{f['t']:.2f}s {f.get('label','')}")
        c.restore()
surf.write_to_png(out)
