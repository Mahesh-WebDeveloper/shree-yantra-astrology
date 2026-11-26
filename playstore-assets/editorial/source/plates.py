"""Original vector illustrations for the Shree Yantra editorial series."""
from math import sin, cos, pi

def path(d, fill='none', stroke='currentColor', width=2):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'

def circle(x,y,r,fill='none',width=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="currentColor" stroke-width="{width}"/>'

def wrap(body, x=0,y=0,angle=0):
    return f'<g transform="translate({x} {y}) rotate({angle})">{body}</g>'

def dial(radius, ticks=72):
    return circle(0,0,radius)+circle(0,0,radius-11)+''.join(wrap(path(f'M0 {-radius}v{9 if i%6==0 else 4}',width=1.3),angle=i*360/ticks) for i in range(ticks))

def engraving(x,y,r):
    # Curved parallel cuts give the disk an etched surface.
    lines=''.join(path(f'M{-r} {v} Q0 {v+18} {r} {v-14}',width=1.7) for v in range(-r-14,r+14,6))
    return wrap(f'<clipPath id="cut"><circle r="{r}"/></clipPath>'+circle(0,0,r,'var(--accent)')+f'<g clip-path="url(#cut)">{lines}</g>',x,y)

def label(x,y,s):
    return f'<text x="{x}" y="{y}" fill="currentColor" font-size="14" font-family="Nirmala UI" text-anchor="middle">{s}</text>'

def art(i):
    if i in (0,8):
        g=dial(149)
        g+=''.join(wrap(path('M0 -117 Q-35 -121 0 -145 Q35 -121 0 -117Z',fill='var(--accent)',width=1.3),angle=j*22.5) for j in range(16))
        for j in range(7):
            r=114-j*12
            g+=wrap(path(f'M0 {-r} L{.866*r:.2f} {r/2} L{-.866*r:.2f} {r/2}Z',width=2.8),angle=180*(j%2))
        g+=circle(0,0,5,'currentColor')
    elif i==1:
        g=''.join(wrap(path(f'M0 -76V-{114+(j%4)*9}',width=2 if j%2 else 4),angle=j*7.5) for j in range(48))
        g+=engraving(0,0,67)
        g+='<ellipse rx="201" ry="47" transform="rotate(-18)" fill="none" stroke="currentColor" stroke-width="1.6"/>'
        g+=circle(173,-72,11,'var(--accent)')+circle(-178,69,6,'currentColor')
    elif i==2:
        g=wrap(dial(43),127,-101)+wrap(path('M-110 -110H110V110H-110Z','var(--field)',width=3)+path('M-110 -110L110 110 M110 -110L-110 110 M0 -110L110 0L0 110L-110 0Z')+label(0,-48,'लग्न')+label(-57,6,'चंद्र')+label(54,6,'गुरु')+label(0,62,'शुक्र'),-8,0)
        g+=path('M-118 -55h-30v-35h-40 M102 55h34v31h44',width=1)+circle(-188,-90,4,'currentColor')+circle(180,86,4,'currentColor')
    elif i==3:
        g=path('M-53 138 C-56 110 -69 93 -91 68 L-132 22 C-145 4 -133 -10 -118 -2 L-75 32 Q-67 37 -69 19 L-80 -65 Q-83 -91 -68 -92 Q-55 -93 -52 -70 L-39 -22 L-49 -115 Q-50 -137 -34 -136 Q-20 -135 -18 -113 L-8 -32 L-10 -142 Q-10 -160 5 -158 Q19 -156 18 -137 L21 -30 L33 -117 Q36 -137 50 -132 Q63 -128 60 -109 L49 -18 L68 -77 Q74 -95 86 -89 Q98 -84 92 -65 L72 13 Q65 36 65 61 Q65 85 42 119 L36 140Z','var(--accent)',width=3)
        g+=path('M-70 34 Q-16 41 -23 103 M-59 9 Q-5 38 56 14 M-46 -8 Q-3 6 57 -13 M-6 106 Q8 65 4 35',width=2.5)
        g+=path('M-20 72h-70l-22 20h-62 M43 18h66l15 -18h49',width=1)+circle(-20,72,3,'currentColor')+circle(43,18,3,'currentColor')+label(-146,113,'जीवन रेखा')+label(146,-9,'हृदय रेखा')
    elif i==4:
        g=wrap(dial(111),0,20)+path('M-180 58H180 M-156 69H156',width=2)+engraving(0,18,50)
        for k in range(7):
            x=-150+k*50;y=-73-43*sin(pi*k/6)
            g+=circle(x,y,12,'var(--accent)')+wrap(path('M0 -12Q-15 0 0 12 Q9 0 0 -12Z','currentColor',width=1),x,y)
        g+=path('M-92 100Q0 135 92 100',width=1)+label(0,153,'सूर्य और चंद्र')
    elif i==5:
        g=circle(0,-20,111)+circle(0,-20,99)+path('M-70 -10 Q-44 6 -64 39 Q-92 94 -41 112 Q0 132 41 112 Q92 94 64 39 Q44 6 70 -10Z','var(--accent)',width=3)
        g+=path('M-66 0Q0 14 66 0 M-64 48Q0 66 64 48 M-65 59Q0 79 65 59 M-45 108Q0 123 45 108',width=2)+path('M-24 -12 Q-42 -63 0 -105 Q39 -64 24 -12Z','var(--accent)')
        for a in [-74,-46,46,74]:g+=wrap(path('M0 0Q-18 -28 0 -65Q14 -34 0 0Z','var(--field)'),0,-8,a)
        g+=path('M-101 127H101 M-65 134H65')
    elif i==6:
        g=circle(0,0,122)+circle(0,0,114)+''.join(wrap(path('M0 -124q-13 -18 0 -26q13 8 0 26Z','var(--accent)',width=1.5),angle=j*15) for j in range(24))
        g+='<text x="0" y="50" text-anchor="middle" font-family="Nirmala UI" font-weight="700" font-size="155" fill="currentColor">अ</text>'
        g+=path('M-50 75H50',width=1)+circle(0,75,4,'currentColor')
    else:
        g=wrap(dial(59),0,-68)+path('M-164 -38Q-76 -63 0 -12Q76 -63 164 -38L152 90Q74 70 0 113Q-75 70 -152 90Z','var(--accent)',width=3)
        g+=path('M0 -12V105 M-154 95Q-85 82 0 120Q80 82 154 95 M-158 101Q-82 89 0 128Q82 89 158 101')
        for j in range(7):
            y=-17+j*13
            g+=path(f'M-140 {y}Q-84 {y-14} -19 {y+12} M19 {y+12}Q80 {y-14} 140 {y}',width=1.5)
    return '<svg viewBox="-230 -174 460 348" aria-hidden="true">'+g+'</svg>'
