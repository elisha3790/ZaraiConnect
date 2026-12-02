# Crop Disease Detection functionality audit

## Existing functionality verified

An authenticated user can upload a leaf photo through Disease Detection. The Express API forwards the file as multipart data to the Python service. The saved MobileNetV2 model scores the image and returns ranked candidates. The app displays a localized result and treatment card when eligible. MongoDB stores the image path, crop, candidate labels and scores. History is filtered by user and returns up to 50 scans.

The installed artifact reported 10 classes, 2,151 training images and 91.8% accuracy on the original 453-image test split. The weight file was preserved. Its SHA-256 is `22F7E9FF5D8A4B74952BCC95CAAB7C907440C994083E1D051B155DF1DB5E1C44`.

## Findings and fixes

| Finding | Root cause | Fix |
|---|---|---|
| Crop choices overstated model coverage. A wheat rust photo scanned on auto matched rice bacterial blight at 69.8%. | The app hardcoded wheat and the classifier always chooses among a fixed set of classes. | The picker uses the loaded model's labels. Unsupported crop requests return 422. Auto match still displays tentative candidates. A selected supported crop is required for treatment guidance. |
| A healthy rice photo could receive a disease result. | The installed model has three rice disease classes and no healthy rice class. | The farmer must confirm visible symptoms for rice treatment guidance. With no symptoms indicated, no disease candidates or history row are returned. |
| Preprocessing cut off parts of wide or tall photos. | Inference center-cropped images while training resized the full frame. | Inference now applies EXIF orientation and matches training's 224 × 224 RGB bilinear resize. The saved model scales raw 0–255 pixels internally. |
| Upload and model errors were hard to interpret, and rejected photos could remain on disk. | The API collapsed model input errors into gateway failures and retained files after failed scans. | The API separates invalid files, unsupported crops, oversized uploads and service outages. Unusable images are rejected before inference. Rejected uploads are cleaned up. |
| Scores and history could imply more certainty than the evidence supported. | The decision mixed raw scores with crop-normalized scores. History lacked context for weak matches. | Guidance uses a 60% raw score floor. The UI labels numbers as model scores, describes eligible disease results as possible diagnoses and identifies low-score history results as uncertain. |
| A malformed artifact or response could break scanning. | The service did not validate model dimensions and the API trusted the returned fields. | Loading verifies label order, input dimensions, output count and softmax activation. The route validates label and score consistency before saving. Failed reloads retain the previously loaded model. |

## Treatment coverage

All eight trained disease classes have bilingual symptoms, management, fertilizer guidance, prevention, follow-up care and source links. Both healthy classes have scouting and care guidance. The chemical guidance distinguishes bacterial diseases and virus symptoms from conditions where a registered fungicide or vector control may be considered. Product-specific rates and Pakistani registration remain matters for the current label and local extension review.

| Crop | Trained treatment or care coverage | Sources for the audit |
|---|---|---|
| Cotton | Bacterial blight, leaf curl disease, healthy leaf | [Pakistan Central Cotton Research Institute](https://ccri.gov.pk/pathology.html), [NC State Extension](https://content.ces.ncsu.edu/bacterial-blight-angular-leaf-spot-of-cotton) |
| Maize | Gray leaf spot, common rust, northern leaf blight, healthy leaf | [Gray leaf spot](https://cropprotectionnetwork.org/encyclopedia/gray-leaf-spot-of-corn), [Common rust](https://cropprotectionnetwork.org/encyclopedia/common-rust-of-corn), [Northern leaf blight](https://cropprotectionnetwork.org/encyclopedia/northern-corn-leaf-blight-of-corn) |
| Rice | Bacterial leaf blight, brown spot, leaf blast | [IRRI rice disease guide](https://rice-diseases.irri.org/contents), [UC IPM rice blast](https://ipm.ucanr.edu/agriculture/rice/rice-blast/) |

## Test results and limitations

- Live API checks used the installed weights. They covered JPEG, PNG and WebP, repeatability, disease and healthy outputs, unsupported crops, auto match, rice with and without reported symptoms, blank data, corrupt files, uploads over 8 MB, and history access across users.
- An isolated API test pointed at an offline ML service. It returned 503 and left neither a scan record nor an orphan upload. The automated suites passed 54 backend and 10 Python tests. Expo lint, TypeScript checking and the production web export passed.
- The browser test reached the configured crop picker and Gallery control. The browser automation could not complete the file transfer, so rendering a new result through the browser and testing a native phone camera remain unverified. The multipart upload, treatment response and saved history were verified directly through the live API.
- Reference-image checks found 11 of 12 correct maize labels, 12 of 14 correct cotton labels, and 2 of 2 correct rice blast labels. Those images came from dataset families used during training, so overlap is possible. [PlantVillage](https://github.com/spMohanty/PlantVillage-Dataset), [Cotton dataset](https://huggingface.co/datasets/Project-AgML/cotton_leaf_disease_classification_bangladesh_2), [Rice dataset](https://huggingface.co/datasets/Project-AgML/rice_leaf_disease_classification_india)
- A six-image external maize spot check matched 2 of 6 [PlantDoc](https://github.com/pratikkayal/PlantDoc-Dataset) labels. One labeled gray leaf spot image scored 98.8% for northern leaf blight. The sample is small and shows that a high score can still be wrong. The application is suitable for suggesting what to scout and verify in the field.
- Wheat, healthy rice, rice leaf smut, cotton Fusarium wilt and other out-of-class conditions need additional trained classes. The current model has no dedicated unknown-image class. A representative field benchmark and Pakistani pesticide-label review remain open.
- Scan history is authenticated and scoped to its owner. Images retain the existing static upload URLs, which are accessible to anyone who has the link.
