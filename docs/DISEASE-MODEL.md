# Disease model: what it is and what it is not

Retrained 2 Dec 2026 on a laptop CPU (no GPU) with `ml-service/training/train_disease.py`. MobileNetV2 with ImageNet weights, 224 px input, preprocessing built into the model. Weights: `ml-service/models/disease_model.keras` (9.7 MB). Metrics: `ml-service/reports/disease_metrics.json`. Old-versus-new comparison: `ml-service/reports/disease_comparison.json`. The previous 10-class model is kept locally as `models/disease_model.keras.prev`, along with its labels and metrics. These backups are git-ignored.

## Classes (15)

| Crop | Classes |
|---|---|
| Wheat (new) | `wheat__brown_rust`, `wheat__yellow_rust`, `wheat__septoria`, `wheat__healthy` |
| Rice | `rice__bacterial_leaf_blight`, `rice__brown_spot`, `rice__leaf_blast`, `rice__healthy` (new) |
| Maize | `maize__cercospora_leaf_spot`, `maize__common_rust`, `maize__northern_leaf_blight`, `maize__healthy` |
| Cotton | `cotton__bacterial_blight`, `cotton__leaf_curl_virus`, `cotton__healthy` |

Every class has an English and Urdu guide in `backend/src/data/treatments.js`. Every crop now has a healthy class, so rice scans no longer need the farmer to confirm symptoms. The backend reads `healthy_class_supported` from the service.

## Training data (public; downloads are git-ignored under `ml-service/data/`)

Built by `training/build_disease_dataset.py`. The script caps each class at 750 images and alternates between sources so no single dataset dominates a class. It drops images smaller than 64 px. It removes near-duplicates: images with the same perceptual hash under any flip or 90° rotation count as duplicates. The train/val/test split is fixed (70/15/15) in `data/disease/manifest.json`.

