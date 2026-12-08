# Sources du projet Alphetta

Les fichiers lourds ne sont pas versionnés (règle du dépôt : pas de binaire > 500 Ko hors LFS).
Ils viennent du Google Drive du client, dossier `Energreen/Alphetta`, sauf la musique, reprise du
projet roboCOMPACT.

| Fichier du projet                           | Source                                                      |
| ------------------------------------------- | ----------------------------------------------------------- |
| `assets/video/plan1.mp4` … `plan5.mp4`      | `Alphetta 1.mp4` … `Alphetta 5.mp4` (HEVC 1080×1920, muets) |
| `assets/photos/photo-1.jpg` … `photo-7.jpg` | `photo-1.jpg` … `photo-7.jpg` (versions allégées)           |
| `assets/brochure/brochure.pdf`              | `EFRDP2200100_Brochure_ALPHETTA_Energreen_France_rev03.pdf` |
| `assets/music/rapture.mp3`                  | `MARiAN - Rapture.mp3` (dossier RoboCOMPACT)                |

Chaque extrait dure environ 3,1 s et contient en fin les premières images du plan suivant :
on garde 3,0 s, transcodées en H.264 sans piste audio (les extraits sont muets).

```bash
for i in 1 2 3 4 5; do
  ffmpeg -y -i "Alphetta $i.mp4" -t 3.0 -map 0:v:0 -c:v libx264 -preset slow -crf 17 \
    -pix_fmt yuv420p -profile:v high -movflags +faststart -an assets/video/plan$i.mp4
done
```
