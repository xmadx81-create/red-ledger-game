"""꾸미기 부위를 겹쳐 보는 시험 도구. 자를 선과 놓을 자리 값이 여기에 있다.

사용: pip install pillow numpy scipy opencv-python-headless && python tools/try_layers.py 결과폴더
"""
import sys
import numpy as np,cv2
from PIL import Image,ImageFilter
from scipy import ndimage as nd
from make_pixel_art import pixelate,RGB
S=sys.argv[1];G='assets/generated/parts/';A='assets/generated/characters/player_'
PAD=130;W,H=1024,820+PAD
def cut(p,holes=False):
    im=Image.open(p).convert('RGB');a=np.asarray(im).astype(int);l=(a.min(2)>218)&(a.max(2)-a.min(2)<14);lb,n=nd.label(l)
    e=set(lb[0])|set(lb[:,0])|set(lb[:,-1]);e.discard(0);b=np.isin(lb,list(e))
    im.putalpha(Image.fromarray((~nd.binary_dilation(b,iterations=5)*255).astype('uint8')));return np.asarray(im).copy()
def place(a,M):  # 기준 그림 좌표로 옮긴다
    M=np.float32(M);M[1,2]+=PAD
    p=a.astype(np.float32);p[...,:3]*=p[...,3:]/255
    r=cv2.warpAffine(p,M,(W,H),flags=cv2.INTER_AREA);al=r[...,3:];r[...,:3]=np.where(al>0,r[...,:3]*255/np.maximum(al,1),0);return r.clip(0,255).astype('uint8')
def line(pts):
    x,y=zip(*pts);return np.interp(np.arange(W),x,y)[None,:]+PAD
yy=np.arange(H)[:,None]
def keep(a,m):
    a=a.copy();a[...,3]=np.where(m,a[...,3],0);return a
I=[[1,0,0],[0,1,0]]
T={'gamma':.85,'saturation':1.25}
px=lambda a,**k:np.asarray(pixelate(Image.fromarray(a),195,**{**T,**k})).copy()
def over(*ls):
    o=Image.new('RGBA',(ls[0].shape[1],ls[0].shape[0]))
    for l in ls:o.alpha_composite(Image.fromarray(l))
    return np.asarray(o).copy()
# 남: 머리/몸
man=place(cut(A+'man.jpg'),I);woman=place(cut(A+'woman.jpg'),I)
g=line([(0,380),(385,400),(412,445),(440,490),(490,526),(530,534),(575,516),(615,472),(642,410),(665,370),(1023,370)])
m_head=keep(man,yy<g+2);m_coat=keep(man,yy>=g-14)
# 상투: 좌우를 뒤집어 방향을 맞추고, 얼굴은 원래 얼굴을 넣는다
sg=cut(G+'sangtu.jpg')[:,::-1].copy()
ky=.93;sg=place(sg,[[1,0,-4],[0,ky,320-408*ky]])
mask=np.zeros((H,W),'uint8');cv2.fillPoly(mask,[np.array([(436,300),(470,283),(520,290),(545,300),(590,284),(636,288),(646,340),(636,410),(612,468),(575,508),(530,524),(490,514),(448,476),(424,420),(425,320)])+[0,PAD]],255)
soft=cv2.GaussianBlur(mask,(0,0),6)[...,None]/255
sang=sg.copy();sang[...,:3]=(man[...,:3]*soft+sg[...,:3]*(1-soft));m_sang=keep(sang,yy<g+2)
# 도포
d=cut(G+'dopo.jpg');f=np.interp(np.arange(1024),[0,392,404,430,476,540,590,660,1023],[380,380,445,458,480,450,392,392,392])
d[...,3]=np.where(np.arange(1024)[:,None]>f[None],d[...,3],0)
k=1.1;m_dopo=place(d,[[k,0,510-520*k],[0,k,500-470*k]])
# 갓, 붓
s=.86;gat=lambda cx,cy:place(cut(G+'gat.jpg'),[[s,0,cx-528*s],[0,s,cy-640*s]])
b=.62;brush=place(cut(G+'brush.jpg'),[[b,0,215-480*b],[0,b,660-500*b]])
P={n:px(v) for n,v in dict(m_head=m_head,m_sang=m_sang,m_coat=m_coat,m_dopo=m_dopo,woman=woman,gm=gat(528,196),gw=gat(556,186),brush=brush).items()}
py=np.arange(P['m_head'].shape[0])[:,None];q=195/1024
def hat(h,gt,y): # 갓 위로 삐져나온 머리카락을 가린다
    h=h.copy();h[...,3]=np.where(py>(y+PAD)*q,h[...,3],0);return over(h,gt)
hx=lambda h:[int(h[i:i+2],16) for i in(0,2,4)]
src=['12151c','1f2631','33404d','566571','8b9693'];COL={'red':['2c1a1b','5a3029','b3261c','99614a','d9a37c'],'white':['1f2631','566571','8b9693','d8d0b8','d8d0b8'],'brown':['2c1a1b','2c1a1b','5a3029','99614a','d9a37c']}
def dye(a,c):
    b=a.copy()
    for s_,t in zip(src,COL[c]):b[(a[...,:3]==hx(s_)).all(-1),:3]=hx(t)
    return b
R=[over(P['m_coat'],P['m_head']),over(P['m_coat'],P['m_sang']),over(P['m_dopo'],P['m_head']),over(P['m_dopo'],P['m_sang']),
   over(P['m_dopo'],hat(P['m_head'],P['gm'],190)),over(dye(P['m_dopo'],'red'),hat(P['m_sang'],P['gm'],190),P['brush']),over(dye(P['m_dopo'],'white'),hat(P['m_sang'],P['gm'],190)),over(hat(P['woman'],P['gw'],180),P['brush'])]
h=R[0].shape[0];o=Image.new('RGB',(4*400,2*(h*2+10)),'#1f2631')
for i,r in enumerate(R):
    j=Image.fromarray(r);j=j.resize((390,h*2),0);o.paste(j,(i%4*400,i//4*(h*2+10)),j)
o.save(S+'/layer.png');print(R[0].shape)

def hatb(h,gt,y):
    h=h.copy();h[...,3]=np.where(yy>y+PAD,h[...,3],0);return over(h,gt)
big=[over(m_coat,m_head),over(m_dopo,m_sang),over(m_dopo,hatb(m_sang,gat(528,196),190)),over(woman,hatb(woman,gat(556,186),180)),over(hatb(woman,gat(556,186),180))]
o=Image.new('RGB',(5*200,300),'#1f2631')
for i,x in enumerate(big[:3]+big[4:]):
    for r_,(bx) in enumerate([(528-300,0,528+300,600)]):
        ic=Image.fromarray(x).crop(bx);j=pixelate(ic,24,dither=5,**T);j2=j.resize((192,192),0);o.paste(j2,(i*200,0),j2);j3=j.resize((48,48),0);o.paste(j3,(i*200+72,220),j3)
o.save(S+'/icons2.png')
