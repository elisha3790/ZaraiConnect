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

## Limits you must state in the report

1. **Wheat is not covered.** No public wheat disease *classification* dataset was available without a login. The 7 wheat classes have treatment entries but no model output. Selecting "Wheat" in the app returns "not available yet" instead of guessing. Wheat is Pakistan's main crop, so this is the most important gap. Rice `leaf_smut`, rice `healthy` and cotton `fusarium_wilt` are also untrained. 10 of the 20 classes have a model.
2. **Wheat leaves with "unknown crop" selected will be misread** as one of the 10 trained classes. The app asks for a confidence of at least 50 % before showing advice, which reduces but does not remove this.
3. **The 91.8 % is an optimistic number.** The split is per image, not per leaf. PlantVillage has several photos of the same leaf, and the rice and cotton sets may contain near-duplicates, so test images can resemble training images. Photos from these sets are also cleaner than a farmer's phone photo. Real-field accuracy will be lower. Test on 20–50 of your own phone photos of real leaves and report that number separately.
4. **Small classes:** `maize__cercospora_leaf_spot` has only 102 images (precision 0.58) and northern leaf blight recall is 0.69. More images would help.
5. The treatment advice shown after a diagnosis is still unreviewed (`reviewed: false`); see [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md).

## Reproduce

```powershell
cd ml-service
py -3.11 -m venv .venv; .venv\Scripts\pip install -r requirements.txt
# put images in data/disease/<label>/ (labels in labels.json), then
.venv\Scripts\python training\train_disease.py --epochs 6 --fine-tune-epochs 6
```
