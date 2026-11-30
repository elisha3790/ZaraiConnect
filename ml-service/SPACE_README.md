---
title: ZaraiConnect ML
emoji: 🌾
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# ZaraiConnect ML service

This Space serves the disease and price prediction models used by ZaraiConnect.

- Health: `GET /health`
- Disease: `POST /predict/disease`
- Price: `POST /predict/price`

It uses `tensorflow-cpu` to fit in the Hugging Face free CPU tier.
