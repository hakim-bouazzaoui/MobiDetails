# SpliceAI2 & `SpliceAI2-visual` - Documentation technique complète pour relecture (David Baux)

> **Branche de développement (fork)** : `hakim-bouazzaoui/MobiDetails` -> `spliceai2-visual` (basée sur `vidboda/MobiDetails@master`, commit `d38ec39`).
> **Document compagnon** : cette référence Markdown complète la présentation HTML interactive `doc/spliceai2_presentation_david.html` en détaillant la carte intégrale des 84 colonnes du TSV SpliceAI2, un exemple réel décodé, la justification biologique et algorithmique de chaque règle et de chaque seuil (d'après le code de `MobiDetailsApp/md_utilities.py` et le preprint SpliceAI2), ainsi que les extraits de code **verbatim** avec chemins et numéros de lignes exacts sur `HEAD`.
> **Ne pas fusionner directement sur `vidboda/MobiDetails`** : cette branche contient **2 commits de contournement spécifiques à la VM `mddev`** (`0cd3b58` et `28ad8ee`, détaillés en [Section 7](#7-modifications-spécifiques-à-mddev-à-ne-pas-pousser-en-production)) qui doivent impérativement être exclus lors de la création de la branche PR propre.

---

## Table des matières
1. [Vue d'ensemble, invariants et inventaire des fichiers](#1-vue-densemble-invariants-et-inventaire-des-fichiers)
2. [Carte des 84 colonnes du TSV SpliceAI2 et exemple réel décodé](#2-carte-des-84-colonnes-du-tsv-spliceai2-et-exemple-réel-décodé)
3. [Architecture Backend - Pipeline pas à pas (extraits verbatim et justifications)](#3-architecture-backend---pipeline-pas-à-pas-extraits-verbatim-et-justifications)
4. [Choix d'affichage, factualité SVG et sécurité des templates](#4-choix-daffichage-factualité-svg-et-sécurité-des-templates)
5. [Moteur Frontend Sashimi SVG, piste `A C G T` et ressources serveur](#5-moteur-frontend-sashimi-svg-piste-a-c-g-t-et-ressources-serveur)
6. [Suite de tests automatisés & vérifications (42/42)](#6-suite-de-tests-automatisés--vérifications-4242)
7. [Modifications spécifiques à `mddev` (À NE PAS POUSSER en production)](#7-modifications-spécifiques-à-mddev-à-ne-pas-pousser-en-production)
8. [Feuille de route (Roadmap) : Serveur d'inférence SpliceAI2 à la volée (ensemble des 2 modèles Hugging Face) pour les indels absents](#8-feuille-de-route-roadmap--serveur-dinférence-spliceai2-à-la-volée-ensemble-des-2-modèles-hugging-face-pour-les-indels-absents)

---

## 1. Vue d'ensemble, invariants et inventaire des fichiers

### 1.1 Objectifs couverts
1. **Lecture tabix orientée par brin du TSV précalculé SpliceAI2 (84 colonnes, GRCh38, SNV et indel)** : MobiDetails interroge le fichier tabix correspondant au type de variant et filtre les enregistrements selon le brin du transcrit affiché, tout en détectant un éventuel impact fort (`score >= 0.25`) sur un gène codant chevauchant porté par le **brin antisens**.
2. **Interprétation géométrique 100 % factuelle des prédictions 2D (`JG`/`JL`) et 1D (`DG`/`DL`/`AG`/`AL`)** : chaque jonction et chaque site prédits sont projetés strictement sur les bornes d'exons RefSeq du transcrit affiché (`VariantValidator/genes/{GENE}.json`), sans jamais inventer ni extrapoler de score absent du TSV.
3. **Présentation hiérarchisée dans l'interface** : le tableau synthétique `#spliceai2_outcomes_table` résume les conséquences prédites (toujours affiché en cas d'impact prédit et exporté dans le rapport PDF MobiDetails), tandis que le tableau complet Top-3 `#spliceai2_full_table` reste accessible dans un panneau dépliable dédié (`Toggle full SpliceAI2 results`) pour préserver une transparence totale sur les 84 colonnes.
4. **Alertes d'impact sur le brin antisens et sur d'autres transcrits `NM_` (avec filtre de bruit)** :
   * **Brin antisens (`#spliceai2_antisense_alert`)** : lorsque le brin opposé porte un impact `>= 0.25`, l'alerte fournit un lien direct vers la fiche MobiDetails correspondante si elle existe déjà en base (`otherIds` enrichi de `c.strand`), ou affiche à défaut les identifiants `ENSG...` chevauchants lus localement dans `protein_coding_genes.tsv` (avec lien Ensembl) ainsi qu'un pseudo-VCF GRCh38 prêt à copier.
   * **Autres transcrits `NM_` du même gène (`#spliceai2_alt_tx_alert`, `|Δ| >= 0.25`)** : l'alerte ne se déclenche que si un autre `NM_` supporté par MobiDetails révèle un site canonique ou une jonction absente du `NM` affiché, ou possède une géométrie d'exon `(c3, c5)` distincte au niveau du site affecté.
5. **Visualiseur interactif `SpliceAI2-visual` (SVG natif, zéro dépendance JS)** :
   * Il superpose les pistes `Mutant (ALT)`, `Wild-Type (REF)`, `1D Sites (ALT)` (graduées strictement de `0.0` à `1.0` uniquement sur les scores réels du TSV), le modèle génique RefSeq, et une **piste nucléotidique `A C G T` à la demande (Option B via `POST /spliceai2_seq` sur `hg38.2bit`)**.
   * La navigation reste fluide et rigide grâce à un espace compressé global monotone `u(g) <-> g(u)` et un `<clipPath>` dédié, complétés par les contrôles `+/-`, `±45 bp`, `Reset`, `All exons`, `Ctrl+molette` et l'export **SVG** autonome `980 x 400` sur fond blanc avec filigrane `MobiDetails - SpliceAI2 Visual`.

### 1.2 Contrats préservés (zéro régression)
* **Zéro nouvelle dépendance** : côté Python, `requirements.txt` reste inchangé (`tabix`, `twobitreader`, `Flask-WTF`, `PyYAML`, `psycopg2`) ; côté navigateur, tout le code repose sur JavaScript ES5 strict (sans `let`/`const`/`=>`/backticks), W3.CSS natif et l'instance DataTables 1.11.5 existante.
* **Compatibilité Python 3.6.8 stricte** : l'ensemble des fichiers `.py` a été vérifié via `ast.parse(..., feature_version=(3, 6))` (aucun opérateur `:=`, aucune annotation PEP 604/585, formatage `.format()`).
* **Contrat JSON `external_data` inchangé** : seule la clé historique `external_data['splicingPredictions']['spliceai2Summary']` figure dans `external_data` afin de ne casser aucun consommateur API existant ; toutes les nouvelles structures vivent exclusivement dans `internal_data['splicingPredictions']` (`spliceai2SummaryColor`, `spliceai2Top1D`, `spliceai2Visual`, `spliceai2Antisense`, `spliceai2AltTranscripts`).
* **Routes de création et `SpliceAI-visual` historique intacts** : aucune modification n'a été portée à `api_variant_g_create`, `api_create_vcf_str`, au bedGraph SpliceAI v1.3, à IGV.js ou à AbSplice.
* **Style et sécurité** : les nouveaux panneaux d'alerte W3.CSS conservent l'auto-échappement Jinja2 actif (en évitant la macro `danger()` qui utilise `{% autoescape false %}`), et l'endpoint `POST /spliceai2_seq` applique une validation regex stricte ainsi que la protection CSRF native.

### 1.3 Inventaire complet des fichiers modifiés / ajoutés (vs `origin/master`)

| Fichier | Type | Rôle | Diff exact (`--numstat`) |
|---|---|---|---|
| `MobiDetailsApp/sql/md_resources.yaml` | Modifié | Ajout de `urls.ensembl_g` pour les liens Ensembl Gene de l'alerte antisens | `+1 / -0` |
| `MobiDetailsApp/md_utilities.py` | Modifié | Requête tabix SpliceAI2 orientée par brin, cache `protein_coding_genes.tsv`, lecture en une seule ouverture de `{GENE}.json`, parseur 84 colonnes (filtre anti-écho à 4 verrous, `in_bounds` dans la boucle, troncatures `> 300 bp`, exitrons, `match_1d_site` multi-sites, déduplication `exts`/`truncs`, arcs `JL` non canoniques), cadrage `local_exons`/`coreRegion` et détecteur d'autres `NM_` *(+ 2 correctifs `mddev`-only à retirer avant prod)* | `+2047 / -6` |
| `MobiDetailsApp/api.py` | Modifié | Peuplement de `internal_data`, ajout de `c.strand` dans `otherIds`, garde `mapped_canonical`, sélection `canonical`/`variant_creation` dans `result_all_genes`, bloc `# SpliceAI2` dans `variant()` | `+111 / -31` |
| `MobiDetailsApp/ajax.py` | Modifié | Nouvel endpoint `POST /spliceai2_seq` (tranches GRCh38 `<= 600 bp` extraites de `hg38.2bit` via `twobitreader`) | `+60 / -1` |
| `MobiDetailsApp/templates/md/variant.html` | Modifié | Alertes antisens et autres `NM_`, ligne `#splicing_table`, tableaux `#spliceai2_outcomes_table` et `#spliceai2_full_table`, barre d'outils et conteneur SVG `#sai2_visual_block`, cache-buster `?20261211f` | `+191 / -18` |
| `MobiDetailsApp/templates/base.html` | Modifié | Cache-busting `?20261211` sur `md.css` | `+1 / -1` |
| `MobiDetailsApp/static/javascript/md_variant.js` | Modifié | Export PDF de `#spliceai2_outcomes_table`, moteur Sashimi SVG complet (carte globale `u(g)`, cadrage adaptatif `get_sai2_auto_range`, étiquette variant `Arial` 9.5, `resolve_corner_anchor` compatible `oids` joints par virgule, `<clipPath>`, zoom/pan 1:1, export SVG, piste `A C G T` et cache 500 bp) | `+1945 / -8` |
| `MobiDetailsApp/static/styles/md.css` | Modifié | Styles compatibles W3.CSS pour `#sai2_toolbar`, `#sai2_plot_wrap`, `#sai2_hover_tip`, `.sai2-dragging`, `#spliceai2_outcomes_table` et `.sai2-seq-base` | `+143 / -0` |
| `tests/test_md_utilities.py` | Modifié | 8 tests unitaires Python purs SpliceAI2 (brin `-`, pseudo-exon, *MET* Exon 14 réel, cadrage `coreRegion`/`autoRegion` + intron 60 kb, antisens `MUTYH`/`TOE1`, ouverture unique VV JSON, autres `NM_` avec filtre de bruit, suite d'audit P0/P1 à 6 cas dont `MET:c.-14-17T>A`) | `+1014 / -0` |
| `tests/test_spliceai2_seq.py` | **Nouveau** | 22 tests unitaires isolés pour `POST /spliceai2_seq` (validation, CSRF, tranches 0-based `twobitreader`, HTTP 400/404/405/503, `plotData.ref/alt`) | `+445 / -0` |
| `tests/test_spliceai2_acgt_js.js` | **Nouveau** | 12 tests Node.js (`vm.runInNewContext`) pour la piste `A C G T`, les cadrages `coreRegion`/`autoRegion`, l'étiquette variant et `resolve_corner_anchor` sur `oid` fusionné `'o1,o2'` (brins `+`/`-` `GT`/`AG`, `True Genomic Scale`, couleurs IGV, indels `revcomp`, vérification `REF`, cache 500 bp, export SVG) | `+821 / -0` |

> **Bilan `git diff --stat origin/master`** : sur les **11 fichiers applicatifs et de tests** ci-dessus, le différentiel exact totalise **`+6779 / -65`** (auxquels s'ajoutent les 2 fichiers documentaires dans `doc/`).

---

## 2. Carte des 84 colonnes du TSV SpliceAI2 et exemple réel décodé

### 2.1 Schéma exact des 84 colonnes (index 0-based `0..83`)

Chaque ligne des fichiers `snv/chr{chr}.filtered.tsv.bgz` et `indel/chr{chr}.filtered.tsv.bgz` contient exactement **84 colonnes** séparées par des tabulations, organisées en quatre ensembles :
* **5 colonnes de métadonnées (`0..4`)** identifiant le variant et le brin du gène codant scoré.
* **4 blocs 1D de 12 colonnes (`5..52`)** : pour chaque catégorie (`DG`, `DL`, `AG`, `AL`), les 3 meilleurs sites (Top-3) classés par `delta` décroissant (`base+0..2` = delta, `base+3..5` = score WT/REF, `base+6..8` = score MT/ALT, `base+9..11` = distance génomique signée par rapport au variant).
* **2 blocs 2D de 15 colonnes (`53..82`)** : pour chaque catégorie (`JG`, `JL`), les 3 meilleures paires de jonction (Top-3 : `base+0..2` = delta, `base+3..5` = REF, `base+6..8` = ALT, `base+9..11` = distance au site donneur, `base+12..14` = distance au site accepteur).
* **1 colonne de synthèse (`83`)** : score résumé global correspondant au maximum des deltas 1D (`external_tools['SpliceAI2']['summary_score_col'] = 83` dans `MobiDetailsApp/sql/md_resources.yaml:1010-1016`).

| Index 0-based | Bloc | Champs (rang 1, 2, 3) | Signe / Type | Interprétation dans MobiDetails |
|---|---|---|---|---|
| `0` | Métadonnées | `chrom` | str (`chr7`) | Chromosome GRCh38 |
| `1` | Métadonnées | `pos` | int 1-based | Position VCF GRCh38 (`record[1] == str(var['pos'])`) |
| `2` | Métadonnées | `ref` | str | Allèle REF GRCh38 |
| `3` | Métadonnées | `alt` | str | Allèle ALT GRCh38 |
| `4` | Métadonnées | `strand` | `+` ou `-` | Brin du transcrit ; filtré dans `get_value_from_tabix_file` |
| `5..7` | **DG** (base `5`) | `DG_delta_1, DG_delta_2, DG_delta_3` | `+1` / `don` | Delta Donor Gain (`> 0.0` actif ; `-0.0` = emplacement vide) |
| `8..10` | **DG** | `DG_ref_1, DG_ref_2, DG_ref_3` | float `[0, 1]` | Usage WT (racine cubique) |
| `11..13` | **DG** | `DG_alt_1, DG_alt_2, DG_alt_3` | float `[0, 1]` | Usage MT (racine cubique) |
| `14..16` | **DG** | `DG_dist_1, DG_dist_2, DG_dist_3` | int (`-32761` = vide) | `gPos = pos_int + dist` (sur brins `+` et `-`) |
| `17..19` | **DL** (base `17`) | `DL_delta_1, DL_delta_2, DL_delta_3` | `-1` / `don` | Delta Donor Loss |
| `20..22` | **DL** | `DL_ref_1, DL_ref_2, DL_ref_3` | float `[0, 1]` | Usage WT |
| `23..25` | **DL** | `DL_alt_1, DL_alt_2, DL_alt_3` | float `[0, 1]` | Usage MT |
| `26..28` | **DL** | `DL_dist_1, DL_dist_2, DL_dist_3` | int | `gPos = pos_int + dist` |
| `29..31` | **AG** (base `29`) | `AG_delta_1, AG_delta_2, AG_delta_3` | `+1` / `acc` | Delta Acceptor Gain |
| `32..34` | **AG** | `AG_ref_1, AG_ref_2, AG_ref_3` | float `[0, 1]` | Usage WT |
| `35..37` | **AG** | `AG_alt_1, AG_alt_2, AG_alt_3` | float `[0, 1]` | Usage MT |
| `38..40` | **AG** | `AG_dist_1, AG_dist_2, AG_dist_3` | int | `gPos = pos_int + dist` |
| `41..43` | **AL** (base `41`) | `AL_delta_1, AL_delta_2, AL_delta_3` | `-1` / `acc` | Delta Acceptor Loss |
| `44..46` | **AL** | `AL_ref_1, AL_ref_2, AL_ref_3` | float `[0, 1]` | Usage WT |
| `47..49` | **AL** | `AL_alt_1, AL_alt_2, AL_alt_3` | float `[0, 1]` | Usage MT |
| `50..52` | **AL** | `AL_dist_1, AL_dist_2, AL_dist_3` | int | `gPos = pos_int + dist` |
| `53..55` | **JG** (base `53`) | `JG_delta_1, JG_delta_2, JG_delta_3` | `+1` / 2D | Delta Junction Gain |
| `56..58` | **JG** | `JG_ref_1, JG_ref_2, JG_ref_3` | float `[0, 1]` | Usage jonction WT |
| `59..61` | **JG** | `JG_alt_1, JG_alt_2, JG_alt_3` | float `[0, 1]` | Usage jonction MT |
| `62..64` | **JG** | `JG_dDist_1, JG_dDist_2, JG_dDist_3` | int | `dPos = pos_int + donor_dist` |
| `65..67` | **JG** | `JG_aDist_1, JG_aDist_2, JG_aDist_3` | int | `aPos = pos_int + acceptor_dist` |
| `68..70` | **JL** (base `68`) | `JL_delta_1, JL_delta_2, JL_delta_3` | `-1` / 2D | Delta Junction Loss |
| `71..73` | **JL** | `JL_ref_1, JL_ref_2, JL_ref_3` | float `[0, 1]` | Usage jonction WT |
| `74..76` | **JL** | `JL_alt_1, JL_alt_2, JL_alt_3` | float `[0, 1]` | Usage jonction MT |
| `77..79` | **JL** | `JL_dDist_1, JL_dDist_2, JL_dDist_3` | int | `dPos = pos_int + donor_dist` |
| `80..82` | **JL** | `JL_aDist_1, JL_aDist_2, JL_aDist_3` | int | `aPos = pos_int + acceptor_dist` |
| `83` | **Summary** | `summary_score` | float `[0, 1]` | Score résumé (`thresholds` : `0.1 / 0.25 / 0.5`) |

**Les 3 niveaux de force et le code couleur (`MobiDetailsApp/sql/md_resources.yaml:1081-1083` et `MobiDetailsApp/md_utilities.py:1213-1225`)** :
* Les trois seuils configurés sont `spliceai2_min = 0.1`, `spliceai2_mid = 0.25` et `spliceai2_max = 0.5`. Ils s'appuient directement sur les benchmarks de sélection purificatrice, de protéomique plasmatique (UK Biobank) et de maladies rares (Genomics England) présentés dans les Figures 3 et 4 du preprint SpliceAI2 (détaillés en [Section 3.4](#34-règles-dinterprétation-des-conséquences-dépissage-parse_spliceai2_record-mobidetailsappmd_utilitiespy3714-4930)).
* `get_splice_predictor_color('spliceai2', val)` applique des inégalités strictes : `> 0.5` -> rouge (`#FF0000`), `> 0.25` -> orange (`#FF6020`), `> 0.1` -> jaune (`#FFA020`), et vert (`#00A020`) pour les scores `<= 0.1`.

### 2.2 Exemple réel décodé : `NM_000245.4(MET):c.3028+1G>A`

L'exemple suivant provient directement d'une ligne réelle du fichier tabix GRCh38 (reproduite dans le test unitaire `tests/test_md_utilities.py:1817-1867`). Il illustre la manière dont un seul variant canonique du site donneur de l'exon 14 du gène *MET* déclenche simultanément un saut d'exon et deux sites cryptiques compétiteurs :
* **Variant** : `chr7:116771990 G>A`, brin `+`, `summary = 0.9` (colonne `83`).
* **Exons RefSeq locaux (`NM_000245.4`)** :
  * **Exon 13** : `116771500..116771654` -> ancre donneur STAR `c5 = 116771655` (située à `-335 bp` du variant).
  * **Exon 14** : `116771849..116771989` (longueur `141 bp`) -> accepteur `c3 = 116771848` (`-142 bp`) et donneur `c5 = 116771990` (`+0 bp`, correspondant exactement à la base mutée).
  * **Exon 15** : `116774881..116775111` -> ancre accepteur STAR `c3 = 116774880` (`+2890 bp`).

**Valeurs brutes des 84 colonnes TSV :**
* `0..4` (Meta) : `['chr7', '116771990', 'G', 'A', '+']`
* `5..16` (DG) : `['0.4', '0.25', '0.04', '0.08', '0.02', '0.01', '0.48', '0.27', '0.05', '-79', '129', '-64']`
* `17..28` (DL) : `['0.9', '0.02', '0.01', '0.9', '0.89', '0.88', '0.0', '0.87', '0.87', '0', '-335', '3122']`
* `29..40` (AG) : `['0.01', '0.01', '0.0', '0.05', '0.05', '0.01', '0.07', '0.05', '0.01', '1128', '4626', '108']` *(le rang 3 est filtré car `delta = 0.0`)*
* `41..52` (AL) : `['0.12', '0.02', '0.01', '0.87', '0.89', '0.87', '0.74', '0.86', '0.86', '-142', '2890', '5398']`
* `53..67` (JG) : `['0.56', '0.42', '0.27', '0.08', '0.07', '0.02', '0.64', '0.48', '0.28', '-335', '-79', '129', '2890', '2890', '2890']`
* `68..82` (JL) : `['0.87', '0.2', '0.07', '0.87', '0.87', '0.07', '0.0', '0.67', '0.0', '0', '-335', '0', '2890', '-142', '5398']`
* `83` (Summary) : `'0.9'`

**Conséquences produites par `parse_spliceai2_record` :**

| ID | Signal TSV | Coordonnées `gPos = pos + dist` | Outcome (`feat`) | 2D Delta (`jSub`) | 1D couplé (`sDelta`, `sSub`) | Conséquence et cadre de lecture |
|---|---|---|---|---|---|---|
| `o1` | `JG[1]` | `116771655` (Ex13 `c5`) -> `116774880` (Ex15 `c3`) | `Exon 14 skipping:` | `+0.56` (`from 0.08 to 0.64`) | `-` | `-141 bp deletion of Exon 14` (**`multiple of 3 bp, frame-preserving length`**) |
| `o2` | `JG[2]` + `DG[1]` | `116771911` (Ex14 `-79`) -> `116774880` (Ex15 `c3`) | `Cryptic 5'ss (Exon 14, -79 bp):` | `+0.42` (`from 0.07 to 0.48`) | `+0.40` (`DG, -79`) | `-79 bp exon truncation at Exon 14 5'ss` (**`not a multiple of 3 bp, frameshift if coding`**) |
| `o3` | `JG[3]` + `DG[2]` | `116772119` (Ex14 `+129`) -> `116774880` (Ex15 `c3`) | `Cryptic 5'ss (Exon 14, +129 bp):` | `+0.27` (`from 0.02 to 0.28`) | `+0.25` (`DG, +129`) | `+129 bp exon extension at Exon 14 5'ss` (**`multiple of 3 bp, frame-preserving length; check PTC`**) |
| `l1` | `JL[1]` + `DL[1]` | `116771990` (Ex14 `c5`) -> `116774880` (Ex15 `c3`) | `Canonical loss (Exon 14->Exon 15):` | `-0.87` (`from 0.87 to 0.00`) | `-0.90` (`DL, +0`) | Perte complète (`alt < 0.02` -> arc fantôme `lostGhost: True` dans `altJxns`) |
| `l2` | `JL[2]` + `AL[1]` | `116771655` (Ex13 `c5`) -> `116771848` (Ex14 `c3`) | `Canonical loss (Exon 13->Exon 14):` | `-0.20` (`from 0.87 to 0.67`) | `-0.12` (`AL, -142`) | Donne à Exon 14 son ratio factuel `altScale = round(0.67 / 0.87, 3) = 0.77` ; Exons 13 et 15 restent à `1.0` |

* `top1DTag` (affiché dans `#splicing_table`) : `'DL, +0'`.
* `optLabel` (affiché dans le menu `Display:`) : par exemple `Exon 14 skipping (-141 bp, in-frame)`.

---

## 3. Architecture Backend - Pipeline pas à pas (extraits verbatim et justifications)

### 3.1 Lecture tabix, SNV vs Indel, fallback BED, brin et capture antisens

Dans `MobiDetailsApp/api.py` (bloc `# SpliceAI2`, lignes `1679-1792`), le backend oriente d'abord la requête vers le jeu `snv` (`dna_type == 'substitution'`) ou `indel`. Il passe ensuite une copie superficielle `spliceai2_vf = dict(variant_features)` enrichie de `strand` afin de ne pas modifier le dictionnaire partagé avec les prédicteurs en aval (comme AbSplice). Interroger le TSV filtré avant le fichier BED permet d'éviter une seconde lecture disque chaque fois qu'un score non nul est déjà présent :
* Lorsqu'un **SNV** ne renvoie aucune ligne dans le TSV (`'No match in SpliceAI2'`), MobiDetails consulte l'index de couverture `snv/spliceai2_covered.bed.gz` (`SpliceAI2Bed` dans `md_utilities.py:850-863`, qui filtre par brin `rec[5] == strand` au format BED6 tout en restant compatible avec d'éventuels fichiers BED3). On distingue ainsi rigoureusement un vrai score nul (`0.0`, variant couvert dans les gènes codants scorés) d'un locus non couvert (`'Variant not scored by SpliceAI2'`).
* Lorsqu'un **indel** est absent du TSV filtré, qui ne conserve que les prédictions non nulles sur ~150 millions d'indels populationnels, il serait scientifiquement faux d'en déduire un score `0.0` : l'interface affiche explicitement `'Indel not present in SpliceAI2 precomputed non-zero dataset'`.

```python
# MobiDetailsApp/api.py:1679-1709
                        # SpliceAI2
                        # results are stored per chromosome in bgzipped tabix files (snv or indel)
                        variant_type = 'indel'
                        if variant_features['dna_type'] == 'substitution':
                            variant_type = 'snv'
                        # copy variant_features to pass strand without mutating it for downstream tools
                        spliceai2_vf = dict(variant_features)
                        if external_data['gene']['strand'] in ('+', '-'):
                            spliceai2_vf['strand'] = external_data['gene']['strand']
                        spliceai2_file = '{0}{1}/chr{2}.filtered.tsv.bgz'.format(
                            md_utilities.local_files['spliceai2_folder']['abs_path'],
                            variant_type,
                            external_data['VCF']['chr']
                        )
                        if os.path.isfile(spliceai2_file):
                            record = md_utilities.get_value_from_tabix_file(
                                'SpliceAI2',
                                spliceai2_file,
                                var,
                                spliceai2_vf,
                                db
                            )
                        else:
                            record = 'Variant not scored by SpliceAI2'
                        # report strong opposite-strand hit when overlapping antisense genes exist
                        if caller == 'browser' and spliceai2_vf.get('_sai2_antisense'):
                            internal_data['splicingPredictions']['spliceai2Antisense'] = md_utilities.build_spliceai2_antisense_info(
                                spliceai2_vf['_sai2_antisense'],
                                external_data['nomenclatures']['hg38PseudoVCF'],
                                internal_data['admin']['otherIds']
                            )
```

```python
# MobiDetailsApp/api.py:1765-1792
                        elif record == 'No match in SpliceAI2' and variant_type == 'snv':
                            # check whether the SNV position is covered in the SpliceAI2 BED before assigning 0.0
                            spliceai2_bed = '{0}snv/spliceai2_covered.bed.gz'.format(
                                md_utilities.local_files['spliceai2_folder']['abs_path']
                            )
                            if os.path.isfile(spliceai2_bed):
                                is_spliceai2_computed = md_utilities.get_value_from_tabix_file(
                                    'SpliceAI2Bed',
                                    spliceai2_bed,
                                    var,
                                    spliceai2_vf,
                                    db
                                )
                            else:
                                is_spliceai2_computed = 0
                            if isinstance(is_spliceai2_computed, int) and is_spliceai2_computed > 0:
                                external_data['splicingPredictions']['spliceai2Summary'] = 0.0
                                internal_data['splicingPredictions']['spliceai2SummaryColor'] = md_utilities.get_splice_predictor_color(
                                    'spliceai2',
                                    0.0
                                )
                            else:
                                internal_data['noMatch']['spliceai2'] = 'Variant not scored by SpliceAI2'
                        elif record == 'No match in SpliceAI2':
                            # indels are only stored when non-zero, so absence cannot be reported as 0.0
                            internal_data['noMatch']['spliceai2'] = 'Indel not present in SpliceAI2 precomputed non-zero dataset'
                        else:
                            internal_data['noMatch']['spliceai2'] = record
```

Dans `get_value_from_tabix_file` (`MobiDetailsApp/md_utilities.py:993-1011, 1039-1044`), la requête ponctuelle `chr{chr}:{pos}-{pos}` peut renvoyer des indels voisins qui chevauchent `pos` par intervalle, ou deux lignes (brin `+` et brin `-`) lorsque deux gènes antisens se chevauchent au même locus. La garde `record[1] != str(var['pos'])` écarte les indels voisins, puis la boucle retient la ligne du brin du transcrit dans `sai2_matched` tout en capturant un éventuel impact fort sur le brin opposé (`>= 0.25`) dans `variant_features['_sai2_antisense']` :

```python
# MobiDetailsApp/md_utilities.py:993-1011 et 1039-1044
            elif text == 'SpliceAI2':
                # Verify exact genomic position (defensive for interval-indexed indel files)
                if len(record) <= 1 or record[1] != str(var['pos']):
                    continue
                # Backward-compatible fallback when callers/tests do not provide transcript strand
                if not isinstance(variant_features, dict) or \
                        'strand' not in variant_features or \
                        variant_features['strand'] not in ('+', '-'):
                    return record
                sai2_sum_col = int(external_tools['SpliceAI2']['summary_score_col'])
                # Keep the record matching the transcript strand; also track strong opposite-strand hits
                if len(record) > 4 and record[4] == variant_features['strand']:
                    sai2_matched = record
                elif len(record) > sai2_sum_col:
                    try:
                        if float(record[sai2_sum_col]) >= predictor_thresholds['spliceai2_mid']:
                            sai2_antisense = record
                    except ValueError:
                        pass
...
    if text == 'SpliceAI2':
        if isinstance(variant_features, dict):
            variant_features['_sai2_antisense'] = sai2_antisense
        if sai2_matched is not None:
            return sai2_matched
        return 'No match in SpliceAI2'
```

### 3.2 Décodage 1D/2D : sentinelles vides (`-0.0` / `-32761`), convention `gPos = pos_int + dist` et racine cubique `usage^(1/3)`

La fonction `_decode_spliceai2_blocks` (`MobiDetailsApp/md_utilities.py:3520-3617`) extrait les quatre blocs 1D (`DG`, `DL`, `AG`, `AL`) et les deux blocs 2D (`JG`, `JL`) de la ligne TSV selon trois principes vérifiés sur les données réelles et le preprint SpliceAI2 :

1. **Pourquoi filtrer les emplacements vides via `if delta_val > 0.0:` (`-0.0` / `-32761`) ?**
   Dans les fichiers TSV publiés par Illumina, chaque catégorie réserve 3 emplacements fixes (Top-3). Lorsqu'un variant possède moins de 3 effets non nuls dans une catégorie, les emplacements inutilisés contiennent les valeurs sentinelles `delta = -0.0` (ou `0.0`) et `dist = -32761`. Comme `float('-0.0') == 0.0` en Python, le test strict `if delta_val > 0.0:` (lignes `3554` et `3586`) élimine systématiquement tous les emplacements vides et garantit que la sentinelle `-32761` n'est jamais convertie en coordonnée génomique.

2. **Pourquoi la formule `gPos = pos_int + dist` s'applique-t-elle à l'identique sur les brins `+` et `-` ?**
   Contrairement à certains outils qui expriment les distances dans le sens 5'->3' du transcrit, les décalages `dist` (1D) et `donor_dist` / `acceptor_dist` (2D) fournis dans le TSV SpliceAI2 sont toujours orientés selon l'axe génomique GRCh38 `+` (tant pour les SNV que pour les indels, et sur les deux brins `+` et `-`). MobiDetails calcule donc uniformément `gPos = pos_int + dist`, `dPos = pos_int + donor_dist` et `aPos = pos_int + acceptor_dist` sans inverser le signe sur brin `-` au stade du décodage (le sens de transcription n'intervient qu'au moment de projeter ces coordonnées sur les exons avec `_find_spliceai2_exon_site`).

3. **Pourquoi les scores WT/MT sont-ils exprimés en racine cubique `usage^(1/3)` et pourquoi MobiDetails les affiche-t-il nativement (`from WT to MT`) ?**
   * **Origine biologique de l'échelle (preprint SpliceAI2, Methods p. 19 et p. 22)** : les cibles d'entraînement proviennent des comptes bruts de jonctions `SJ.out.tab` produits par l'aligneur **STAR** sur **314 745 échantillons RNA-seq** (agrégés à travers 10 espèces de mammifères). Pour chaque gène, les comptes de toutes les jonctions partageant un même donneur, un même accepteur, ou une même paire `(donneur, accepteur)` sont sommés puis divisés par le compte maximal de jonction du gène, ce qui donne un usage linéaire normalisé `u` dans `[0, 1]`. Une transformation par racine cubique `y = u^(1/3)` est ensuite appliquée à l'ensemble des valeurs avant l'entraînement par entropie croisée binaire (*binary cross-entropy*).
   * **Pourquoi cette racine cubique est déterminante (Main p. 4-5 et Extended Data Fig. 2 p. 52)** : sur une échelle linéaire, des sites alternatifs ou cryptiques faiblement utilisés (0,1 % à 2 % de l'usage maximal du gène, soit `u = 0.001` à `0.02`) restent écrasés près de zéro et pèsent très peu dans la perte d'entraînement. La racine cubique amplifie fortement le bas de l'échelle tout en comprimant le haut : `0.001` (0,1 %) devient `0.10`, `0.01` (1 %) devient `0.22`, `0.125` (12,5 %) devient `0.50`, et `0.66` (66 %) devient `0.87`. Les études d'ablation du preprint (Extended Data Fig. 2, p. 52, modèle humain sur le benchmark GTEx GT/AG avec `n_cryptic = 4 545` vs `n_null = 573 967`) montrent ainsi que la transformation `Cbrt` fait passer l'auPRC sur les variants **introniques profonds (`>= 500 bp` des exons)** de **`0.56`** (linéaire `None`) à **`0.64`** (`Cbrt`) (et l'auPRC globale de `0.66` à `0.74`).
   * **Pourquoi MobiDetails affiche `from WT to MT` sans convertir en « % de lectures RNA-seq » et sans élever au cube (`score^3`)** : premièrement, `u` mesure une abondance relative pan-tissulaire normalisée par la jonction la plus exprimée du gène et non un PSI absolu ni un pourcentage brut de lectures dans un tissu donné ; élever les scores au cube (par ex. transformer `0.50` en `12.5 %`) risquerait d'induire l'utilisateur en erreur en lui laissant croire qu'il lit un taux de lectures RNA-seq. Deuxièmement, les seuils calibrés par SpliceAI2 (`0.10`, `0.25`, `0.50`) ainsi que les deltas (`delta = alt - ref`) sont définis directement sur cette échelle native `u^(1/3)` : conserver l'échelle native `from 0.08 to 0.64` garantit la cohérence arithmétique directe avec `delta` et avec le code couleur.

```python
# MobiDetailsApp/md_utilities.py:3536-3617
    spec_1d = [
        ('Donor Gain (DG)', 'DG', 'don', 1, 5),
        ('Donor Loss (DL)', 'DL', 'don', -1, 17),
        ('Acceptor Gain (AG)', 'AG', 'acc', 1, 29),
        ('Acceptor Loss (AL)', 'AL', 'acc', -1, 41)
    ]
    spec_2d = [
        ('Junction Gain (JG)', 'JG', 1, 53),
        ('Junction Loss (JL)', 'JL', -1, 68)
    ]

    full6 = []
    active_1d = []
    top_1d = None
    for label, short, site_type, sign, base in spec_1d:
        ranks = [None, None, None]
        for rank_idx in range(3):
            delta_val = safe_float(record[base + rank_idx])
            if delta_val > 0.0:
                ref_score = safe_float(record[base + 3 + rank_idx])
                alt_score = safe_float(record[base + 6 + rank_idx])
                dist = safe_int(record[base + 9 + rank_idx])
                signed_val = sign * delta_val
                if signed_val >= 0:
                    signed_delta = '+{0:.2f}'.format(signed_val)
                else:
                    signed_delta = '{0:.2f}'.format(signed_val)
                ranks[rank_idx] = {
                    'delta': signed_delta,
                    'color': get_splice_predictor_color('spliceai2', delta_val),
                    'detail': 'from {0:.2f} to {1:.2f} ({2})'.format(
                        ref_score, alt_score, _sai2_signed_int(dist)
                    )
                }
                site_item = {
                    'short': short, 'type': site_type, 'sign': sign, 'k': rank_idx,
                    'delta': delta_val, 'signed': signed_val, 'sTxt': signed_delta,
                    'ref': ref_score, 'alt': alt_score, 'dist': dist, 'gPos': pos_int + dist
                }
                active_1d.append(site_item)
                if rank_idx == 0 and (top_1d is None or delta_val > top_1d['delta']):
                    top_1d = site_item
        full6.append({'label': label, 'ranks': ranks})

    jxn_gains = []
    jxn_losses = []
    for label, short, sign, base in spec_2d:
        ranks = [None, None, None]
        for rank_idx in range(3):
            delta_val = safe_float(record[base + rank_idx])
            if delta_val > 0.0:
                ref_score = safe_float(record[base + 3 + rank_idx])
                alt_score = safe_float(record[base + 6 + rank_idx])
                donor_dist = safe_int(record[base + 9 + rank_idx])
                acceptor_dist = safe_int(record[base + 12 + rank_idx])
                signed_val = sign * delta_val
                if signed_val >= 0:
                    signed_delta = '+{0:.2f}'.format(signed_val)
                else:
                    signed_delta = '{0:.2f}'.format(signed_val)
                ranks[rank_idx] = {
                    'delta': signed_delta,
                    'color': get_splice_predictor_color('spliceai2', delta_val),
                    'detail': 'from {0:.2f} to {1:.2f} ({2} -> {3})'.format(
                        ref_score, alt_score,
                        _sai2_signed_int(donor_dist), _sai2_signed_int(acceptor_dist)
                    )
                }
                jxn_item = {
                    'short': short, 'sign': sign, 'k': rank_idx,
                    'delta': delta_val, 'signed': signed_val, 'sTxt': signed_delta,
                    'ref': ref_score, 'alt': alt_score,
                    'dDist': donor_dist, 'aDist': acceptor_dist,
                    'dPos': pos_int + donor_dist, 'aPos': pos_int + acceptor_dist
                }
                if sign > 0:
                    jxn_gains.append(jxn_item)
                else:
                    jxn_losses.append(jxn_item)
        full6.append({'label': label, 'ranks': ranks})

    return full6, active_1d, top_1d, jxn_gains, jxn_losses
```

### 3.3 Projection sur les exons RefSeq (lecture unique `{GENE}.json`, ancres STAR `+/-1 bp`, `_find_spliceai2_exon_site`, `_vcf_indel_seg_adj`)

#### Lecture unique de `VariantValidator/genes/{GENE}.json` (`MobiDetailsApp/md_utilities.py:3477-3510`)
Pour limiter les lectures disque sur les gènes riches en isoformes, `get_gene_exons_from_vv_json` n'ouvre `VariantValidator/genes/{GENE}.json` qu'**une seule fois** et renvoie simultanément `current_tx_info` (pour le transcrit affiché) et `alt_tx_map` (les autres `NM_` éligibles dans MobiDetails, utilisés ensuite par le détecteur multi-transcrits). Le wrapper historique `get_exons_from_vv_json` (lignes `3506-3510`) reste entièrement rétro-compatible.

```python
# MobiDetailsApp/md_utilities.py:3477-3503
def get_gene_exons_from_vv_json(gene_symbol, transcript, ncbi_chr, allowed_transcripts=None):
    """Open local VV {GENE}.json once and return (current_tx_info, alt_nm_tx_map)."""
    try:
        with open('{0}{1}.json'.format(
            local_files['variant_validator']['abs_path'],
            gene_symbol
        )) as json_file:
            vv_json = json.load(json_file)
    except (IOError, ValueError):
        return None, {}
    if not isinstance(vv_json, dict) or 'transcripts' not in vv_json:
        return None, {}
    current_tx_info = None
    alt_tx_map = {}
    for vv_transcript in (vv_json['transcripts'] or []):
        refseq = vv_transcript.get('reference')
        if not refseq:
            continue
        if refseq == transcript:
            tx_info = _extract_vv_tx_exons(vv_transcript, ncbi_chr)
            if tx_info is not None:
                current_tx_info = tx_info
        elif refseq.startswith('NM_') and (allowed_transcripts is None or refseq in allowed_transcripts):
            tx_info = _extract_vv_tx_exons(vv_transcript, ncbi_chr)
            if tx_info is not None:
                alt_tx_map[refseq] = tx_info
    return current_tx_info, alt_tx_map
```

#### Ancres introniques STAR 1-based (`+/-1 bp`), garde `in_bounds` dans la boucle, plafond `+300 bp` ciblé et troncatures intra-exoniques (`MobiDetailsApp/md_utilities.py:3620-3676, 3746-3768`)
Parce que SpliceAI2 a été entraîné sur les tables `SJ.out.tab` de STAR, ses coordonnées de sites donneurs (`c5`) et accepteurs (`c3`) obéissent à la convention STAR des **bornes introniques 1-based fermées** : elles ne désignent pas la première ou la dernière base de l'exon, mais **la première et la dernière base de l'intron** (`+/-1 bp` à l'extérieur des bornes exoniques `[start, end]`, correspondant au `G` du dinucléotide donneur `GT` et au `G` du dinucléotide accepteur `AG`) :
* **Brin `+`** : donneur canonique `c5 = ex['end'] + 1` (sauf pour le dernier exon) et accepteur canonique `c3 = ex['start'] - 1` (sauf pour l'exon 1).
* **Brin `-`** : donneur canonique `c5 = ex['start'] - 1` (sauf pour le dernier exon) et accepteur canonique `c3 = ex['end'] + 1` (sauf pour l'exon 1).

`_find_spliceai2_exon_site` projette toute coordonnée génomique `g_pos` en deux temps :
1. **Correspondance canonique exacte sans limite de distance (`shift == 0`, lignes `3630-3633`)** : la fonction parcourt d'abord tous les exons du transcrit pour vérifier si `g_pos == exon[anchor_key]`. Un site canonique impliqué dans un saut d'exon à longue portée (par exemple à `25 kb` du variant) est ainsi toujours reconnu avec certitude.
2. **Recherche locale contrainte par `in_bounds` à l'intérieur de la boucle et plafond `300 bp` réservé aux extensions (`lignes 3635-3676`)** : en l'absence de correspondance exacte, la fonction parcourt chaque exon doté d'une ancre, calcule `shift` selon le brin (`shift > 0` = **extension** de l'exon dans l'intron, `shift < 0` = **troncature** à l'intérieur de l'exon), puis vérifie immédiatement `in_bounds` (strictement entre la borne opposée `opp_bound` de cet exon et la borne canonique de l'exon voisin `next_acc` ou `prev_don`) **avant** toute comparaison de distance :
   * **Pourquoi évaluer `in_bounds` dans la boucle pour les introns courts (`< 300 bp`)** : dans un intron court (ex. `100 bp` entre Exon 1 `1000..1100` et Exon 2 `1201..2500`), un site donneur cryptique situé à l'intérieur de l'Exon 2 (`1250`) n'est qu'à `149 bp` de l'Exon 1 `c5 = 1101` mais hors de ses bornes (`1250 > 1200`), alors qu'il est à `-1251 bp` de l'Exon 2 `c5 = 2501` bien à l'intérieur de l'Exon 2. Tester `in_bounds` avant de retenir le plus proche candidat évite qu'une borne voisine hors limites n'éclipse le véritable exon hôte, tout en empêchant de rattacher à tort un site qui franchit l'exon adjacent.
   * **Pourquoi lever le plafond `300 bp` en troncature intra-exonique (`shift < 0`) tout en le gardant en extension (`shift > 0`)** : la garde `if shift > 0 and abs_dist > 300: continue` (`3667-3668`) limite à `300 bp` les seules **extensions introniques** (afin de séparer les extensions locales d'une frontière des pseudo-exons ou sites introniques distaux, qui reçoivent `(-1, None)` et partent vers les Règles 1 ou 2). À l'inverse, une **troncature intra-exonique (`shift < 0`)** est déjà géométriquement bornée à l'exon lui-même par `in_bounds` : lever le plafond de `300 bp` pour `shift < 0` permet ainsi de classifier fidèlement une troncature profonde d'un grand exon (ex. `-1251 bp` sur un exon de `1300 bp` dans `test_parse_spliceai2_record_rules_p0_p1_audit`, Cas 4).

```python
# MobiDetailsApp/md_utilities.py:3746-3768
    tx_exons = []
    for idx, ex in enumerate(raw_exons):
        donor_anchor = None
        if idx < exon_count - 1:
            donor_anchor = ex['end'] + 1 if strand == '+' else ex['start'] - 1
        acceptor_anchor = None
        if idx > 0:
            acceptor_anchor = ex['start'] - 1 if strand == '+' else ex['end'] + 1
        tx_exons.append({
            'num': ex['num'],
            'start': ex['start'],
            'end': ex['end'],
            'cds': not is_non_coding,
            'c5': donor_anchor,
            'c3': acceptor_anchor,
            'altScale': 1.0,
            'skipDeltas': [],
            'maxInGain': 0.0,
            'maxOutGain': 0.0,
            'skippedBy': [],
            'exts': [],
            'truncs': []
        })
```

```python
# MobiDetailsApp/md_utilities.py:3620-3676
def _find_spliceai2_exon_site(g_pos, tx_exons, strand, tx_start, tx_end, site_type):
    # map a genomic donor/acceptor coordinate to a RefSeq exon boundary using STAR 1-based closed intron anchors
    # '+' strand: canonical donor c5 = exon_end + 1, acceptor c3 = exon_start - 1
    # '-' strand: canonical donor c5 = exon_start - 1, acceptor c3 = exon_end + 1
    # returns (exon_index, shift_bp): 0 = canonical, >0 = exon extension (<=300 bp), <0 = exon truncation
    anchor_key = 'c5'
    if site_type != 'don':
        anchor_key = 'c3'
    exon_count = len(tx_exons)

    # check exact canonical match first
    for idx, exon in enumerate(tx_exons):
        if exon[anchor_key] is not None and exon[anchor_key] == g_pos:
            return idx, 0

    # search for the closest valid in-bounds exon boundary (300 bp cap for intronic extensions only)
    best_idx = -1
    best_abs_dist = None
    best_shift = None
    for idx, exon in enumerate(tx_exons):
        if exon[anchor_key] is None:
            continue
        if site_type == 'don':
            if strand == '+':
                shift = g_pos - exon['c5']
                opp_bound = exon['c3'] if exon['c3'] is not None else tx_start
                next_acc = tx_exons[idx + 1]['c3'] if idx + 1 < exon_count else None
                in_bounds = g_pos > opp_bound and (next_acc is None or g_pos < next_acc)
            else:
                shift = exon['c5'] - g_pos
                opp_bound = exon['c3'] if exon['c3'] is not None else tx_end
                next_acc = tx_exons[idx + 1]['c3'] if idx + 1 < exon_count else None
                in_bounds = g_pos < opp_bound and (next_acc is None or g_pos > next_acc)
        else:
            if strand == '+':
                shift = exon['c3'] - g_pos
                prev_don = tx_exons[idx - 1]['c5'] if idx > 0 else None
                opp_bound = exon['c5'] if exon['c5'] is not None else tx_end
                in_bounds = (prev_don is None or g_pos > prev_don) and g_pos < opp_bound
            else:
                shift = g_pos - exon['c3']
                prev_don = tx_exons[idx - 1]['c5'] if idx > 0 else None
                opp_bound = exon['c5'] if exon['c5'] is not None else tx_start
                in_bounds = (prev_don is None or g_pos < prev_don) and g_pos > opp_bound
        if not in_bounds:
            continue
        abs_dist = abs(shift)
        if shift > 0 and abs_dist > 300:
            continue
        if best_abs_dist is None or abs_dist < best_abs_dist:
            best_abs_dist = abs_dist
            best_idx = idx
            best_shift = shift

    if best_idx == -1:
        return -1, None
    return best_idx, best_shift
```

#### Ajustement de longueur d'ARNm pour indels VCF (`_vcf_indel_seg_adj`, `MobiDetailsApp/md_utilities.py:3679-3711`)
Au format VCF, un indel inclut une base d'ancrage commune en préfixe (et parfois des bases communes en suffixe dans les delins complexes). Si l'on calculait directement l'intersection entre l'allèle brut du VCF et un segment exonique ou pseudo-exonique `[seg_lo, seg_hi]` (par exemple une extension d'exon), cette base d'ancrage non mutée pourrait être comptée à tort, inversant la parité `modulo 3` du cadre de lecture. `_vcf_indel_seg_adj` retire d'abord les préfixes et suffixes partagés entre `ref_seq` et `alt_seq` avant d'ajuster `mrna_bp` ou `shift_bp` : une extension de `+4 bp` englobant une délétion de `1 bp` donne ainsi un gain net exact de `+3 bp`, multiple de 3 (vérifié dans `tests/test_md_utilities.py:1748`). Pour une insertion pure après suppression de l'ancre commune, la borne amont est inclusive (`seg_lo <= mut_start <= seg_hi`, ligne `3697`) afin qu'une insertion placée exactement sur `pe_start` ou `ext_start` soit bien comptabilisée dans le segment inclus (vérifié par `_vcf_indel_seg_adj(100, 'G', 'GTT', 101, 120) == 2`).

```python
# MobiDetailsApp/md_utilities.py:3679-3711
def _vcf_indel_seg_adj(pos_int, ref_seq, alt_seq, seg_lo, seg_hi):
    # compute exact mRNA length adjustment (bp) when a VCF indel overlaps an included segment [seg_lo, seg_hi]
    # strips shared VCF prefix/suffix anchor bases first so anchor-adjacent indels do not flip reading-frame parity
    if len(ref_seq) == len(alt_seq):
        return 0
    trimmed_ref = ref_seq
    trimmed_alt = alt_seq
    mut_start = pos_int
    while trimmed_ref and trimmed_alt and trimmed_ref[0] == trimmed_alt[0]:
        trimmed_ref = trimmed_ref[1:]
        trimmed_alt = trimmed_alt[1:]
        mut_start += 1
    while trimmed_ref and trimmed_alt and trimmed_ref[-1] == trimmed_alt[-1]:
        trimmed_ref = trimmed_ref[:-1]
        trimmed_alt = trimmed_alt[:-1]

    if not trimmed_ref and trimmed_alt:
        # pure insertion between mut_start - 1 and mut_start (inclusive of seg_lo boundary)
        if seg_lo <= mut_start <= seg_hi:
            return len(trimmed_alt)
        return 0
    if trimmed_ref and not trimmed_alt:
        # pure deletion covering [mut_start, mut_start + len(trimmed_ref) - 1]
        del_end = mut_start + len(trimmed_ref) - 1
        overlap_bp = min(del_end, seg_hi) - max(mut_start, seg_lo) + 1
        if overlap_bp > 0:
            return -overlap_bp
        return 0
    # complex delins: adjust only when the entire mutated span lies inside [seg_lo, seg_hi]
    del_end = mut_start + len(trimmed_ref) - 1
    if mut_start >= seg_lo and del_end <= seg_hi:
        return len(trimmed_alt) - len(trimmed_ref)
    return 0
```

### 3.4 Règles d'interprétation des conséquences d'épissage (`parse_spliceai2_record`, `MobiDetailsApp/md_utilities.py:3714-4930`)

La fonction `parse_spliceai2_record` orchestre l'interprétation géométrique selon des gardes strictes, un pré-scan anti-écho indépendant de l'ordre des rangs et quatre règles hiérarchiques conçues pour traduire les paires 2D et les sites 1D en événements biologiquement cohérents :

1. **Garde-fous d'entrée, Guard 0, `match_1d_site` multi-sites et déduplication `exts`/`truncs` (`3717-3893`)** :
   * Une ligne mal formée (`len(record) < 84`, lignes `3717-3718`) retourne `None`. En l'absence de fichier `{GENE}.json` (`vv_tx_info is None`), le parseur bascule proprement vers les coordonnées génomiques brutes et la vue 1D.
   * **Guard 0 (`Outside {transcript_id} bounds:`, `3870-3893`)** : les prédictions SpliceAI2 portent sur le locus génique entier, indépendamment de l'isoforme RefSeq sélectionnée dans MobiDetails. Lorsqu'un variant tombe entièrement en dehors de l'intervalle `[tx_start, tx_end]` du transcrit affiché (`var_outside_tx`, ligne `3769`) tout en présentant un score non nul au niveau du brin (`is_oob_guard`), projeter les jonctions sur ce transcrit produirait de faux sauts d'exons. Guard 0 émet donc un unique résultat `id='oob'` à l'échelle du brin et laisse l'alerte multi-transcrits orienter vers le `NM_` pertinent.
   * **Gains intra-insertion (`is_intra_insertion`, `3778-3780`)** : dans `SpliceAI2/model.py`, toutes les bases internes d'une insertion n'ont pas de coordonnée de référence individuelle et sont repliées sur l'offset d'ancre `dist == len(ref) - 1` avec `ref == 0.0`. Sans la séquence ALT alignée base à base dans le TSV, il est impossible d'identifier quelle base insérée porte le site d'épissage ni de calculer le décalage exact du cadre ; ces gains sont donc étiquetés explicitement `Intra-insertion junction gain:` (`exact position and frame indeterminable from TSV`).
   * **Appariement 1D <-> 2D multi-sites (`match_1d_site`, `3798-3828`)** : une jonction 2D n'est reliée à des sites 1D que lorsque la coordonnée génomique (`0 bp`), le type (`don`/`acc`) et le signe concordent exactement avec `delta >= 0.05` (ce qui écarte les micro-bruits comme `-0.02` sur un exon voisin). Surtout, `best_by_target` agrège le meilleur site pour **chaque extrémité `(target_pos, target_type)` distincte** (départagé par `(-delta, k, abs(dist))`) : lorsqu'un événement active à la fois un donneur et un accepteur (pseudo-exon de la Règle 1 ou jonction à double site cryptique, comme `MET:c.-15+3300A>G`), `match_1d_site` expose conjointement les deux sites (`sDelta = '+0.26'`, `sSub = '(DG, -4; AG +0.18, -101)'`) au lieu de perdre silencieusement le signal `AG` ou `DG` secondaire.
   * **Déduplication des boîtes d'extension et de troncature (`add_exon_ext` / `add_exon_trunc`, `3830-3858`, et sérialisation `4864-4880`)** : lorsqu'une même région `[start, end]` d'extension ou de troncature d'exon est partagée par plusieurs conséquences (par exemple une jonction `o1` *Cryptic 3'ss* et une autre jonction conservée `o2` comme un *Dual cryptic 5'ss/3'ss* ou un saut d'exon partageant exactement le même site `+15 bp`, cas vérifié dans `test_parse_spliceai2_record_rules_p0_p1_audit`), `add_exon_ext` et `add_exon_trunc` fusionnent les entrées identiques, conservent le `score` maximal et joignent les identifiants dans `oid` via `','` (`'o1,o2'`). La clé interne `oids` est ensuite omise lors de la sérialisation de `clean_exons` (`4864-4880`), tandis que `resolve_corner_anchor` (`MobiDetailsApp/static/javascript/md_variant.js:3282`) utilise `split(',')` pour ancrer chaque arc concerné sur le coin supérieur de cette boîte unique.

```python
# MobiDetailsApp/md_utilities.py:3769, 3778-3780, 3870-3893
    var_outside_tx = bool(exon_count > 0 and (var_end < tx_start or var_start > tx_end))
...
    def is_intra_insertion(dist_val, ref_score):
        # in SpliceAI2/model.py, bases inside an insertion collapse to dist == len(ref)-1 and have ref == 0.0
        return indel_delta > 0 and dist_val == (len(ref_seq) - 1) and ref_score == 0.0
...
    # Guard 0: variant lies completely outside the displayed RefSeq transcript span
    is_oob_guard = bool(var_outside_tx and (summary > 0.0 or jxn_gains or jxn_losses))
    if is_oob_guard:
        max_jxn = 0.0
        for jxn in jxn_gains + jxn_losses:
            if jxn['delta'] > max_jxn:
                max_jxn = jxn['delta']
        ...
        outcomes.append({
            'id': 'oob',
            'feat': 'Outside {0} bounds:'.format(transcript_id or 'transcript'),
            'jDelta': '{0:.2f}'.format(max_jxn) if max_jxn > 0.0 else '-',
            'jColor': get_splice_predictor_color('spliceai2', max_jxn) if max_jxn > 0.0 else None,
            'jSub': '(strand-level)' if max_jxn > 0.0 else '',
            'sDelta': site_delta, 'sColor': site_color, 'sSub': site_sub,
            'desc': 'Variant {0}:{1} lies outside transcribed span ({0}:{2}-{3})'.format(
                chrom, pos_int, tx_start, tx_end
            )
        })
```

```python
# MobiDetailsApp/md_utilities.py:3798-3858 (match_1d_site multi-sites & déduplication exts/truncs)
    def match_1d_site(typed_targets, expected_sign):
        # match exact (0 bp), typed (don/acc), same-polarity 1D sites >= 0.05 per distinct target endpoint
        best_by_target = {}
        for target_pos, target_type in typed_targets:
            t_key = (target_pos, target_type)
            for site in active_1d:
                if site['sign'] != expected_sign or site['delta'] < 0.05:
                    continue
                if site['gPos'] == target_pos and site['type'] == target_type:
                    prev = best_by_target.get(t_key)
                    if prev is None or (site['delta'], -site['k'], -abs(site['dist'])) > (
                        prev['delta'], -prev['k'], -abs(prev['dist'])
                    ):
                        best_by_target[t_key] = site
        if not best_by_target:
            return '-', None, ''
        matched = sorted(
            best_by_target.values(),
            key=lambda s: (-s['delta'], s['k'], abs(s['dist']))
        )
        best_site = matched[0]
        site_color = get_splice_predictor_color('spliceai2', best_site['delta'])
        if len(matched) == 1:
            site_sub = '({0}, {1})'.format(best_site['short'], _sai2_signed_int(best_site['dist']))
        else:
            sec = matched[1]
            site_sub = '({0}, {1}; {2} {3}, {4})'.format(
                best_site['short'], _sai2_signed_int(best_site['dist']),
                sec['short'], sec['sTxt'], _sai2_signed_int(sec['dist'])
            )
        return best_site['sTxt'], site_color, site_sub

    def add_exon_ext(exon, ext_start, ext_end, outcome_id, bp_val, score_val):
        if bp_val <= 0 or ext_end < ext_start:
            return
        for existing in exon['exts']:
            if existing['start'] == ext_start and existing['end'] == ext_end:
                existing['score'] = max(existing['score'], score_val)
                if outcome_id not in existing['oids']:
                    existing['oids'].append(outcome_id)
                    existing['oid'] = ','.join(existing['oids'])
                return
        exon['exts'].append({
            'start': ext_start, 'end': ext_end,
            'oid': outcome_id, 'oids': [outcome_id],
            'bp': bp_val, 'score': score_val
        })

    def add_exon_trunc(exon, trunc_start, trunc_end, outcome_id, bp_val):
        if trunc_end < trunc_start:
            return
        for existing in exon['truncs']:
            if existing['start'] == trunc_start and existing['end'] == trunc_end:
                if outcome_id not in existing['oids']:
                    existing['oids'].append(outcome_id)
                    existing['oid'] = ','.join(existing['oids'])
                return
        exon['truncs'].append({
            'start': trunc_start, 'end': trunc_end,
            'oid': outcome_id, 'oids': [outcome_id], 'bp': bp_val
        })
```

2. **Règle 1 - Appariement de deux `JG` en pseudo-exon / exon cryptique (`3896-3974`)** :
   * **Pourquoi apparier deux jonctions `JG` ?** Le TSV SpliceAI2 ne fournit pas de transcrits complets, mais des jonctions 2D indépendantes. Or l'inclusion d'un pseudo-exon intronique se traduit biologiquement par **deux jonctions gagnées distinctes** reliant deux exons canoniques adjacents `i` et `i+1` : une jonction amont `(Exon i c5 -> 3'ss intronique)` et une jonction aval `(5'ss intronique -> Exon i+1 c3)`. Apparier ces deux `JG` permet de reconstruire l'événement complet (`Cryptic exon (Exon i-Exon i+1):`), de calculer la longueur exacte insérée dans l'ARNm (`mrna_bp = ref_span + _vcf_indel_seg_adj(...)`), de déterminer la phase (`get_phase_tag`) et de dessiner la boîte `PE` correspondante dans le Sashimi.
   * **Pourquoi imposer `15 <= ref_span <= 1000` bp ?** La borne inférieure de `15 bp` écarte les paires de sites cryptiques compétiteurs ou chevauchants distants de 1 à 14 bp (qui ne peuvent pas former un exon physique), tout en autorisant les rares micro-exons authentiques (`>= 15 bp`). La borne supérieure de `1000 bp` couvre l'étendue maximale habituelle de la définition d'exon chez les vertébrés (y compris les grands exons cryptiques dérivés d'éléments *Alu* ou *LINE*), tout en empêchant de fusionner deux sites indépendants séparés par des dizaines de kilobases au sein d'un grand intron.
   * **Pourquoi exiger des introns flanquants `>= 20 bp` (`flank_ok`) ?** Le spliceosome requiert un espacement minimal d'environ 20 nucléotides sur chacun des deux introns flanquants pour positionner le site donneur 5'ss, le point de branchement et le tractus polypyrimidique du 3'ss ; `pe_start > intr_lo and pe_end < intr_hi` vérifie également que le pseudo-exon est strictement contenu dans l'intron.
   * **Pourquoi `min(delta) >= 0.05` et `max(delta) >= 0.10` ?** Un variant intronique profond crée ou renforce souvent fortement une seule extrémité du pseudo-exon (`delta >= 0.10`), tandis que le site partenaire préexistant à l'autre extrémité affiche un delta plus modéré (`0.05` à `0.09`). Ce seuil asymétrique capte ces inclusions réelles sans agréger le bruit de fond `< 0.05`.

```python
# MobiDetailsApp/md_utilities.py:3902-3939
        for idx_up in range(len(jxn_gains)):
            for idx_dn in range(len(jxn_gains)):
                if idx_up == idx_dn or idx_up in used_gain_idx or idx_dn in used_gain_idx:
                    continue
                j_up = jxn_gains[idx_up]
                j_dn = jxn_gains[idx_dn]
                if min(j_up['delta'], j_dn['delta']) < 0.05 or max(j_up['delta'], j_dn['delta']) < 0.10:
                    continue
                if is_intra_insertion(j_up['aDist'], j_up['ref']) or is_intra_insertion(j_dn['dDist'], j_dn['ref']):
                    continue
                donor_idx, donor_shift = _find_spliceai2_exon_site(
                    j_up['dPos'], tx_exons, strand, tx_start, tx_end, 'don'
                )
                acceptor_idx, acceptor_shift = _find_spliceai2_exon_site(
                    j_dn['aPos'], tx_exons, strand, tx_start, tx_end, 'acc'
                )
                if donor_idx != -1 and donor_shift == 0 and acceptor_idx == donor_idx + 1 and acceptor_shift == 0:
                    if strand == '+':
                        pe_start = j_up['aPos'] + 1
                        pe_end = j_dn['dPos'] - 1
                    else:
                        pe_start = j_dn['dPos'] + 1
                        pe_end = j_up['aPos'] - 1
                    ref_span = pe_end - pe_start + 1
                    intr_lo = min(tx_exons[donor_idx]['end'], tx_exons[acceptor_idx]['end'])
                    intr_hi = max(tx_exons[donor_idx]['start'], tx_exons[acceptor_idx]['start'])
                    flank_ok = abs(j_up['aPos'] - j_up['dPos']) >= 20 and abs(j_dn['aPos'] - j_dn['dPos']) >= 20
                    if 15 <= ref_span <= 1000 and flank_ok and pe_start > intr_lo and pe_end < intr_hi:
                        mrna_bp = ref_span + _vcf_indel_seg_adj(pos_int, ref_seq, alt_seq, pe_start, pe_end)
                        used_gain_idx.add(idx_up)
                        used_gain_idx.add(idx_dn)
                        out_counter += 1
                        outcome_id = 'o{0}'.format(out_counter)
                        arc_color = '#c53030' if out_counter == 1 else '#0f766e'
                        max_delta = max(j_up['delta'], j_dn['delta'])
                        site_delta, site_color, site_sub = match_1d_site(
                            [(j_up['aPos'], 'acc'), (j_dn['dPos'], 'don')], 1
                        )
```

3. **Le cas réel `NM_000245.4(MET):c.-14-17T>A` et le filtre anti-écho à 4 verrous (`3976-4081` et `4406-4447`)** :
   * **Origine génomique exacte du site `-3254` dans `NM_000245.4(MET):c.-14-17T>A` (`chr7:116699054 T>A`, brin `+`)** : dans le transcrit RefSeq affiché (`NM_000245.4`), ce variant situé à `17 bp` en amont de l'Exon 2 (`116699071..116700284`, `c3 = 116699070` à `+16`) crée un accepteur cryptique fort à `+1` (`chr7:116699055`, `AG +0.59`, soit une extension de `+15 bp` de l'Exon 2) et affaiblit l'accepteur canonique (`AL -0.62` à `+16`). Pourtant, le TSV SpliceAI2 rapporte aussi des jonctions pointant vers l'offset **`-3254`** (`chr7:116699054 - 3254 = chr7:116695800`), sous la forme d'un gain `JG -3254->+1` (`+0.42`) et d'une perte `JL -3254->+16` (`-0.35`).
   * **Pourquoi `-3254` existe dans les prédictions SpliceAI2 tout en étant absent de RefSeq `MET.json`** : la coordonnée génomique `chr7:116695800` est le **donneur canonique `c5` de l'Exon 2 de l'isoforme Ensembl/GENCODE `ENST00000456159.1`**, un exon alternatif absent du jeu RefSeq `MET.json`. Comme SpliceAI2 prédit sur l'ensemble du locus génique, ce donneur préexistant épisse déjà à l'état sauvage vers l'accepteur canonique de l'Exon 2 (`+16`). Lorsque le variant déclenche le saut d'Exon 2 (`+0.22`) et bascule le recrutement de l'Exon 2 sur le site cryptique `+1`, la redistribution de flux qui en résulte fait légèrement baisser le signal 1D de `chr7:116695800` de `0.46` à `0.41` (**`-0.05`**), tandis que le flux issu de ce donneur GENCODE glisse de `+16` (`JL -3254->+16`) vers `+1` (`JG -3254->+1`).
   * **Comment le filtre anti-écho à 4 verrous élimine les échos redondants sans jamais masquer la biologie vraie** : si on les affichait tels quels, `JG -3254->+1` et `JL -3254->+16` apparaîtraient comme des événements *de novo* ou des pertes non annotées redondantes dans `#spliceai2_outcomes_table` et dans le SVG (même si l'écho `JG` occupe le rang `0` devant la jonction RefSeq primaire). Pour empêcher cela tout en protégeant les vrais cas particuliers, `parse_spliceai2_record` procède en deux temps :
     * **Pré-scan indépendant de l'ordre (`3976-4014`)** : avant d'examiner la moindre jonction en Règle 2, le parseur enregistre les ancres de pseudo-exons (`pe_donors`, `pe_acceptors`) ainsi que toutes les extrémités couvertes par une jonction primaire dont les **deux** bornes appartiennent à `NM_curr` (`covered_nm_donors`, `covered_nm_acceptors`), quel que soit leur rang TSV `k`.
     * **Les 4 verrous simultanés en Règle 2 (`4047-4081`)** : une jonction `JG` semi-ancrée (dont une extrémité `u_pos` est non annotée sur `NM_curr` et hors `PE`, et l'autre extrémité `s` est sur `NM_curr`) n'est écartée des `outcomes` et du SVG que si **les quatre verrous suivants sont tous activés** :
       1. **Verrou 1 (`s_covered`)** : l'extrémité côté `NM_curr` figure déjà dans `covered_nm_acceptors` ou `covered_nm_donors`. *Protection des introns géants (`> 32.7 kb`)* : si l'exon partenaire canonique se trouve hors de la fenêtre `+/-32.7 kb` (ex. Exon 1 à `49 kb` de l'Exon 2 dans le Cas 2 d'audit), aucune jonction interne à `NM_curr` ne couvre `+1` ; `s_covered` vaut `False` et `-3254->+1` reste donc conservée comme **preuve primaire** (`Novel 5'ss to Exon 2 (+15 bp 3'ss)`).
       2. **Verrou 2 (`not has_1d_gain_at_u`)** : aucun signal de gain 1D (`DG`/`AG`, `delta >= 0.05`) n'est détecté à `u_pos`. *Protection des sites de novo* : un site véritablement créé par le variant (tel `MET:c.-15+3300A>G` à `-4`) porte un gain 1D à `u_pos` et ne peut donc jamais être filtré.
       3. **Verrou 3 (`had_wt_pair_loss or had_wt_1d_site`)** : `u_pos` doit prouver son activité sauvage préexistante, soit via une perte `JL` (`ref >= 0.05`) le reliant à la borne canonique `s_canon` du même exon `NM_curr` (`JL -3254->+16`), soit via une perte 1D (`DL`/`AL`) à `u_pos` avec `ref >= 0.20` (`0.46 -> 0.41`).
       4. **Verrou 4 (conservation intégrale dans `full6`)** : seuls les `outcomes` et les arcs SVG (`altJxns`/`refJxns`) filtrent l'écho ; les 3 rangs bruts de `JG` et `JL` restent intégralement consultables dans `full6` (`#spliceai2_full_table`).
     * **Symétrie en Règle 3 (`is_echo_loss`, `4406-4447`)** : parallèlement, `JL -3254->+16` partage l'accepteur canonique `+16` déjà couvert par `canon_lost_acceptors` (`Canonical loss (Exon 1->Exon 2)`) et ne possède aucune perte 1D `>= 0.10` à `-3254` : `is_echo_loss = True` la maintient dans `full6` sans polluer `outcomes` ni le SVG, produisant sur `MET:c.-14-17T>A` exactement 3 conséquences nettes (`o1`, `o2`, `l1`).

```python
# MobiDetailsApp/md_utilities.py:3976-4014 et 4047-4081 (pré-scan indépendant de l'ordre & filtre anti-écho à 4 verrous)
        # track Rule 1 pseudo-exon splice anchors and order-independent primary NM_curr endpoints
        pe_donors = set()
        pe_acceptors = set()
        for pe in pseudo_exons:
            if strand == '+':
                pe_donors.add(pe['end'] + 1)
                pe_acceptors.add(pe['start'] - 1)
            else:
                pe_donors.add(pe['start'] - 1)
                pe_acceptors.add(pe['end'] + 1)

        covered_nm_donors = set()
        covered_nm_acceptors = set()
        for u_idx in used_gain_idx:
            covered_nm_donors.add(jxn_gains[u_idx]['dPos'])
            covered_nm_acceptors.add(jxn_gains[u_idx]['aPos'])

        for idx, jg in enumerate(jxn_gains):
            if idx in used_gain_idx:
                continue
            if jg['delta'] < 0.05:
                continue
            if jg['k'] > 0 and jg['delta'] < 0.10:
                continue
            intra_ins_pre = is_intra_insertion(jg['dDist'], jg['ref']) or is_intra_insertion(jg['aDist'], jg['ref'])
            d_oob_pre = exon_count > 0 and (jg['dPos'] < tx_start or jg['dPos'] > tx_end)
            a_oob_pre = exon_count > 0 and (jg['aPos'] < tx_start or jg['aPos'] > tx_end)
            if d_oob_pre or a_oob_pre or intra_ins_pre:
                continue
            d_idx_pre, _ = _find_spliceai2_exon_site(
                jg['dPos'], tx_exons, strand, tx_start, tx_end, 'don'
            )
            a_idx_pre, _ = _find_spliceai2_exon_site(
                jg['aPos'], tx_exons, strand, tx_start, tx_end, 'acc'
            )
            if d_idx_pre != -1 and a_idx_pre != -1:
                covered_nm_donors.add(jg['dPos'])
                covered_nm_acceptors.add(jg['aPos'])
...
            # 4-lock filter for redundant pre-existing non-RefSeq partner echoes
            if not donor_outside and not acceptor_outside and not intra_ins:
                u_pos = None
                u_type = None
                s_covered = False
                s_canon = None
                if donor_idx == -1 and not d_is_pe and acceptor_idx != -1:
                    u_pos = jg['dPos']
                    u_type = 'don'
                    s_covered = jg['aPos'] in covered_nm_acceptors
                    s_canon = tx_exons[acceptor_idx]['c3']
                elif acceptor_idx == -1 and not a_is_pe and donor_idx != -1:
                    u_pos = jg['aPos']
                    u_type = 'acc'
                    s_covered = jg['dPos'] in covered_nm_donors
                    s_canon = tx_exons[donor_idx]['c5']
                if u_pos is not None and s_covered:
                    has_1d_gain_at_u = any(
                        s['sign'] > 0 and s['delta'] >= 0.05 and s['type'] == u_type and s['gPos'] == u_pos
                        for s in active_1d
                    )
                    if not has_1d_gain_at_u:
                        had_wt_pair_loss = s_canon is not None and any(
                            (
                                (u_type == 'don' and jl['dPos'] == u_pos and jl['aPos'] == s_canon) or
                                (u_type == 'acc' and jl['aPos'] == u_pos and jl['dPos'] == s_canon)
                            ) and jl['ref'] >= 0.05
                            for jl in jxn_losses
                        )
                        had_wt_1d_site = any(
                            s['sign'] < 0 and s['ref'] >= 0.20 and s['type'] == u_type and s['gPos'] == u_pos
                            for s in active_1d
                        )
                        if had_wt_pair_loss or had_wt_1d_site:
                            continue
```

4. **Règle 2 - Gains de jonction `JG` restants (`4016-4395`)** :
   * **Plancher monotone `0.05` et seuil `>= 0.10` sur `k > 0` (`4030-4033`)** : un gain `JG` avec `delta < 0.05` est toujours ignoré des `outcomes` (plancher monotone aligné entre les Règles 2, 3 et 4). Pour les rangs secondaires (`k > 0`), le seuil `delta >= 0.10` retient les véritables effets multiples compétitifs, comme dans *MET* (`+0.56` / `+0.42` / `+0.27`), tout en écartant du tableau synthétique les micro-variations `+0.01` / `+0.02` (qui restent toujours inspectables dans `#spliceai2_full_table`).
   * **Ordre de priorité `2a` à `2h` (`4150-4372`)** :
     * `2a` (`4150-4157`) : jonctions hors bornes du transcrit (`Out-of-bounds junction:`) ou chevauchant son extrémité (`Boundary-crossing junction:`).
     * `2b` (`4158-4162`) : gains intra-insertion (`Intra-insertion junction gain:`), où `dist == len(ref) - 1` et `ref == 0.0` empêchent de résoudre la position exacte dans l'insertion.
     * `2c` (`4163-4165`) : création d'un intron *de novo* dans un gène mono-exonique (`De novo intron creation:`).
     * `2d` (`4166-4190`) : **renforcement canonique** (`donor_shift == 0`, `acceptor_idx == donor_idx + 1`, `acceptor_shift == 0`, soit `0 bp change` sur ce transcrit). La règle vérifie néanmoins si un site ou une jonction subit une perte `>= 0.10` strictement à l'intérieur de l'intron (`hidden_loss` dans `(intr_lo, intr_hi)`). En effet, le renforcement d'une jonction canonique est souvent le reflet de la perte d'un exon cassette non annoté dans le transcrit affiché : MobiDetails signale alors `unannotated intronic site loss - check alternative isoforms`.
     * `2e` (`4083-4087`, `4104-4111`, `4191-4206`) : **exitron (`is_exitron`, `donor_idx == acceptor_idx`)** : lorsque les deux extrémités tombent dans le même exon en respectant l'ordre donneur -> accepteur du brin (`dPos < aPos` sur `+`, `dPos > aPos` sur `-`), l'épissage intra-exonique excise une portion interne de l'exon (`Internal exon deletion (Exon X):`). La troncature interne correspondante est ajoutée à `exon['truncs']` (sans altérer `altScale`), et `_vcf_indel_seg_adj` ajuste `net_bp` si un indel chevauche le segment excisé.
     * `2f` (`4207-4250`) : **saut d'exon simple ou multi-exons** (`acceptor_idx > donor_idx + 1`), qui somme la longueur de tous les exons sautés (`del_bp`) et intègre tout décalage cryptique simultané sur les bornes flanquantes (`net_bp`).
     * `2g` (`4251-4320`) : **extension ou troncature d'exon** (`5'ss`, `3'ss` ou double site cryptique). Lorsque `jg['ref'] >= 0.10`, le site possédait déjà un usage mesurable dans l'état sauvage et reçoit le préfixe **`Alternative`** ; en dessous (`jg['ref'] < 0.10`), il est qualifié de **`Cryptic`**. Sur les extensions d'exons, `_vcf_indel_seg_adj` corrige la longueur nette en présence d'un indel pour conserver une parité exacte ; si une délétion compense exactement l'extension (`shift_bp == 0`, lignes `4257-4263` et `4284-4290`), une garde dédiée libelle explicitement `0 bp net exon length change (extension offset by deletion)`. Enfin, `get_phase_tag` (`3782-3789`) distingue les transcrits non codants (`NR_`), les pertes `3n` (`multiple of 3 bp, frame-preserving length`), les décalages de phase (`not a multiple of 3 bp, frameshift if coding`) et ajoute explicitement **`; check PTC`** sur les gains `3n` car l'insertion de nucléotides introniques en phase peut introduire un codon stop prématuré.
     * `2h` (`4321-4372`) : **jonctions semi-ancrées liées au PE, semi-ancrées décalées ou non annotées** :
       * si l'une des bornes correspond à une ancre de pseudo-exon issu de la Règle 1 (`d_is_pe` ou `a_is_pe`), la jonction reçoit `Novel 3'ss from Cryptic exon` ou `Novel 5'ss to Cryptic exon` (`4321-4334`, ex. `-4->+19872` sur `MET:c.-15+3300A>G`) ;
       * si l'une des bornes se projette sur un exon RefSeq avec un décalage `donor_shift` ou `acceptor_shift` non nul (`shift_bp != 0`, `4335-4366`), le décalage et la phase `get_phase_tag` sont explicitement rapportés (ex. `Novel 5'ss to Exon 2 (+15 bp 3'ss):`) ;
       * lorsque aucune des deux bornes n'appartient à `NM_curr`, la jonction est affichée sous forme de `Junction gain (dDist->aDist):` (`4367-4372`).

```python
# MobiDetailsApp/md_utilities.py:4083-4087 et 4191-4206 (Exitron : donor_idx == acceptor_idx)
            is_exitron = (
                not donor_outside and not acceptor_outside and not intra_ins
                and donor_idx != -1 and acceptor_idx == donor_idx
                and ((strand == '+' and jg['dPos'] < jg['aPos']) or (strand == '-' and jg['dPos'] > jg['aPos']))
            )
...
            elif is_exitron:
                ex_num = tx_exons[donor_idx]['num']
                excised_bp = abs(jg['aPos'] - jg['dPos']) + 1
                adj = _vcf_indel_seg_adj(
                    pos_int, ref_seq, alt_seq,
                    min(jg['dPos'], jg['aPos']), max(jg['dPos'], jg['aPos'])
                )
                net_bp = -max(1, excised_bp + adj)
                feat = 'Internal exon deletion (Exon {0}):'.format(ex_num)
                opt_label = 'Exon {0} internal deletion ({1} bp, {2})'.format(
                    ex_num, _sai2_signed_int(net_bp), get_short_phase(net_bp)
                )
                desc = '{0}:{1}->{2}, {3} bp intra-exonic splicing within Exon {4}'.format(
                    chrom, jg['dPos'], jg['aPos'], _sai2_signed_int(net_bp), ex_num
                )
                phase_tag = get_phase_tag(net_bp, False)
```

```python
# MobiDetailsApp/md_utilities.py:4207-4223 et 4247-4250 (Saut d'exon simple ou multi-exons)
            elif donor_idx != -1 and acceptor_idx != -1 and acceptor_idx > donor_idx + 1:
                skipped_exons = tx_exons[donor_idx + 1:acceptor_idx]
                del_bp = 0
                for skipped_ex in skipped_exons:
                    skipped_ex['skippedBy'].append(outcome_id)
                    skipped_ex['skipDeltas'].append(jg['delta'])
                    del_bp += skipped_ex['end'] - skipped_ex['start'] + 1
                donor_net = (donor_shift or 0) + donor_ext_adj
                acceptor_net = (acceptor_shift or 0) + acceptor_ext_adj
                net_bp = donor_net + acceptor_net - del_bp
                if len(skipped_exons) == 1:
                    skip_label = 'Exon {0}'.format(skipped_exons[0]['num'])
                    skip_opt = skip_label
                else:
                    skip_label = 'Exons {0}-{1}'.format(skipped_exons[0]['num'], skipped_exons[-1]['num'])
                    skip_opt = 'Exons {0}\u2013{1}'.format(skipped_exons[0]['num'], skipped_exons[-1]['num'])
                feat_extra = []
...
                desc = '{0}:{1}->{2}, -{3} bp deletion of {4}{5}{6}'.format(
                    chrom, jg['dPos'], jg['aPos'], del_bp, skip_label, desc_extra, net_str
                )
                phase_tag = get_phase_tag(net_bp, net_bp > 0)
```

```python
# MobiDetailsApp/md_utilities.py:3782-3789 et 4278-4304 (Cadre de lecture & garde shift_bp == 0)
    def get_phase_tag(nt_delta, is_gain):
        if is_non_coding:
            return 'non-coding transcript'
        if abs(nt_delta) % 3 == 0:
            if is_gain:
                return 'multiple of 3 bp, frame-preserving length; check PTC'
            return 'multiple of 3 bp, frame-preserving length'
        return 'not a multiple of 3 bp, frameshift if coding'
...
            elif acceptor_idx != -1 and acceptor_shift == 0 and donor_idx != -1 and acceptor_idx == donor_idx + 1 and donor_shift:
                ex_num = tx_exons[donor_idx]['num']
                shift_bp = donor_shift + donor_ext_adj
                site_prefix = 'Alternative' if jg['ref'] >= 0.10 else 'Cryptic'
                site_short = 'alt.' if jg['ref'] >= 0.10 else 'cryptic'
                feat = '{0} 5\'ss (Exon {1}, {2} bp):'.format(site_prefix, ex_num, _sai2_signed_int(shift_bp))
                if shift_bp == 0:
                    opt_label = "Exon {0} 5'ss (0 bp net, {1}, {2})".format(
                        ex_num, site_short, get_short_phase(shift_bp)
                    )
                    desc = '{0}:{1}->{2}, 0 bp net exon length change (extension offset by deletion) at Exon {3} 5\'ss'.format(
                        chrom, jg['dPos'], jg['aPos'], ex_num
                    )
                else:
                    if shift_bp > 0:
                        kind_txt = '+{0} bp exon extension'.format(shift_bp)
                        kind_short = 'extension'
                    else:
                        kind_txt = '{0} bp exon truncation'.format(shift_bp)
                        kind_short = 'truncation'
                    opt_label = "Exon {0} {1} ({2} bp, {3} 5'ss, {4})".format(
                        ex_num, kind_short, _sai2_signed_int(shift_bp), site_short, get_short_phase(shift_bp)
                    )
                    desc = '{0}:{1}->{2}, {3} at Exon {4} 5\'ss'.format(
                        chrom, jg['dPos'], jg['aPos'], kind_txt, ex_num
                    )
                phase_tag = get_phase_tag(shift_bp, shift_bp > 0)
```

```python
# MobiDetailsApp/md_utilities.py:4321-4366 (Jonctions semi-ancrées liées au PE et décalées)
            elif d_is_pe and acceptor_idx == -1:
                feat = "Novel 3'ss from Cryptic exon ({0}->{1}):".format(
                    _sai2_signed_int(jg['dDist']), _sai2_signed_int(jg['aDist'])
                )
                desc = '{0}:{1}->{2} (Cryptic exon 5\'ss to unannotated intronic 3\'ss)'.format(
                    chrom, jg['dPos'], jg['aPos']
                )
            elif a_is_pe and donor_idx == -1:
                feat = "Novel 5'ss to Cryptic exon ({0}->{1}):".format(
                    _sai2_signed_int(jg['dDist']), _sai2_signed_int(jg['aDist'])
                )
                desc = '{0}:{1}->{2} (unannotated intronic 5\'ss to Cryptic exon 3\'ss)'.format(
                    chrom, jg['dPos'], jg['aPos']
                )
            elif donor_idx != -1 and acceptor_idx == -1:
                ex_num = tx_exons[donor_idx]['num']
                shift_bp = (donor_shift or 0) + donor_ext_adj
                if shift_bp == 0:
                    feat = "Novel 3'ss from Exon {0}:".format(ex_num)
                    desc = '{0}:{1}->{2} (Exon {3} 5\'ss to unannotated 3\'ss)'.format(
                        chrom, jg['dPos'], jg['aPos'], ex_num
                    )
                else:
                    feat = "Novel 3'ss from Exon {0} ({1} bp 5'ss):".format(
                        ex_num, _sai2_signed_int(shift_bp)
                    )
                    desc = '{0}:{1}->{2}, {3} bp at Exon {4} 5\'ss to unannotated 3\'ss'.format(
                        chrom, jg['dPos'], jg['aPos'], _sai2_signed_int(shift_bp), ex_num
                    )
                    phase_tag = get_phase_tag(shift_bp, shift_bp > 0)
            elif acceptor_idx != -1 and donor_idx == -1:
                ex_num = tx_exons[acceptor_idx]['num']
                shift_bp = (acceptor_shift or 0) + acceptor_ext_adj
                if shift_bp == 0:
                    feat = "Novel 5'ss to Exon {0}:".format(ex_num)
                    desc = '{0}:{1}->{2} (unannotated 5\'ss to Exon {3} 3\'ss)'.format(
                        chrom, jg['dPos'], jg['aPos'], ex_num
                    )
                else:
                    feat = "Novel 5'ss to Exon {0} ({1} bp 3'ss):".format(
                        ex_num, _sai2_signed_int(shift_bp)
                    )
                    desc = '{0}:{1}->{2}, unannotated 5\'ss to {3} bp at Exon {4} 3\'ss'.format(
                        chrom, jg['dPos'], jg['aPos'], _sai2_signed_int(shift_bp), ex_num
                    )
                    phase_tag = get_phase_tag(shift_bp, shift_bp > 0)
```

5. **Règle 3 - Pertes de jonction `JL` en 3 paliers, anti-écho, `beyond_window` ciblé et arcs SVG (`4397-4564` et `4746-4768`)** :
   * **Plancher monotone `0.05` et 3 niveaux d'ancrage (`4518-4543`)** : la perte d'une jonction canonique adjacente (`Exon i -> Exon i+1`) porte directement sur l'architecture principale du transcrit et contribue au calcul visuel de `altScale` (exemple *MET* `JL[2] = -0.20` sur `Exon 13->Exon 14`) : elle apparaît donc dans `#spliceai2_outcomes_table` dès `(k == 0 and delta >= 0.05)` ou `delta >= 0.10`. À l'inverse, une perte sur une jonction canonique alternative non adjacente (`Exon i -> Exon j`) ou sur une extrémité non annotée exige `(k == 0 and delta >= 0.05)` ou `delta >= 0.25` (et `not is_echo_loss` pour les extrémités non annotées), tout en conservant les 3 rangs bruts `JL` dans `#spliceai2_full_table`.
   * **`has_coupled_gain` ciblé, cas terminaux 5'/3' et fenêtre exacte `in_sai2_win` (`4403-4404, 4450-4516`)** : d'après l'architecture du réseau SpliceAI2 (Methods p. 21 et Fig. 1a), le modèle lit `196 608 bp` mais recadre ses sorties sur les **`65 536 bp` centraux** (`-32768 <= (g_coord - pos_int) <= 32767`, vérifié par `in_sai2_win`). Pour diagnostiquer une perte canonique sans gain couplé, `has_coupled_gain` n'accepte désormais que les gains `JG >= 0.10` liés à l'intron perdu, à ses exons flanquants ou à un saut englobant l'intron (évitant qu'un gain distal sans rapport ne masque la note explicative). En l'absence de gain couplé, Règle 3 distingue explicitement un exon terminal (`5' terminal exon` / `3' terminal exon - exon skipping not possible`), un site flanquant hors fenêtre (`flanking canonical site beyond +/-32.7 kb window - skipping not assessable`), et une perte intra-fenêtre sans gain 2D (`no coupled 2D junction gain >= 0.10 within +/-32.7 kb - possible intron retention or transcript loss`).
   * **Arcs `WT` + `ALT`/`lostGhost` pour les `JL` non canoniques retenues (`4562`, `4746-4768`)** : toute perte non canonique ou non annotée retenue dans `outcomes` (`loss_id = 'l1'..'`) qui n'appartient pas à la boucle canonique adjacente émet désormais son arc `refJxns` et son arc `altJxns` (résiduel `#64748b` si `alt >= 0.02` ou arc fantôme `lostGhost: True` `#94a3b8`), tout en enregistrant ses bornes dans `site_oids` afin que le filtrage sur `l1` dans le SVG ne produise jamais un canevas vide.

```python
# MobiDetailsApp/md_utilities.py:4403-4471 (in_sai2_win, is_echo_loss & has_coupled_gain ciblé)
        def in_sai2_win(g_coord):
            return -32768 <= (g_coord - pos_int) <= 32767

        canon_lost_donors = set()
        canon_lost_acceptors = set()
        for jl in jxn_losses:
            if jl['delta'] < 0.05:
                continue
            c_d_idx, c_d_shift = _find_spliceai2_exon_site(
                jl['dPos'], tx_exons, strand, tx_start, tx_end, 'don'
            )
            c_a_idx, c_a_shift = _find_spliceai2_exon_site(
                jl['aPos'], tx_exons, strand, tx_start, tx_end, 'acc'
            )
            if c_d_idx != -1 and c_d_shift == 0 and c_a_idx == c_d_idx + 1 and c_a_shift == 0:
                canon_lost_donors.add(jl['dPos'])
                canon_lost_acceptors.add(jl['aPos'])
...
            is_canon = donor_idx != -1 and donor_shift == 0 and acceptor_idx == donor_idx + 1 and acceptor_shift == 0
            is_annot_pair = donor_idx != -1 and donor_shift == 0 and acceptor_idx != -1 and acceptor_shift == 0 and acceptor_idx > donor_idx + 1
            is_echo_loss = False
            if not is_canon and not is_annot_pair:
                if donor_idx == -1 and acceptor_idx != -1 and acceptor_shift == 0 and jl['aPos'] in canon_lost_acceptors:
                    if not any(
                        s['sign'] < 0 and s['delta'] >= 0.10 and s['type'] == 'don' and s['gPos'] == jl['dPos']
                        for s in active_1d
                    ):
                        is_echo_loss = True
                elif acceptor_idx == -1 and donor_idx != -1 and donor_shift == 0 and jl['dPos'] in canon_lost_donors:
                    if not any(
                        s['sign'] < 0 and s['delta'] >= 0.10 and s['type'] == 'acc' and s['gPos'] == jl['aPos']
                        for s in active_1d
                    ):
                        is_echo_loss = True

            extra_note = ''
            if is_canon:
                intr_lo = min(tx_exons[donor_idx]['end'], tx_exons[acceptor_idx]['end'])
                intr_hi = max(tx_exons[donor_idx]['start'], tx_exons[acceptor_idx]['start'])
                has_coupled_gain = False
                for jg in jxn_gains:
                    if jg['delta'] < 0.10:
                        continue
                    jg_d_idx, _ = _find_spliceai2_exon_site(
                        jg['dPos'], tx_exons, strand, tx_start, tx_end, 'don'
                    )
                    jg_a_idx, _ = _find_spliceai2_exon_site(
                        jg['aPos'], tx_exons, strand, tx_start, tx_end, 'acc'
                    )
                    if (
                        jg_d_idx == donor_idx
                        or jg_a_idx == acceptor_idx
                        or intr_lo < jg['dPos'] < intr_hi
                        or intr_lo < jg['aPos'] < intr_hi
                        or (jg_d_idx != -1 and jg_a_idx != -1 and jg_d_idx < donor_idx and jg_a_idx > acceptor_idx)
                    ):
                        has_coupled_gain = True
                        break
```

```python
# MobiDetailsApp/md_utilities.py:4518-4563 (3 paliers JL avec plancher monotone 0.05)
            if is_canon:
                feat = 'Canonical loss (Exon {0}->Exon {1}):'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                opt_label = 'Canonical junction loss (Exon {0}\u2192{1})'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                show_in_outcomes = (jl['k'] == 0 and jl['delta'] >= 0.05) or jl['delta'] >= 0.10
            elif is_annot_pair:
                feat = 'Non-canonical junction loss (Exon {0}->Exon {1}):'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                opt_label = 'Non-canonical junction loss (Exon {0}\u2192{1})'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                show_in_outcomes = (jl['k'] == 0 and jl['delta'] >= 0.05) or jl['delta'] >= 0.25
            else:
                feat = 'Unannotated junction loss ({0}->{1}):'.format(
                    _sai2_signed_int(jl['dDist']), _sai2_signed_int(jl['aDist'])
                )
                opt_label = 'Unannotated junction loss ({0}\u2192{1})'.format(
                    _sai2_signed_int(jl['dDist']), _sai2_signed_int(jl['aDist'])
                )
                show_in_outcomes = (not is_echo_loss) and (
                    (jl['k'] == 0 and jl['delta'] >= 0.05) or jl['delta'] >= 0.25
                )

            loss_id = ''
            if show_in_outcomes:
                loss_counter += 1
                loss_id = 'l{0}'.format(loss_counter)
                outcomes.append({
                    'id': loss_id,
                    'feat': feat,
                    'optLabel': opt_label,
                    'jDelta': jl['sTxt'],
                    'jColor': get_splice_predictor_color('spliceai2', jl['delta']),
                    'jSub': '(from {0:.2f} to {1:.2f})'.format(jl['ref'], jl['alt']),
                    'sDelta': site_delta, 'sColor': site_color, 'sSub': site_sub,
                    'desc': '{0}:{1}->{2}, from {3:.2f} to {4:.2f}{5}'.format(
                        chrom, jl['dPos'], jl['aPos'], jl['ref'], jl['alt'], extra_note
                    )
                })
            jl['oid'] = loss_id
            jl['shortDesc'] = feat.rstrip(':')
            loss_key_map[(jl['dPos'], jl['aPos'])] = jl
```

6. **Règle 4 - Repli 1D seul (`4589-4622`)** :
   * Lorsque `outcomes` est vide à l'issue des règles 1 à 3 mais qu'un signal 1D `delta >= 0.05` existe (`top_1d is not None and top_1d['delta'] >= 0.05`, plancher monotone cohérent avec les Règles 2 et 3), MobiDetails génère une entrée synthétique de repli (`1D Donor gain:`, `1D Donor loss:`, `1D Acceptor gain:` ou `1D Acceptor loss:`) enrichie du contexte exonique local (`r4_ex_note` via `_find_spliceai2_exon_site`, hors gains intra-insertion). Ce cas survient typiquement au sein de très grands introns (`> 32.7 kb`) : le site local proche du variant se situe bien dans la fenêtre centrale de `65 536 bp` et reçoit un score 1D net, mais son exon partenaire étant hors fenêtre, aucune jonction 2D `JG`/`JL` `>= 0.05` ne peut être formée.

```python
# MobiDetailsApp/md_utilities.py:4591-4622
        if not outcomes and top_1d is not None and top_1d['delta'] >= 0.05:
            label_map = {
                'DG': '1D Donor gain:', 'DL': '1D Donor loss:',
                'AG': '1D Acceptor gain:', 'AL': '1D Acceptor loss:'
            }
            r4_oid = 'o1' if top_1d['sign'] > 0 else 'l1'
            rule4_1d_bind = (top_1d['type'], top_1d['gPos'], top_1d['sign'], r4_oid)
            r4_ex_note = ''
            if not (top_1d['sign'] > 0 and is_intra_insertion(top_1d['dist'], top_1d['ref'])):
                e_idx, e_shift = _find_spliceai2_exon_site(
                    top_1d['gPos'], tx_exons, strand, tx_start, tx_end, top_1d['type']
                )
                if e_idx != -1:
                    e_num = tx_exons[e_idx]['num']
                    site_lbl = "5'ss" if top_1d['type'] == 'don' else "3'ss"
                    if e_shift == 0:
                        r4_ex_note = ' (Exon {0} canonical {1})'.format(e_num, site_lbl)
                    else:
                        r4_ex_note = ' (Exon {0} {1}, {2} bp)'.format(
                            e_num, site_lbl, _sai2_signed_int(e_shift)
                        )
            outcomes.append({
                'id': r4_oid,
                'feat': label_map.get(top_1d['short'], '1D {0}:'.format(top_1d['short'])),
                'jDelta': '-', 'jColor': None, 'jSub': '',
                'sDelta': top_1d['sTxt'],
                'sColor': get_splice_predictor_color('spliceai2', top_1d['delta']),
                'sSub': '({0}, {1})'.format(top_1d['short'], _sai2_signed_int(top_1d['dist'])),
                'desc': '{0}:{1}, from {2:.2f} to {3:.2f}{4} (no coupled 2D junction delta >= 0.05)'.format(
                    chrom, top_1d['gPos'], top_1d['ref'], top_1d['alt'], r4_ex_note
                )
            })
```

7. **Ancrage empirique des 3 niveaux de force (`0.10` / `0.25` / `0.50`) dans le preprint SpliceAI2** :
   * **`> 0.10` (`spliceai2_min`, jaune `#FFA020`)** : marque le début du signal biologiquement mesurable. Dans la cohorte populationnelle combinée gnomAD/TOPMed/UK Biobank (Fig. 3a-b, p. 15), la déplétion sous sélection purificatrice amorce son augmentation au-delà de `0.10`, et dans l'analyse RNA-seq Genomics England (Fig. 4f, p. 17), l'intervalle `[0.1, 0.25)` constitue la première tranche de validation.
   * **`> 0.25` (`spliceai2_mid`, orange `#FF6020`)** : représente le seuil d'impact modéré à fort. Dans la cohorte maladies rares Genomics England (p. 9, Fig. 4h-i et Extended Data Fig. 5, p. 56-57), **le seuil `0.25`** a été retenu pour la priorisation des variants candidats dans les panels de gènes : il a permis d'identifier 23 variants rares dont 17 (`~74 %`) ont été validés par RNA-seq sanguin. C'est pour cette raison que MobiDetails adopte `0.25` comme seuil objectif de déclenchement des alertes antisens et multi-transcrits, ainsi que du filtrage des pertes `JL` non canoniques secondaires.
   * **`> 0.50` (`spliceai2_max`, rouge `#FF0000`)** : désigne un impact fort. À partir de `0.50`, la déplétion de variants communs dans les gènes contraints (`pLI > 0.8`, Fig. 3a-b, p. 15) et le taux de confirmation par RNA-seq (Fig. 4f, p. 17) rejoignent les niveaux observés pour les variants canoniques essentiels et les variants non-sens.

### 3.5 Alertes d'impact sur le brin antisens et sur d'autres transcrits `NM_` (avec filtre de bruit)

#### A. Alerte brin antisens (`MUTYH` `-` / `TOE1` `+`, etc.)
Parce que SpliceAI2 évalue séparément chaque brin portant un gène codant, un variant intronique ou neutre sur le gène affiché peut provoquer une altération majeure d'épissage sur un gène chevauchant du brin opposé (comme au locus *MUTYH* `-` / *TOE1* `+`). Pour préserver la lisibilité tout en évitant d'ignorer ces effets croisés :
* **`MobiDetailsApp/api.py:782-795, 811-815`** : la requête SQL `otherIds` sélectionne désormais `, c.strand`. Surtout, la boucle sur `mapped_canonical` impose `and res_id['gene_symbol'] == external_data['gene']['symbol']` afin qu'une annotation canonique déjà enregistrée sur le gène antisens ne masque jamais le bouton permettant d'annoter le transcrit canonique du gène affiché.
* **`build_spliceai2_antisense_info` (`MobiDetailsApp/md_utilities.py:3401-3445`)** : l'alerte n'est armée dans `get_value_from_tabix_file` que lorsque le score résumé sur le brin opposé atteint `>= 0.25` (`spliceai2_mid`). Si des fiches MobiDetails existent déjà en base sur `opposite_strand`, elles sont renvoyées directement dans `mdVariants` (triées avec les canoniques en tête) et `ensgGenes` reste vide sans même lire le fichier TSV local.
* **Cache `protein_coding_genes.tsv` (`MobiDetailsApp/md_utilities.py:3310-3398`)** : lorsque aucune fiche MobiDetails n'existe encore sur le brin opposé, `_load_spliceai2_genes_index` charge paresseusement `{spliceai2_folder}/protein_coding_genes.tsv` (coordonnées GENCODE 1-based fermées `[gene_start, gene_end]`), invalide automatiquement le cache selon `os.stat(tsv_path).st_mtime`, retire le numéro de version des `ENSG`, vérifie le format `^ENSG\d+(?:\.\d+)?$`, normalise `MT -> chrM`, et renvoie `{}` sans empoisonner `_SPLICEAI2_GENES_CACHE` si le fichier est absent. `get_spliceai2_antisense_genes` extrait les gènes chevauchant `[pos, pos + len(ref) - 1]` sur le brin opposé afin de proposer des liens Ensembl accompagnés du `pseudoVcf` GRCh38 prêt à coller dans MobiDetails.

```python
# MobiDetailsApp/api.py:782-795 et 811-815
                    curs.execute(
                        """
                        SELECT a.feature_id, b.gene_symbol, b.refseq, b.c_name, c.canonical, c.strand
                        FROM variant a, variant_feature b, gene c
                        WHERE a.feature_id = b.id
                            AND b.gene_symbol = c.gene_symbol
                            AND b.refseq = c.refseq
                            AND a.chr = %s
                            AND pos = %s
                            AND a.pos_ref = %s
                            AND a.pos_alt = %s
                            AND a.genome_version  = 'hg38'
                            AND a.feature_id <> %s
                        """,
...
                        for res_id in res_ids:
                            if mapped_canonical is False and \
                                    res_id['canonical'] is True and \
                                    res_id['gene_symbol'] == external_data['gene']['symbol']:
                                mapped_canonical = True
```

```python
# MobiDetailsApp/md_utilities.py:3329-3398 (extraits clés _load_spliceai2_genes_index & get_spliceai2_antisense_genes)
def _load_spliceai2_genes_index(tsv_path):
    # lazy mtime-aware loader for SpliceAI2 protein_coding_genes.tsv (1-based closed [gene_start, gene_end])
    try:
        st = os.stat(tsv_path)
    except (IOError, OSError):
        return {}
    cached = _SPLICEAI2_GENES_CACHE.get(tsv_path)
    if cached is not None and cached[0] == st.st_mtime:
        return cached[1]
    by_chrom_strand = {}
...
                if not re.match(r'^ENSG\d+(?:\.\d+)?$', gene_id):
                    continue
                ensg_id = gene_id.split('.')[0]
                chrom_norm = _normalize_sai2_chrom(parts[1])
                strand = parts[4].strip()
...
    _SPLICEAI2_GENES_CACHE[tsv_path] = (st.st_mtime, by_chrom_strand)
    return by_chrom_strand
...
    var_end = var_start + max(1, len(str(ref or ''))) - 1
...
    for gene_start, gene_end, ensg_id in index.get((chrom_norm, strand), ()):
        if gene_start <= var_end and var_start <= gene_end:
            if ensg_id not in seen:
                seen.add(ensg_id)
                hits.append(ensg_id)
    return hits
```

```python
# MobiDetailsApp/md_utilities.py:3410-3445 (build_spliceai2_antisense_info)
    opposite_strand = opposite_record[4]
    opp_md_variants = []
    for row in (other_ids or ()):
        if row and 'strand' in row and row['strand'] == opposite_strand:
            opp_md_variants.append({
                'feature_id': row['feature_id'],
                'gene_symbol': row['gene_symbol'],
                'refseq': row['refseq'],
                'c_name': row['c_name'],
                'canonical': bool(row['canonical'])
            })
    opp_md_variants.sort(
        key=lambda item: (not item['canonical'], item['gene_symbol'] or '', item['refseq'] or '')
    )
    if opp_md_variants:
        opp_ensg_genes = []
    else:
        opp_ensg_genes = get_spliceai2_antisense_genes(
            opposite_record[0],
            opposite_record[1],
            opposite_record[2],
            opposite_strand,
            tsv_path=tsv_path
        )
    return {
        'chrom': opposite_record[0],
        'pos': opposite_record[1],
        'ref': opposite_record[2],
        'alt': opposite_record[3],
        'strand': opposite_strand,
        'score': '{0:.2f}'.format(opposite_score),
        'color': get_splice_predictor_color('spliceai2', opposite_score),
        'pseudoVcf': pseudo_vcf,
        'mdVariants': opp_md_variants,
        'ensgGenes': opp_ensg_genes
    }
```

#### B. Alerte autres transcrits `NM_` du même gène (`MobiDetailsApp/md_utilities.py:4933-5308` & `api.py:634, 1716-1764`)
Une comparaison naïve des isoformes d'un même gène produirait un bruit considérable : la plupart des transcrits RefSeq ne diffèrent que par la longueur de leurs régions 5'/3' UTR ou par des exons distants non affectés par le variant. Le module `find_spliceai2_alt_transcripts` élimine ces faux positifs en quatre étapes complémentaires :
* **Pré-filtrage des transcrits supportés par MobiDetails (`api.py:634, 1717-1728`)** : `result_all_genes` sélectionne `refseq, canonical, variant_creation` ; `md_nm_set` restreint `alt_tx_map` aux seuls `NM_` créables dans MobiDetails (`variant_creation in ('ok', 'hg19_mapping_default')`) ou déjà annotés dans `otherIds` pour ce gène, afin de ne jamais suggérer un transcrit non supporté.
* **Signatures d'exons `(c3, c5)` invariantes aux UTR (`_build_sai2_tx_anchors`, `4933-4974`)** : comparer le couple d'ancres introniques `(c3, c5)` de chaque exon rend la comparaison totalement insensible aux variations de bornes 5'/3' UTR (par exemple entre `NM_000245.3` et `NM_000245.4` sur *MET* Exon 14, qui renvoient `[]`), tout en détectant immédiatement un exon cassette, une borne d'épissage alternative ou la conversion d'un exon terminal `(c3, None)` en exon interne `(c3, c5)` (comme *USH2A* Exon 21).
* **Seuil strict `>= 0.25`, contrôle de polarité `jxn['sign'] > 0` et gains 1D `>= 0.25` (`find_spliceai2_alt_transcripts`, `4977-5308`)** : seuls les signaux forts (`delta >= 0.25`, seuil `spliceai2_mid`) sont testés au travers de cinq critères locaux précis :
  * **Critère `(a)`** (`5191-5236`) : extrémité d'une jonction 2D (`5191-5211`) ou site 1D fort `strong_1d_sites` (`DL` / `AL` **et gains** `DG` / `AG` `>= 0.25`, hors gains intra-insertion, lignes `5024-5031` et `5213-5236`) absent des bornes canoniques du `NM` affiché mais coïncidant exactement avec une borne canonique de `NM_alt` (ce qui couvre également les variants situés hors des bornes d'un isoforme court ou activant un site canonique alternatif sans jonction 2D `>= 0.25`).
  * **Critère `(b1)`** (`5069-5101`) : saut d'exon(s) sur `NM_alt` dont au moins un exon sauté possède une signature `(c3, c5)` absente du `NM` courant (ex. *MET* Exon 10 `+54 bp`). Le test `jxn['sign'] > 0` (`5089-5096`) distingue un gain de saut (`Exon 2 skipping...`) d'une perte de jonction de saut (`Loss of Exon 2 skipping (JL -0.45)`).
  * **Critère `(b2)`** (`5103-5137`) : décalage ou site cryptique (`d_shift` ou `a_shift`) sur un exon de `NM_alt` présentant une signature `(c3, c5)` distincte, avec préfixe `'Loss of '` lorsque `jxn['sign'] < 0` (`5111, 5128`).
  * **Critère `(b3)`** (`5139-5161`) : jonction canonique adjacente sur `NM_alt` qui n'est pas une jonction canonique sur le `NM` courant (`Canonical loss...` si `sign < 0` sinon `Canonical junction...`).
  * **Critère `(b4)`** (`5163-5189`) : jonction canonique adjacente (`>= 0.25`) sur `NM_alt` impliquant un exon flanquant dont la signature `(c3, c5)` diffère (ex. *USH2A* Exon 21 terminal vs interne).
* **Déduplication géométrique et priorité MANE (`5241-5308`)** : lorsque plusieurs transcrits partagent exactement la même géométrie locale d'impact `geom_sig = (matched_site_sigs, affected_exon_sigs)`, un seul représentant est conservé selon l'ordre de priorité `MANE Select > MANE Plus Clinical > MD canonical > RefSeq Select > version NM décroissante > déjà en base > max_delta`, avec un plafond de 5 transcrits affichés.

```python
# MobiDetailsApp/md_utilities.py:4933-4974 (_build_sai2_tx_anchors)
def _build_sai2_tx_anchors(vv_tx_info, strand):
    # build STAR 1-based closed intron anchors (c5 donor, c3 acceptor) and UTR-invariant (c3, c5) exon signatures
    raw_exons = sorted(vv_tx_info['exons'], key=lambda ex: ex['num'])
    tx_start = int(vv_tx_info.get('tx_start', min(ex['start'] for ex in raw_exons)))
    tx_end = int(vv_tx_info.get('tx_end', max(ex['end'] for ex in raw_exons)))
    exon_count = len(raw_exons)
    exons = []
    donors = {}
    acceptors = {}
    exon_sigs = set()
    for idx, ex in enumerate(raw_exons):
        c5 = None
        if idx < exon_count - 1:
            c5 = ex['end'] + 1 if strand == '+' else ex['start'] - 1
        c3 = None
        if idx > 0:
            c3 = ex['start'] - 1 if strand == '+' else ex['end'] + 1
        ex_item = {
            'num': ex['num'],
            'start': ex['start'],
            'end': ex['end'],
            'c3': c3,
            'c5': c5
        }
        exons.append(ex_item)
        if c5 is not None:
            donors[c5] = ex_item
        if c3 is not None:
            acceptors[c3] = ex_item
        exon_sigs.add((c3, c5))
    canon_jxns = set()
    for idx in range(exon_count - 1):
        canon_jxns.add((exons[idx]['c5'], exons[idx + 1]['c3']))
    return {
        'exons': exons,
        'tx_start': tx_start,
        'tx_end': tx_end,
        'donors': donors,
        'acceptors': acceptors,
        'exon_sigs': exon_sigs,
        'canon_jxns': canon_jxns
    }
```

```python
# MobiDetailsApp/md_utilities.py:5024-5031, 5089-5137 et 5213-5236 (contrôle jxn['sign'] > 0 & gains 1D >= 0.25)
    strong_1d_sites = [
        site for site in active_1d
        if site['delta'] >= threshold and not (
            site['sign'] > 0 and is_intra_insertion(site['dist'], site['ref'])
        )
    ]
    if not strong_jxns and not strong_1d_sites:
        return []
...
                    if jxn['sign'] > 0:
                        ev_desc = '{0} skipping (-{1} bp, {2}; {3} {4})'.format(
                            skip_label, skip_bp, short_phase(skip_bp), jxn['short'], jxn['sTxt']
                        )
                    else:
                        ev_desc = 'Loss of {0} skipping ({1} {2})'.format(
                            skip_label, jxn['short'], jxn['sTxt']
                        )
                    events.append((
                        jxn['delta'], 2,
                        'b1_{0}_{1}'.format(skipped_exons[0]['num'], skipped_exons[-1]['num']),
                        ev_desc
                    ))

            # Trigger (b2): cryptic/shifted exon boundary on an exon with distinct (c3, c5) geometry
            if d_idx != -1 and d_shift:
                d_ex = alt_a['exons'][d_idx]
                if (d_ex['c3'], d_ex['c5']) not in curr['exon_sigs']:
                    j_had_b_event = True
                    if jxn['delta'] > max_delta:
                        max_delta = jxn['delta']
                    affected_exon_sigs.add(('shift_don', d_ex['c3'], d_ex['c5']))
                    b2_don_prefix = '' if jxn['sign'] > 0 else 'Loss of '
                    ev_desc = "{0}Exon {1} 5'ss shift ({2} bp, {3}; {4} {5})".format(
                        b2_don_prefix, d_ex['num'], _sai2_signed_int(d_shift),
                        short_phase(d_shift), jxn['short'], jxn['sTxt']
                    )
                    events.append((
                        jxn['delta'], 2,
                        'b2_don_{0}_{1}'.format(d_ex['num'], d_shift),
                        ev_desc
                    ))
            if a_idx != -1 and a_shift:
                a_ex = alt_a['exons'][a_idx]
                if (a_ex['c3'], a_ex['c5']) not in curr['exon_sigs']:
                    j_had_b_event = True
                    if jxn['delta'] > max_delta:
                        max_delta = jxn['delta']
                    affected_exon_sigs.add(('shift_acc', a_ex['c3'], a_ex['c5']))
                    b2_acc_prefix = '' if jxn['sign'] > 0 else 'Loss of '
                    ev_desc = "{0}Exon {1} 3'ss shift ({2} bp, {3}; {4} {5})".format(
                        b2_acc_prefix, a_ex['num'], _sai2_signed_int(a_shift),
                        short_phase(a_shift), jxn['short'], jxn['sTxt']
                    )
                    events.append((
                        jxn['delta'], 2,
                        'b2_acc_{0}_{1}'.format(a_ex['num'], a_shift),
                        ev_desc
                    ))
...
        # Trigger (a) on strong 1D site changes (DL / AL / DG / AG)
        for site in strong_1d_sites:
            if site['type'] == 'don' and \
                    site['gPos'] not in curr['donors'] and \
                    site['gPos'] in alt_a['donors']:
                alt_ex = alt_a['donors'][site['gPos']]
                matched_site_sigs.add(('don', site['gPos'], alt_ex['c3'], alt_ex['c5']))
                if site['delta'] > max_delta:
                    max_delta = site['delta']
                ev_desc = "Matches canonical Exon {0} 5'ss ({1} {2})".format(
                    alt_ex['num'], site['short'], site['sTxt']
                )
                events.append((site['delta'], 1, 'a1d_don_{0}'.format(alt_ex['num']), ev_desc))
            elif site['type'] == 'acc' and \
                    site['gPos'] not in curr['acceptors'] and \
                    site['gPos'] in alt_a['acceptors']:
                alt_ex = alt_a['acceptors'][site['gPos']]
                matched_site_sigs.add(('acc', site['gPos'], alt_ex['c3'], alt_ex['c5']))
                if site['delta'] > max_delta:
                    max_delta = site['delta']
                ev_desc = "Matches canonical Exon {0} 3'ss ({1} {2})".format(
                    alt_ex['num'], site['short'], site['sTxt']
                )
                events.append((site['delta'], 1, 'a1d_acc_{0}'.format(alt_ex['num']), ev_desc))
```

```python
# MobiDetailsApp/md_utilities.py:5241-5308 (déduplication géométrique et priorité MANE)
        # Local genomic geometry signature for deduplicating identical-impact isoforms
        geom_sig = (
            tuple(sorted(matched_site_sigs, key=sig_sort_key)),
            tuple(sorted(affected_exon_sigs, key=sig_sort_key))
        )
...
        priority = (
            0 if is_mane else 1,
            0 if is_mane_plus else 1,
            0 if is_md_canon else 1,
            0 if is_refseq_sel else 1,
            -nm_ver,
            0 if in_db else 1,
            -round(max_delta, 4),
            alt_refseq
        )
...
        prev = best_by_geom.get(geom_sig)
        if prev is None or priority < prev[0]:
            best_by_geom[geom_sig] = (priority, item)

    ranked = sorted(best_by_geom.values(), key=lambda pair: pair[0])
    return [pair[1] for pair in ranked[:max_transcripts]]
```

---

## 4. Choix d'affichage, factualité SVG et sécurité des templates

### 4.1 Matrice de répartition des données

L'information est répartie sur quatre surfaces complémentaires afin d'offrir au généticien une lecture immédiate des conséquences sur l'ARNm, tout en préservant l'accès aux valeurs brutes du TSV et au contexte génomique :

| Destination UI / Payload | Clé source | Contenu affiché | Justification biologique et technique |
|---|---|---|---|
| `#splicing_table` (`variant.html:1308-1320`) | `external_data...spliceai2Summary`, `internal_data...spliceai2SummaryColor`, `spliceai2Top1D` | Score global coloré + tag 1D dominant (`DL, +0`) ou message `noMatch.spliceai2` | Intégration sans rupture dans le tableau historique des prédicteurs (`dbscSNV`, `SpliceAI`, `AbSplice`) ; garde-fou `md_variant.js:1676` empêchant de masquer `#splicing_table` lorsqu'une ligne SpliceAI2 est présente |
| `#spliceai2_outcomes_table` (`variant.html:1357-1379`) | `spliceai2Visual.outcomes` | 4 colonnes (`34% / 20% / 16% / 30%`) : conséquence interprétée, 2D Delta (`from WT to MT`), 1D couplé, description + phase en **`<strong>`** | Vue d'interprétation principale ; exportée dans le PDF via `convert_dt` (`md_variant.js:1703-1725, 1994-1996`) en appliquant les seuils couleur propres à SpliceAI2 |
| `#spliceai2_full_table` (`variant.html:1430-1445, 1577-1603`) | `spliceai2Visual.full6` | Top-3 brut des 6 catégories (`DG`, `DL`, `AG`, `AL`, `JG`, `JL`), masqué par défaut (`Toggle full SpliceAI2 results`) | Transparence intégrale sur les 84 colonnes sans encombrer la fiche ; `toggle_spliceai2_detailed()` appelle `columns.adjust().responsive.recalc()` (`md_variant.js:2330-2337`) à l'ouverture |
| `plotData` -> `#sai2_svg` (`variant.html:1604-1650`) | `spliceai2Visual.plotData` | `chrom`, `pos`, `ref`, `alt`, `strand`, `cName`, `coreRegion`, `autoRegion`, `fullRegion`, `exons`, `outcomes` (`optLabel`), `altJxns`, `refJxns`, `sites1D` | Payload minimaliste auto-contenu (exons contigus sur `local_exons` ; `coreRegion`/`autoRegion` cadrent toutes les jonctions actives et les exons flanquants ; `zeroDefault` remplace le SVG par un bandeau `info(...)` si `summary == 0.0` sans jonction) |

### 4.2 Conventions 100 % factuelles du SVG (`MobiDetailsApp/md_utilities.py:4565-4930`)
1. **Aucun score inventé (`unmeasured: True`)** : les jonctions canoniques RefSeq contextuelles (sur `range(min_req, max_req)`, `4700-4744`) absentes du Top-3 `JG`/`JL` du TSV portent `score: None, unmeasured: True` ; elles sont tracées en pointillés gris `#94a3b8` sans badge chiffré (aucun faux `0.95`, `md_variant.js:3374-3376`). Sur la piste 1D (`4804-4814`), les bornes canoniques non mesurées portent également `unmeasured: True` et apparaissent sous forme d'une simple encoche grise sous `0.0` (`md_variant.js:3465-3474`).
2. **Arc fantôme (`lostGhost: True`) et pertes `JL` non canoniques retenues (`4729-4735, 4746-4768`)** : lorsqu'une perte canonique tombe à `alt < 0.02`, elle émet un arc `score: 0.0, lostGhost: True` qui ne s'affiche qu'au survol ou lorsque l'événement `l1..` correspondant est sélectionné (avec cercle creux à `0.0` sur la piste 1D, `md_variant.js:3494-3497`). Toute perte non canonique (ex. `Exon 1->Exon 3`) ou non annotée retenue dans `outcomes` émet également ses arcs `refJxns` et `altJxns` (résiduel `#64748b` si `alt >= 0.02`, sinon `lostGhost: True`) et relie ses bornes dans `site_oids` (`4746-4780`) afin d'éviter un graphe vide lors du filtrage sur `l1..`.
3. **`altScale` strictement ciblé (`md_utilities.py:4567-4586`)** : seuls les exons effectivement sautés (`skipDeltas`) ou perdant leurs deux jonctions flanquantes (`delta >= 0.10`) reçoivent une hauteur réduite `altScale`, calculée directement à partir des ratios réels du TSV dans `[0.25, 1.0]`. Les exons flanquants d'ancrage restent strictement à `1.0` (clé `altScale` omise).
4. **Exons locaux contigus, cadrage `coreRegion`/`autoRegion` et sérialisation propre (`4624-4696, 4816-4880, 4903-4904`)** : `outcome_coords` englobe `[var_start, var_end]`, **toutes** les jonctions actives dotées d'un `oid` (même si un partenaire de pseudo-exon a `delta < 0.10`, ex. `+0.09` sur *MET* `c.-15+3300A>G`), les `jxn_losses` avec `oid`, les `pseudo_exons` et `rule4_1d_bind` ; `enclosing_indices` et `neighbor_req` garantissent l'inclusion des deux exons qui encadrent ou portent le variant (même séparés par un intron `> 45 kb` sur brin `+` ou `-`), tandis que `local_exons = tx_exons[min_req:max_req + 1]` préserve une tranche contiguë sans trou entre exons et expose `coreRegion` (bornes non paddées) à côté de `autoRegion` (`pad_bp = max(450, 6 %)`). Les listes internes `oids` des boîtes dédupliquées sont retirées lors de la sérialisation (`4864-4880`), ne laissant que la chaîne jointe par virgule `'oid'`.
5. **Libellés concis `optLabel`** : résumés programmatiques courts alimentant le menu `Display:` (ex. `Exon 14 skipping (-141 bp, in-frame)`).

```python
# MobiDetailsApp/md_utilities.py:4567-4586 (altScale factuel), 4736-4768 (unmeasured & JL non canoniques retenues)
        for idx, exon in enumerate(tx_exons):
            in_jl = loss_key_map.get((tx_exons[idx - 1]['c5'], exon['c3'])) if idx > 0 else None
            out_jl = loss_key_map.get((exon['c5'], tx_exons[idx + 1]['c3'])) if idx + 1 < exon_count else None
            both_flanks_lost = bool(
                in_jl and out_jl and in_jl['delta'] >= 0.10 and out_jl['delta'] >= 0.10
            )
            if not exon['skipDeltas'] and not both_flanks_lost:
                continue
            side_retentions = []
            if in_jl and in_jl['ref'] >= 0.05:
                in_ratio = max(in_jl['alt'], exon['maxInGain']) / in_jl['ref']
                side_retentions.append(min(1.0, in_ratio))
            if out_jl and out_jl['ref'] >= 0.05:
                out_ratio = max(out_jl['alt'], exon['maxOutGain']) / out_jl['ref']
                side_retentions.append(min(1.0, out_ratio))
            if side_retentions:
                raw_scale = max(side_retentions)
            else:
                raw_scale = 1.0 - sum(exon['skipDeltas'])
            exon['altScale'] = round(max(0.25, min(1.0, raw_scale)), 3)
...
            elif not already_gained:
                ref_jxns.append({
                    'd': donor_canon, 'a': acceptor_canon, 'score': None, 'oid': '',
                    'unmeasured': True, 'desc': 'Annotated RefSeq junction ({0})'.format(canon_label)
                })
                alt_jxns.append({
                    'd': donor_canon, 'a': acceptor_canon, 'score': None, 'oid': '',
                    'unmeasured': True, 'desc': 'Annotated RefSeq junction ({0})'.format(canon_label)
                })

    # emit WT + residual/ghost arcs for retained non-canonical or unannotated losses so SVG filtering never blanks
    for jl in jxn_losses:
        loss_id = jl.get('oid')
        if loss_id and loss_id not in emitted_loss_oids:
            loss_desc = jl.get('shortDesc', 'Junction')
            ref_jxns.append({
                'd': jl['dPos'], 'a': jl['aPos'], 'score': jl['ref'], 'oid': loss_id,
                'tPref': 0.58, 'desc': 'WT {0}'.format(loss_desc)
            })
            if jl['alt'] >= 0.02:
                alt_jxns.append({
                    'd': jl['dPos'], 'a': jl['aPos'], 'score': jl['alt'], 'ref': jl['ref'],
                    'delta': -jl['delta'], 'oid': loss_id, 'col': '#64748b',
                    'tPref': 0.58, 'desc': loss_desc
                })
            else:
                alt_jxns.append({
                    'd': jl['dPos'], 'a': jl['aPos'], 'score': 0.0, 'ref': jl['ref'],
                    'delta': -jl['delta'], 'oid': loss_id, 'col': '#94a3b8',
                    'lostGhost': True, 'tPref': 0.58, 'desc': loss_desc
                })
            emitted_loss_oids.add(loss_id)
```

### 4.3 Sécurité des templates, alertes W3.CSS et export PDF

* **Auto-échappement Jinja2 garanti (`variant.html:1217-1256, 1380-1406`)** : la macro historique `danger()` (`macros.html:64-74`) enveloppant son contenu dans `{% autoescape false %}`, les panneaux `#spliceai2_antisense_alert` (`w3-pale-red`) et `#spliceai2_alt_tx_alert` (`w3-sand`) ont été écrits en `<div>` W3.CSS directs afin de maintenir l'auto-échappement actif contre toute injection XSS.
* **`hgvs_prefix(refseq)|trim` (`variant.html:1231, 1388`)** : la macro `hgvs_prefix` (`macros.html:422-424`) ne supprimant pas ses retours à la ligne, le filtre `|trim` évite l'insertion d'un espace parasite (`c .3028+1G>A`).
* **Réutilisation protégée de `#annnotation_launcher` (`variant.html:1397`)** : pour un transcrit canonique non encore créé dans MobiDetails, le bouton `Annotate canonical` vérifie `$('#annnotation_launcher').is(':visible')` (orthographe exacte à 3 `n` présente en `variant.html:231`), se désactive pour prévenir tout double-clic et défile jusqu'à `#result_display`. Le script `md_variant.js` est chargé avec le cache-buster `?20261211f` (`variant.html:22`).

```html
<!-- MobiDetailsApp/templates/md/variant.html:1380-1406 -->
{% if internal_data.splicingPredictions.spliceai2AltTranscripts %}
<div id="spliceai2_alt_tx_alert" class="w3-margin w3-panel w3-sand w3-leftbar w3-display-container">
	<span class="w3-button w3-ripple w3-display-topright w3-large" onclick="this.parentElement.style.display='none';">X</span>
	<p><strong>Other <em>{{ external_data.gene.symbol }}</em> RefSeq transcript(s) with distinct strong SpliceAI2 impact (&ge; {{ thresholds.spliceai2_mid }}):</strong></p>
	<ul style="margin:0 0 8px 0;">
		{% for alt in internal_data.splicingPredictions.spliceai2AltTranscripts %}
		<li style="margin-bottom:4px;">
			{% if alt.inDb %}
				<a href="{{ url_for('api.variant', variant_id=alt.featureId, caller='browser') }}" onclick="show_loader();">{{ alt.refseq }}(<em>{{ external_data.gene.symbol }}</em>):{{ hgvs_prefix(alt.refseq)|trim }}.{{ alt.cName }}</a>
			{% else %}
				<strong>{{ alt.refseq }}</strong>
			{% endif %}
			{% if alt.isCanonical %}{{ signal_tag('w3-green', 'MD canonical') }}{% endif %}
			{% if alt.maneSelect %}{{ signal_tag('w3-green', 'MANE Select') }}{% elif alt.manePlusClinical %}{{ signal_tag('w3-green', 'MANE Plus Clinical') }}{% elif alt.refseqSelect %}{{ signal_tag('w3-green', 'RefSeq Select') }}{% endif %}
			- max |&Delta;| = <span style="color:{{ alt.color }};font-weight:700;">{{ alt.maxDelta }}</span>: <em>{{ alt.summary }}</em>
			{% if not alt.inDb %}
				{% if alt.isCanonical and internal_data.admin.mappedCanonical == alt.refseq %}
					<button type="button" class="w3-button w3-tiny w3-blue w3-round" style="margin-left:4px;padding:2px 8px;" onclick="if ($('#annnotation_launcher').is(':visible')) { this.disabled = true; $('#annnotation_launcher').trigger('click'); } if ($('#result_display').length) { $('html, body').animate({scrollTop: Math.max(0, $('#result_display').offset().top - 120)}, 300); }">Annotate canonical</button>
				{% else %}
					<a href="{{ url_for('md.gene', gene_symbol=external_data.gene.symbol) }}" target="_blank" rel="noopener noreferrer" class="w3-small" style="margin-left:4px;" title="Open {{ external_data.gene.symbol }} gene page to annotate on {{ alt.refseq }}">(Annotate via MD {{ external_data.gene.symbol }} page)</a>
				{% endif %}
			{% endif %}
		</li>
		{% endfor %}
	</ul>
</div>
{% endif %}
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:1703-1725, 1994-1996 (Export PDF) et 2330-2337 (Toggle full table)
      var row_feat = (data.body[i] && data.body[i][0]) ? String(data.body[i][0]) : '';
      var is_sai2_row = row_feat.indexOf('spliceAI2') !== -1;
...
        else if (table_title === 'dbscSNV, SpliceAI and AbSplice' || table_title === 'SpliceAI2 predicted outcomes'){
          // we need to split str to get actual spliceAI values
          var split_str = d.split(" ");
          var re_sai2 = /^[+-]?\d(\.\d+)?$/;
          var re = /^\d\.\d{2}$/;
          var totest = Math.abs(parseFloat(split_str[0]));
          if (is_sai2_row) {
            if (!isNaN(totest) && re_sai2.test(split_str[0])) {
              if (totest <= 0.1) {color_style = '#00A020'}
              else if (totest > 0.5) {color_style = '#FF0000'}
              else if (totest > 0.25) {color_style = '#FF6020'}
              else if (totest > 0.1) {color_style = '#FFA020'}
            }
          }
...
    if ($.fn.DataTable.isDataTable('#spliceai2_outcomes_table')) {
      doc = convert_dt(config, "spliceai2_outcomes_table", "SpliceAI2 predicted outcomes", "table_subtitle", doc);
    }
...
function toggle_spliceai2_detailed() {
  var panel = $('#spliceai2_detailed');
  panel.toggle();
  // recalculate DataTables Responsive column widths when revealed from display:none
  if (panel.is(':visible') && $.fn.DataTable.isDataTable('#spliceai2_full_table')) {
    $('#spliceai2_full_table').DataTable().columns.adjust().responsive.recalc();
  }
}
```

---

## 5. Moteur Frontend Sashimi SVG, piste `A C G T` et ressources serveur

Tout le code JavaScript dédié à SpliceAI2 (`MobiDetailsApp/static/javascript/md_variant.js:2156-4077`, chargé avec le cache-buster `?20261211f` dans `MobiDetailsApp/templates/md/variant.html:22`) est rédigé en **ES5 strict** (`var`, `function`, sans `let`, `const`, fonction fléchée `=>` ni template literal, propriété vérifiée par assertion statique dans `tests/test_spliceai2_acgt_js.js:23-25`). Les constantes géométriques du canevas sont `SAI2_VB_W = 980`, `SAI2_VB_H = 386`, `SAI2_EXPORT_H = 400`, `SAI2_CLIP_H = 368`, `SAI2_X_LEFT = 64`, `SAI2_X_RIGHT = 956` et `SAI2_PLOT_W = 892`.

### 5.1 Espace compressé global monotone (`build_sai2_coord_map`, `build_spliceai2_scale`), cadrage adaptatif et pan/zoom 1:1

Une compression calculée dynamiquement à partir du seul *viewport* provoquerait un effet élastique dès qu'un exon entre ou sort du cadre lors d'un glisser-déposer. Construire une bijection monotone globale `u(g) <-> g(u)` **une seule fois à l'initialisation** garantit au contraire un déplacement horizontal rigide à 1:1 :
* **Segments 1:1 (`uncomp`)** : tous les exons `<= 400 bp` avec marge `[start-55, end+55]`, les extrémités des grands exons `> 400 bp` (`-55/+150` et `-150/+55`), les extensions/troncatures (`+/-25 bp`), la **bulle autour du variant `[pos-55, var_end+55]`** (assurant que `±45 bp` reste intégralement non compressé même en intron profond ou sur une délétion de 30 bp), les sites 1D mesurés (`+/-40 bp`) et les ancres 2D mesurées (`+/-30 bp`).
* **Compression logarithmique constante** : les intervalles introniques sans événement (`intron_comp`) suivent `min(bp, base + 40 * log10(max(10, bp)))` avec `base = 145` si le gène dépasse 8 exons locaux sinon `200`, tandis que l'intérieur des très grands exons (`exon_comp`) suit `min(bp, 220 + 60 * log10(max(10, bp)))`.
* **Cadrage initial / `Reset` sensible à l'échelle (`get_sai2_auto_range` `2612-2631` & `is_auto_view` `2653, 2715-2719, 2763, 2862, 2910, 2926-2929, 2938`)** : en `Compressed View`, la marge génomique de `autoRegion` serait inutilement large dans l'espace `u` ; `get_sai2_auto_range` projette donc `data.coreRegion` en espace `u` et applique une marge proportionnelle `Math.max(40, (u_hi - u_lo) * 0.05)` bornée à `[0, coord_map.u_total]`, tandis qu'en `True Genomic Scale` la vue emploie `data.autoRegion`. Tant que l'utilisateur n'a pas zoomé ou déplacé la vue manuellement (`is_auto_view === true`), changer d'échelle recalcule automatiquement le cadrage ; toute interaction manuelle passe `is_auto_view` à `false`, et `Reset` le restaure.
* **Retournement 5'->3' des gènes `-` en `Compressed View`** : `is_flipped = is_compressed && data.strand === '-'`, ce qui applique `map_fn(g) = x_left + x_right - forward_map(g)` pour afficher la transcription de gauche à droite en vue compressée, tout en respectant l'orientation GRCh38 `+` en mode `True Genomic Scale`.
* **Glisser-déposer fluide** : la mise à jour est synchronisée par `requestAnimationFrame`, et la classe CSS `.sai2-dragging` (`pointer-events: none !important`, `md.css:230-235`) suspend le test de survol pendant le déplacement.

```js
// MobiDetailsApp/static/javascript/md_variant.js:2462-2484 et 2531-2549 (build_sai2_coord_map)
  for (var e_idx = 0; e_idx < exons.length; e_idx++) {
    var exon = exons[e_idx];
    if (exon.end - exon.start <= 400) {
      push_iv(exon.start - 55, exon.end + 55);
    }
    else {
      // keep both boundaries of very large exons at 1:1 while letting featureless interiors compress
      push_iv(exon.start - 55, exon.start + 150);
      push_iv(exon.end - 150, exon.end + 55);
    }
...
  }
  push_iv(data.pos - 55, var_end + 55);
...
  var intron_weight_base = exons.length > 8 ? 145 : 200;
  var u_acc = 0;
  for (var p = 0; p < segs.length; p++) {
    var seg = segs[p];
    seg.bp = Math.max(1, seg.e - seg.s);
    if (seg.kind === 'intron_comp') {
      seg.w = Math.min(seg.bp, intron_weight_base + 40 * Math.log10(Math.max(10, seg.bp)));
    }
    else if (seg.kind === 'exon_comp') {
      seg.w = Math.min(seg.bp, 220 + 60 * Math.log10(Math.max(10, seg.bp)));
    }
    else {
      seg.w = seg.bp;
    }
    seg.u0 = u_acc;
    seg.u1 = u_acc + seg.w;
    seg.slope = seg.w / seg.bp;
    u_acc = seg.u1;
  }
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:2612-2631 (cadrage adaptatif get_sai2_auto_range)
function get_sai2_auto_range(data, coord_map, is_comp) {
  if (is_comp && data.coreRegion && data.coreRegion.length === 2) {
    var u_lo = coord_map.g_to_u(data.coreRegion[0]);
    var u_hi = coord_map.g_to_u(data.coreRegion[1]);
    if (u_hi < u_lo) {
      var tmp_u = u_lo;
      u_lo = u_hi;
      u_hi = tmp_u;
    }
    var u_pad = Math.max(40, (u_hi - u_lo) * 0.05);
    var lo_u = Math.max(0, u_lo - u_pad);
    var hi_u = Math.min(coord_map.u_total, u_hi + u_pad);
    if (hi_u <= lo_u) {
      lo_u = 0;
      hi_u = coord_map.u_total;
    }
    return [coord_map.u_to_g(lo_u), coord_map.u_to_g(hi_u)];
  }
  return [data.autoRegion[0], data.autoRegion[1]];
}
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3009-3037 (build_spliceai2_scale)
function build_spliceai2_scale(state, g_min, g_max, x_left, x_right, is_compressed) {
  var data = state.data;
  var cm = state.coord_map;
  var plot_w = x_right - x_left;
  var is_flipped = is_compressed && data.strand === '-';
  var forward_map;

  if (!is_compressed) {
    var g_span = Math.max(1e-6, g_max - g_min);
    forward_map = function(g_pos) {
      return x_left + ((g_pos - g_min) / g_span) * plot_w;
    };
  }
  else {
    var u_min = cm.g_to_u(g_min);
    var u_max = cm.g_to_u(g_max);
    var u_span = Math.max(1e-6, u_max - u_min);
    forward_map = function(g_pos) {
      return x_left + ((cm.g_to_u(g_pos) - u_min) / u_span) * plot_w;
    };
  }

  var map_fn = function(g_pos) {
    return is_flipped ? (x_left + x_right - forward_map(g_pos)) : forward_map(g_pos);
  };
  map_fn.flipped = is_flipped;
  map_fn.segs = cm.segs;
  return map_fn;
}
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:2773-2801 (pan 1:1) et 2905-2919 (zoom ±45 bp)
    window.addEventListener('mousemove', function(ev) {
      if (!sai2_state || !sai2_state.dragging) {
        return;
      }
      if ((ev.buttons & 1) === 0) {
        end_sai2_drag();
        return;
      }
      var rect = svg.getBoundingClientRect();
      var dx_svg = (ev.clientX - sai2_state.drag_start_x) * (SAI2_VB_W / Math.max(200, rect.width));
      var dx_frac = dx_svg / SAI2_PLOT_W;
      var start_lo = sai2_state.drag_start_range[0];
      var start_hi = sai2_state.drag_start_range[1];
      var span = start_hi - start_lo;
      var sign = (sai2_state.drag_is_compressed && sai2_state.data.strand === '-') ? 1 : -1;
      var shift = sign * dx_frac * span;
      var cm = sai2_state.coord_map;
      if (sai2_state.drag_is_compressed) {
        var clamped_u = clamp_sai2_range(start_lo + shift, start_hi + shift, 0, cm.u_total);
        sai2_state.view_min = cm.u_to_g(clamped_u[0]);
        sai2_state.view_max = cm.u_to_g(clamped_u[1]);
      }
      else {
        var clamped_g = clamp_sai2_range(start_lo + shift, start_hi + shift, cm.dom_min, cm.dom_max);
        sai2_state.view_min = clamped_g[0];
        sai2_state.view_max = clamped_g[1];
      }
      schedule_sai2_render();
    });
...
function zoom_spliceai2_base() {
  if (!sai2_state) {
    return;
  }
  clear_sai2_hover();
  sai2_state.is_auto_view = false;
  var data = sai2_state.data;
  var cm = sai2_state.coord_map;
  var ref_len = Math.max(1, (data.ref || '').length);
  var center = data.pos + Math.floor((ref_len - 1) / 2);
  var clamped = clamp_sai2_range(center - 45, center + 45, Math.max(1, cm.dom_min), cm.dom_max);
  sai2_state.view_min = clamped[0];
  sai2_state.view_max = clamped[1];
  render_spliceai2_sashimi();
}
```

### 5.2 Géométrie SVG Sashimi (`render_spliceai2_sashimi`, `resolve_corner_anchor`, Bézier `cy`, épaisseur, couleurs et export SVG)

* **`<clipPath id="sai2_plot_clip">` (`3137`)** : définit la zone visible `x=64..956`, `y=18..386`. Toutes les coordonnées d'exons et d'arcs sont calculées **sans écrêtage artificiel**, même lorsqu'un exon sort de l'écran, afin qu'un arc continuant vers un exon hors champ reste raccordé à son coin supérieur réel.
* **Étiquette du variant sobre et anti-collision (`3143-3145`)** : le nom `cName` au sommet du curseur pointillé rouge emploie `font-family="Arial,sans-serif"`, `font-size="9.5"` et `fill="#991b1b"` (sans graisse excessive `700`), harmonisé avec tous les autres en-têtes SVG, et ajuste dynamiquement son bornage horizontal via `est_half_w` (`x_left + est_half_w .. x_right - 135 - est_half_w`) pour ne jamais chevaucher l'indicateur d'orientation `GRCh38 (+ strand)`.
* **Construction géométrique des arcs : courbes de Bézier cubiques et polynômes de Bernstein de degré 3 (`sai2_bezier_pt`, `resolve_corner_anchor`, `sai2_solve_bezier_t`, `assign_sai2_tiers`)** :
  * **Formulation paramétrique dans la base de Bernstein** : chaque arc de jonction est une courbe de Bézier cubique paramétrée par `t` dans `[0, 1]` et évaluée dans `sai2_bezier_pt` (`MobiDetailsApp/static/javascript/md_variant.js:3039-3045`, avec `u = 1 - t`) dans la base des 4 polynômes de Bernstein de degré 3 (`B_0(t) = (1 - t)^3`, `B_1(t) = 3(1 - t)^2 t`, `B_2(t) = 3(1 - t) t^2`, `B_3(t) = t^3`, de somme constante égale à `1`) : `B(t) = (1 - t)^3 P0 + 3(1 - t)^2 t P1 + 3(1 - t) t^2 P2 + t^3 P3`.
  * **Points de départ `P0 = (px1, y1)` et d'arrivée `P3 = (px2, y2)` (`resolve_corner_anchor`, `3270-3306`)** : les extrémités sont calculées directement sur les coins supérieurs (`yTop`) des boîtes exoniques ou des extensions par ordre de priorité : (1) extension associée à `j_oid` via `ext_boxes[a].oid.split(',').indexOf(j_oid) !== -1` (`3282`, distance `<= 1 bp`, afin que les boîtes d'extension dédupliquées portant des `oid` joints par virgule tels que `'o1,o2'` ancrent fidèlement chacun des arcs `o1` et `o2` sans être capturées par une extension voisine `o3`), (2) borne d'exon canonique ou pseudo-exon (`<= 1 bp`, car les ancres STAR sont décalées de `1 bp` hors de l'exon), (3) autre extension (`<= 1 bp`), (4) site cryptique intra-exonique. Le bord gauche ou droit est déterminé en coordonnées génomiques puis inversé si `x_of.flipped` est actif (brin `-` en vue compressée), avec retrait d'un demi-trait `inset = Math.min(sw_num * 0.5, box_w * 0.5)` pour que le bord extérieur du trait affleure exactement le flanc du rectangle.
  * **Forme continue de l'arche (`P1 = (px1, cy)` et `P2 = (px2, cy)`, `3336-3347, 3362`)** : placer les deux points de contrôle exactement à la verticale des pieds dans la commande SVG `M px1,y1 C px1,cy px2,cy px2,y2` (`3362`) annule la dérivée horizontale aux extrémités (`x'(0) = x'(1) = 0`), assurant un décollage vertical net dans le prolongement des coins d'exons. Par regroupement algébrique des polynômes de Bernstein (`(1 - t)^3 + 3(1 - t)^2 t = 1 - 3t^2 + 2t^3` et `3(1 - t)t^2 + t^3 = 3t^2 - 2t^3`), l'abscisse devient `x(t) = px1 + (px2 - px1) * (3t^2 - 2t^3)` (inversée en 8 itérations par dichotomie dans `sai2_solve_bezier_t`, `3047-3062`, pour recentrer les badges sur la portion visible lorsque l'arc est partiellement coupé par le bord du graphe sans collision via `sai2_boxes_overlap`). Au milieu `t = 0.5`, les poids de Bernstein `(1/8, 3/8, 3/8, 1/8)` donnent `B_y(0.5) = 0.125 * (y1 + y2) + 0.75 * cy` : résoudre `cy = (apex_y - 0.125 * (y1 + y2)) / 0.75` (`3347`) garantit que le sommet atteint exactement `apex_y` sur son palier `tier` (`assign_sai2_tiers`, `3069-3098` : `56 %`, `72 %`, `86 %` de `lane_h`, calculés une fois pour toutes à l'initialisation en `2646-2647`, avec `unmeasured` toujours à `0`), même lorsque les deux exons ont des hauteurs différentes (`y1 != y2`).
* **Épaisseur du trait selon la force d'usage (`sw_num`, `3319-3323, 3368-3371`)** :
  * Les jonctions mesurées suivent une loi puissance convexe `sw_num = 1.3 + 2.6 * Math.pow(Math.max(0.05, score_val), 2.1)` appliquée au score d'usage (`ALT` sur la piste `Mutant (ALT)`, `WT` sur la piste `Wild-Type (REF)`). L'exposant `2.1` compense visuellement la compression racine cubique (`usage^(1/3)`) du TSV afin de hiérarchiser nettement les jonctions dominantes : l'épaisseur évolue de `~1.30 px` (`score = 0.05`) à `~1.91 px` (`0.50`) et `3.90 px` (`1.00`), et chaque arc est doublé d'un `<path>` transparent de `10 px` (`stroke="transparent" stroke-width="10"`) facilitant le survol souris.
  * Les arcs pointillés (`stroke-dasharray="4,3"`) conservent une épaisseur fixe : `1.20 px` à opacité `0.55` (sans badge chiffré) pour les jonctions RefSeq contextuelles `unmeasured: true`, et `1.50 px` pour les arcs fantômes `lostGhost: true` (`alt < 0.02`, affichés au survol ou au filtrage sur l'événement).
* **Couleur de l'arc selon la règle d'interprétation (`col`, `md_utilities.py:3935, 4091-4094, 4726, 4733, 4758, 4764` et `md_variant.js:3156, 3348`)** :
  * **`#c53030`** (rouge brique) : gain de jonction **primaire** `o1` (`delta >= 0.10` en `Rule 2`, ou pseudo-exon `Rule 1`) ;
  * **`#0f766e`** (sarcelle) : gains de jonction **secondaires** (`o2`, `o3`... en cas multi-impacts) ou gain faible (`0.05 <= delta < 0.10`) ;
  * **`#2b6cb0`** (bleu MobiDetails) : jonction canonique adjacente conservée ou résiduelle (`alt >= 0.02`) sur `Mutant (ALT)` ;
  * **`#64748b`** (gris ardoise) : flux résiduel (`alt >= 0.02`) d'une perte non canonique ou non annotée retenue (`Rule 3`) sur `Mutant (ALT)` ;
  * **`#718096`** (gris bleuté) : toutes les jonctions mesurées sur la piste `Wild-Type (REF)` (`base_col`, `md_variant.js:3156`) ;
  * **`#94a3b8`** (gris clair pointillé) : jonctions RefSeq non mesurées (`unmeasured: true`) et arcs fantômes de perte totale (`lostGhost: true`).
* **Export vectoriel autonome `download_spliceai2_svg` (`2945-3006`)** : clone le DOM SVG, élargit le `viewBox` à `0 0 980 400`, insère un fond blanc `#ffffff` et ajoute le filigrane `MobiDetails - SpliceAI2 Visual` à `x="956" y="393"` uniquement dans le fichier téléchargé.

```js
// MobiDetailsApp/static/javascript/md_variant.js:3039-3062 (sai2_bezier_pt & sai2_solve_bezier_t) et 3069-3098 (assign_sai2_tiers)
function sai2_bezier_pt(x1, y1, cx1, cy1, cx2, cy2, x2, y2, t) {
  var u = 1 - t;
  return {
    x: u * u * u * x1 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x2,
    y: u * u * u * y1 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y2
  };
}

// Invert x(t) = 3t^2 - 2t^3 on [0, 1] to find the Bezier parameter matching a visible screen x
function sai2_solve_bezier_t(frac) {
  var f = Math.max(0, Math.min(1, frac));
  var lo = 0;
  var hi = 1;
  for (var iter = 0; iter < 8; iter++) {
    var mid = (lo + hi) * 0.5;
    if (mid * mid * (3 - 2 * mid) < f) {
      lo = mid;
    }
    else {
      hi = mid;
    }
  }
  return (lo + hi) * 0.5;
}
...
function assign_sai2_tiers(junctions) {
  var sorted = junctions.slice().sort(function(a, b) {
    var ua = a.unmeasured ? 0 : 1;
    var ub = b.unmeasured ? 0 : 1;
    if (ua !== ub) {
      return ua - ub;
    }
    return Math.abs(a.d - a.a) - Math.abs(b.d - b.a);
  });

  var placed = [];
  for (var i = 0; i < sorted.length; i++) {
    var jxn = sorted[i];
    if (jxn.unmeasured) {
      jxn._tier = 0;
      continue;
    }
    var lo = Math.min(jxn.d, jxn.a);
    var hi = Math.max(jxn.d, jxn.a);
    var level = 0;
    for (var p = 0; p < placed.length; p++) {
      if (!(hi <= placed[p].lo + 5 || lo >= placed[p].hi - 5)) {
        level = Math.max(level, placed[p].lvl + 1);
      }
    }
    jxn._tier = Math.min(2, level);
    placed.push({ lo: lo, hi: hi, lvl: jxn._tier });
  }
  return sorted;
}
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3270-3292 (resolve_corner_anchor) et 3319-3371 (épaisseur sw_num, hauteur Bézier cy, couleur col & tracé SVG)
    function resolve_corner_anchor(g_pos, sw_num, j_oid) {
      var raw_x = x_of(g_pos);
      function snap_box(box) {
        var box_w = Math.max(1, box.pxR - box.pxL);
        var inset = Math.min(sw_num * 0.5, box_w * 0.5);
        var is_g_end = Math.abs(g_pos - box.gEnd) <= Math.abs(g_pos - box.gStart);
        var use_right = x_of.flipped ? !is_g_end : is_g_end;
        return { x: use_right ? (box.pxR - inset) : (box.pxL + inset), y: box.yTop };
      }
      // 1) prefer extension box owned by this exact outcome ID (supports merged comma-joined oids, distance <= 1 bp)
      if (j_oid) {
        for (var a = 0; a < ext_boxes.length; a++) {
          if (ext_boxes[a].oid && ext_boxes[a].oid.split(',').indexOf(j_oid) !== -1 && (Math.abs(g_pos - ext_boxes[a].gStart) <= 1 || Math.abs(g_pos - ext_boxes[a].gEnd) <= 1)) {
            return snap_box(ext_boxes[a]);
          }
        }
      }
      // 2) canonical or pseudo-exon boundary (STAR intron anchor is always 1 bp outside exon edge)
      for (var b = 0; b < exon_boxes.length; b++) {
        if (Math.abs(g_pos - exon_boxes[b].gStart) <= 1 || Math.abs(g_pos - exon_boxes[b].gEnd) <= 1) {
          return snap_box(exon_boxes[b]);
        }
      }
...
      var is_unm = Boolean(jxn.unmeasured);
      var is_ghost = Boolean(jxn.lostGhost);
      var score_val = is_unm ? 0.10 : (jxn.score || 0);
      var sw_num = is_unm ? 1.2 : (is_ghost ? 1.5 : (1.3 + 2.6 * Math.pow(Math.max(0.05, score_val), 2.1)));
      var sw_str = sw_num.toFixed(2);
      var anc_d = resolve_corner_anchor(jxn.d, sw_num, jxn.oid);
      var anc_a = resolve_corner_anchor(jxn.a, sw_num, jxn.oid);
      var p_left = anc_d.x <= anc_a.x ? anc_d : anc_a;
      var p_right = anc_d.x <= anc_a.x ? anc_a : anc_d;
      var px1 = p_left.x;
      var y1 = p_left.y;
      var px2 = p_right.x;
      var y2 = p_right.y;
      if (px2 - px1 < 4 || px2 < x_left || px1 > x_right) {
        continue;
      }

      // cubic Bezier control y solved so midpoint B(0.5) hits apex_y exactly: cy = (apex_y - 0.125*(y1+y2)) / 0.75
      var tier = jxn._tier || 0;
      var tier_heights = [lane_h * 0.56, lane_h * 0.72, lane_h * 0.86];
      var apex_y;
      if (is_unm) {
        apex_y = Math.min(Math.min(y1, y2) - 11, y_base - lane_h * 0.46);
      }
      else {
        apex_y = Math.min(Math.min(y1, y2) - (14 + tier * 13), y_base - tier_heights[tier]);
      }
      apex_y = Math.max(y_top + 4, apex_y);
      var cy = (apex_y - 0.125 * (y1 + y2)) / 0.75;
      var col = is_unm ? '#94a3b8' : (is_alt ? (jxn.col || base_col) : base_col);

      var delta_txt;
      if (is_unm) {
        delta_txt = ' - Not in Top-3 \u0394 (unscored in TSV)';
      }
      else if (is_alt && jxn.delta !== undefined) {
        delta_txt = ' (\u0394 ' + (jxn.delta >= 0 ? '+' : '') + jxn.delta.toFixed(2) + ', from ' + jxn.ref.toFixed(2) + ' to ' + score_val.toFixed(2) + ')';
      }
      else {
        delta_txt = ' (WT ' + score_val.toFixed(2) + ')';
      }
      var tip = sai2_esc_html(jxn.desc + ': ' + data.chrom + ':' + jxn.d.toLocaleString() + ' \u2192 ' + jxn.a.toLocaleString() + delta_txt);
      var oid_attr = sai2_esc_html(jxn.oid || '');
      var path_d = 'M ' + px1.toFixed(2) + ',' + y1.toFixed(2) + ' C ' + px1.toFixed(2) + ',' + cy.toFixed(2) + ' ' + px2.toFixed(2) + ',' + cy.toFixed(2) + ' ' + px2.toFixed(2) + ',' + y2.toFixed(2);
      var grp_cls = is_ghost ? 'sai2-only-active sai2-interactive' : 'sai2-arc-grp sai2-interactive';
      var dash_attr = (is_unm || is_ghost) ? ' stroke-dasharray="4,3"' : '';
      var op_attr = is_unm ? ' stroke-opacity="0.55"' : '';
      var style_attr = is_ghost ? ' style="display:none;"' : '';

      svg_parts.push('<g class="' + grp_cls + '"' + style_attr + ' data-oids="' + oid_attr + '" data-tip="' + tip + '">');
      svg_parts.push('<path d="' + path_d + '" fill="none" stroke="transparent" stroke-width="10"/>');
      svg_parts.push('<path d="' + path_d + '" fill="none" stroke="' + col + '" stroke-width="' + sw_str + '"' + dash_attr + op_attr + '/>');
      svg_parts.push('</g>');
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:2951-2977 (download_spliceai2_svg)
  var clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', '0 0 ' + SAI2_VB_W + ' ' + SAI2_EXPORT_H);
  clone.setAttribute('width', String(SAI2_VB_W));
  clone.setAttribute('height', String(SAI2_EXPORT_H));
  clone.removeAttribute('style');
  clone.classList.remove('sai2-dragging');

  // prepend a crisp white background so standalone viewers do not render transparency as dark
  var bg_rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg_rect.setAttribute('x', '0');
  bg_rect.setAttribute('y', '0');
  bg_rect.setAttribute('width', String(SAI2_VB_W));
  bg_rect.setAttribute('height', String(SAI2_EXPORT_H));
  bg_rect.setAttribute('fill', '#ffffff');
  clone.insertBefore(bg_rect, clone.firstChild);

  // append subtle watermark only on exported SVG files
  var wm_text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  wm_text.setAttribute('x', '956');
  wm_text.setAttribute('y', '393');
  wm_text.setAttribute('text-anchor', 'end');
  wm_text.setAttribute('font-family', 'Arial,sans-serif');
  wm_text.setAttribute('font-size', '9.5');
  wm_text.setAttribute('fill', '#94a3b8');
  wm_text.textContent = 'MobiDetails - SpliceAI2 Visual';
  clone.appendChild(wm_text);
```

### 5.3 Endpoint Flask `POST /spliceai2_seq` (`MobiDetailsApp/ajax.py:3196-3248`)

Cet endpoint léger n'effectue aucune requête PostgreSQL et bénéficie automatiquement de la protection globale `csrf.init_app(app)` (toute requête `GET` renvoie HTTP `405`). Il valide strictement `chrom`, `start` et `end` par expressions régulières, plafonne la fenêtre demandée à `600 bp`, extrait la tranche 0-based `current_chrom[start_int - 1:clamped_end].upper()` depuis `hg38.2bit` via `twobitreader`, garantit la fermeture du descripteur dans le bloc `finally` et renvoie proprement un code HTTP `503` lorsque `hg38.2bit` est absent ou inaccessible.

```python
# MobiDetailsApp/ajax.py:3196-3248
@bp.route('/spliceai2_seq', methods=['POST'])
def spliceai2_seq():
    chrom_raw = request.form.get('chrom', '').strip()
    start_raw = request.form.get('start', '').strip()
    end_raw = request.form.get('end', '').strip()
    if not (
        re.match(r'^(?:[1-9]|1[0-9]|2[0-2]|X|Y|M)\Z', chrom_raw) and
        re.match(r'^[1-9]\d{0,9}\Z', start_raw) and
        re.match(r'^[1-9]\d{0,9}\Z', end_raw)
    ):
        return jsonify({'error': 'Invalid chromosome or coordinate parameters'}), 400
    start_int = int(start_raw)
    end_int = int(end_raw)
    if start_int < 1 or end_int < start_int:
        return jsonify({'error': 'Invalid coordinate range'}), 400
    if (end_int - start_int + 1) > 600:
        return jsonify({'error': 'Requested window exceeds 600 bp limit'}), 400
    two_bit_path = '{0}.2bit'.format(
        md_utilities.local_files['human_genome_hg38']['abs_path']
    )
    if not os.path.isfile(two_bit_path):
        return jsonify({'error': 'GRCh38 2bit reference genome unavailable'}), 503
    genome = None
    try:
        genome = twobitreader.TwoBitFile(two_bit_path)
        chr_key = 'chr{0}'.format(chrom_raw)
        if chr_key not in genome:
            return jsonify({'error': 'Chromosome not found in GRCh38 2bit'}), 404
        current_chrom = genome[chr_key]
        chrom_len = len(current_chrom)
        if start_int > chrom_len:
            return jsonify({'error': 'Start coordinate exceeds chromosome length'}), 400
        clamped_end = min(end_int, chrom_len)
        seq = current_chrom[start_int - 1:clamped_end].upper()
        if len(seq) != (clamped_end - start_int + 1):
            return jsonify({'error': 'Unexpected sequence length returned'}), 500
        return jsonify({
            'chrom': chrom_raw,
            'start': start_int,
            'end': clamped_end,
            'seq': seq
        })
    except Exception:
        return jsonify({'error': 'GRCh38 2bit reference genome unavailable'}), 503
    finally:
        if genome is not None:
            try:
                if hasattr(genome, 'close'):
                    genome.close()
                elif getattr(genome, '_file_handle', None) is not None:
                    genome._file_handle.close()
            except Exception:
                pass
```

### 5.4 Piste nucléotidique `A C G T` à la demande (`MobiDetailsApp/static/javascript/md_variant.js:2168-2328, 3637-4041`)

1. **Orientation exacte des brins et des indels** :
   * En vue non retournée (gène sur brin `+`, ou mode `True Genomic Scale`), la piste affiche l'étiquette `GRCh38 (+)` et les nucléotides bruts renvoyés par `hg38.2bit` ; sur un gène `-` en `True Genomic Scale`, un donneur canonique se lit donc `AC` et un accepteur `CT` de gauche à droite, à l'identique d'IGV ou d'UCSC.
   * En `Compressed View` sur un gène `-` (`x_of.flipped === true`), la piste affiche `5'->3' (-)`. L'axe X inverse l'ordre des positions (`g+1` à gauche de `g`) tandis que `sai2_complement_base` complémente chaque nucléotide : le dinucléotide donneur `AC` sur `+` (`g`=`A`, `g+1`=`C`) s'affiche alors **`GT`** de gauche à droite, et l'accepteur `CT` s'affiche **`AG`**.
   * **Indels** (`sai2_format_variant_alt` + `render_sai2_seq_track`) : la base d'ancrage VCF est retirée, la séquence est inversée-complémentée par `sai2_revcomp_seq` si la vue est retournée, un trait horizontal barre les bases délétées (`y=363`), et le curseur d'insertion est tracé à `x_of(pos + 0.5)` (ce qui le place automatiquement entre `pos` et `pos+1`, donc à gauche de la base d'ancrage lorsque le brin `-` est retourné).
2. **Seuil par segment `>= 7.5 px/bp` (`sai2_compute_seq_segments`, `3637-3680`)** : le moteur évalue la résolution `seg_px_per_bp = px_per_u * seg.slope` segment par segment. Seuls les segments suffisamment zoomés (`>= 7.5 px/bp`) affichent les lettres `A C G T` (palette IGV), tandis que les segments introniques compressés adjacents affichent une bande discrète `#f1f5f9` ponctuée de `···`.
3. **Cache déterministe 500 bp, anti-doublon, CSRF et dégradation gracieuse (`3745-3805`)** : les requêtes portent sur des blocs alignés `[c_idx*500 + 1, (c_idx+1)*500]` (toujours `< 600 bp`), avec un *debounce* de `90 ms` pendant le glisser et de `30 ms` au repos, verrou anti-doublon `seq_inflight`, protection `seq_epoch` contre les réponses tardives, en-tête `X-CSRFToken` par appel (sans modifier `$.ajaxSetup`), désactivation définitive sur HTTP `503` (`seq_unavailable = true`) et temporisation de `10 s` en cas d'erreur transitoire.
4. **Vérification stricte `REF` avant rendu (`sai2_required_ref_chunks` & `sai2_verify_ref_against_cache`, `2244-2275`)** : avant d'afficher la moindre lettre, le client contrôle que chaque base de `data.ref` (jusqu'à 500 bp, y compris à cheval sur une frontière de bloc `500/501`) concorde exactement avec la séquence issue de `hg38.2bit`. En cas de discordance (`mismatch` ou `invalid_ref`), la piste est totalement désactivée avec un message d'alerte explicite.

```js
// MobiDetailsApp/static/javascript/md_variant.js:2175-2207 (couleurs IGV, complément & revcomp) et 2294-2317 (indels)
var SAI2_BASE_COLORS = {
  A: '#009600',
  C: '#0000cc',
  G: '#d17105',
  T: '#cc0000',
  N: '#777777'
};

function sai2_complement_base(base_ch) {
  var u = String(base_ch || '').toUpperCase();
  if (u === 'A') {
    return 'T';
  }
  if (u === 'T') {
    return 'A';
  }
  if (u === 'C') {
    return 'G';
  }
  if (u === 'G') {
    return 'C';
  }
  return 'N';
}

function sai2_revcomp_seq(seq_str) {
  var s = String(seq_str || '');
  var out = [];
  for (var i = s.length - 1; i >= 0; i--) {
    out.push(sai2_complement_base(s.charAt(i)));
  }
  return out.join('');
}
...
  if (ref_u.length > 1 && alt_u.length === 1 && ref_u.charAt(0) === alt_u.charAt(0)) {
    var del_plus = ref_u.slice(1);
    var del_disp = is_flipped ? sai2_revcomp_seq(del_plus) : del_plus;
    var del_lbl = del_disp.length <= 4 ? ('del ' + del_disp) : ('del ' + del_disp.length + ' bp');
    return {
      kind: 'del',
      delStartOffset: 1,
      delEndOffset: ref_u.length - 1,
      delDisp: del_disp,
      label: del_lbl,
      color: '#c53030'
    };
  }
  if (ref_u.length === 1 && alt_u.length > 1 && ref_u.charAt(0) === alt_u.charAt(0)) {
    var ins_plus = alt_u.slice(1);
    var ins_disp = is_flipped ? sai2_revcomp_seq(ins_plus) : ins_plus;
    var ins_lbl = ins_disp.length <= 4 ? ('+' + ins_disp) : ('+' + ins_disp.length + ' bp');
    return {
      kind: 'ins',
      insDisp: ins_disp,
      label: ins_lbl,
      color: '#c53030'
    };
  }
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:2244-2275 (vérification stricte REF trans-chunk)
function sai2_required_ref_chunks(pos, ref_str) {
  var expected = String(ref_str || '').toUpperCase().replace(/\s+/g, '');
  if (!expected || typeof pos !== 'number' || isNaN(pos) || pos < 1) {
    return [];
  }
  var check_len = Math.min(expected.length, SAI2_SEQ_CHUNK_SIZE);
  var c_lo = sai2_chunk_index(pos);
  var c_hi = sai2_chunk_index(pos + check_len - 1);
  var out = [];
  for (var c = c_lo; c <= c_hi; c++) {
    out.push(c);
  }
  return out;
}

function sai2_verify_ref_against_cache(pos, ref_str, cache) {
  var expected = String(ref_str || '').toUpperCase().replace(/\s+/g, '');
  if (!expected || typeof pos !== 'number' || isNaN(pos) || pos < 1) {
    return 'invalid_ref';
  }
  var check_len = Math.min(expected.length, SAI2_SEQ_CHUNK_SIZE);
  for (var k = 0; k < check_len; k++) {
    var base = sai2_lookup_cached_base(pos + k, cache);
    if (base === undefined) {
      return 'pending';
    }
    if (base === null || base.toUpperCase() !== expected.charAt(k)) {
      return 'mismatch';
    }
  }
  return 'ok';
}
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3649-3679 (filtrage par segment >= 7.5 px/bp)
  var cm = state.coord_map;
  var u_min = cm.g_to_u(g_min);
  var u_max = cm.g_to_u(g_max);
  var px_per_u = SAI2_PLOT_W / Math.max(1e-6, u_max - u_min);
  var segs = cm.segs || [];
  for (var i = 0; i < segs.length; i++) {
    var seg = segs[i];
    if (seg.e < g_min || seg.s > g_max) {
      continue;
    }
    var vis_s = Math.max(g_min, seg.s);
    var vis_e = Math.min(g_max, seg.e);
    if (vis_e <= vis_s) {
      continue;
    }
    var seg_px_per_bp = px_per_u * seg.slope;
    if (seg_px_per_bp >= SAI2_SEQ_MIN_PX_PER_BP) {
      var g_lo = Math.max(1, Math.ceil(vis_s));
      var g_hi = Math.floor(vis_e);
      if (eligible.length && g_lo <= eligible[eligible.length - 1].e) {
        g_lo = eligible[eligible.length - 1].e + 1;
      }
      if (g_hi >= g_lo) {
        eligible.push({ s: g_lo, e: g_hi, pxPerBp: seg_px_per_bp });
      }
    }
    else {
      compressed.push({ s: vis_s, e: vis_e, pxPerBp: seg_px_per_bp });
    }
  }
  return { eligible: eligible, compressed: compressed, hasEligible: eligible.length > 0 };
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3745-3805 (fetch 500 bp, CSRF, seq_epoch, verrou 503)
      if (state.seq_cache[c_idx] || state.seq_inflight[c_idx]) {
        return;
      }
      state.seq_inflight[c_idx] = true;
      var bounds = sai2_chunk_bounds(c_idx);
      var req_epoch = state.seq_epoch;
      var req_headers = {};
      if (state.csrf_token) {
        req_headers['X-CSRFToken'] = state.csrf_token;
      }
      $.ajax({
        url: state.seq_url,
        type: 'POST',
        dataType: 'json',
        headers: req_headers,
        data: {
          chrom: state.seq_chrom,
          start: bounds.start,
          end: bounds.end
        }
      }).done(function(resp) {
        if (sai2_state !== state || state.seq_epoch !== req_epoch) {
          return;
        }
        if (resp && typeof resp.seq === 'string' && typeof resp.start === 'number' && typeof resp.end === 'number') {
          state.seq_cache[c_idx] = {
            start: resp.start,
            end: resp.end,
            seq: resp.seq.toUpperCase()
          };
          delete state.seq_failed_chunks[c_idx];
          if (state.seq_ref_verified === null) {
            var v_res = sai2_verify_ref_against_cache(state.data.pos, state.data.ref, state.seq_cache);
            if (v_res === 'ok') {
              state.seq_ref_verified = true;
            }
            else if (v_res === 'mismatch' || v_res === 'invalid_ref') {
              state.seq_ref_verified = false;
              state.seq_ref_error = v_res;
            }
          }
        }
        else {
          state.seq_failed_chunks[c_idx] = Date.now();
        }
      }).fail(function(xhr) {
        if (sai2_state !== state || state.seq_epoch !== req_epoch) {
          return;
        }
        if (xhr && xhr.status === 503) {
          state.seq_unavailable = true;
        }
        else {
          state.seq_failed_chunks[c_idx] = Date.now();
        }
      }).always(function() {
        delete state.seq_inflight[c_idx];
        if (sai2_state === state && state.seq_epoch === req_epoch) {
          schedule_sai2_render();
        }
      });
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3986-4024 (render_sai2_seq_track : complément & surcouches indels)
  for (var ei = 0; ei < eligible.length; ei++) {
    var eseg = eligible[ei];
    var fsize = eseg.pxPerBp < 9.0 ? '9.5' : '10.5';
    for (var g = eseg.s; g <= eseg.e; g++) {
      var raw_base = sai2_lookup_cached_base(g, state.seq_cache);
      if (raw_base === undefined) {
        var mc = sai2_chunk_index(g);
        if (vis_missing_chunks.indexOf(mc) === -1) {
          vis_missing_chunks.push(mc);
        }
        continue;
      }
      if (raw_base === null) {
        continue;
      }
      var disp_base = x_of.flipped ? sai2_complement_base(raw_base) : raw_base.toUpperCase();
      var base_col = sai2_base_color(disp_base);
      var bx = x_of(g);
      svg_parts.push('<text class="sai2-seq-base" x="' + bx.toFixed(1) + '" y="' + SAI2_SEQ_TEXT_Y + '" text-anchor="middle" font-family="\'SFMono-Regular\',Consolas,\'Liberation Mono\',Menlo,monospace" font-size="' + fsize + '" font-weight="700" fill="' + base_col + '">' + disp_base + '</text>');
      drawn_bases++;
    }
  }

  // draw deletion strikethrough, insertion caret, and oriented ALT indicator row (y=383, inside clipPath)
  if (var_info && var_overlay) {
    if (var_overlay.kind === 'del') {
      svg_parts.push('<line x1="' + (var_overlay.l + 1).toFixed(1) + '" y1="363" x2="' + (var_overlay.r - 1).toFixed(1) + '" y2="363" stroke="#c53030" stroke-width="1.2" class="sai2-seq-base"/>');
    }
    else if (var_overlay.kind === 'ins') {
      svg_parts.push('<g class="sai2-interactive" data-tip="' + var_tip + '">');
      svg_parts.push('<rect x="' + (var_overlay.ax - 4).toFixed(1) + '" y="' + SAI2_SEQ_Y_TOP + '" width="8" height="18" fill="transparent"/>');
      svg_parts.push('<line x1="' + var_overlay.ax.toFixed(1) + '" y1="354.5" x2="' + var_overlay.ax.toFixed(1) + '" y2="371.5" stroke="#c53030" stroke-width="1.6"/>');
      svg_parts.push('<line x1="' + (var_overlay.ax - 2.5).toFixed(1) + '" y1="354.5" x2="' + (var_overlay.ax + 2.5).toFixed(1) + '" y2="354.5" stroke="#c53030" stroke-width="1.4"/>');
      svg_parts.push('<line x1="' + (var_overlay.ax - 2.5).toFixed(1) + '" y1="371.5" x2="' + (var_overlay.ax + 2.5).toFixed(1) + '" y2="371.5" stroke="#c53030" stroke-width="1.4"/>');
      svg_parts.push('</g>');
    }
    var alt_x = Math.max(x_left + 22, Math.min(x_right - 22, var_overlay.ax));
    svg_parts.push('<g class="sai2-interactive" data-tip="' + var_tip + '"><text x="' + alt_x.toFixed(1) + '" y="' + SAI2_SEQ_ALT_Y + '" text-anchor="middle" font-family="\'SFMono-Regular\',Consolas,\'Liberation Mono\',Menlo,monospace" font-size="9.5" font-weight="700" fill="' + var_info.color + '">' + sai2_esc_html(var_info.label) + '</text></g>');
  }
```

### 5.5 Données précalculées requises sur le serveur (aucune nouvelle ressource à installer)

Toutes les ressources exploitées par l'implémentation courante figurent déjà dans l'arborescence standard `/data/MobiDetails/resources/` :
1. **SpliceAI2 TSV + index + BED** (`local_files['spliceai2_folder']` = `/static/resources/spliceai/v2/GRCh38/`) :
   * `snv/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`) et `snv/spliceai2_covered.bed.gz` (+ `.tbi`)
   * `indel/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`)
   * `protein_coding_genes.tsv` *(optionnel : dégradation gracieuse si absent)*
2. **Exons RefSeq** (`local_files['variant_validator']`) : `{GENE}.json`.
3. **Génome de référence GRCh38** (`local_files['human_genome_hg38'] + '.2bit'`) : `hg38.2bit` *(déjà requis par MobiDetails ; dégradation HTTP `503` propre si absent)*.

---

## 6. Suite de tests automatisés & vérifications (42/42)

Les **42 nouveaux tests dédiés à SpliceAI2** sont répartis sur trois suites autonomes exécutables sans base PostgreSQL ni montage de `/data/MobiDetails` (en plus des 11 cas tabix existants dans `tests/test_md_utilities.py` et des vérifications statiques ES5 / Python 3.6.8 AST) :

```bash
# 1. Vérification syntaxique ES5 & compilation / AST Python 3.6.8 strict
node --check MobiDetailsApp/static/javascript/md_variant.js tests/test_spliceai2_acgt_js.js
python3 -m py_compile MobiDetailsApp/md_utilities.py tests/test_md_utilities.py

# 2. Tests unitaires JS (piste A C G T, brins +/- GT/AG, indels revcomp, cache 500 bp, contrôle REF, export SVG, cadrage auto/Reset, oid fusionné) - 12/12
node tests/test_spliceai2_acgt_js.js

# 3. Tests unitaires Flask POST /spliceai2_seq (CSRF, validation, 0-based 2bit, 400/404/405/503) - 22/22
pytest --noconftest tests/test_spliceai2_seq.py -v

# 4. Tests unitaires Python SpliceAI2 (sur mddev avec le venv MobiDetails) - inclut les 11 tests tabix existants + 8 nouveaux tests purs
PYTHONPATH=. ./venv/bin/pytest tests/test_md_utilities.py -k "SpliceAI2 or spliceai2 or vv_json" -v
```

### Inventaire détaillé des 42 tests dédiés
1. **`tests/test_md_utilities.py` (8 tests Python)** :
   * `test_parse_spliceai2_record_minus_strand_and_skipping` (`L1681`) : valide le brin `-`, le saut de l'exon 2, un site cryptique 3'ss `+12 bp`, une perte canonique, le calcul de `altScale` restreint au seul exon sauté, l'association multi-`oids`, la représentation `unmeasured` sans faux score et l'exclusion des sentinelles `-0.0`.
   * `test_parse_spliceai2_record_pseudo_exon_and_guards` (`L1748`) : couvre l'appariement d'un pseudo-exon `+96 bp`, Guard 0 hors bornes, les gains intra-insertion (`ref == 0.0`), l'ajustement net de délétion VCF (`+4 - 1 = +3 bp`) et la garde de fenêtre `+/-32.7 kb`.
   * `test_parse_spliceai2_record_met_exon14_real_tsv` (`L1817`) : rejoue la ligne tabix réelle GRCh38 `NM_000245.4(MET):c.3028+1G>A` en vérifiant `altScale = 0.77`, `optLabel`, la phase explicite, l'affichage `from WT to MT` et la présence de `plotData.ref/alt`.
   * `test_parse_spliceai2_record_auto_region_enclosing_exons` (`L1870`) : valide le cadrage initial/`Reset` général sur deux cas de non-régression : un pseudo-exon de l'intron 1 de *MET* (`c.-15+3300A>G`, avec jonction amont `Ex1->PE` à `+0.09 < 0.10` et `PE->Ex2` à `+0.22`), ainsi que des variants introniques unilatéraux dans un intron géant de `60 kb` sur les brins `+` et `-` (`local_exons` contigu, `coreRegion`, `autoRegion` et jonction canonique de contexte inclus).
   * `test_spliceai2_antisense_genes_and_builder` (`L1952`) : teste les bornes 1-based fermées de `protein_coding_genes.tsv`, la normalisation `MT -> chrM`, le chevauchement d'indels, le retrait de version `ENSG`, le cache `mtime` et les scénarios `MUTYH`/`TOE1` (`otherIds` vs `ENSG` vs TSV manquant).
   * `test_get_gene_exons_from_vv_json_single_open` (`L2029`) : garantit qu'une seule ouverture (`open()`) de `{GENE}.json` suffit pour extraire `current_tx` et `alt_tx_map`, tout en vérifiant la rétro-compatibilité de `get_exons_from_vv_json`.
   * `test_find_spliceai2_alt_transcripts_anti_noise_and_clinical_cases` (`L2137`) : prouve l'absence de faux positifs sur dérive UTR ou exon distant (`MET:c.3028+1G>A`), puis valide les critères `(a)` et `(b1)`-`(b4)` (*MET* Exon 10, *USH2A*) ainsi que le classement prioritaire MANE.
   * `test_parse_spliceai2_record_rules_p0_p1_audit` (`L2463`) : suite d'audit à 6 cas couvrant l'ensemble des correctifs P0/P1 : (1) `MET:c.-14-17T>A` avec écho non RefSeq placé au rang 0 (vérifiant l'indépendance à l'ordre du pré-scan et la suppression par les 4 verrous des échos `JG`/`JL`, la boîte dédupliquée `oid == 'o1,o2'` sans clé `oids` exposée, et la conservation intégrale dans `full6`), (2) contre-exemple intron géant `> 32.7 kb` où `-3254->+1` reste en `outcomes`, (3) `MET:c.-15+3300A>G` avec double `match_1d_site` (`DG, -4; AG +0.18, -101`) et jonction semi-ancrée liée au pseudo-exon `Novel 3'ss from Cryptic exon (-4->+19872):`, (4) intron court (`100 bp`) validant `in_bounds` dans la boucle, troncature intra-exonique `> 300 bp` (`-1251 bp`), exitron `-301 bp` (`Internal exon deletion`) et insertion sur la borne `seg_lo`, (5) perte non canonique `>= 0.25` (`Exon 1->Exon 3`) émettant `refJxns` + `lostGhost` et liant `sites1D`, et (6) `find_spliceai2_alt_transcripts` distinguant les `JL` négatives (`Loss of ...`) et exploitant les gains 1D `>= 0.25` hors intra-insertion.
2. **`tests/test_spliceai2_seq.py` (22 tests pytest autonomes)** :
   * `test_get_method_rejected_405` (1) : vérifie que la méthode `GET` est rejetée en HTTP `405`.
   * `test_csrf_protection_enforced` (1) : confirme l'absence de `@csrf.exempt` et le rejet en HTTP `400` sans jeton CSRF.
   * `test_invalid_params_return_400` (17 cas paramétrés `payload0..payload16`) : rejette les chromosomes invalides (`chr1`, `MT`, `23`, injections), les coordonnées `start`/`end` nulles, négatives, inversées ou non numériques, ainsi que toute fenêtre `> 600 bp`.
   * `test_exact_zero_based_slice_and_clamping` (1) : valide la tranche 0-based exacte `start-1:end`, le bornage en fin de chromosome et la mise en majuscules.
   * `test_file_handle_fallback_closed_and_error_degradation` (1) : vérifie la fermeture du descripteur `_file_handle`, le retour HTTP `404` sur chromosome inconnu et HTTP `503` si le fichier `.2bit` est absent ou illisible.
   * `test_parse_spliceai2_record_exposes_ref_alt_in_plot_data` (1) : vérifie l'exposition et la mise en majuscules de `plotData['ref']` et `plotData['alt']`.
3. **`tests/test_spliceai2_acgt_js.js` (12 tests Node.js + assertion statique ES5 strict)** :
   * `IGV colors, complement, and revcomp helpers`
   * `Plus-strand Compressed View renders GT donor, AG acceptor, GRCh38 (+)`
   * `Minus-strand Compressed View (flipped) renders GT donor & AG acceptor`
   * `Minus-strand True Genomic Scale renders uncomplemented GRCh38 (+) AC & CT`
   * `Per-segment >= 7.5 px/bp gating renders only uncomp bases and muted compressed band`
   * `zoom_spliceai2_base keeps ±45 bp 100% uncomp for deep intronic SNV & 30 bp deletion`
   * `REF verification across 500 bp boundary, mismatch total block, and invalid_ref guard`
   * `Oriented ALT formatting & rendering for flipped deletion, insertion, and complex indel`
   * `Chunk cache dedup, out-of-order responses, CSRF header, transient fail, and 503 latch`
   * `download_spliceai2_svg exports 980x400 with watermark at y=393`
   * `init_spliceai2_visual & reset_spliceai2_zoom frame Exon 1..2 in both scales with clean Arial 9.5px variant label` (`L683-762`)
   * `resolve_corner_anchor snaps both o1 and o2 arcs to comma-joined ext.oid` (`L764-817`) : vérifie qu'une boîte d'extension fusionnée (`oid: 'o1,o2'`) ancre exactement les deux arcs `o1` et `o2` sur son coin supérieur (`y = 113.00`) tandis qu'une boîte voisine `o3` reste ancrée séparément (`y = 95.00`).

---

## 7. Modifications spécifiques à `mddev` (À NE PAS POUSSER en production)

Deux commits présents sur la branche `hakim/spliceai2-visual` contournent uniquement des problèmes de permissions Unix locaux sur le serveur de développement `mddev` (fichiers détenus par `mobidetails:mobidetails` en `chmod 700` illisibles par l'utilisateur `hakim`) :

| Commit SHA | Fichier & fonction | Changement `mddev`-only | Raison locale sur `mddev` |
|---|---|---|---|
| **`0cd3b58`** | `MobiDetailsApp/md_utilities.py` -> `check_position_in_bed` (`L6426-6428`) | `except FileNotFoundError:` -> `except (FileNotFoundError, PermissionError):` | `/data/MobiDetails/resources/exons_enhancers/hg38_EE.bed` est en `-rwx------` (`mobidetails`), faisant planter la page variant sous l'utilisateur `hakim`. |
| **`28ad8ee`** | `MobiDetailsApp/md_utilities.py` -> `get_value_from_tabix_file` (`L800-803`) | `tb = tabix.open(tabix_file)` entouré d'un `try / except tabix.TabixError:` global | L'index `AlphaGenome` est inaccessible sur `mddev`, faisant lever `tabix.TabixError` avant d'atteindre le bloc SpliceAI2. |

**Extraits exacts des 2 hunks à exclure avant la PR production :**

```python
# MobiDetailsApp/md_utilities.py:800-803 (commit 28ad8ee - mddev-only)
    try:
        tb = tabix.open(tabix_file)
    except tabix.TabixError:
        return 'Match failed in {}'.format(text)
```

```python
# MobiDetailsApp/md_utilities.py:6426-6428 (commit 0cd3b58 - mddev-only)
    except (FileNotFoundError, PermissionError):
        print("Fichier {0} inaccessible.".format(bed_file_path))
        return False
```

> **Action requise avant toute PR vers `vidboda/MobiDetails` (`master`)** :
> Reconstruire une branche propre à partir de `origin/master` (`d38ec39`) **sans** ces 2 hunks (ou les réverter explicitement), puis organiser la PR en **3 commits atomiques** lisibles pour la relecture :
> 1. **Commit 1 (Backend SpliceAI2 core + alertes)** : `md_resources.yaml`, `md_utilities.py` (hors `0cd3b58`/`28ad8ee`), `api.py`, `tests/test_md_utilities.py`.
> 2. **Commit 2 (Frontend tableaux, alertes & Sashimi SVG)** : `variant.html`, `base.html`, `md.css`, `md_variant.js` (hors piste ACGT).
> 3. **Commit 3 (Piste nucléotidique `A C G T` Option B)** : `ajax.py`, ajout `ref`/`alt` dans `plotData`, section `A C G T` de `md_variant.js` / `variant.html` / `md.css`, `tests/test_spliceai2_seq.py`, `tests/test_spliceai2_acgt_js.js`.

---

## 8. Feuille de route (Roadmap) : Serveur d'inférence SpliceAI2 à la volée (ensemble des 2 modèles Hugging Face) pour les indels absents

### 8.1 Limite actuelle du dataset précalculé pour les indels rares
Comme indiqué dans la section *Data and code availability* du preprint SpliceAI2 (p. 48), les fichiers TSV distribués (`illumina-ai/SpliceAI2-data`) couvrent l'ensemble exhaustif des **~4 milliards de SNV possibles** dans les gènes codants (avec contrôle de couverture par `snv/spliceai2_covered.bed.gz`), mais **seulement ~150 millions d'indels observés dans les populations humaines**, stockés après filtrage des prédictions nulles dans `indel/chr{chr}.filtered.tsv.bgz`.

En génétique médicale, de nombreux indels pathogènes ou candidats sont des **variants privés ou familiaux** absents des cohortes de référence. Aujourd'hui, ces indels renvoient légitimement `'Indel not present in SpliceAI2 precomputed non-zero dataset'` (`MobiDetailsApp/api.py:1788-1790`) afin d'éviter un faux négatif à `0.0`, mais privent l'utilisateur d'une prédiction SpliceAI2 et du diagramme Sashimi associé.

### 8.2 Pipeline d'inférence officiel de l'ensemble à 2 modèles (`illumina-ai/SpliceAI2`)

Les poids pré-entraînés officiels sont publiés sur Hugging Face (`illumina-ai/SpliceAI2`, accès restreint *gated* sous licence non commerciale) accompagnés du code PyTorch d'inférence `github.com/Illumina/SpliceAI2` (déjà validé sur Google Colab par Hakim). D'après les sections *SpliceAI2 model* et *Variant effect prediction* (Methods p. 20-26 et Extended Data Fig. 1 p. 50), l'inférence exacte d'un variant repose sur l'**ensemble de deux modèles entraînés indépendamment** (`spliceai2_multispecies_13M_01` et `spliceai2_multispecies_13M_02`, ~13 millions de paramètres et 20 blocs MetaFormer chacun) selon cinq étapes :

1. **Construction des séquences sens REF et ALT de `196 608 bp` (`14 x 196 608`)** : on extrait sur GRCh38 deux fenêtres de `196 608 bp` centrées sur la position du variant pour les allèles REF et ALT, orientées sur le **brin sens** du gène (complément inverse si le gène est sur le brin `-`). Chaque séquence est encodée en une matrice `14 x 196 608` comprenant 4 canaux nucléotidiques *one-hot* (`A, C, G, T`) et 10 canaux *one-hot* sélectionnant l'espèce `Human`.
2. **Prédiction 1D moyennée sur la fenêtre centrale `65 536 bp` (`+/-32 768 bp`)** : les deux modèles (`_01` et `_02`) évaluent REF et ALT, recadrent les sorties des 20 blocs MetaFormer sur les **65 536 positions centrales**, moyennent entre blocs puis appliquent une sigmoïde. Les probabilités 1D donneur et accepteur (`2 x 65 536` pour REF et `2 x 65 536` pour ALT) sont moyennées entre les deux modèles.
3. **Sélection d'un jeu partagé unique des 1 024 sites candidats** : évaluer séparément REF et ALT sur chaque modèle produirait des ensembles de 1 024 sites incompatibles lorsqu'un variant crée ou détruit un site fort. L'ensemble sélectionne donc un **jeu partagé unique des 1 024 positions** présentant la plus grande probabilité 1D (maximum pris sur donneur/accepteur et sur les deux allèles REF/ALT moyennés). Dans le cas des indels, les positions ALT sont réalignées sur le référentiel de coordonnées de référence (ce qui replie les bases internes d'une insertion sur `dist == len(ref) - 1` dans `SpliceAI2/model.py`, déjà pris en compte par `is_intra_insertion` côté MobiDetails).
4. **Calcul et moyennage des matrices 2D `1 024 x 1 024`** : chaque modèle calcule les probabilités d'usage de jonctions par paires (`1 024 x 1 024`, triangle supérieur strict) sur ce jeu partagé pour REF et ALT, puis les deux matrices sont moyennées entre `_01` et `_02`.
5. **Extraction des Top-3 et formatage en enregistrement TSV de 84 colonnes** : les deltas (`ALT - REF`) sont calculés élément par élément pour extraire les 3 plus forts effets par catégorie (`DG`, `DL`, `AG`, `AL`, `JG`, `JL` ; le preprint retient jusqu'au Top-10 en interne et publie le Top-3 dans le TSV) ainsi que le score résumé `summary_score = max(DG, DL, AG, AL)` (Methods p. 26 : les jonctions 2D sont exclues du score résumé mais conservées pour l'analyse et la visualisation). La sortie est directement sérialisée au format strict des **84 colonnes** décrites en Section 2.1.

### 8.3 Architecture cible recommandée pour MobiDetails

L'objectif architectural est d'ajouter l'inférence à la volée **sans introduire aucune dépendance PyTorch dans l'application Flask Python 3.6.8** et **sans dupliquer une seule ligne de `parse_spliceai2_record()` ni du moteur SVG** :

```
  Navigateur (variant.html)                  Flask MobiDetails (Py 3.6.8)                Microservice GPU isolé (Py >= 3.10)
  -------------------------                  ----------------------------                -----------------------------------
  Indel absent du TSV                        1. Vérif cache local (PostgreSQL/disk)
  [Bouton "Run SpliceAI2 on-the-fly"]  --->  2. Si absent : POST /predict           --->  2 modèles en VRAM (_01 + _02)
         (AJAX + X-CSRFToken)                   (chrom, pos, ref, alt, strand)            + GRCh38 FASTA / .2bit local
                                                                                                |
                                             3. Reçoit ligne TSV 84 cols            <-----------+
  Rendu immédiat tableaux + SVG        <---  4. Cache + parse_spliceai2_record()
  (#spliceai2_outcomes_table, #sai2_svg)        + find_spliceai2_alt_transcripts()
```

* **Microservice GPU isolé** : un service HTTP dédié (ex. FastAPI/Uvicorn dans un conteneur GPU séparé sous Python `>= 3.10` et PyTorch) conserve en permanence les deux modèles `13M_01` et `13M_02` en VRAM (empreinte mémoire très modérée pour `2 x 13M` paramètres) avec accès local au génome GRCh38. Son endpoint interne `POST /predict` accepte `(chrom, pos, ref, alt, strand)` et renvoie l'enregistrement standard à **84 colonnes**.
* **Cache local persistant** : MobiDetails stocke chaque ligne 84 colonnes calculée dans un cache dédié (table PostgreSQL ou fichier tabix/JSON local indexé par `(chrom, pos, ref, alt, strand, model_version)`) afin qu'un même indel rare ne soit jamais recalculé deux fois.
* **Déclenchement AJAX à la demande et zéro duplication** : sur le modèle ergonomique déjà utilisé dans `variant.html` pour *Run SpliceAI 500* ou *SpliceAI-visual (full transcript)*, lorsqu'un indel affiche `'Indel not present in SpliceAI2 precomputed non-zero dataset'`, un bouton protégé par CSRF sollicite une nouvelle route `ajax.py`. Dès réception des 84 colonnes, le backend réutilise tel quel `md_utilities.parse_spliceai2_record()`, `find_spliceai2_alt_transcripts()` et le payload `plotData` alimentant `md_variant.js`.

### 8.4 Points d'attention opérationnels
* **Licence non commerciale Illumina** : l'accès au dépôt Hugging Face `illumina-ai/SpliceAI2` est *gated* et soumis aux termes de licence non commerciale d'Illumina. Il conviendra de vérifier la conformité de ce cadre d'utilisation pour l'hébergement académique de MobiDetails (CHU de Montpellier) et de conserver le jeton Hugging Face exclusivement dans l'environnement sécurisé du serveur d'inférence lors du build/déploiement des poids.
* **Précision numérique (`bfloat16` vs `fp16` / `torch.compile`) et sensibilité des égalités `topk`** : SpliceAI2 a été entraîné en précision mixte `bfloat16` sur GPU NVIDIA H100 (Methods p. 24). L'exécution en `fp16` ou avec `torch.compile` peut introduire de légères différences d'arrondi flottant (`~1e-3` à `1e-4`), susceptibles d'inverser l'ordre de sélection aux frontières du `topk` des 1 024 sites candidats ou au rang 3. Il est recommandé d'exécuter l'inférence en `bfloat16` natif sur GPU Ampere/Hopper (ou en `fp32` sur matériel antérieur) et d'enregistrer la version du modèle et de la précision utilisée dans le cache.
* **Gestion de la file d'attente, concurrence et timeouts** : une inférence complète sur les deux modèles pour REF et ALT (`4 x 196 608 bp`) prend typiquement de l'ordre d'une fraction de seconde à quelques secondes sur GPU (et beaucoup plus sur CPU). Le microservice devra donc s'appuyer sur une file bornée de requêtes (worker GPU asynchrone avec déduplication des requêtes simultanées sur un même variant) et des timeouts HTTP explicites côté Flask, avec retour propre (`503` / message d'attente) pour ne jamais saturer les workers Web de MobiDetails.
