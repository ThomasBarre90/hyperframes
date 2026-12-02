# Sources du projet roboCOMPACT

Les fichiers lourds ne sont pas versionnés (règle du dépôt : pas de binaire > 500 Ko hors LFS).
Ils viennent du Google Drive du client, dossier `Energreen/RoboCOMPACT` :

| Fichier du projet                           | Source Drive                                               | Traitement               |
| ------------------------------------------- | ---------------------------------------------------------- | ------------------------ |
| `assets/video/plan1.mp4` … `plan5.mp4`      | `RoboCOMPACT 1.mp4` … `RoboCOMPACT 5.mp4` (HEVC 1080×1920) | voir commande ci-dessous |
| `assets/photos/photo-1.jpg` … `photo-5.jpg` | `photo-1.jpg` … `photo-5.jpg`                              | copie telle quelle       |
| `assets/brochure/brochure.pdf`              | `Brochure RoboCOMPACT.pdf`                                 | copie telle quelle       |

Musique : `MARiAN - Rapture.mp3` (Drive, 320 kbps, 3 min 48) → `assets/music/rapture.mp3`,
copiée telle quelle. 128 BPM, drop à 60,0 s ; le film y entre à 58,125 s pour que le drop tombe
sur le 4e temps (1,875 s), à l'arrivée du logo.

Rushes, version 2 (déposée le 2 décembre à 16 h 07) : chaque extrait dure environ 3,1 s et
contient en fin les premières images du plan suivant. On garde 3,0 s (2,9 s pour le n° 4, qui
coupe à 2,9 s), transcodées en H.264 (Chrome ne lit pas le HEVC).

```bash
for i in 1 2 3 4 5; do
  d=3.0; [ $i = 4 ] && d=2.9
  ffmpeg -y -i "RoboCOMPACT $i.mp4" -t $d -map 0:v:0 -map 0:a:0 \
    -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -movflags +faststart \
    -c:a aac -b:a 192k assets/video/plan$i.mp4
done
```
