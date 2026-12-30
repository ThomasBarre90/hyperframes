"""Writes boards/storyboard.html: three greeting-film directions, four stills each."""
import glob, html, os
here = os.path.dirname(os.path.abspath(__file__))
P = [
 ("a", "Piste A", "Compte à rebours", "10 s · Graphique et énergique. Typographie géante, orange Energreen, coupes calées sur la musique.", [
  ("Merci pour 2026", "0,0 à 2,5 s", "Les chiffres tombent un par un, gros et lourds.", "Percussions, un impact par chiffre"),
  ("Le 6 devient 7", "2,5 à 4,5 s", "Décompte 3, 2, 1. Le dernier chiffre tourne comme un compteur.", "Cliquetis de compteur, montée"),
  ("L'éclat", "4,5 à 6,5 s", "Le 7 se cale : onde de lumière et explosion de confettis.", "Drop musical"),
  ("Les vœux", "6,5 à 10,0 s", "Bonne année 2027, joyeuses fêtes, puis le logo.", "La musique retombe"),
 ]),
 ("b", "Piste B", "Une année qui pousse", "14 s · Poétique et lumineuse. De la nuit d'hiver à l'aube, 2027 pousse dans l'herbe.", [
  ("Nuit d'hiver", "0,0 à 3,5 s", "La neige tombe sur un paysage endormi.", "Piano doux, vent léger"),
  ("Les premières pousses", "3,5 à 7,0 s", "L'herbe perce la neige et commence à dessiner 2027.", "Bruissements, cordes qui montent"),
  ("L'aube sur 2027", "7,0 à 10,0 s", "Le soleil se lève derrière les chiffres, l'herbe ondule.", "La mélodie s'ouvre, oiseaux"),
  ("Les vœux", "10,0 à 14,0 s", "La phrase de vœux, la signature de l'équipe, le logo.", "Dernier accord tenu"),
 ]),
 ("c", "Piste C", "Paysage en papier découpé", "14 s · Chaleureuse et familiale. Une carte de vœux animée, avec de la profondeur entre les couches.", [
  ("Le village endormi", "0,0 à 3,0 s", "La caméra avance entre les collines de papier.", "Clochettes, neige feutrée"),
  ("La guirlande s'allume", "3,0 à 6,0 s", "Les ampoules s'allument une à une : Joyeuses fêtes.", "Une note par ampoule"),
  ("2027 sort de la neige", "6,0 à 9,5 s", "Les chiffres se déplient comme un livre pop-up.", "Froissement de papier, carillon"),
  ("La carte", "9,5 à 14,0 s", "Une carte se pose avec le logo et les vœux de l'équipe.", "Mélodie de fête, fin douce"),
 ]),
]
stills = sorted(os.path.basename(f) for f in glob.glob(os.path.join(here, "stills", "frame-*.png")))
assert len(stills) == 12, stills
e = html.escape
out, n = [], 0
for pid, tag, name, pitch, frames in P:
    out.append(f'<div class="board" id="{pid}"><section class="act"><span>{tag}</span> {e(name)}</section><p class="pitch">{e(pitch)}</p><div class="row">')
    for i, (t, time, words, sound) in enumerate(frames, 1):
        out.append(f'<div class="frame"><img src="stills/{stills[n]}" alt="" /><div class="title">{i:02d}: {e(t)}</div><div class="time">{time}</div><p class="words">{e(words)}</p><p class="sound">Son : {e(sound)}</p></div>')
        n += 1
    out.append('</div></div>')
css = """*{box-sizing:border-box;margin:0}body{font-family:Inter,system-ui,sans-serif;background:#f3f3f0;color:#1b1c1e}
.board{width:1600px;padding:56px 56px 60px;margin:0 auto}.act{font-size:46px;font-weight:800;letter-spacing:-.02em}
.act span{color:#b85d06}.pitch{font-size:25px;line-height:1.4;color:#4a4d52;margin:10px 0 34px}
.row{display:grid;grid-template-columns:repeat(4,1fr);gap:28px}.frame{background:#fff;border-radius:18px;padding:14px 14px 22px}
.frame img{width:100%;display:block;border-radius:10px}.title{font-size:25px;font-weight:700;margin:18px 6px 4px;line-height:1.2}
.time{font-size:20px;color:#a85405;font-weight:600;margin:0 6px 10px}.words{font-size:21px;line-height:1.4;margin:0 6px 10px}
.sound{font-size:19px;line-height:1.4;color:#62666c;margin:0 6px}"""
open(os.path.join(here, "storyboard.html"), "w", encoding="utf-8").write(
 f'<!doctype html>\n<html lang="fr"><head><meta charset="utf-8" /><title>Vœux 2027 : trois pistes</title><style>{css}</style></head><body>{"".join(out)}</body></html>\n')
