"""Render the Hindi Play listing. Requires Python, Pillow and a Chromium browser."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os, subprocess, zipfile
from PIL import Image

source = Path(__file__).resolve().parent
out = source.parent
from plates import art as vector_art
logo = (source.parents[1] / "source" / "logo.png").as_uri()
browser = os.environ.get("CHROME_PATH", r"C:\Program Files\Google\Chrome\Application\chrome.exe")

def tiles(pairs):
    return '<div class="grid">' + ''.join(f'<div><b>{a}</b><small>{b}</small></div>' for a,b in pairs) + '</div>'

def tags(*items):
    return '<div class="tags">' + ''.join(f'<span>{item}</span>' for item in items) + '</div>'

chart = """<svg viewBox="0 0 400 162" width="100%" height="153"><g fill="none" stroke="#c59347" stroke-width="1.4"><rect x="8" y="4" width="384" height="154"/><path d="M8 4L392 158M392 4L8 158M200 4L392 81L200 158L8 81Z"/></g><g fill="#ffdfa2" font-size="16" text-anchor="middle"><text x="200" y="55">सूर्य</text><text x="100" y="89">चंद्र</text><text x="300" y="89">गुरु</text><text x="200" y="129">शुक्र</text></g></svg>"""
posters = [
("01-Hero","भविष्य को लेकर","उलझन में हैं?","करियर, धन और शादी से जुड़े सवालों के लिए।","संपूर्ण वैदिक ज्योतिष ऐप",tiles([("मेरा राशिफल","आज के संकेत"),("जन्म कुंडली","ग्रहों की स्थिति")])+tags("कुंडली और राशिफल देखें")),
("02-Rashifal","आज क्या होगा","आपके साथ?","करियर, धन और रिश्तों के संकेत पढ़ें या सुनें।","मेरा राशिफल",tags("शुभ रंग · सुनहरा","शुभ अंक · ३")+'<p>आज रुकी हुई बातचीत फिर शुरू करने का मौका मिल सकता है।</p>'+tags("शुभ समय · दोपहर २ से ४:३०","▷　सुनें")),
("03-Kundli","जानें अपने","भाग्य के राज़","अपनी जन्म कुंडली, ग्रह दशा और फलादेश देखें।","जन्म कुंडली · लग्न चार्ट",chart+tags("धन","कामकाज","विवाह")),
("04-Palm","फोटो से जानें","अपना भविष्य","हथेली की रेखाओं में नौकरी, धन और शादी के संकेत।","आपकी हस्तरेखा",''.join(f'<div class="score"><strong>{s}</strong><i><u style="width:{v}%"></u></i><b>{n}%</b></div>' for s,v,n in [('नौकरी व करियर',88,'८८'),('धन योग',85,'८५'),('शादी व परिवार',84,'८४')])),
("05-Panchang","हर काम करें","शुभ समय पर","तिथि, नक्षत्र, राहुकाल और चौघड़िया एक नज़र में।","आज का पंचांग",'<div class="date">२६ नवंबर २०२६　·　जोधपुर</div>'+tiles([('तिथि','कृष्ण पक्ष'),('नक्षत्र','दिन का विवरण'),('सूर्योदय','सुबह ७:०५'),('अभिजीत मुहूर्त','दोपहर का समय')])),
("06-Muhurat","सफलता के लिए","सही मुहूर्त","विवाह, गृह प्रवेश, वाहन और व्यापार के शुभ समय।","किस काम का मुहूर्त चाहिए?",tiles([('⌂　गृह प्रवेश','नए घर में पहला कदम'),('♢　विवाह','सात फेरों का दिन'),('◇　वाहन खरीद','नई सवारी'),('✧　भूमि पूजन','निर्माण की शुरुआत')])),
("07-Names","शिशु के लिए","सबसे शुभ नाम","राशि, नक्षत्र और अर्थ के साथ आधुनिक व वैदिक नाम।","शिशु के शुभ नाम",tiles([('भव्य','शानदार, तेजस्वी'),('आद्विक','अद्वितीय, अनोखा'),('अनाया','कोमल ध्वनि वाला नाम'),('विहान','भोर की पहली बेला')])+tags("नाम का अर्थ","नाम राशि","नामांक")),
("08-Library","भक्ति का","पावन खज़ाना","आरती, चालीसा, मंत्र और पावन ग्रंथ एक जगह।","दिव्य भक्ति संग्रह",tiles([('आरती व भजन','भक्ति संगीत'),('मंत्र','जप और स्तुति'),('गीता व महाकाव्य','अध्याय पढ़ें'),('वेद-पुराण','ग्रंथ संग्रह')]))]

css = """
*{box-sizing:border-box}body{margin:0;font-family:'Nirmala UI',sans-serif;background:#210813}.page{width:540px;height:960px;position:relative;overflow:hidden;background:linear-gradient(145deg,#350d1f,#23070d 59%,#100c18);color:#fff4d9}.warm{background:linear-gradient(125deg,#ffebbd,#e5b878 52%,#8e4c32);color:#442018}.mark{position:absolute;top:30px;left:34px;display:flex;align-items:center;gap:11px;font-weight:700;font-size:17px}.mark img{width:38px;height:38px}.fine{position:absolute;right:35px;top:48px;width:55px;border-top:1px solid currentColor;opacity:.55}.fine:after{content:'✦';position:absolute;top:-12px;right:7px;font-size:16px}.head{position:absolute;top:85px;left:33px;right:25px;z-index:2}h1{margin:0;font-size:65px;line-height:1.23;letter-spacing:-1.6px}.head p{font-size:20px;line-height:1.5;margin:12px 0}.art{position:absolute;background-image:var(--art);background-size:400% 200%;background-position:var(--pos);width:500px;height:500px;left:20px;top:270px;mask-image:radial-gradient(ellipse 52% 53%,black 63%,transparent 100%)}.box{position:absolute;left:32px;right:32px;bottom:42px;padding:20px 22px 19px;color:#fff1d6;background:linear-gradient(125deg,#382126,#191320 88%);border:1.5px solid #d2a35c;border-radius:22px;box-shadow:0 17px 27px #10091559}.box:before{content:'';position:absolute;top:-5px;left:calc(50% - 4px);height:8px;width:8px;background:#e7bb74;transform:rotate(45deg)}h2{font-size:26px;margin:0 0 12px;line-height:1.35}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.grid>div{background:#ffffff09;border:1px solid #ca995545;border-radius:10px;padding:9px 13px}.grid b,.grid small{display:block}.grid b{font-size:20px;color:#ffe3ab}.grid small{font-size:15px;margin-top:2px;color:#e5d3c1}.tags{display:flex;gap:7px;flex-wrap:wrap}.grid+.tags,svg+.tags{margin-top:10px}.tags span{border-radius:20px;background:#f4cb81;color:#3a2118;font-size:15px;font-weight:700;padding:5px 12px}.box p{font-size:21px;line-height:1.55;margin:13px 0}.date{color:#f2cd95;font-size:17px;margin-bottom:10px}.score{display:flex;gap:12px;align-items:center;padding:8px 0;font-size:19px}.score strong{min-width:142px}.score i{height:5px;background:#624b49;border-radius:8px;flex:1}.score u{height:5px;display:block;background:#edbf67;border-radius:8px}.score b{color:#ebc778}.ex{position:absolute;bottom:15px;right:38px;font-size:13px;opacity:.85}.feature{width:1024px;height:500px;position:relative;overflow:hidden;color:#ffe9bb;background:radial-gradient(at 76% 60%,#541622,#290c18 65%,#180d19)}.feature .art{width:480px;height:480px;top:10px;left:524px}.feature header{position:absolute;left:64px;top:105px}.feature header img{width:50px;vertical-align:middle;margin-right:13px}.feature small{font:600 16px Georgia;letter-spacing:2px}.feature h1{margin-top:30px;font-size:57px}.feature p{font-size:23px;color:#edc887}
"""

css += """
.page,.feature{--field:#481c2a;--ink:#ffe7b6;--accent:#c88d4f;background:var(--field);color:var(--ink)}.page:has(.score){--field:#223c3b;--ink:#f8e8c8;--accent:#bb9e69}.warm{--field:#f4dcb2;--ink:#562a31;--accent:#e0ad75}.page:has(.date){--field:#edcf91;--ink:#452522}.plate{position:absolute;top:305px;left:30px;width:480px;color:var(--ink)}.plate svg{width:100%;display:block}.mark{border-bottom:1px solid currentColor;left:32px;right:32px;padding-bottom:11px;top:22px}.fine{display:none}.head{top:89px}.head h1{line-height:1.16}.head p{font-size:19px}.box{background:#241d26;color:#fff1d6;border:1px solid #b49b74;border-top:4px solid #ceae78;border-radius:3px;box-shadow:5px 6px 0 #0002}.box:before{display:none}.grid>div{background:none;border:0;border-top:1px solid #745d4d;border-radius:0;padding:7px 2px}.tags span{background:#42343a;border:1px solid #8c7156;color:#ffe6bb}.feature .plate{left:530px;top:45px;width:480px}.feature{border-top:7px solid #c69e65}.feature header{top:110px}
"""
def render(i, tmp):
    pos=f'{(i%4)*100/3}% {100*(i//4)}%' if i<8 else '0% 0%'
    art_tag='<div class="plate">'+vector_art(i)+'</div>'
    if i<8:
        name,a,b,sub,title,body=posters[i]
        layout=f'<div class="page {"warm" if i in (4,6) else ""}">{art_tag}<div class="mark"><img src="{logo}">श्री यंत्र ज्योतिष</div><div class="fine"></div><div class="head"><h1>{a}<br>{b}</h1><p>{sub}</p></div><section class="box"><h2>{title}</h2>{body}</section>'+('<div class="ex">उदाहरण स्वरूप</div>' if i in (1,2,3,4,6) else '')+'</div>'
        size=(1080,1920); scale=2
    else:
        name='Feature-Graphic';size=(1024,500);scale=1
        layout=f'<div class="feature">{art_tag}<header><small><img src="{logo}">SHREE YANTRA ASTROLOGY</small><h1>संपूर्ण वैदिक ज्योतिष</h1><p>कुंडली • राशिफल • हस्तरेखा • पंचांग</p></header></div>'
    html=tmp/f'{i}.html';html.write_text(f'<meta charset=utf-8><style>:root{{--art:none;--pos:{pos}}}'+css+'</style>'+layout,encoding='utf8')
    png=out/(name+'.png');w,h=size
    subprocess.run([browser,'--headless','--disable-gpu','--hide-scrollbars','--no-first-run','--user-data-dir='+str(tmp/'chrome'),f'--force-device-scale-factor={scale}',f'--window-size={w//scale},{h//scale}','--screenshot='+str(png),html.as_uri()],check=True,capture_output=True)
    with Image.open(png) as im: rgb=im.convert('RGB')
    assert rgb.size==size;rgb.save(png);assert png.stat().st_size < 8000000
    return png

if __name__=='__main__':
    with TemporaryDirectory(ignore_cleanup_errors=True) as directory:
        assets=[render(i,Path(directory)) for i in range(9)]
    preview=Image.new('RGB',(1080,960))
    for i,p in enumerate(assets[:8]):
        with Image.open(p) as im: preview.paste(im.resize((270,480),Image.Resampling.LANCZOS),(270*(i%4),480*(i//4)))
    preview.save(out/'Gallery.jpg',quality=94)
    with zipfile.ZipFile(out/'Shree-Yantra-Posters.zip','w',zipfile.ZIP_DEFLATED) as archive:
        for p in assets: archive.write(p,p.name)