| Source | Used for | Images kept |
|---|---|---|
| [Project-AgML/rice_leaf_disease_classification_india](https://huggingface.co/datasets/Project-AgML/rice_leaf_disease_classification_india) (CC BY 4.0) | rice BLB / brown spot / blast | 91 / 144 / 116 |
| [Project-AgML/paddy_disease_classification](https://huggingface.co/datasets/Project-AgML/paddy_disease_classification) (Paddy Doctor, Petchiammal et al. 2022, field photos) | rice BLB / brown spot / blast / healthy ("normal") | 366 / 365 / 375 / 741 |
| [Project-AgML/cotton_leaf_disease_classification_bangladesh_2](https://huggingface.co/datasets/Project-AgML/cotton_leaf_disease_classification_bangladesh_2), raw config (CC BY 4.0) | cotton bacterial blight / curl virus / healthy | 250 / 431 / 252 (all usable images) |
| [BrandonFors/Plant-Diseases-PlantVillage-Dataset](https://huggingface.co/datasets/BrandonFors/Plant-Diseases-PlantVillage-Dataset), **train** split (PlantVillage, CC0) | maize gray leaf spot / common rust / NLB / healthy | 411 / 646 / 575 / 748 |
| [PlantDoc](https://github.com/pratikkayal/PlantDoc-Dataset) `train/` corn folders (field photos, pinned commit) | maize gray leaf spot / common rust / NLB | 61 / 101 / 169 (train/val only) |
| Local wheat archive `D:\Study\Wheat dataset\archive.zip` (`Dataset/<class>/` layout of the public Kaggle wheat leaf-disease compilation; confirm its licence before citing) | wheat brown rust / yellow rust / septoria / healthy | 640 / 682 / 348 / 744 (loose smut skipped: it is a head disease) |

The result is 8,256 images: 5,763 train, 1,263 validation and 1,230 test. Deduplication removed about 780 rotated or flipped copies from the rice disease classes, almost all from the rice-India set. Those copies inflated the old model's 91.8%, because mirrored versions of training images could land in its test split.

## Training

Stage 1 trains a softmax head on cached embeddings from the frozen base (dropout 0.3, class weights, early stopping on validation loss). Validation accuracy reached 0.896.

Stage 2 tried fine-tuning the top 40 MobileNetV2 layers at a low learning rate with augmentation, keeping BatchNorm frozen. Two runs used different settings: strong augmentation at a learning rate of 3e-5, and mild augmentation at 5e-5. Neither beat stage 1 on validation within the CPU time box. The best results were 0.867 after 4 epochs and 0.835, respectively. The checkpoint is selected on validation only, so **the shipped weights are the stage-1 model**. The fine-tuning code (`--fine-tune-epochs`, `--unfreeze`, `--aug`) remains for a longer run on a faster machine.

A diagnostic on validation images showed the cause. Even a horizontal flip lowered the stage-1 head's accuracy from 0.90 to 0.83. The head uses orientation cues specific to each dataset, so augmented fine-tuning first has to unlearn them.

## Results

The held-out test split was never used for training or model selection.

**Shared classes (the old model's 10 classes, 769 identical test images; predictions restricted to those 10 labels)**

| | Old model | New model |
|---|---|---|
| Accuracy | 78.8 % | **89.9 %** |
| Macro F1 | 0.787 | **0.900** |

| Class | Old F1 | New F1 | Test images |
|---|---|---|---|
| cotton__bacterial_blight | 0.951 | 0.964 | 43 |
| cotton__healthy | 0.940 | 0.963 | 39 |
| cotton__leaf_curl_virus | 0.976 | 0.984 | 62 |
| maize__cercospora_leaf_spot | 0.818 | 0.841 | 73 |
| maize__common_rust | 0.981 | 0.995 | 108 |
| maize__healthy | 0.990 | 1.000 | 105 |
| maize__northern_leaf_blight | 0.839 | 0.882 | 100 |
| rice__bacterial_leaf_blight | 0.533 | 0.770 | 73 |
| rice__brown_spot | 0.385 | 0.805 | 79 |
| rice__leaf_blast | 0.462 | 0.795 | 87 |

The old model trained on some of these rice-India and cotton images, which favours it, and the new model still wins on every class. The old model's weak rice scores come mostly from the Paddy Doctor field photos, which it had never seen.

**All 15 classes:** test accuracy **89.0 %** (macro F1 0.889). With the crop restriction the service applies, accuracy is 90.1 %. Per-class F1: wheat brown rust 0.88, yellow rust 0.93, septoria 0.85, healthy 0.95; rice healthy 0.90. The weakest classes are rice BLB, brown spot and blast (0.70–0.77 on all 15 classes), where Paddy Doctor field photos are hard.

**External field photos (never trained on):** the 25 PlantDoc `test/` corn images plus 30 images from the GitHub `aldrin233/RiceDiseases-DataSet`. Old model: 61.8 %, or 65.5 % with the crop restriction. New model: **78.2 %**, or 81.8 % with the crop restriction. Maize common rust recall went from 0.10 to 0.80 and NLB from 0.33 to 0.58. Only 3 gray-leaf-spot images were available, and 1 was correct with either model. The sample is small.

## Leaf photo validation

Before the disease head runs, a separate validator checks photo quality, then classifies the full photo and its centre crop into cotton, maize, rice, wheat, other leaf or non-leaf. It is a logistic regression on the disease model's own pooled embeddings. Wheat is now a supported crop rather than an "other leaf". The validator is tied to the SHA-256 of the model file and was refitted for the new weights with `training/fit_leaf_gate.py`. The file is `ml-service/models/disease_leaf_gate.npz`, and the fit and held-out results are in `ml-service/reports/leaf_gate_metrics.json`.

The refit uses the earlier validation image pool in `D:\Study\Wheat dataset\zarai-leaf-gate-20261202`: COCO, Unsplash and screenshots as non-leaf, and other PlantDoc/PlantVillage species as other leaf. It adds training, validation and test images per class from the new manifest.

The held-out photos ran through the real `DiseaseModel.predict` pipeline, which includes the gate, the three-view stability check and the 60%/80% score floors. No label was released for any of the 71 non-leaf or 60 unsupported-leaf photos. Of 238 supported-crop photos, 120 received a label and 116 of those were correct (96.7 %). The other 118 were withheld as uncertain, which is the intended safe failure. The thresholds are cotton 0.87, rice 0.84, wheat 0.68 and maize 0.60, with a minimum focus of 0.104. The gate is conservative, so expect some clear photos to be asked for a retake. The earlier gate released 73 of 148 supported photos, and 67 of those were correct.

### Decision rule (updated after the gate refit)

The strict rule above answered only about half of clear photos, which reads as "the model does not work" in the app. When the farmer has **chosen the crop** (the normal path, and the only one that shows treatment guidance), `zarai_ml/disease.py` now uses this rule instead:

1. **Non-crop photos stop first.** If the leaf check's average non-leaf + other-leaf score is 0.30 or more, the photo is refused as "not a crop leaf" or "crop not supported".
2. **The chosen crop must be plausible.** The leaf check must give the chosen crop an average score of at least 0.30.
3. **The photo's overall top class must belong to the chosen crop**, so choosing the wrong crop cannot turn a maize leaf into a wheat diagnosis.
4. **Disease decision.** Scores are taken among the chosen crop's classes only, for the photo, its mirror image and a centre crop. The untouched photo plus at least one other view must agree, and the average score must be at least 0.60, or 0.80 for "healthy" (calling a diseased leaf healthy is the costliest mistake).

With no crop chosen, the strict leaf check above still decides the crop, and the app only shows a tentative result.

Measured on 450 held-out test photos (30 per class, the farmer choosing the true crop) and 137 held-out non-crop photos (each tried with all four crops selected):

| | Strict rule | New rule |
|---|---|---|
| Crop photos that get an answer | 58.9 % | 81.8 % |
| Answers that are correct | 97.7 % | 95.7 % |
| Crop photos correctly diagnosed overall | 57.6 % | 78.2 % |
| Non-crop photos that get a diagnosis | 0.4 % | 2.2 % |
| Wrong crop selected, but a diagnosis is given anyway | — | 0.1 % |

The thresholds were chosen on this same sample, so the real-world numbers will be somewhat lower; a field test on fresh phone photos is still needed.

**Deployment:** the old `disease_leaf_gate_v2.npz` matches the old weights only. If `DISEASE_LEAF_GATE_PATH` still points at it, the service will refuse disease scans. Unset that variable, or point it at `ml-service/models/disease_leaf_gate.npz`. Check `disease_model.leaf_validation_loaded` and `classes: 15` in `/health`.

## Limits to state in the report

1. **Lab-to-field gap.** The test numbers come from the same dataset families as training. The external sample is 55 photos. Test on 20–50 of your own phone photos per crop and report that separately.
2. **Fine-tuning did not pay off on a CPU.** The shipped model has a frozen base. Longer fine-tuning with augmentation on a GPU is the obvious next step for field robustness.
3. **Wheat data provenance.** The wheat images come from a local Kaggle-style compilation of mixed sources and sizes. Confirm its licence and cite the original sources. Wheat stem rust, powdery mildew and loose smut have guides but no trained outputs.
4. **Rice diseases are the weakest classes** (F1 0.70–0.80). Cotton has only 250–431 images per class.
5. The disease model has no unknown class. The leaf validator is the only rejection mechanism, and it can still pass an unusual photo.
6. Treatment advice is unreviewed (`reviewed: false`); see [TREATMENT-REVIEW.md](TREATMENT-REVIEW.md).

## Reproduce

```powershell
cd ml-service
.venv\Scripts\pip install -r requirements.txt pyarrow
.venv\Scripts\python training\build_disease_dataset.py --download --wheat-zip "D:\Study\Wheat dataset\archive.zip" --cap 750
.venv\Scripts\python training\train_disease.py --out data\disease_run --reports data\disease_run --fine-tune-epochs 10 --batch 16
.venv\Scripts\python training\evaluate_disease.py --model old=models\disease_model.keras --model new=data\disease_run\disease_model.keras --json reports\disease_comparison.json
# copy the candidate into models\ only if it is better, then refit the validator:
.venv\Scripts\python training\fit_leaf_gate.py --model-dir models --gate-dir "D:\Study\Wheat dataset\zarai-leaf-gate-20261202" --report reports\leaf_gate_metrics.json
```

This machine has 8 GB of RAM, and TensorFlow ran out of memory at batch 32. Use `--batch 16` or lower and close other heavy applications.
