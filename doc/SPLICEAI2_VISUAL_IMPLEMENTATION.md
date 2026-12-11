# SpliceAI2 & `SpliceAI2-visual` - Documentation technique complète pour relecture (David Baux)

> **Branche de développement (fork)** : `hakim-bouazzaoui/MobiDetails` → `spliceai2-visual` (basée sur `vidboda/MobiDetails@master` commit `d38ec39`).
> **Ne pas fusionner directement sur `vidboda/MobiDetails`** : cette branche contient **2 commits de contournement spécifiques à la VM `mddev`** (`0cd3b58` et `28ad8ee`, détaillés en [Section 7](#7-modifications-spécifiques-à-mddev-à-ne-pas-pousser-en-production)) qui doivent être exclus lors de la création de la branche PR propre.

---

## 1. Vue d'ensemble et invariants respectés

### Objectifs couverts
1. **Lecture tabix strand-aware du TSV précalculé SpliceAI2 (84 colonnes, GRCh38, SNV et indel)** + détection d'un éventuel impact sur un gène chevauchant du **brin antisens** (`score ≥ 0.25`).
2. **Interprétation géométrique 100 % factuelle des prédictions 2D (`JG`/`JL`) et 1D (`DG`/`DL`/`AG`/`AL`)** par projection stricte sur les bornes d'exons RefSeq du transcrit affiché (`VariantValidator/genes/{GENE}.json`), sans inventer aucune donnée absente du TSV.
3. **Tableau synthétique `#spliceai2_outcomes_table`** (toujours affiché en cas d'impact prédit, exporté dans le PDF MobiDetails) + **tableau complet Top-3 `#spliceai2_full_table`** dans un toggle dédié (`Toggle full SpliceAI2 results`).
4. **Alertes cliniques anti-bruit** :
   * **Brin antisens (`#spliceai2_antisense_alert`)** : lien direct vers la fiche MobiDetails si déjà annotée (`otherIds` + `c.strand`), sinon identifiant(s) `ENSG...` chevauchants lus localement dans `protein_coding_genes.tsv` (lien Ensembl) + pseudo-VCF GRCh38 copiable pour la recherche MobiDetails.
   * **Autres transcrits `NM_` du même gène (`#spliceai2_alt_tx_alert`, `|Δ| ≥ 0.25`)** : alerte uniquement si un autre `NM_` supporté par MobiDetails explique une jonction/perte non annotée sur le `NM` affiché ou possède une géométrie d'exon canonique distincte au site affecté.
5. **Visualiseur interactif `SpliceAI2-visual` (SVG natif, zéro dépendance JS)** :
   * Pistes `Mutant (ALT)`, `Wild-Type (REF)`, `1D Sites (ALT)` (échelle stricte `0.0–1.0` uniquement sur les scores réels du TSV), modèle génique RefSeq, et **piste nucléotidique `A C G T` à la demande (Option B via `POST /spliceai2_seq` sur `hg38.2bit`)**.
   * Navigation fluide 1:1 (espace compressé global monotone `u(g) ↔ g(u)`, `<clipPath>`, zoom `+/-`, `±45 bp`, `Reset`, `All exons`, `Ctrl+molette`, export **SVG** avec watermark `MobiDetails - SpliceAI2 Visual`).

### Contrats préservés (zéro régression)
* **Zéro nouvelle dépendance** Python (`requirements.txt` inchangé - réutilise `tabix`, `twobitreader`, `Flask-WTF`, `PyYAML`, `psycopg2`) ni JavaScript (ES5 pur, W3.CSS natif, DataTables 1.11.5 existant).
* **Compatibilité Python 3.6.8 stricte** (vérifiée via `ast.parse(..., feature_version=(3, 6))` sur tous les `.py` : aucun opérateur `:=`, aucune annotation PEP 604/585, formatage `.format()`).
* **Contrat JSON `external_data` inchangé** : toutes les nouvelles structures vivent exclusivement dans `internal_data['splicingPredictions']` (`spliceai2SummaryColor`, `spliceai2Top1D`, `spliceai2Visual`, `spliceai2Antisense`, `spliceai2AltTranscripts`).
* **Routes de création et `SpliceAI-visual` historique intacts** : zéro modification sur `api_variant_g_create`, `api_create_vcf_str`, le bedGraph SpliceAI v1.3, IGV.js, ou AbSplice.
* **Style et sécurité** : code aligné sur les conventions de MobiDetails, nouveaux panneaux d'alerte auto-échappés par Jinja2 (sans `{% autoescape false %}`), validation regex stricte et protection CSRF sur la nouvelle route AJAX.

---

## 2. Inventaire complet des fichiers modifiés / ajoutés (vs `origin/master`)

| Fichier | Type | Rôle | Diff vs `master` |
|---|---|---|---|
| `MobiDetailsApp/sql/md_resources.yaml` | Modifié | Ajout de `urls.ensembl_g` pour les liens Ensembl Gene de l'alerte antisens | `+1` |
| `MobiDetailsApp/md_utilities.py` | Modifié | Tabix SpliceAI2 strand-aware, cache `protein_coding_genes.tsv`, lecture 1-open `{GENE}.json`, parseur 84 colonnes + règles d'épissage, détecteur anti-bruit autres `NM_` *(+ 2 correctifs `mddev`-only à retirer avant prod)* | `+1634 / -?` |
| `MobiDetailsApp/api.py` | Modifié | Clés `internal_data`, `c.strand` dans `otherIds`, `canonical`/`variant_creation` dans `result_all_genes`, appels SpliceAI2 dans `variant()` | `+142` |
| `MobiDetailsApp/ajax.py` | Modifié | Nouvel endpoint `POST /spliceai2_seq` (tranches GRCh38 `≤ 600 bp` depuis `hg38.2bit` via `twobitreader`) | `+61 / -1` |
| `MobiDetailsApp/templates/md/variant.html` | Modifié | Alertes antisens & autres `NM_`, tableaux `#spliceai2_outcomes_table` et `#spliceai2_full_table`, barre d'outils et conteneur SVG `#sai2_visual_block` | `+209` |
| `MobiDetailsApp/templates/base.html` | Modifié | Cache-busting `?20261211` sur `md.css` | `+1 / -1` |
| `MobiDetailsApp/static/javascript/md_variant.js` | Modifié | Export PDF `#spliceai2_outcomes_table`, moteur Sashimi SVG complet (carte globale `u(g)`, `<clipPath>`, zoom/pan 1:1, export SVG, piste `A C G T` + cache 500 bp) | `+1918` |
| `MobiDetailsApp/static/styles/md.css` | Modifié | Styles W3.CSS-compatibles pour `#sai2_toolbar`, `#sai2_plot_wrap`, `#sai2_hover_tip`, `.sai2-dragging`, `#spliceai2_outcomes_table`, `.sai2-seq-base` | `+143` |
| `tests/test_md_utilities.py` | Modifié | 6 tests unitaires purs SpliceAI2 (brin `-`, pseudo-exon, *MET* Exon 14 réel, antisens `MUTYH`/`TOE1`, 1-open VV JSON, autres `NM_` anti-bruit) | `+716` |
| `tests/test_spliceai2_seq.py` | **Nouveau** | 22 tests unitaires isolés pour `POST /spliceai2_seq` (validation, CSRF, 0-based `twobitreader`, 400/404/405/503, `plotData.ref/alt`) | `+445` |
| `tests/test_spliceai2_acgt_js.js` | **Nouveau** | 10 tests Node.js (`vm.runInNewContext`) pour la piste `A C G T` (`+`/`−` `GT`/`AG`, `True Genomic Scale`, couleurs IGV, indels `revcomp`, contrôle `REF`, cache 500 bp) | `+671` |

---

## 3. Architecture Backend - Détail fonction par fonction

### 3.1 `MobiDetailsApp/md_utilities.py`

#### Lecture tabix SpliceAI2 (`get_value_from_tabix_file`, lignes 798–1055)
* **Branche `text == 'SpliceAI2'` (lignes 993–1011 et 1030–1048)** :
  * Vérifie la position exacte `record[1] == str(var['pos'])` (indispensable pour les fichiers indels indexés par intervalle).
  * Si `variant_features` contient un brin valide (`'+'` ou `'-'`), conserve la ligne correspondant au brin du transcrit (`sai2_matched`) et mémorise séparément toute ligne sur le brin opposé dont `summary_score >= predictor_thresholds['spliceai2_mid']` (`0.25`) dans `variant_features['_sai2_antisense']` (`sai2_antisense`).
  * Rétro-compatibilité : si aucun brin n'est fourni (ex. tests historiques `test_get_value_from_tabix_file`), retourne directement le premier `record` correspondant à `pos/ref/alt`.
  * *Note `mddev`-only* : le `try / except tabix.TabixError` global aux lignes 800–803 vient du commit `28ad8ee` (à retirer avant prod, voir Section 7).

#### Résolution des gènes chevauchants sur le brin antisens (lignes 3310–3445)
* **`_normalize_sai2_chrom(chrom)`** *(3313–3326)* : normalise `'1'` → `'chr1'`, `'chrMT'` → `'chrM'` sans jamais utiliser `.lstrip('chr')`.
* **`_load_spliceai2_genes_index(tsv_path)`** *(3329–3373)* : lit paresseusement `{spliceai2_folder}/protein_coding_genes.tsv` (`gene_id\tchrom\tgene_start\tgene_end\tstrand`, coordonnées GENCODE 1-based fermées), stocke un index `{(chrom, strand): [(start, end, ensg_id), ...]}` dans `_SPLICEAI2_GENES_CACHE[tsv_path]` avec invalidation automatique sur `os.stat(tsv_path).st_mtime`. Supprime l'éventuel suffixe `.version` des `ENSG`, valide `^ENSG\d+$`, et dégrade proprement en `{}` si le fichier est absent/illisible (sans empoisonner le cache).
* **`get_spliceai2_antisense_genes(chrom, pos, ref, strand, tsv_path=None)`** *(3376–3398)* : teste le chevauchement 1-based fermé `gene_start <= var_end and var_start <= gene_end` où `var_end = var_start + max(1, len(ref)) - 1` (couvre SNVs et délétions).
* **`build_spliceai2_antisense_info(opposite_record, pseudo_vcf, other_ids=None, tsv_path=None)`** *(3401–3445)* :
  * Retourne le dictionnaire `internal_data['splicingPredictions']['spliceai2Antisense']` :
    * `chrom`, `pos`, `ref`, `alt`, `strand`, `score`, `color`, `pseudoVcf`,
    * `mdVariants` : fiches déjà présentes dans `other_ids` sur `row['strand'] == opposite_strand` (compatible `dict` et `psycopg2.extras.DictRow`), triées canonique d'abord,
    * `ensgGenes` : résolus via `get_spliceai2_antisense_genes(...)` **uniquement si `mdVariants` est vide**.

#### Lecture unique de `{GENE}.json` (lignes 3448–3510)
* **`_extract_vv_tx_exons(vv_transcript, ncbi_chr)`** *(3448–3474)* : extrait `tx_start`, `tx_end` et `exons` (`num`, `start`, `end` triés par `num`) pour `ncbi_chr`.
* **`get_gene_exons_from_vv_json(gene_symbol, transcript, ncbi_chr, allowed_transcripts=None)`** *(3477–3503)* : ouvre `VariantValidator/genes/{gene_symbol}.json` **une seule fois** et retourne `(current_tx_info, alt_tx_map)` où `alt_tx_map` contient les autres transcrits `NM_` autorisés (filtrés sur la table `gene` MobiDetails).
* **`get_exons_from_vv_json(gene_symbol, transcript, ncbi_chr)`** *(3506–3510)* : wrapper 100 % rétro-compatible appelant `get_gene_exons_from_vv_json(..., allowed_transcripts=set())[0]`.

#### Décodage du TSV 84 colonnes et classification des conséquences (lignes 3513–4520)
* **`_sai2_signed_int(val)`** *(3513–3517)* : formate un décalage signé (`+129`, `-79`, `+0`).
* **`_decode_spliceai2_blocks(record, pos_int)`** *(3520–3617)* :
  * Décode les 4 blocs 1D (colonnes `5..52` : `DG`, `DL`, `AG`, `AL` × Top-3) et les 2 blocs 2D (colonnes `53..82` : `JG`, `JL` × Top-3).
  * Filtre les emplacements vides (`delta == -0.0` / `dist == -32761`) via `delta > 0.0`.
  * Convention de coordonnée vérifiée sur le dataset réel : **`gPos = pos_int + dist`** sur les deux brins `+` et `-` (SNVs et indels).
  * Note scientifique : les usages prédits dans le TSV SpliceAI2 sont transformés en **racine cubique** (`usage^(1/3)`, cf. preprint Methods p. 22) ; le code les affiche fidèlement en `from WT to MT` sans jamais les convertir abusivement en « % de lectures RNA-seq ».
* **`_find_spliceai2_exon_site(g_pos, tx_exons, strand, tx_start, tx_end, site_type)`** *(3620–3674)* :
  * Projette une coordonnée intronique STAR 1-based (`c5` / `c3`, toujours située à **±1 bp à l'extérieur** de `[exon.start, exon.end]`) sur les exons du transcrit.
  * Retourne `(exon_index, shift_bp)` où `shift_bp == 0` indique une coïncidence exacte avec la borne canonique, un décalage négatif une troncature d'exon, un décalage positif une extension intronique, ou `(-1, None)` si hors fenêtre locale (`> 500 bp` ou hors transcrit).
* **`_vcf_indel_seg_adj(pos_int, ref_seq, alt_seq, seg_lo, seg_hi)`** *(3677–3709)* : ajuste le calcul exact de `Δbp` (et donc du cadre de lecture `multiple of 3 bp` vs `not a multiple of 3 bp`) lorsqu'une insertion ou délétion VCF tombe à l'intérieur d'un segment exonique étendu, tronqué ou sauté.
* **`parse_spliceai2_record(record, pos, ref, alt, strand, vv_tx_info, transcript_id, c_name)`** *(3712–4520)* :
  * Applique les règles géométriques déterministes (sans aucune hypothèse hors TSV) :
    1. **Garde-fous d'entrée** : `< 84` colonnes, absence de `{GENE}.json` (bascule en vue 1D/coordonnées brutes), variant/jonctions hors bornes `[tx_start, tx_end]`.
    2. **Couplage pseudo-exon (cryptic exon)** : deux `JG` formant un pont `(Exon i → site 3'ss intronic)` + `(site 5'ss intronic → Exon i+1)` dans le même intron, orientés `5'→3'` avec longueur exonique entre `20 bp` et `500 bp` → fusionnés en un seul outcome `Cryptic exon (Exon i-Exon i+1)` avec taille et impact cadre de lecture exacts.
    3. **Gains de jonction (`JG`)** :
       * **Saut d'exon simple ou multi-exons** (`d_idx` et `a_idx` canoniques avec `a_idx > d_idx + 1`) : somme des longueurs des exons sautés (`-Δbp`, multiple de 3 ou non).
       * **Site 5'ss / 3'ss cryptique ou alternatif** (un bout canonique, l'autre décalé sur l'exon adjacent) : troncature (`-bp`) ou extension (`+bp`) avec signe, taille et cadre de lecture (`multiple of 3 bp, frame-preserving length; check PTC` ou `not a multiple of 3 bp, frameshift if coding`).
       * **Renforcement canonique** (`a_idx == d_idx + 1`, `d_shift == a_shift == 0`).
       * **Gain intra-insertion** (indels où `dist` tombe à l'intérieur de la séquence insérée).
       * **Jonction non annotée (`Junction gain (dDist->aDist)`)** si aucune borne canonique ne correspond.
    4. **Pertes de jonction (`JL`)** : `Canonical loss (Exon i->Exon i+1)` ou `Unannotated junction loss (dDist->aDist)`.
    5. **Fallback 1D seul** : si aucun événement 2D significatif n'existe mais qu'un `DG`/`DL`/`AG`/`AL` ≥ `0.10` est présent.
    6. **Construction factuelle de `plotData`** :
       * Exons canoniques locaux + `altScale` proportionnel à la perte de jonction uniquement sur les exons sautés/perdus (les exons flanquants restent à `1.0`), `exts`, `truncs`, `pseudo_exons`.
       * Jonctions `altJxns` / `refJxns` : les jonctions canoniques de contexte absentes du Top-3 TSV sont explicitement marquées `unmeasured: True` (jamais de faux score chiffré `0.95` affiché !).
       * Sites `sites1D` : seuls les vrais sites présents dans les blocs 1D du TSV portent une barre chiffrée ; les bornes canoniques non mesurées portent `unmeasured: True` (simple encoche grise sous `0.0`).
       * `ref` et `alt` (majuscules) ajoutés dans `plotData` pour le contrôle strict `REF` et le surlignage `REF > ALT` de la piste nucléotidique.
       * Libellés programmatiques courts `optLabel` pour le sélecteur `Display:`.

#### Détecteur anti-bruit d'autres transcrits `NM_` (lignes 4523–4889)
* **`_build_sai2_tx_anchors(vv_tx_info, strand)`** *(4523–4564)* : calcule les ancres STAR `c5`/`c3`, `canon_jxns` et les signatures d'exons **`(c3, c5)`** (invariantes aux variations de longueur 5'/3' UTR entre versions RefSeq comme `NM_000245.3` vs `NM_000245.4`, mais sensibles à une conversion exon terminal ↔ interne comme *USH2A* Exon 21).
* **`find_spliceai2_alt_transcripts(...)`** *(4567–4889)* :
  * Seuil strict : `min_delta = predictor_thresholds['spliceai2_mid']` (`0.25`) sur `JG`/`JL` (hors gains intra-insertion) et pertes 1D `DL`/`AL`.
  * **5 déclencheurs cliniques objectifs** :
    * **(a)** Site d'une jonction 2D ou d'une perte 1D (`≥ 0.25`) absent des bornes canoniques du `NM` courant mais coïncidant exactement (`±1 bp`) avec une borne canonique de `NM_alt` (couvre aussi les variants hors bornes d'un `NM` court).
    * **(b1)** Saut d'exon(s) sur `NM_alt` impliquant un exon dont `(c3, c5)` n'existe pas dans le `NM` courant (ex. *MET* Exon 10 `+54 bp`, exon cassette).
    * **(b2)** Site cryptique/décalé sur un exon de `NM_alt` dont `(c3, c5)` diffère du `NM` courant.
    * **(b3)** Jonction canonique adjacente sur `NM_alt` non canonique sur le `NM` courant.
    * **(b4)** Jonction canonique adjacente (`≥ 0.25`) sur `NM_alt` touchant un exon flanquant dont `(c3, c5)` diffère du `NM` courant (ex. *USH2A* `JL(Ex20→Ex21)` terminal vs interne, *MET* `JL(Ex9→Ex10)`).
  * **Anti-bruit & tri** : aucun déclenchement si la géométrie locale est identique (ex. *MET* Exon 14 sur `NM_000245.4` vs `NM_000245.3` / `NM_001127500.3` ⇒ `[]`). Déduplication par signature géométrique locale `(matched_site_sigs, affected_exon_sigs)`, tri par priorité `MANE Select > MANE Plus Clinical > MD canonical > RefSeq Select > version NM > déjà en base > max_delta`, plafonné à 5 transcrits.

### 3.2 `MobiDetailsApp/api.py`
Dans `variant(variant_id=None, caller='browser', api_key=None)` :
* **Lignes 512–516** : ajout des 5 clés `internal_data['splicingPredictions']` (`spliceai2SummaryColor`, `spliceai2Top1D`, `spliceai2Visual`, `spliceai2Antisense`, `spliceai2AltTranscripts`).
* **Ligne 634** (`result_all_genes`) : `SELECT refseq, canonical, variant_creation FROM gene WHERE gene_symbol = %s ORDER BY number_of_exons DESC`.
* **Ligne 784** (`otherIds`) : ajout de `, c.strand` au `SELECT` existant.
* **Lignes 813–814** : ajout de `and res_id['gene_symbol'] == external_data['gene']['symbol']` sur le calcul de `mapped_canonical` (évite qu'un gène canonique sur le brin opposé présent dans `otherIds` masque le bouton canonique du gène courant).
* **Lignes 1679–1795** (bloc `# SpliceAI2`) :
  * Copie légère `spliceai2_vf = dict(variant_features)` avec `strand` pour ne pas muter `variant_features`.
  * Requête tabix directe sur `{snv|indel}/chr{chr}.filtered.tsv.bgz` (évite le double lookup BED lorsqu'un score non nul est présent ; ne consulte `snv/spliceai2_covered.bed.gz` que sur `'No match in SpliceAI2'` pour un SNV afin de distinguer `0.0` couvert vs non scoré ; pour un indel absent du TSV filtré, affiche explicitement `'Indel not present in SpliceAI2 precomputed non-zero dataset'`).
  * Pour `caller == 'browser'` : appelle `build_spliceai2_antisense_info`, `get_gene_exons_from_vv_json` (1 seule ouverture disque), `parse_spliceai2_record`, et `find_spliceai2_alt_transcripts`.

### 3.3 `MobiDetailsApp/ajax.py`
* **`POST /spliceai2_seq`** → `spliceai2_seq()` *(lignes 3196–3255)* :
  * Protégé automatiquement par `csrf.init_app(app)` (`GET` retourne HTTP `405`). Zéro accès PostgreSQL.
  * Validation regex stricte : `chrom` ∈ `^(?:[1-9]|1[0-9]|2[0-2]|X|Y|M)$`, `start`/`end` ∈ `^[1-9]\d{0,9}$`, `1 <= start <= end`, `end - start + 1 <= 600` (`400` JSON sinon).
  * Ouvre `'{0}.2bit'.format(md_utilities.local_files['human_genome_hg38']['abs_path'])` via `twobitreader.TwoBitFile` (`503` si fichier absent/illisible, `404` si chromosome absent, `400` si `start > chrom_len`, clamp `end` à `chrom_len`, fermeture propre du handle dans `finally`).
  * Retourne la tranche exacte 0-based `current_chrom[start_int - 1 : clamped_end].upper()` au format JSON `{'chrom', 'start', 'end', 'seq'}`.

---

## 4. Architecture Frontend - Templates, CSS & JavaScript

### 4.1 `MobiDetailsApp/templates/md/variant.html` & `base.html`
* **`base.html` (ligne 14)** : ajout du paramètre de cache `?20261211` sur `md.css`.
* **`variant.html`** :
  * **Lignes 1204–1212** : texte d'introduction enrichi décrivant `SpliceAI2 outcomes` (`2D Junction Δ`, `1D Site Δ`, `Predicted consequence`) et `Show More...`.
  * **Lignes 1217–1245** (`#spliceai2_antisense_alert`) : panneau W3.CSS `w3-pale-red` auto-échappé affichant soit les liens directs `url_for('api.variant', ...)` sur le brin opposé (`hgvs_prefix|trim` + badge `MD canonical`), soit les liens Ensembl `ENSG...` + `<code>pseudoVcf</code>` copiable.
  * **Lignes 1271–1283** : ligne `spliceAI2 Summary:` dans `#splicing_table` (avec tag `spliceai2Top1D`).
  * **Lignes 1320–1342** (`#spliceai2_outcomes_table`) : tableau 4 colonnes à largeurs explicites `34% / 20% / 16% / 30%`, transitions `from X to Y`, statut cadre de lecture en `<strong>`.
  * **Lignes 1343–1386** (`#spliceai2_alt_tx_alert`) : panneau W3.CSS `w3-sand` auto-échappé listant les autres `NM_` pertinents (`|Δ| ≥ 0.25`) avec lien direct (`otherIds`), réutilisation protégée (`:visible` + `#result_display.length`) du bouton `#annnotation_launcher` pour un canonique non encore créé, ou lien `md.gene` pour un non-canonique.
  * **Lignes 1412–1416 & 1554–1588** : bouton `Toggle full SpliceAI2 results` et tableau `#spliceai2_full_table` (Top-3 par catégorie 1D/2D).
  * **Lignes 1589–1635** (`#sai2_visual_block`) : barre d'outils `#sai2_toolbar` (`Display:`, `Scale:` `Compressed View` / `True Genomic Scale`, boutons `-`, `+`, `±45 bp`, `Reset`, `All exons`, `SVG`), `<svg id="sai2_svg" viewBox="0 0 980 386">`, `#sai2_hover_tip`, `#sai2_readout_line`, et variables inline `sai2_visual_data`, `sai2_seq_url`, `sai2_csrf_token`.

### 4.2 `MobiDetailsApp/static/javascript/md_variant.js` (ES5 strict)
* **Intégration existante (lignes 1676, 1703–1736, 1994–1996, 2151–2153)** :
  * Garde `#splicing_table` visible si une ligne SpliceAI2 est présente.
  * Colore correctement les scores SpliceAI2 dans l'export PDF (`convert_dt`) et inclut `#spliceai2_outcomes_table` dans le PDF.
  * Lance `init_spliceai2_visual(sai2_visual_data)` au `$(document).ready`.
* **Moteur Sashimi SVG (lignes 2156–4045)** :
  * **Espace compressé global monotone (`build_sai2_coord_map`, `build_spliceai2_scale`)** : construit une bijection `g_to_u` ↔ `u_to_g` **une seule fois à l'initialisation** (exons ≤ 400 bp et bords d'exons géants à 1:1, bulle variant `[pos-55, var_end+55]`, sites mesurés `±40 bp`, compression logarithmique constante des introns et de l'intérieur des très grands exons). Garantit un glissement **1:1 exact au pixel** sans effet élastique ni saut sur les deux brins (`+` et `−` inversé).
  * **Clipping & géométrie (`render_spliceai2_sashimi`, `assign_sai2_tiers`, `sai2_solve_bezier_t`)** : `<clipPath id="sai2_plot_clip">` (`x=64..956, y=18..386`), ancres d'exons et d'arcs non clampées (les arcs sortant du cadre restent accrochés au coin supérieur réel de leur exon hors-champ), tiers figés à l'init, badges de score recalculés sur la portion visible de l'arc pour ne jamais être coupés, survol délégué coupé pendant le drag (`.sai2-dragging`), rendu synchronisé via `requestAnimationFrame`.
  * **Zoom & Export SVG (`zoom_spliceai2_plot`, `zoom_spliceai2_base`, `reset_spliceai2_zoom`, `full_spliceai2_zoom`, `download_spliceai2_svg`)** : zoom minimal `40 bp` / `40 u`, `±45 bp` centré sur le variant, `Ctrl+molette` centré sur le curseur, export SVG autonome fond blanc (`980 × 400`) avec watermark discret **`MobiDetails - SpliceAI2 Visual`** (`y=393`) uniquement dans le fichier téléchargé.
  * **Piste bases nucléotidiques `A C G T` (`sai2_compute_seq_segments`, `sai2_needed_seq_chunks`, `sai2_fetch_seq_chunks`, `sai2_verify_ref_against_cache`, `sai2_format_variant_alt`, `render_sai2_seq_track`)** :
    * Affichage automatique par segment dès `≥ 7.5 px/bp` (bande discrète `#f1f5f9` `···` sur les segments compressés adjacents ; message sobre en vue dézoomée).
    * Couleurs IGV (`A=#009600`, `C=#0000cc`, `G=#d17105`, `T=#cc0000`, `N=#777777`).
    * Orientation exacte : `GRCh38 (+)` en vue non inversée ; **complément base-à-base** sur brin `−` inversé (`5'→3' (−)`) pour lire directement `GT` (donneur) et `AG` (accepteur), + `revcomp` sur les étiquettes de délétions, insertions (`x_of(pos + 0.5)`) et indels complexes.
    * Cache par blocs déterministes de 500 bp, debounce (`90 ms` drag / `30 ms` repos), déduplication `seq_inflight`, protection `seq_epoch`, en-tête `X-CSRFToken` par requête (sans toucher `$.ajaxSetup`), verrouillage `503` / cooldown 10 s, et **vérification stricte `fetched_ref === data.ref`** (y compris à cheval sur 2 blocs) avant tout affichage.

### 4.3 `MobiDetailsApp/static/styles/md.css` (lignes 136–279)
* Styles sobres alignés sur la charte W3.CSS de MobiDetails (`#f4f6f8`, `#337AB7`, `#2196F3`, `#d0d7de`) pour `#sai2_toolbar`, `.sai2-select`, `.sai2-zoom-btn`, `#sai2_plot_wrap`, `#sai2_hover_tip`, `#sai2_readout_line`, `#sai2_svg.sai2-dragging`, `#spliceai2_outcomes_table td:last-child`, `.sai2-seq-base`.

---

## 5. Données précalculées requises sur le serveur (aucune nouvelle ressource à installer)

Toutes les ressources sont déjà présentes dans l'arborescence standard `/data/MobiDetails/resources/` :
1. **SpliceAI2 TSV + index + BED** (`local_files['spliceai2_folder']` = `/static/resources/spliceai/v2/GRCh38/`) :
   * `snv/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`) et `snv/spliceai2_covered.bed.gz` (+ `.tbi`)
   * `indel/chr{1..22,X,Y}.filtered.tsv.bgz` (+ `.tbi`)
   * `protein_coding_genes.tsv` *(optionnel - dégradation gracieuse si absent)*
2. **Exons RefSeq** (`local_files['variant_validator']`) : `{GENE}.json`.
3. **Génome de référence GRCh38** (`local_files['human_genome_hg38'] + '.2bit'`) : `hg38.2bit` *(déjà requis par MobiDetails ; dégradation HTTP 503 propre si absent)*.

---

## 6. Suite de tests automatisés & vérifications

Tous les nouveaux tests sont **autonomes** (aucune connexion PostgreSQL, aucun accès requis à `/data/MobiDetails`) :

```bash
# 1. Vérification syntaxique Python 3.6 & ES5
node --check MobiDetailsApp/static/javascript/md_variant.js

# 2. Tests unitaires JS (piste A C G T, brins +/- GT/AG, indels revcomp, cache 500 bp, REF check) - 10/10
node tests/test_spliceai2_acgt_js.js

# 3. Tests unitaires Flask POST /spliceai2_seq (CSRF, validation, 0-based 2bit, 400/404/405/503) - 22/22
pytest --noconftest tests/test_spliceai2_seq.py -v

# 4. Tests unitaires Python SpliceAI2 (sur mddev avec le venv MobiDetails) - inclut les 11 tests tabix existants + 6 nouveaux tests purs
PYTHONPATH=. ./venv/bin/pytest tests/test_md_utilities.py -k "SpliceAI2 or spliceai2 or vv_json" -v
```

---

## 7. Modifications spécifiques à `mddev` (À NE PAS POUSSER en production)

Deux commits sur la branche `hakim/spliceai2-visual` contournent des problèmes de permissions Unix locaux sur le serveur de développement `mddev` (fichiers détenus par `mobidetails:mobidetails` en `chmod 700` illisibles par l'utilisateur `hakim`) :

| Commit SHA | Fichier & fonction | Changement `mddev`-only | Raison locale sur `mddev` |
|---|---|---|---|
| **`0cd3b58`** | `MobiDetailsApp/md_utilities.py` → `check_position_in_bed` (l. 6007) | `except FileNotFoundError:` → `except (FileNotFoundError, PermissionError):` | `/data/MobiDetails/resources/exons_enhancers/hg38_EE.bed` est en `-rwx------` (`mobidetails`), faisant planter la page variant sous l'utilisateur `hakim`. |
| **`28ad8ee`** | `MobiDetailsApp/md_utilities.py` → `get_value_from_tabix_file` (l. 800–803) | `tb = tabix.open(tabix_file)` entouré d'un `try / except tabix.TabixError:` global | L'index `AlphaGenome` est inaccessible sur `mddev`, faisant lever `tabix.TabixError` avant d'atteindre le bloc SpliceAI2. |

> **Action requise avant toute PR vers `vidboda/MobiDetails` (`master`)** :
> Reconstruire une branche propre à partir de `origin/master` (`d38ec39`) **sans** ces 2 hunks (ou les réverter explicitement), puis organiser la PR en commits atomiques lisibles pour la relecture de David :
> 1. **Commit 1 (Backend SpliceAI2 core + alertes)** : `md_resources.yaml`, `md_utilities.py` (hors `0cd3b58`/`28ad8ee`), `api.py`, `tests/test_md_utilities.py`.
> 2. **Commit 2 (Frontend tableaux, alertes & Sashimi SVG)** : `variant.html`, `base.html`, `md.css`, `md_variant.js` (hors piste ACGT) ou groupé proprement.
> 3. **Commit 3 (Piste nucléotidique `A C G T` Option B)** : `ajax.py`, ajout `ref`/`alt` dans `plotData`, section `A C G T` de `md_variant.js` / `variant.html` / `md.css`, `tests/test_spliceai2_seq.py`, `tests/test_spliceai2_acgt_js.js`.
