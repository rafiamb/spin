# Spin
### Music Recommendation Engine

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Scikit-Learn](https://img.shields.io/badge/scikit--learn-F7931E?logo=scikit-learn&logoColor=white)
![Spotify](https://img.shields.io/badge/Spotify-1DB954?logo=spotify&logoColor=white)

A content-based music recommender that surfaces sonically similar tracks using a K-Nearest Neighbors model trained on Spotify audio features. Input a song, get five recommendations based on audio feature similarity across 114,000+ tracks.

🔗 **Live Demo: [spin-dmpk.onrender.com](https://spin-dmpk.onrender.com)** *(first load may take ~30 seconds on Render's free tier)*

---

## Project Background

Most music recommendation systems rely on collaborative filtering — surfacing tracks that users with similar taste have listened to. This project takes a different approach: pure content-based filtering using Spotify's audio features to find songs that sound alike, regardless of listening history or popularity.

The KNN model is trained on nine audio features including danceability, energy, valence, and tempo. For songs outside the dataset, the system falls back to GPT-4o-mini, with results enriched via the Spotify API for album art and preview playback.

---

## How It Works

1. User searches for a song by name or artist
2. If found in the dataset, the KNN model returns the 5 most similar tracks by cosine distance across audio features
3. Track metadata, album art, and preview URLs are fetched via the Spotify API
4. If the track is not in the dataset, GPT-4o-mini suggests similar songs, which are then enriched with Spotify metadata
5. Users can preview tracks via the Spotify embed player and save favorites to a picks list

<img src="spin_demo_1.png" width="800">
<img src="spin_demo_2.png" width="800">

---

## Data

**Source:** [Spotify Tracks Dataset](https://www.kaggle.com/datasets/maharshipandya/-spotify-tracks-dataset) (Kaggle, via maharshipandya)

**Size:** 114,000+ tracks after deduplication

**Preprocessing:**
- Dropped rows with missing `track_name`, `artists`, or `album_name`
- Deduplicated on `(track_name, artists)`
- Features normalized with `StandardScaler` before model fitting

**Features used for similarity:**

| Feature | Description |
|---|---|
| `danceability` | How suitable a track is for dancing |
| `energy` | Perceptual measure of intensity and activity |
| `valence` | Musical positiveness (happy vs. sad) |
| `tempo` | Estimated beats per minute |
| `acousticness` | Confidence the track is acoustic |
| `instrumentalness` | Predicts whether a track contains no vocals |
| `liveness` | Detects presence of a live audience |
| `loudness` | Overall loudness in decibels |
| `speechiness` | Presence of spoken words in a track |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Backend | Python, FastAPI |
| ML Model | scikit-learn (KNN), pandas, joblib |
| Music Metadata | Spotify Web API (Spotipy) |
| Fallback Recommendations | OpenAI GPT-4o-mini |
| Frontend | HTML, CSS, JavaScript |
| Deployment | Render |

---

## Project Structure

```
spin/
├── app.py                  # FastAPI application and API routes
├── requirements.txt
├── static/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── CD.png
└── model/
    ├── knn_model.joblib    # Trained KNN model
    ├── scaler.joblib       # Fitted StandardScaler
    ├── songs.parquet       # Song dataset (114k tracks)
    └── features.json       # Feature column names
```

---

## Running Locally

**1. Clone the repository**
```bash
git clone https://github.com/rafiamb/spin.git
cd spin
```

**2. Install dependencies**
```bash
pip install -r requirements.txt
```

**3. Configure environment variables**

Create a `.env` file in the project root:
```
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
OPENAI_API_KEY=your_openai_api_key
```

Spotify credentials can be obtained by registering an application at [developer.spotify.com](https://developer.spotify.com).

**4. Start the server**
```bash
uvicorn app:app --reload
```

The application will be available at [http://localhost:8000](http://localhost:8000).

---

## License

MIT License
