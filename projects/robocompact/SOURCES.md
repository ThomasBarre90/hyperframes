# Sources du projet roboCOMPACT

Les fichiers lourds ne sont pas versionnés (règle du dépôt : pas de binaire > 500 Ko hors LFS).
Ils viennent du Google Drive du client, dossier `Energreen/RoboCOMPACT` :

| Fichier du projet                           | Source Drive                                               | Traitement               |
| ------------------------------------------- | ---------------------------------------------------------- | ------------------------ |
| `assets/video/plan1.mp4` … `plan5.mp4`      | `RoboCOMPACT 1.mp4` … `RoboCOMPACT 5.mp4` (HEVC 1080×1920) | voir commande ci-dessous |
| `assets/photos/photo-1.jpg` … `photo-5.jpg` | `photo-1.jpg` … `photo-5.jpg`                              | copie telle quelle       |
| `assets/brochure/brochure.pdf`              | `Brochure RoboCOMPACT.pdf`                                 | copie telle quelle       |

Chaque extrait Drive dure 2,11 s et contient en fin les 3 premières images du plan suivant :
on garde exactement 2,0 s, transcodées en H.264 (Chrome ne lit pas le HEVC).

```bash
for i in 1 2 3 4 5; do
  ffmpeg -y -i "RoboCOMPACT $i.mp4" -t 2.0 -map 0:v:0 -map 0:a:0 \
    -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -profile:v high -movflags +faststart \
    -c:a aac -b:a 192k assets/video/plan$i.mp4
done
```
