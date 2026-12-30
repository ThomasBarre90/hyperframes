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

L'image est générée par `assets/js/meadow.js` (WebGL) et `machines.js` (Three.js) : aucune banque d'images.
