# Vœux 2027 : sources et licences

| Fichier                              | Origine                                                                                                                                                                                        | Licence                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `assets/logos/*.png`                 | Logos Energreen et roboCOMPACT fournis par le client                                                                                                                                           | Client                  |
| `assets/js/robo3d.js`, `extras.js`   | Modèle 3D du roboCOMPACT et de ses outils, repris de `projects/robocompact`                                                                                                                    | Projet                  |
| `assets/js/alphetta.js`, `core3d.js` | Modèle 3D de l'Alphetta, repris de `projects/alphetta`                                                                                                                                         | Projet                  |
| `assets/audio/musique.mp3`           | Collection `mrfakename/cc0-music-captioned` (Hugging Face), fichier `train-00089`, ligne 13 (`78.wav`), à partir de 39,15 s, deux mesures répétées. La collection ne donne ni titre ni auteur. | CC0 selon la collection |
| `assets/audio/vent.mp3`              | « Soft Wind Blowing » par Aeonemi, Freesound 337692 (via FSD50K)                                                                                                                               | CC0                     |
| `assets/audio/oiseaux.mp3`           | « Forest Birds singing » par Maxyspb, Freesound 427085 (via FSD50K)                                                                                                                            | CC0                     |
| `assets/audio/robot.mp3`             | « Minitractor (small tractor) » par tsidilin, Freesound 162188 (via FSD50K)                                                                                                                    | CC0                     |
| `assets/audio/bras.mp3`              | « Lawnmower background sound » par astrand, Freesound 156223, et « Rotary_Lawnmower_Short.wav » par MegMc, Freesound 97596 (via FSD50K)                                                        | CC0                     |

`musique.mp3`, `robot.mp3` et `bras.mp3` sont fabriqués par `boards/make_sound.py`.
`musique.mp3` dépasse 500 Ko : le fichier n'est pas dans le dépôt, il se refabrique avec ce script.

## Image de la V4 (lancer de rayons, en cours)

La composition lit une vidéo muette, `assets/video/prairie.mp4`. Trop lourde, elle n'est pas dans le dépôt :
elle se refabrique avec `boards/rt/` (Blender Cycles par le module Python `bpy`, puis assemblage avec numpy et OpenCV).

| Élément                                    | Origine                                                                           | Licence |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ------- |
| Ciel de nuit                               | `qwantani_moonrise_puresky`, Poly Haven                                           | CC0     |
| Ciel du lever de soleil et lumière du jour | `kloppenheim_06_puresky`, Poly Haven                                              | CC0     |
| Ligne d'arbres                             | `stierberg_sunrise`, Poly Haven                                                   | CC0     |
| Prairie, chiffres, neige, machines         | Géométrie du projet (`boards/rt/py`), machines exportées des modèles 3D ci-dessus | Projet  |

`boards/rt/py/run_all.sh` calcule les images ; il attend à côté de lui les panoramas dans `sky/`, les machines
exportées dans `model/` et la police Montserrat 900 dans `m900.ttf`.

L'orange des textes, `#ED7E0C`, est relevé dans les logos roboCOMPACT et ALPHETTA du client.

La V3 était dessinée en direct par `assets/js/meadow.js` (WebGL) et `machines.js` (Three.js).
