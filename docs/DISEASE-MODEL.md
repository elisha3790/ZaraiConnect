# Disease model: what it is and what it is not

Trained 29 Nov 2026 on a laptop CPU with `ml-service/training/train_disease.py` (MobileNetV2, ImageNet weights, 6 epochs head + 6 epochs fine-tune, 224 px, augmentation). Weights: `ml-service/models/disease_model.keras` (23 MB). Metrics: `ml-service/reports/disease_metrics.json`.

## Result

**Test accuracy 91.8 %** on 453 held-out images (random 70/15/15 split per class), 10 classes.

| Class | Precision | Recall | Test images |
|---|---|---|---|
| cotton__bacterial_blight | 0.97 | 1.00 | 37 |
| cotton__healthy | 0.86 | 1.00 | 38 |
| cotton__leaf_curl_virus | 1.00 | 0.89 | 64 |
| maize__cercospora_leaf_spot | 0.58 | 0.93 | 15 |
| maize__common_rust | 1.00 | 1.00 | 35 |
| maize__healthy | 1.00 | 1.00 | 34 |
| maize__northern_leaf_blight | 0.91 | 0.69 | 29 |
| rice__bacterial_leaf_blight | 0.89 | 0.96 | 67 |
| rice__brown_spot | 0.90 | 0.93 | 67 |
| rice__leaf_blast | 0.95 | 0.82 | 67 |

## Training data (all public, downloaded from Hugging Face; not redistributed in this repo)

| Crop | Source | Licence | Images used |
|---|---|---|---|
| Rice | `Project-AgML/rice_leaf_disease_classification_india` (Bacterial blight, Blast, Brown spot; Tungro skipped) | CC BY 4.0 | 450 per class (capped) |
| Cotton | `Project-AgML/cotton_leaf_disease_classification_bangladesh_2`, raw config (Bacterial blight, Curl virus, Healthy; other classes skipped) | CC BY 4.0 | 250–431 |
| Maize | `BrandonFors/Plant-Diseases-PlantVillage-Dataset`, test split, the four corn classes (PlantVillage, Mohanty et al. 2016) | CC0 | 102–238 |

Cite the original dataset papers in the FYP report.

## Leaf photo validation

The original disease head assigns a score to every trained class for any decodable input. Its score measures relative support among those classes. The scanner now checks photo quality and runs a separate five-class leaf validator on the full photo and its center crop before calling the disease head. The validator fits a small linear model on frozen MobileNetV2 features to distinguish cotton, maize, rice, other leaves, and non-leaf images. Both views must identify the same supported crop and meet its validation threshold. Selecting a crop cannot override the check. The disease head then requires the same top label across all three views.

The validator was fitted with small subsets of AgML, PlantDoc, COCO128, and the local wheat archive. The crop thresholds were selected on calibration samples and five initial failures reserved for development. The follow-up evaluation excludes those five examples. It released no label on 70 unrelated images or 62 unsupported-leaf images. It returned a label on 73 of 148 supported images, of which 67 matched the dataset label. The previous head labeled all 148 supported photos, with 127 correct top labels. These results describe the tested photos. Some datasets overlap with the disease model's training sources, and field performance remains unverified.

The validator is a separate, 25 KB artifact tied to the SHA-256 of the existing disease weights. Set `DISEASE_LEAF_GATE_PATH` to the artifact path in the ML process, or provision the reviewed artifact as `disease_leaf_gate.npz` in `MODELS_DIR` for deployment. A missing or incompatible validator disables disease scans and leaves price prediction available. Check `disease_model.leaf_validation_loaded` in `/health` after startup.

On this Windows workstation the fitted artifact and benchmark are kept on the dedicated D: drive.

```powershell
$env:DISEASE_LEAF_GATE_PATH = 'D:\Study\Wheat dataset\zarai-leaf-gate-20261202\disease_leaf_gate_v2.npz'
```

## Limits you must state in the report

1. **Wheat is outside the installed model's coverage.** The scan screen lists crops from the loaded model. Rice leaf smut, healthy rice and cotton Fusarium wilt also have reference guides without trained outputs.
2. **Auto match shows tentative candidates.** Treatment guidance requires selecting a supported crop, agreement across three views of the photo and a minimum raw score of 60% on each view (80% for healthy results). Rice requires visible symptoms while the healthy class is unavailable. Maize requires a farmer-reported leaf sign consistent with the match. The classifier can give high scores to photos outside its training classes.
   In a focused external [PlantDoc](https://github.com/pratikkayal/PlantDoc-Dataset) check, the original top label matched 7 of 16 maize images. Five of twelve predictions clearing the original single-view threshold matched the dataset label. Three of ten clearing the new stability check matched. The check withheld two correct suggestions and none of the seven eligible wrong suggestions on this set. The maize field-sign check therefore governs whether to show treatment guidance. The sample does not establish field accuracy or verify the result of a farmer’s symptom report.
3. **The 91.8 % is an optimistic number.** The split is per image, not per leaf. PlantVillage has several photos of the same leaf, and the rice and cotton sets may contain near-duplicates, so test images can resemble training images. Photos from these sets are also cleaner than a farmer's phone photo. Real-field accuracy will be lower. Test on 20–50 of your own phone photos of real leaves and report that number separately.
4. **Small classes:** `maize__cercospora_leaf_spot` has only 102 images (precision 0.58) and northern leaf blight recall is 0.69. More images would help.
5. The treatment advice shown after a diagnosis is still unreviewed (`reviewed: false`); see [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md).

See the [functionality audit](DISEASE-AUDIT.md) for the current scan behavior and external sample results.

## Reproduce

```powershell
cd ml-service
py -3.11 -m venv .venv; .venv\Scripts\pip install -r requirements.txt
# put images in data/disease/<label>/ (labels in labels.json), then
.venv\Scripts\python training\train_disease.py --epochs 6 --fine-tune-epochs 6
```
