# SpliceAI2 & `SpliceAI2-visual` - Documentation technique complète pour relecture (David Baux)

> **Branche de développement (fork)** : `hakim-bouazzaoui/MobiDetails` -> `spliceai2-visual` (basée sur `vidboda/MobiDetails@master`, commit `d38ec39`).
> **Document compagnon** : cette référence Markdown complète la présentation HTML interactive `doc/spliceai2_presentation_david.html` avec la carte intégrale des 84 colonnes du TSV, un exemple réel décodé, et les extraits de code **verbatim** (chemins et numéros de lignes exacts sur `HEAD`).
> **Ne pas fusionner directement sur `vidboda/MobiDetails`** : cette branche contient **2 commits de contournement spécifiques à la VM `mddev`** (`0cd3b58` et `28ad8ee`, détaillés en [Section 7](#7-modifications-spécifiques-à-mddev-à-ne-pas-pousser-en-production)) qui doivent être exclus lors de la création de la branche PR propre.

---

## Table des matières
1. [Vue d'ensemble, invariants et inventaire des fichiers](#1-vue-densemble-invariants-et-inventaire-des-fichiers)
2. [Carte des 84 colonnes du TSV SpliceAI2 et exemple réel décodé](#2-carte-des-84-colonnes-du-tsv-spliceai2-et-exemple-réel-décodé)
3. [Architecture Backend - Pipeline pas à pas (extraits verbatim)](#3-architecture-backend---pipeline-pas-à-pas-extraits-verbatim)
4. [Choix d'affichage, factualité SVG et sécurité des templates](#4-choix-daffichage-factualité-svg-et-sécurité-des-templates)
5. [Moteur Frontend Sashimi SVG, piste `A C G T` et ressources serveur](#5-moteur-frontend-sashimi-svg-piste-a-c-g-t-et-ressources-serveur)
6. [Suite de tests automatisés & vérifications (38/38)](#6-suite-de-tests-automatisés--vérifications-3838)
7. [Modifications spécifiques à `mddev` (À NE PAS POUSSER en production)](#7-modifications-spécifiques-à-mddev-à-ne-pas-pousser-en-production)

---

## 1. Vue d'ensemble, invariants et inventaire des fichiers

### 1.1 Objectifs couverts
1. **Lecture tabix strand-aware du TSV précalculé SpliceAI2 (84 colonnes, GRCh38, SNV et indel)** + détection d'un éventuel impact sur un gène chevauchant du **brin antisens** (`score >= 0.25`).
2. **Interprétation géométrique 100 % factuelle des prédictions 2D (`JG`/`JL`) et 1D (`DG`/`DL`/`AG`/`AL`)** par projection stricte sur les bornes d'exons RefSeq du transcrit affiché (`VariantValidator/genes/{GENE}.json`), sans inventer aucune donnée absente du TSV.
3. **Tableau synthétique `#spliceai2_outcomes_table`** (toujours affiché en cas d'impact prédit, exporté dans le PDF MobiDetails) + **tableau complet Top-3 `#spliceai2_full_table`** dans un panneau dépliable dédié (`Toggle full SpliceAI2 results`).
4. **Alertes cliniques anti-bruit** :
   * **Brin antisens (`#spliceai2_antisense_alert`)** : lien direct vers la fiche MobiDetails si déjà annotée (`otherIds` + `c.strand`), sinon identifiant(s) `ENSG...` chevauchants lus localement dans `protein_coding_genes.tsv` (lien Ensembl) + pseudo-VCF GRCh38 copiable.
   * **Autres transcrits `NM_` du même gène (`#spliceai2_alt_tx_alert`, `|Δ| >= 0.25`)** : déclenché uniquement si un autre `NM_` supporté par MobiDetails explique un site/jonction non annoté sur le `NM` affiché ou possède une géométrie d'exon `(c3, c5)` distincte au site affecté.
5. **Visualiseur interactif `SpliceAI2-visual` (SVG natif, zéro dépendance JS)** :
   * Pistes `Mutant (ALT)`, `Wild-Type (REF)`, `1D Sites (ALT)` (échelle stricte `0.0-1.0` uniquement sur les scores réels du TSV), modèle génique RefSeq, et **piste nucléotidique `A C G T` à la demande (Option B via `POST /spliceai2_seq` sur `hg38.2bit`)**.
   * Navigation fluide 1:1 (espace compressé global monotone `u(g) <-> g(u)`, `<clipPath>`, zoom `+/-`, `±45 bp`, `Reset`, `All exons`, `Ctrl+molette`, export **SVG** autonome `980 x 400` fond blanc avec filigrane `MobiDetails - SpliceAI2 Visual`).

### 1.2 Contrats préservés (zéro régression)
* **Zéro nouvelle dépendance** Python (`requirements.txt` inchangé : réutilise `tabix`, `twobitreader`, `Flask-WTF`, `PyYAML`, `psycopg2`) ni JavaScript (ES5 strict sans `let`/`const`/`=>`/backticks, W3.CSS natif, DataTables 1.11.5 existant).
* **Compatibilité Python 3.6.8 stricte** (vérifiée via `ast.parse(..., feature_version=(3, 6))` sur tous les `.py` : aucun opérateur `:=`, aucune annotation PEP 604/585, formatage `.format()`).
* **Contrat JSON `external_data` inchangé** : seule la clé historique `external_data['splicingPredictions']['spliceai2Summary']` existe dans `external_data` ; toutes les nouvelles structures vivent dans `internal_data['splicingPredictions']` (`spliceai2SummaryColor`, `spliceai2Top1D`, `spliceai2Visual`, `spliceai2Antisense`, `spliceai2AltTranscripts`).
* **Routes de création et `SpliceAI-visual` historique intacts** : zéro modification sur `api_variant_g_create`, `api_create_vcf_str`, le bedGraph SpliceAI v1.3, IGV.js ou AbSplice.
* **Style et sécurité** : nouveaux panneaux d'alerte W3.CSS auto-échappés par Jinja2 (sans passer par la macro `danger()` qui utilise `{% autoescape false %}`), validation regex stricte et protection CSRF native sur `POST /spliceai2_seq`.

### 1.3 Inventaire complet des fichiers modifiés / ajoutés (vs `origin/master`)

| Fichier | Type | Rôle | Diff exact (`--numstat`) |
|---|---|---|---|
| `MobiDetailsApp/sql/md_resources.yaml` | Modifié | Ajout de `urls.ensembl_g` pour les liens Ensembl Gene de l'alerte antisens | `+1 / -0` |
| `MobiDetailsApp/md_utilities.py` | Modifié | Tabix SpliceAI2 strand-aware, cache `protein_coding_genes.tsv`, lecture 1-open `{GENE}.json`, parseur 84 colonnes + règles d'épissage, détecteur anti-bruit autres `NM_` *(+ 2 correctifs `mddev`-only à retirer avant prod)* | `+1628 / -6` |
| `MobiDetailsApp/api.py` | Modifié | Clés `internal_data`, `c.strand` dans `otherIds`, garde `mapped_canonical`, `canonical`/`variant_creation` dans `result_all_genes`, bloc `# SpliceAI2` dans `variant()` | `+111 / -31` |
| `MobiDetailsApp/ajax.py` | Modifié | Nouvel endpoint `POST /spliceai2_seq` (tranches GRCh38 `<= 600 bp` depuis `hg38.2bit` via `twobitreader`) | `+60 / -1` |
| `MobiDetailsApp/templates/md/variant.html` | Modifié | Alertes antisens & autres `NM_`, ligne `#splicing_table`, tableaux `#spliceai2_outcomes_table` et `#spliceai2_full_table`, barre d'outils et conteneur SVG `#sai2_visual_block` | `+191 / -18` |
| `MobiDetailsApp/templates/base.html` | Modifié | Cache-busting `?20261211` sur `md.css` | `+1 / -1` |
| `MobiDetailsApp/static/javascript/md_variant.js` | Modifié | Export PDF `#spliceai2_outcomes_table`, moteur Sashimi SVG complet (carte globale `u(g)`, `<clipPath>`, zoom/pan 1:1, export SVG, piste `A C G T` + cache 500 bp) | `+1910 / -8` |
| `MobiDetailsApp/static/styles/md.css` | Modifié | Styles W3.CSS-compatibles pour `#sai2_toolbar`, `#sai2_plot_wrap`, `#sai2_hover_tip`, `.sai2-dragging`, `#spliceai2_outcomes_table`, `.sai2-seq-base` | `+143 / -0` |
| `tests/test_md_utilities.py` | Modifié | 6 tests unitaires purs SpliceAI2 (brin `-`, pseudo-exon, *MET* Exon 14 réel, antisens `MUTYH`/`TOE1`, 1-open VV JSON, autres `NM_` anti-bruit) | `+716 / -0` |
| `tests/test_spliceai2_seq.py` | **Nouveau** | 22 tests unitaires isolés pour `POST /spliceai2_seq` (validation, CSRF, 0-based `twobitreader`, 400/404/405/503, `plotData.ref/alt`) | `+445 / -0` |
| `tests/test_spliceai2_acgt_js.js` | **Nouveau** | 10 tests Node.js (`vm.runInNewContext`) pour la piste `A C G T` (`+`/`-` `GT`/`AG`, `True Genomic Scale`, couleurs IGV, indels `revcomp`, contrôle `REF`, cache 500 bp, export SVG) | `+671 / -0` |

---

## 2. Carte des 84 colonnes du TSV SpliceAI2 et exemple réel décodé

### 2.1 Schéma exact des 84 colonnes (index 0-based `0..83`)

Chaque ligne des fichiers `snv/chr{chr}.filtered.tsv.bgz` et `indel/chr{chr}.filtered.tsv.bgz` comporte exactement **84 colonnes** séparées par tabulation :
* **5 colonnes de métadonnées (`0..4`)**
* **4 blocs 1D de 12 colonnes (`5..52`)** : pour chaque catégorie (`DG`, `DL`, `AG`, `AL`), 3 rangs Top-3 classés par `delta` décroissant (`base+0..2` = delta, `base+3..5` = score WT/REF, `base+6..8` = score MT/ALT, `base+9..11` = distance génomique signée).
* **2 blocs 2D de 15 colonnes (`53..82`)** : pour chaque catégorie (`JG`, `JL`), 3 rangs Top-3 (`base+0..2` = delta, `base+3..5` = REF, `base+6..8` = ALT, `base+9..11` = distance donneur, `base+12..14` = distance accepteur).
* **1 colonne de synthèse (`83`)** : score résumé (`external_tools['SpliceAI2']['summary_score_col'] = 83` dans `MobiDetailsApp/sql/md_resources.yaml:1010-1016`).

| Index 0-based | Bloc | Champs (rang 1, 2, 3) | Signe / Type | Interprétation dans MobiDetails |
|---|---|---|---|---|
| `0` | Métadonnées | `chrom` | str (`chr7`) | Chromosome GRCh38 |
| `1` | Métadonnées | `pos` | int 1-based | Position VCF GRCh38 (`record[1] == str(var['pos'])`) |
| `2` | Métadonnées | `ref` | str | Allèle REF GRCh38 |
| `3` | Métadonnées | `alt` | str | Allèle ALT GRCh38 |
| `4` | Métadonnées | `strand` | `+` ou `-` | Brin du transcrit ; filtré dans `get_value_from_tabix_file` |
| `5..7` | **DG** (base `5`) | `DG_delta_1, DG_delta_2, DG_delta_3` | `+1` / `don` | Delta Donor Gain (`> 0.0` actif ; `-0.0` = slot vide) |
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
| `83` | **Summary** | `summary_score` | float `[0, 1]` | Score résumé (`thresholds`: `0.1 / 0.25 / 0.5`) |

**Seuils et code couleur (`MobiDetailsApp/sql/md_resources.yaml:1081-1083` et `MobiDetailsApp/md_utilities.py:1213-1225`)** :
* `spliceai2_min = 0.1`, `spliceai2_mid = 0.25`, `spliceai2_max = 0.5`.
* `get_splice_predictor_color('spliceai2', val)` applique des inégalités strictes : `> 0.5` -> rouge (`#FF0000`), `> 0.25` -> orange (`#FF6020`), `> 0.1` -> jaune (`#FFA020`), sinon vert (`#00A020`).

### 2.2 Exemple réel décodé : `NM_000245.4(MET):c.3028+1G>A`

Cas issu directement d'une vraie ligne tabix GRCh38 (reproduit dans `tests/test_md_utilities.py:1817-1867`) :
* **Variant** : `chr7:116771990 G>A`, brin `+`, `summary = 0.9` (col 83).
* **Exons RefSeq locaux (`NM_000245.4`)** :
  * **Exon 13** : `116771500..116771654` -> ancre donneur STAR `c5 = 116771655` (`-335 bp` du variant).
  * **Exon 14** : `116771849..116771989` (141 bp) -> `c3 = 116771848` (`-142 bp`), `c5 = 116771990` (`+0 bp`, exactement la base mutée).
  * **Exon 15** : `116774881..116775111` -> ancre accepteur STAR `c3 = 116774880` (`+2890 bp`).

**Valeurs brutes des 84 colonnes TSV :**
* `0..4` (Meta) : `['chr7', '116771990', 'G', 'A', '+']`
* `5..16` (DG) : `['0.4', '0.25', '0.04', '0.08', '0.02', '0.01', '0.48', '0.27', '0.05', '-79', '129', '-64']`
* `17..28` (DL) : `['0.9', '0.02', '0.01', '0.9', '0.89', '0.88', '0.0', '0.87', '0.87', '0', '-335', '3122']`
* `29..40` (AG) : `['0.01', '0.01', '0.0', '0.05', '0.05', '0.01', '0.07', '0.05', '0.01', '1128', '4626', '108']` *(rang 3 filtré car `delta = 0.0`)*
* `41..52` (AL) : `['0.12', '0.02', '0.01', '0.87', '0.89', '0.87', '0.74', '0.86', '0.86', '-142', '2890', '5398']`
* `53..67` (JG) : `['0.56', '0.42', '0.27', '0.08', '0.07', '0.02', '0.64', '0.48', '0.28', '-335', '-79', '129', '2890', '2890', '2890']`
* `68..82` (JL) : `['0.87', '0.2', '0.07', '0.87', '0.87', '0.07', '0.0', '0.67', '0.0', '0', '-335', '0', '2890', '-142', '5398']`
* `83` (Summary) : `'0.9'`

**Outcomes produits par `parse_spliceai2_record` :**

| ID | Signal TSV | Coordonnées `gPos = pos + dist` | Outcome (`feat`) | 2D Delta (`jSub`) | 1D couplé (`sDelta`, `sSub`) | Conséquence et cadre de lecture |
|---|---|---|---|---|---|---|
| `o1` | `JG[1]` | `116771655` (Ex13 `c5`) -> `116774880` (Ex15 `c3`) | `Exon 14 skipping:` | `+0.56` (`from 0.08 to 0.64`) | `-` | `-141 bp deletion of Exon 14` (**`multiple of 3 bp, frame-preserving length`**) |
| `o2` | `JG[2]` + `DG[1]` | `116771911` (Ex14 `-79`) -> `116774880` (Ex15 `c3`) | `Cryptic 5'ss (Exon 14, -79 bp):` | `+0.42` (`from 0.07 to 0.48`) | `+0.40` (`DG, -79`) | `-79 bp exon truncation at Exon 14 5'ss` (**`not a multiple of 3 bp, frameshift if coding`**) |
| `o3` | `JG[3]` + `DG[2]` | `116772119` (Ex14 `+129`) -> `116774880` (Ex15 `c3`) | `Cryptic 5'ss (Exon 14, +129 bp):` | `+0.27` (`from 0.02 to 0.28`) | `+0.25` (`DG, +129`) | `+129 bp exon extension at Exon 14 5'ss` (**`multiple of 3 bp, frame-preserving length; check PTC`**) |
| `l1` | `JL[1]` + `DL[1]` | `116771990` (Ex14 `c5`) -> `116774880` (Ex15 `c3`) | `Canonical loss (Exon 14->Exon 15):` | `-0.87` (`from 0.87 to 0.00`) | `-0.90` (`DL, +0`) | Perte complète (`alt < 0.02` -> arc fantôme `lostGhost: True` dans `altJxns`) |
| `l2` | `JL[2]` + `AL[1]` | `116771655` (Ex13 `c5`) -> `116771848` (Ex14 `c3`) | `Canonical loss (Exon 13->Exon 14):` | `-0.20` (`from 0.87 to 0.67`) | `-0.12` (`AL, -142`) | Donne à Exon 14 son ratio factuel `altScale = round(0.67 / 0.87, 3) = 0.77` ; Exons 13 et 15 restent à `1.0` |

* `top1DTag` (affiché dans `#splicing_table`) : `'DL, +0'`.
* `optLabel` (affiché dans `Display:`) : ex. `Exon 14 skipping (-141 bp, in-frame)`.

---

## 3. Architecture Backend - Pipeline pas à pas (extraits verbatim)

### 3.1 Lecture tabix, SNV vs Indel, fallback BED, brin et capture antisens

Dans `MobiDetailsApp/api.py` (bloc `# SpliceAI2`, lignes `1679-1792`), on distingue `snv` (`dna_type == 'substitution'`) et `indel`, on passe une copie `dict(variant_features)` enrichie de `strand` afin de ne pas muter le dictionnaire partagé avec les outils aval, et on évite un double lookup BED lorsqu'un score non nul est déjà trouvé dans le TSV filtré :
* Pour un **SNV** absent du TSV (`'No match in SpliceAI2'`), on interroge `snv/spliceai2_covered.bed.gz` (`SpliceAI2Bed` : gère BED6 filtré par brin `rec[5] == strand` ou fallback BED3, `md_utilities.py:850-863`) afin de distinguer un vrai `0.0` couvert d'un variant non scoré.
* Pour un **indel** absent du TSV filtré (qui ne stocke que les scores non nuls), on n'assigne jamais `0.0` : on affiche explicitement `'Indel not present in SpliceAI2 precomputed non-zero dataset'`.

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

Côté `get_value_from_tabix_file` (`MobiDetailsApp/md_utilities.py:993-1011, 1039-1044`), la requête ponctuelle `chr{chr}:{pos}-{pos}` peut renvoyer des indels voisins qui chevauchent `pos`, ou 2 lignes (brin `+` et brin `-`) en cas de gènes chevauchants antisens. La vérification `record[1] != str(var['pos'])` élimine les indels voisins, et la boucle conserve la ligne du brin courant (`sai2_matched`) tout en capturant un éventuel hit fort sur le brin opposé (`>= 0.25`) dans `variant_features['_sai2_antisense']` :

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

### 3.2 Filtrage des emplacements vides (`-0.0` / `-32761`), `gPos = pos_int + dist` et racine cubique `usage^(1/3)`

Points clés vérifiés sur le dataset réel (`_decode_spliceai2_blocks`, `MobiDetailsApp/md_utilities.py:3520-3617`) :
1. **Sentinelles de slots vides** : les rangs inutilisés dans le TSV portent `delta = -0.0` (ou `0.0`) et `dist = -32761`. Comme `float('-0.0') == 0.0` en Python, le test strict `if delta_val > 0.0:` élimine tous les slots vides sans jamais propager `-32761`.
2. **Convention de coordonnées génomiques** : `gPos = pos_int + dist` (1D) et `dPos = pos_int + donor_dist` / `aPos = pos_int + acceptor_dist` (2D) **sur les deux brins `+` et `-`** (SNVs et indels). Les décalages du TSV sont toujours exprimés dans le sens génomique GRCh38 `+`.
3. **Avertissement scientifique racine cubique (`usage^(1/3)`)** : d'après le preprint SpliceAI2 (Methods p. 22), les scores d'usage REF/ALT sont transformés par racine cubique (`usage^(1/3)`). Un score `0.50` représente donc `0.50^3 = 12.5 %` d'usage linéaire, et `0.87^3 = 65.9 %`. C'est pourquoi MobiDetails affiche factuellement `from WT to MT` sans jamais les convertir abusivement en « % de lectures RNA-seq ».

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

### 3.3 Projection sur les exons RefSeq (1-open `{GENE}.json`, ancres STAR `+/-1 bp`, `_find_spliceai2_exon_site`, `_vcf_indel_seg_adj`)

#### Lecture unique de `VariantValidator/genes/{GENE}.json` (`MobiDetailsApp/md_utilities.py:3477-3510`)
Une seule ouverture disque (`open()` + `json.load()`) renvoie simultanément `current_tx_info` (pour le transcrit affiché) et `alt_tx_map` (les autres `NM_` autorisés par MobiDetails, utilisés par l'alerte multi-transcrits). `get_exons_from_vv_json` (lignes `3506-3510`) demeure un wrapper 100 % rétro-compatible.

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

#### Ancres introniques STAR 1-based (`+/-1 bp`) et fenêtre locale `+/-300 bp` (`MobiDetailsApp/md_utilities.py:3620-3674, 3744-3758`)
SpliceAI2 suit la convention STAR : les coordonnées de sites d'épissage pointent sur la **première/dernière base de l'intron** (`+/-1 bp` à l'extérieur des bornes exoniques `[start, end]`) :
* Brin `+` : donneur canonique `c5 = ex['end'] + 1` (sauf dernier exon), accepteur canonique `c3 = ex['start'] - 1` (sauf exon 1).
* Brin `-` : donneur canonique `c5 = ex['start'] - 1` (sauf dernier exon), accepteur canonique `c3 = ex['end'] + 1` (sauf exon 1).

`_find_spliceai2_exon_site` teste d'abord une coïncidence exacte (`shift == 0`), puis cherche la borne canonique la plus proche dans **`+/-300 bp`** (`best_abs_dist = 301`) en vérifiant que `g_pos` reste entre la borne opposée de l'exon et le site canonique de l'exon voisin (`in_bounds`). Par convention, `shift > 0` signifie **extension** dans l'intron et `shift < 0` **troncature** de l'exon.

```python
# MobiDetailsApp/md_utilities.py:3744-3758
    tx_exons = []
    for idx, ex in enumerate(raw_exons):
        donor_anchor = None
        if idx < exon_count - 1:
            donor_anchor = ex['end'] + 1 if strand == '+' else ex['start'] - 1
        acceptor_anchor = None
        if idx > 0:
            acceptor_anchor = ex['start'] - 1 if strand == '+' else ex['end'] + 1
```

```python
# MobiDetailsApp/md_utilities.py:3625-3659
    anchor_key = 'c5'
    if site_type != 'don':
        anchor_key = 'c3'
    exon_count = len(tx_exons)

    # check exact canonical match first
    for idx, exon in enumerate(tx_exons):
        if exon[anchor_key] is not None and exon[anchor_key] == g_pos:
            return idx, 0

    # otherwise search for the closest canonical boundary within +/-300 bp
    best_idx = -1
    best_abs_dist = 301
    for idx, exon in enumerate(tx_exons):
        if exon[anchor_key] is None:
            continue
        abs_dist = abs(g_pos - exon[anchor_key])
        if abs_dist < best_abs_dist:
            best_abs_dist = abs_dist
            best_idx = idx
    if best_idx == -1:
        return -1, None

    exon = tx_exons[best_idx]
    if site_type == 'don':
        if strand == '+':
            shift = g_pos - exon['c5']
            opp_bound = exon['c3'] if exon['c3'] is not None else tx_start
            next_acc = tx_exons[best_idx + 1]['c3'] if best_idx + 1 < exon_count else None
            in_bounds = g_pos > opp_bound and (next_acc is None or g_pos < next_acc)
        else:
            shift = exon['c5'] - g_pos
            opp_bound = exon['c3'] if exon['c3'] is not None else tx_end
            next_acc = tx_exons[best_idx + 1]['c3'] if best_idx + 1 < exon_count else None
            in_bounds = g_pos < opp_bound and (next_acc is None or g_pos > next_acc)
```

#### Ajustement de longueur d'ARNm pour indels VCF (`_vcf_indel_seg_adj`, `MobiDetailsApp/md_utilities.py:3677-3709`)
En VCF, un indel porte une base d'ancrage commune (préfixe, parfois suffixe). `_vcf_indel_seg_adj` retire ces bases partagées avant de calculer le delta réel sur `[seg_lo, seg_hi]`, garantissant une parité `modulo 3` exacte (par ex. une extension de `+4 bp` contenant une délétion de `1 bp` donne un gain net `+3 bp`, multiple de 3).

```python
# MobiDetailsApp/md_utilities.py:3677-3709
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
        # pure insertion between mut_start - 1 and mut_start
        if seg_lo < mut_start <= seg_hi:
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

### 3.4 Règles de conséquences d'épissage (`parse_spliceai2_record`, `MobiDetailsApp/md_utilities.py:3712-4520`)

1. **Garde-fous d'entrée et Guard 0 (`3715-3716, 3767, 3776-3778, 3827-3849`)** :
   * `len(record) < 84` -> retourne `None`.
   * Absence de `{GENE}.json` (`vv_tx_info is None`) -> dégradation propre en coordonnées génomiques brutes et vue 1D.
   * **Guard 0** : si le variant tombe hors `[tx_start, tx_end]` du transcrit affiché (ex. isoforme court), on évite toute projection exonique erronée et on émet un seul outcome `id='oob'` (`Outside {transcript_id} bounds:`).
   * **Gains intra-insertion (`is_intra_insertion`)** : dans `SpliceAI2/model.py`, toutes les bases à l'intérieur d'une insertion s'effondrent sur `dist == len(ref) - 1` avec `ref == 0.0` ; on les étiquette explicitement `Intra-insertion junction gain:` sans inventer de cadre de lecture.
   * Règles `2a`/`2c` (`4016-4031`) : `Out-of-bounds junction:`, `Boundary-crossing junction:`, et `De novo intron creation:` si le transcrit est mono-exonique (`exon_count == 1`).

```python
# MobiDetailsApp/md_utilities.py:3767, 3776-3778, 3827-3849
    var_outside_tx = bool(exon_count > 0 and (var_end < tx_start or var_start > tx_end))
...
    def is_intra_insertion(dist_val, ref_score):
        # in SpliceAI2/model.py, bases inside an insertion collapse to dist == len(ref)-1 and have ref == 0.0
        return indel_delta > 0 and dist_val == (len(ref_seq) - 1) and ref_score == 0.0
...
    # Guard 0: variant lies completely outside the displayed RefSeq transcript span
    if var_outside_tx and (summary > 0.0 or jxn_gains or jxn_losses):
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

2. **Règle 1 - Couplage pseudo-exon / exon cryptique (`3858-3919`)** :
   * Deux `JG` formant un pont `(Exon i c5 -> 3'ss intronic)` + `(5'ss intronic -> Exon i+1 c3)` dans le même intron, hors intra-insertion, avec **`min(delta) >= 0.05` et `max(delta) >= 0.10`**, taille exonique **`15 <= ref_span <= 1000` bp**, introns flanquants **`>= 20 bp`**, strictement inclus dans `(intr_lo, intr_hi)`. Fusionnés en un seul outcome `Cryptic exon (Exon i-Exon i+1):` avec `mrna_bp = ref_span + _vcf_indel_seg_adj(...)` et boîte `PE` dessinée dans le Sashimi.

```python
# MobiDetailsApp/md_utilities.py:3858-3890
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
```

3. **Règle 2 - Gains de jonction `JG` restants (`3943-4170`)** :
   * **Filtre anti-bruit (`3946-3949`)** : ignore `< 0.05` si une perte forte (`has_strong_loss`) ou `summary >= 0.05` existe ; exige `delta >= 0.10` pour les rangs `k > 0`.
   * **Appariement 1D <-> 2D (`match_1d_site`, `3796-3811`)** : position exacte (`0 bp`), type exact (`don`/`acc`), même signe, et `delta >= 0.05`.
   * **Renforcement canonique (`2d`, `4032-4056`)** : `donor_shift == 0`, `acceptor_idx == donor_idx + 1`, `acceptor_shift == 0` -> `0 bp change`. Signale aussi une perte de site intronique non annotée (`hidden_loss >= 0.10` dans `(intr_lo, intr_hi)`) : `unannotated intronic site loss - check alternative isoforms`.
   * **Saut d'exon simple ou multi-exons (`2e`, `4057-4100`)** : `acceptor_idx > donor_idx + 1` ; somme les longueurs de tous les exons sautés et combine un éventuel décalage cryptique adjacent.
   * **Extension / troncature d'exon (`2f`/`2g`, `4101-4154`)** : distingue **`Alternative`** (`jg['ref'] >= 0.10`, déjà utilisé en WT) vs **`Cryptic`** (`jg['ref'] < 0.10`) sur 5'ss, 3'ss ou double site cryptique, avec statut de cadre de lecture calculé par `get_phase_tag` (`3780-3787`) : `non-coding transcript` pour `NR_`, `multiple of 3 bp, frame-preserving length; check PTC` pour un gain `3n`, `multiple of 3 bp, frame-preserving length` pour une perte `3n`, ou `not a multiple of 3 bp, frameshift if coding`.
   * **Jonction non annotée (`4155-4168`)** : `Novel 3'ss from Exon X:`, `Novel 5'ss to Exon X:`, ou `Junction gain (dDist->aDist):`.

```python
# MobiDetailsApp/md_utilities.py:4057-4073, 4097-4100 (Saut d'exon simple ou multi-exons)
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
...
                desc = '{0}:{1}->{2}, -{3} bp deletion of {4}{5}{6}'.format(
                    chrom, jg['dPos'], jg['aPos'], del_bp, skip_label, desc_extra, net_str
                )
                phase_tag = get_phase_tag(net_bp, net_bp > 0)
```

```python
# MobiDetailsApp/md_utilities.py:3780-3787 et 4120-4138 (Cadre de lecture & Cryptic/Alternative 5'ss)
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
                if shift_bp > 0:
                    kind_txt = '+{0} bp exon extension'.format(shift_bp)
                    kind_short = 'extension'
                else:
                    kind_txt = '{0} bp exon truncation'.format(shift_bp)
                    kind_short = 'truncation'
                site_prefix = 'Alternative' if jg['ref'] >= 0.10 else 'Cryptic'
                site_short = 'alt.' if jg['ref'] >= 0.10 else 'cryptic'
                feat = '{0} 5\'ss (Exon {1}, {2} bp):'.format(site_prefix, ex_num, _sai2_signed_int(shift_bp))
                opt_label = "Exon {0} {1} ({2} bp, {3} 5'ss, {4})".format(
                    ex_num, kind_short, _sai2_signed_int(shift_bp), site_short, get_short_phase(shift_bp)
                )
                desc = '{0}:{1}->{2}, {3} at Exon {4} 5\'ss'.format(
                    chrom, jg['dPos'], jg['aPos'], kind_txt, ex_num
                )
                phase_tag = get_phase_tag(shift_bp, shift_bp > 0)
```

4. **Règle 3 - Pertes de jonctions `JL` en 3 niveaux cliniques + garde fenêtre `+/-32.7 kb` (`4205-4272`)** :
   * `Canonical loss (Exon i->Exon i+1):` affiché si `k == 0 or delta >= 0.10`. Sans `JG >= 0.10` couplé, vérifie si le donneur amont ou l'accepteur aval dépasse la fenêtre SpliceAI2 de **`32768 bp`** (`skipping not assessable` vs `no coupled 2D junction gain >= 0.10 within +/-32.7 kb`).
   * `Non-canonical junction loss (Exon i->Exon j):` et `Unannotated junction loss (dDist->aDist):` affichés si `k == 0 or delta >= 0.25` (les 3 rangs bruts restent toujours accessibles dans `#spliceai2_full_table`).

```python
# MobiDetailsApp/md_utilities.py:4216-4254
            is_canon = donor_idx != -1 and donor_shift == 0 and acceptor_idx == donor_idx + 1 and acceptor_shift == 0
            is_annot_pair = donor_idx != -1 and donor_shift == 0 and acceptor_idx != -1 and acceptor_shift == 0 and acceptor_idx > donor_idx + 1

            extra_note = ''
            if is_canon and not has_gain_010:
                prev_donor = tx_exons[donor_idx - 1]['c5'] if donor_idx > 0 else None
                next_acceptor = tx_exons[acceptor_idx + 1]['c3'] if acceptor_idx + 1 < exon_count else None
                beyond_window = (prev_donor is not None and abs(prev_donor - pos_int) > 32768) or \
                    (next_acceptor is not None and abs(next_acceptor - pos_int) > 32768)
                if beyond_window:
                    extra_note = ' (flanking canonical site beyond +/-32.7 kb window - skipping not assessable)'
                else:
                    extra_note = ' (no coupled 2D junction gain >= 0.10 within +/-32.7 kb)'

            if is_canon:
                feat = 'Canonical loss (Exon {0}->Exon {1}):'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                opt_label = 'Canonical junction loss (Exon {0}\u2192{1})'.format(
                    tx_exons[donor_idx]['num'], tx_exons[acceptor_idx]['num']
                )
                show_in_outcomes = jl['k'] == 0 or jl['delta'] >= 0.10
            elif is_annot_pair:
                ...
                show_in_outcomes = jl['k'] == 0 or jl['delta'] >= 0.25
            else:
                ...
                show_in_outcomes = jl['k'] == 0 or jl['delta'] >= 0.25
```

5. **Règle 4 - Fallback 1D seul (`4298-4317`)** :
   * Déclenché dès que `outcomes` est vide mais qu'au moins un score 1D `delta > 0.0` existe (`top_1d is not None`).

```python
# MobiDetailsApp/md_utilities.py:4300-4317
        if not outcomes and top_1d is not None:
            label_map = {
                'DG': '1D Donor gain:', 'DL': '1D Donor loss:',
                'AG': '1D Acceptor gain:', 'AL': '1D Acceptor loss:'
            }
            r4_oid = 'o1' if top_1d['sign'] > 0 else 'l1'
            rule4_1d_bind = (top_1d['type'], top_1d['gPos'], top_1d['sign'], r4_oid)
            outcomes.append({
                'id': r4_oid,
                'feat': label_map.get(top_1d['short'], '1D {0}:'.format(top_1d['short'])),
                'jDelta': '-', 'jColor': None, 'jSub': '',
                'sDelta': top_1d['sTxt'],
                'sColor': get_splice_predictor_color('spliceai2', top_1d['delta']),
                'sSub': '({0}, {1})'.format(top_1d['short'], _sai2_signed_int(top_1d['dist'])),
                'desc': '{0}:{1}, from {2:.2f} to {3:.2f} (no coupled 2D junction delta > 0)'.format(
                    chrom, top_1d['gPos'], top_1d['ref'], top_1d['alt']
                )
            })
```

### 3.5 Alertes cliniques anti-bruit

#### A. Alerte brin antisens (`MUTYH` `-` / `TOE1` `+`, etc.)
* **`MobiDetailsApp/api.py:782-795, 811-815`** : ajout de `, c.strand` dans la requête SQL `otherIds`, et correctif `and res_id['gene_symbol'] == external_data['gene']['symbol']` sur `mapped_canonical` afin qu'un gène canonique sur le brin opposé n'empêche pas le bouton d'annotation canonique du gène affiché.
* **Cache `protein_coding_genes.tsv` (`MobiDetailsApp/md_utilities.py:3310-3398`)** : `_load_spliceai2_genes_index` charge paresseusement `{spliceai2_folder}/protein_coding_genes.tsv` (coordonnées GENCODE 1-based fermées), invalide le cache automatiquement sur `os.stat(tsv_path).st_mtime`, retire `.version` des `ENSG`, valide `^ENSG\d+(?:\.\d+)?$`, normalise `MT -> chrM`, et retourne `{}` sans empoisonner `_SPLICEAI2_GENES_CACHE` si le fichier est absent.
* **`build_spliceai2_antisense_info` (`MobiDetailsApp/md_utilities.py:3401-3445`)** : renvoie directement `mdVariants` (fiches MobiDetails déjà en base sur `opposite_strand`, canoniques en premier) ; ne résout `ensgGenes` via `get_spliceai2_antisense_genes` (chevauchement 1-based `[pos, pos + len(ref) - 1]`) **que si `mdVariants` est vide**.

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

def get_spliceai2_antisense_genes(chrom, pos, ref, strand, tsv_path=None):
    # return deduplicated Ensembl gene IDs on the requested strand overlapping [pos, pos+len(ref)-1]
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
            opposite_record[0], opposite_record[1], opposite_record[2],
            opposite_strand, tsv_path=tsv_path
        )
    return {
        'chrom': opposite_record[0], 'pos': opposite_record[1],
        'ref': opposite_record[2], 'alt': opposite_record[3],
        'strand': opposite_strand, 'score': '{0:.2f}'.format(opposite_score),
        'color': get_splice_predictor_color('spliceai2', opposite_score),
        'pseudoVcf': pseudo_vcf, 'mdVariants': opp_md_variants, 'ensgGenes': opp_ensg_genes
    }
```

#### B. Alerte autres transcrits `NM_` du même gène (`MobiDetailsApp/md_utilities.py:4523-4889` & `api.py:634, 1716-1764`)
* **Pré-filtrage MobiDetails (`api.py:634, 1717-1728`)** : `result_all_genes` sélectionne `refseq, canonical, variant_creation` ; `md_nm_set` restreint `alt_tx_map` aux seuls `NM_` créables (`variant_creation in ('ok', 'hg19_mapping_default')`) ou déjà présents dans `otherIds` pour ce gène.
* **Signatures d'exons `(c3, c5)` invariantes aux UTR (`_build_sai2_tx_anchors`, `4523-4564`)** : comparer `(c3, c5)` élimine les faux positifs liés aux simples écarts de longueur 5'/3' UTR entre versions RefSeq (ex. `NM_000245.3` vs `NM_000245.4` sur *MET* Exon 14 -> `[]`), tout en captant les vrais changements d'architecture (exon cassette, borne alternative ou conversion exon terminal `(c3, None)` <-> interne `(c3, c5)` comme *USH2A* Exon 21).
* **Seuil strict (`0.25`) et 5 déclencheurs cliniques (`find_spliceai2_alt_transcripts`, `4567-4889`)** :
  * **Trigger `(a)`** (`4772-4817`) : extrémité d'une jonction 2D ou perte 1D `DL`/`AL` (`>= 0.25`) absente des bornes canoniques du `NM` affiché mais coïncidant exactement avec une borne canonique de `NM_alt` (couvre aussi les variants hors bornes d'un isoforme court).
  * **Trigger `(b1)`** (`4658-4684`) : saut d'exon(s) sur `NM_alt` dont au moins un exon sauté possède une signature `(c3, c5)` absente du `NM` courant (ex. *MET* Exon 10 `+54 bp`).
  * **Trigger `(b2)`** (`4686-4718`) : décalage/site cryptique (`d_shift` ou `a_shift`) sur un exon de `NM_alt` de signature `(c3, c5)` distincte.
  * **Trigger `(b3)`** (`4721-4742`) : jonction canonique adjacente sur `NM_alt` non canonique sur le `NM` courant.
  * **Trigger `(b4)`** (`4744-4770`) : jonction canonique adjacente (`>= 0.25`) sur `NM_alt` touchant un exon flanquant dont `(c3, c5)` diffère (ex. *USH2A* Exon 21 terminal vs interne).
* **Déduplication et priorité MANE (`4822-4889`)** : déduplication par signature géométrique locale `geom_sig = (matched_site_sigs, affected_exon_sigs)`, puis classement par tuple `MANE Select > MANE Plus Clinical > MD canonical > RefSeq Select > version NM décroissante > déjà en base > max_delta`, plafonné à 5 transcrits.

```python
# MobiDetailsApp/md_utilities.py:4523-4564 (_build_sai2_tx_anchors)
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
# MobiDetailsApp/md_utilities.py:4822-4889 (déduplication géométrique et priorité MANE)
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

| Destination UI / Payload | Clé source | Contenu affiché | Justification clinique / technique |
|---|---|---|---|
| `#splicing_table` (`variant.html:1308-1320`) | `external_data...spliceai2Summary`, `internal_data...spliceai2SummaryColor`, `spliceai2Top1D` | Score global coloré + tag 1D dominant (`DL, +0`) ou message `noMatch.spliceai2` | Intégration sans rupture dans le tableau historique des prédicteurs (`dbscSNV`, `SpliceAI`, `AbSplice`) ; garde-fou `md_variant.js:1676` empêchant de masquer `#splicing_table` |
| `#spliceai2_outcomes_table` (`variant.html:1357-1379`) | `spliceai2Visual.outcomes` | 4 colonnes (`34% / 20% / 16% / 30%`) : outcome interprété, 2D Delta (`from WT to MT`), 1D couplé, conséquence + phase en **`<strong>`** | Vue diagnostique principale ; exportée dans le PDF via `convert_dt` (`md_variant.js:1703-1725, 1994-1996`) avec seuils couleur SpliceAI2 propres |
| `#spliceai2_full_table` (`variant.html:1430-1445, 1577-1603`) | `spliceai2Visual.full6` | Top-3 brut des 6 catégories (`DG`, `DL`, `AG`, `AL`, `JG`, `JL`), masqué par défaut (`Toggle full SpliceAI2 results`) | Transparence totale sur les 84 colonnes sans surcharger la page ; `toggle_spliceai2_detailed()` appelle `columns.adjust().responsive.recalc()` (`md_variant.js:2330-2337`) |
| `plotData` -> `#sai2_svg` (`variant.html:1604-1650`) | `spliceai2Visual.plotData` | `chrom`, `pos`, `ref`, `alt`, `strand`, `cName`, `autoRegion`, `fullRegion`, `exons`, `outcomes` (`optLabel`), `altJxns`, `refJxns`, `sites1D` | Payload minimaliste auto-contenu (exons filtrés à `+/-45 kb`, `zeroDefault` remplace le SVG par un bandeau `info(...)` si `summary == 0.0` sans jonction) |

### 4.2 Conventions 100 % factuelles du SVG (`MobiDetailsApp/md_utilities.py:4274-4520`)
1. **Zéro score inventé (`unmeasured: True`)** : les jonctions canoniques RefSeq situées dans `+/-45 kb` mais absentes du Top-3 `JG`/`JL` du TSV portent `score: None, unmeasured: True` (tracées en pointillés gris `#94a3b8` sans badge chiffré, jamais de faux `0.95`). De même sur la piste 1D, les bornes canoniques non mesurées portent `unmeasured: True` (simple encoche grise sous `0.0`, `md_variant.js:3430-3439`).
2. **Arc fantôme (`lostGhost: True`)** : une perte canonique tombant à `alt < 0.02` émet un arc `score: 0.0, lostGhost: True` affiché uniquement au survol ou lorsque l'événement `l1..` est sélectionné.
3. **`altScale` strictement ciblé (`md_utilities.py:4276-4295`)** : seuls les exons effectivement sautés (`skipDeltas`) ou perdant leurs deux jonctions flanquantes (`delta >= 0.10`) reçoivent une hauteur réduite `altScale` calculée à partir des ratios réels du TSV (`[0.25, 1.0]`). Les exons flanquants d'ancrage restent strictement à `1.0` (clé `altScale` omise).
4. **Libellés courts `optLabel`** : résumés programmatiques concis alimentant le menu `Display:` (`Exon 14 skipping (-141 bp, in-frame)`).

```python
# MobiDetailsApp/md_utilities.py:4276-4295 (altScale factuel) et 4355-4363 (unmeasured: True)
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
```

### 4.3 Sécurité des templates, alertes W3.CSS et export PDF

* **Auto-échappement Jinja2 garanti (`variant.html:1217-1256, 1380-1406`)** : la macro historique `danger()` (`macros.html:64-74`) enveloppe son contenu dans `{% autoescape false %}`. Les panneaux `#spliceai2_antisense_alert` (`w3-pale-red`) et `#spliceai2_alt_tx_alert` (`w3-sand`) sont donc écrits en `<div>` W3.CSS directs afin de maintenir l'auto-échappement actif contre toute injection XSS.
* **`hgvs_prefix(refseq)|trim` (`variant.html:1231, 1388`)** : la macro `hgvs_prefix` (`macros.html:422-424`) ne strippe pas ses retours à la ligne ; `|trim` évite un rendu `c .3028+1G>A`.
* **Réutilisation protégée de `#annnotation_launcher` (`variant.html:1395`)** : pour un transcrit canonique non encore créé dans MobiDetails, le bouton `Annotate canonical` vérifie `$('#annnotation_launcher').is(':visible')` (orthographe exacte à 3 `n` de `variant.html:231`), se désactive pour empêcher tout double-clic et défile jusqu'à `#result_display`.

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
      rows.push($.map(data.body[i], function(d) {
        var color_style = '#000000';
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

Tout le code JS SpliceAI2 (`MobiDetailsApp/static/javascript/md_variant.js:2156-4043`) est écrit en **ES5 strict** (`var`, `function`, zéro `let`/`const`/`=>`/backticks, vérifié par assertion statique dans `tests/test_spliceai2_acgt_js.js:23-25`). Constantes géométriques : `SAI2_VB_W = 980`, `SAI2_VB_H = 386`, `SAI2_EXPORT_H = 400`, `SAI2_CLIP_H = 368`, `SAI2_X_LEFT = 64`, `SAI2_X_RIGHT = 956`, `SAI2_PLOT_W = 892`.

### 5.1 Espace compressé global monotone (`build_sai2_coord_map`, `build_spliceai2_scale`) et pan/zoom 1:1

Construire la bijection monotone `u(g) <-> g(u)` **une seule fois à l'initialisation** évite tout effet élastique lorsqu'un exon entre ou sort du cadre pendant un glisser-déposer :
* **Segments 1:1 (`uncomp`)** : exons `<= 400 bp` (`[start-55, end+55]`), bordures d'exons géants `> 400 bp` (`-55/+150` et `-150/+55`), extensions/troncatures (`+/-25 bp`), **bulle variant `[pos-55, var_end+55]`** (garantissant que `±45 bp` reste 100 % non compressé même en intron profond ou sur une délétion de 30 bp), sites 1D mesurés (`+/-40 bp`), ancres 2D mesurées (`+/-30 bp`).
* **Compression logarithmique constante** : `intron_comp` (`min(bp, base + 40 * log10(max(10, bp)))`, `base = 145` si `> 8` exons sinon `200`) et `exon_comp` (`min(bp, 220 + 60 * log10(max(10, bp)))`).
* **Retournement 5'->3' des gènes `-` en `Compressed View`** : `is_flipped = is_compressed && data.strand === '-'`, `map_fn(g) = x_left + x_right - forward_map(g)`.
* **Pan 1:1 synchronisé `requestAnimationFrame`** + classe CSS `.sai2-dragging` (`pointer-events: none !important`, `md.css:230-235`) coupant le hit-test hover pendant le drag.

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
// MobiDetailsApp/static/javascript/md_variant.js:2975-3003 (build_spliceai2_scale)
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
// MobiDetailsApp/static/javascript/md_variant.js:2744-2772 (pan 1:1) et 2875-2888 (zoom ±45 bp)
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

### 5.2 Géométrie SVG Sashimi (`render_spliceai2_sashimi`, `resolve_corner_anchor`, Bézier `cy`, `assign_sai2_tiers`, `sai2_solve_bezier_t`) et export SVG

* **`<clipPath id="sai2_plot_clip">` (`3103`)** : rectangle `x=64..956`, `y=18..386`. Toutes les coordonnées d'exons et d'arcs sont calculées **sans clamp** même hors champ, afin que les arcs sortant du cadre restent accrochés au coin supérieur réel de leur exon hors écran.
* **Ancrage d'angle exact `resolve_corner_anchor` (`3235-3271`)** : priorité (1) extension du même `j_oid` (`<= 1 bp`), (2) borne d'exon canonique ou pseudo-exon (`<= 1 bp`, car les ancres STAR sont à 1 bp hors exon), (3) autre extension (`<= 1 bp`), (4) site cryptique intra-exonique. Le côté gauche/droit est décidé en coordonnées génomiques puis inversé si `x_of.flipped`, avec retrait d'un demi-trait `inset = min(sw_num * 0.5, box_w * 0.5)`.
* **Sommet exact de la courbe de Bézier cubique (`3301-3313`)** : pour un arc `M px1,y1 C px1,cy px2,cy px2,y2`, l'ordonnée à `t = 0.5` vaut `0.125 * (y1 + y2) + 0.75 * cy`. Poser `cy = (apex_y - 0.125 * (y1 + y2)) / 0.75` garantit que le sommet atteint exactement `apex_y` même quand `y1 != y2`.
* **Paliers figés `assign_sai2_tiers` (`3035-3064`)** : appelés une seule fois à l'init (`2624-2625`) par coloriage glouton d'intervalles (`_tier` dans `{0, 1, 2}` ; `unmeasured` toujours à `0`) pour que les arcs ne sautent jamais d'étage pendant le zoom/pan.
* **Repositionnement des badges sur la portion visible `sai2_solve_bezier_t` (`3014-3028`)** : inverse `x(t) = 3t^2 - 2t^3` par 8 itérations de dichotomie pour recentrer le badge d'un arc partiellement hors champ, avec évitement de collisions (`sai2_boxes_overlap`).
* **Export vectoriel autonome `download_spliceai2_svg` (`2911-2972`)** : clone le DOM SVG, élargit le `viewBox` à `0 0 980 400`, insère un fond `#ffffff` et ajoute le filigrane `MobiDetails - SpliceAI2 Visual` à `x="956" y="393"` uniquement dans le fichier téléchargé.

```js
// MobiDetailsApp/static/javascript/md_variant.js:3235-3257 (resolve_corner_anchor) et 3301-3313 (Bézier cy)
    function resolve_corner_anchor(g_pos, sw_num, j_oid) {
      var raw_x = x_of(g_pos);
      function snap_box(box) {
        var box_w = Math.max(1, box.pxR - box.pxL);
        var inset = Math.min(sw_num * 0.5, box_w * 0.5);
        var is_g_end = Math.abs(g_pos - box.gEnd) <= Math.abs(g_pos - box.gStart);
        var use_right = x_of.flipped ? !is_g_end : is_g_end;
        return { x: use_right ? (box.pxR - inset) : (box.pxL + inset), y: box.yTop };
      }
      // 1) prefer extension box owned by this exact outcome ID (distance <= 1 bp)
      if (j_oid) {
        for (var a = 0; a < ext_boxes.length; a++) {
          if (ext_boxes[a].oid === j_oid && (Math.abs(g_pos - ext_boxes[a].gStart) <= 1 || Math.abs(g_pos - ext_boxes[a].gEnd) <= 1)) {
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
```

```js
// MobiDetailsApp/static/javascript/md_variant.js:3014-3028 (sai2_solve_bezier_t) et 3035-3064 (assign_sai2_tiers)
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
// MobiDetailsApp/static/javascript/md_variant.js:2917-2944 (download_spliceai2_svg)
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

Endpoint léger sans accès PostgreSQL, automatiquement protégé par `csrf.init_app(app)` (`GET` retourne HTTP `405`). Valide strictement `chrom`, `start` et `end` par regex, plafonne la fenêtre à `600 bp`, lit la tranche 0-based `current_chrom[start_int - 1:clamped_end].upper()` dans `hg38.2bit` via `twobitreader`, ferme systématiquement le handle dans `finally`, et dégrade proprement en HTTP `503` si `hg38.2bit` est indisponible.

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

### 5.4 Piste nucléotidique `A C G T` à la demande (`MobiDetailsApp/static/javascript/md_variant.js:2168-2328, 3602-4006`)

1. **Orientation exacte des brins et des indels** :
   * En vue non retournée (gène `+` ou `True Genomic Scale`) : étiquette `GRCh38 (+)`, bases affichées brutes telles que renvoyées par `hg38.2bit` (un donneur sur gène `-` en `True Genomic Scale` affiche donc `AC` et un accepteur `CT`, comme dans IGV/UCSC).
   * En `Compressed View` sur gène `-` (`x_of.flipped === true`) : étiquette `5'->3' (-)`. L'axe X inverse déjà l'ordre des coordonnées (`g+1` à gauche de `g`) et chaque base est complémentée via `sai2_complement_base` : ainsi le dinucléotide donneur `AC` sur `+` (`g`=`A`, `g+1`=`C`) s'affiche **`GT`** de gauche à droite, et l'accepteur `CT` s'affiche **`AG`**.
   * **Indels** (`sai2_format_variant_alt` + `render_sai2_seq_track`) : retrait de la base d'ancrage VCF, `sai2_revcomp_seq` si retourné, trait barré sur les bases délétées (`y=363`), curseur d'insertion à `x_of(pos + 0.5)` (qui tombe automatiquement entre `pos` et `pos+1`, donc à gauche de la base d'ancrage sur brin `-` retourné).
2. **Seuil par segment `>= 7.5 px/bp` (`sai2_compute_seq_segments`, `3614-3645`)** : calcule `seg_px_per_bp = px_per_u * seg.slope` segment par segment. Seuls les segments lisibles (`>= 7.5 px/bp`) affichent les lettres `A C G T` (couleurs IGV) ; les segments introniques compressés adjacents affichent une bande discrète `#f1f5f9` avec `···`.
3. **Cache déterministe 500 bp, anti-doublon, CSRF et dégradation gracieuse (`3710-3770`)** : chunks alignés `[c_idx*500 + 1, (c_idx+1)*500]` (toujours `< 600 bp`), debounce `90 ms` en drag / `30 ms` au repos, `seq_inflight` anti-doublon, `seq_epoch` anti-réponses périmées, en-tête `X-CSRFToken` par requête (sans muter `$.ajaxSetup`), verrouillage permanent sur HTTP `503` (`seq_unavailable = true`), cooldown de `10 s` sur erreur transitoire.
4. **Contrôle clinique strict `REF` (`sai2_required_ref_chunks` & `sai2_verify_ref_against_cache`, `2244-2275`)** : avant de dessiner la moindre lettre, vérifie que toutes les bases de `data.ref` (jusqu'à 500 bp, même à cheval sur une frontière de chunk `500/501`) correspondent exactement aux bases renvoyées par `hg38.2bit`. En cas de discordance (`mismatch` / `invalid_ref`), la piste est totalement désactivée avec un message d'alerte explicite.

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
// MobiDetailsApp/static/javascript/md_variant.js:3614-3645 (filtrage par segment >= 7.5 px/bp)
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
// MobiDetailsApp/static/javascript/md_variant.js:3710-3770 (fetch 500 bp, CSRF, seq_epoch, verrou 503)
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
// MobiDetailsApp/static/javascript/md_variant.js:3951-3989 (render_sai2_seq_track : complément & surcouches indels)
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

Toutes les ressources sont déjà présentes dans l'arborescence standard `/data/MobiDetails/resources/` :
1. **SpliceAI2 TSV + index + BED** (`local_files['spliceai2_folder']` = `/static/resources/spliceai/v2/GRCh38/`) :
   * `snv/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`) et `snv/spliceai2_covered.bed.gz` (+ `.tbi`)
   * `indel/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`)
   * `protein_coding_genes.tsv` *(optionnel : dégradation gracieuse si absent)*
2. **Exons RefSeq** (`local_files['variant_validator']`) : `{GENE}.json`.
3. **Génome de référence GRCh38** (`local_files['human_genome_hg38'] + '.2bit'`) : `hg38.2bit` *(déjà requis par MobiDetails ; dégradation HTTP `503` propre si absent)*.

---

## 6. Suite de tests automatisés & vérifications (38/38)

Les **38 nouveaux tests dédiés SpliceAI2** sont répartis sur 3 suites autonomes (aucune connexion PostgreSQL ni accès requis à `/data/MobiDetails`) :

```bash
# 1. Vérification syntaxique ES5 & Python 3.6
node --check MobiDetailsApp/static/javascript/md_variant.js

# 2. Tests unitaires JS (piste A C G T, brins +/- GT/AG, indels revcomp, cache 500 bp, REF check, export SVG) - 10/10
node tests/test_spliceai2_acgt_js.js

# 3. Tests unitaires Flask POST /spliceai2_seq (CSRF, validation, 0-based 2bit, 400/404/405/503) - 22/22
pytest --noconftest tests/test_spliceai2_seq.py -v

# 4. Tests unitaires Python SpliceAI2 (sur mddev avec le venv MobiDetails) - inclut les 11 tests tabix existants + 6 nouveaux tests purs
PYTHONPATH=. ./venv/bin/pytest tests/test_md_utilities.py -k "SpliceAI2 or spliceai2 or vv_json" -v
```

### Inventaire détaillé des 38 tests dédiés
1. **`tests/test_md_utilities.py` (6 tests Python)** :
   * `test_parse_spliceai2_record_minus_strand_and_skipping` (`L1681`) : brin `-`, saut d'exon 2, site cryptique 3'ss `+12 bp`, perte canonique, `altScale` uniquement sur exon sauté, multi-`oids`, `unmeasured` sans faux score, sentinelles `-0.0` exclues.
   * `test_parse_spliceai2_record_pseudo_exon_and_guards` (`L1748`) : couplage pseudo-exon `+96 bp`, Guard 0 hors bornes, intra-insertion (`ref == 0.0`), ajustement net VCF délétion (`+4 - 1 = +3 bp`), garde fenêtre `+/-32.7 kb`.
   * `test_parse_spliceai2_record_met_exon14_real_tsv` (`L1817`) : vraie ligne tabix GRCh38 `NM_000245.4(MET):c.3028+1G>A`, vérification `altScale = 0.77`, `optLabel`, phase explicite, `from WT to MT`, `plotData.ref/alt`.
   * `test_spliceai2_antisense_genes_and_builder` (`L1870`) : bornes 1-based fermées `protein_coding_genes.tsv`, normalisation `MT -> chrM`, overlap indel, strip version `ENSG`, cache `mtime`, cas `MUTYH`/`TOE1` (`otherIds` vs `ENSG` vs TSV manquant).
   * `test_get_gene_exons_from_vv_json_single_open` (`L1947`) : garantit 1 seul `open()` de `{GENE}.json` pour `current_tx` + `alt_tx_map` et rétro-compatibilité `get_exons_from_vv_json`.
   * `test_find_spliceai2_alt_transcripts_anti_noise_and_clinical_cases` (`L2055`) : zéro faux positif sur dérive UTR ou exon distant (`MET:c.3028+1G>A`), déclencheurs `a` et `b1`-`b4` (*MET* Exon 10, *USH2A*), priorité MANE.
2. **`tests/test_spliceai2_seq.py` (22 tests pytest autonomes)** :
   * `test_get_method_rejected_405` (1) : `GET` refusé en `405`.
   * `test_csrf_protection_enforced` (1) : absence de `@csrf.exempt`, rejet `400` sans token CSRF.
   * `test_invalid_params_return_400` (17 cas paramétrés `payload0..payload16`) : chrom invalides (`chr1`, `MT`, `23`, injections), `start`/`end` nuls/négatifs/inversés/non numériques, fenêtre `> 600 bp`.
   * `test_exact_zero_based_slice_and_clamping` (1) : slice exact 0-based `start-1:end`, clamping fin de chromosome, majuscules.
   * `test_file_handle_fallback_closed_and_error_degradation` (1) : fermeture `_file_handle`, HTTP `404` chrom absent, HTTP `503` fichier absent/illisible.
   * `test_parse_spliceai2_record_exposes_ref_alt_in_plot_data` (1) : présence et mise en majuscules de `plotData['ref']` et `plotData['alt']`.
3. **`tests/test_spliceai2_acgt_js.js` (10 tests Node.js + vérification statique ES5 strict)** :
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

---

## 7. Modifications spécifiques à `mddev` (À NE PAS POUSSER en production)

Deux commits sur la branche `hakim/spliceai2-visual` contournent des problèmes de permissions Unix locaux sur le serveur de développement `mddev` (fichiers détenus par `mobidetails:mobidetails` en `chmod 700` illisibles par l'utilisateur `hakim`) :

| Commit SHA | Fichier & fonction | Changement `mddev`-only | Raison locale sur `mddev` |
|---|---|---|---|
| **`0cd3b58`** | `MobiDetailsApp/md_utilities.py` -> `check_position_in_bed` (`L6007-6009`) | `except FileNotFoundError:` -> `except (FileNotFoundError, PermissionError):` | `/data/MobiDetails/resources/exons_enhancers/hg38_EE.bed` est en `-rwx------` (`mobidetails`), faisant planter la page variant sous l'utilisateur `hakim`. |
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
# MobiDetailsApp/md_utilities.py:6007-6009 (commit 0cd3b58 - mddev-only)
    except (FileNotFoundError, PermissionError):
        print("Fichier {0} inaccessible.".format(bed_file_path))
        return False
```

> **Action requise avant toute PR vers `vidboda/MobiDetails` (`master`)** :
> Reconstruire une branche propre à partir de `origin/master` (`d38ec39`) **sans** ces 2 hunks (ou les réverter explicitement), puis organiser la PR en **3 commits atomiques** lisibles pour la relecture de David :
> 1. **Commit 1 (Backend SpliceAI2 core + alertes)** : `md_resources.yaml`, `md_utilities.py` (hors `0cd3b58`/`28ad8ee`), `api.py`, `tests/test_md_utilities.py`.
> 2. **Commit 2 (Frontend tableaux, alertes & Sashimi SVG)** : `variant.html`, `base.html`, `md.css`, `md_variant.js` (hors piste ACGT).
> 3. **Commit 3 (Piste nucléotidique `A C G T` Option B)** : `ajax.py`, ajout `ref`/`alt` dans `plotData`, section `A C G T` de `md_variant.js` / `variant.html` / `md.css`, `tests/test_spliceai2_seq.py`, `tests/test_spliceai2_acgt_js.js`.
